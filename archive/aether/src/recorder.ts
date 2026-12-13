// The agent-side recorder. An agent framework wraps its tool calls and payments
// with these methods; each call appends a signed, hash-chained event.
//
//   const rec = Recorder.start({ signedMandate, agentKeys });
//   rec.step({ summary: "Searched flights", tool: "flights.search", input, output });
//   const ok = rec.requestPayment({ merchant, amount: 64200, currency: "USD" });
//   if (ok.allowed) { /* pay via Stripe / Visa / x402, then: */ rec.outcome({ ... }) }
//   const record = rec.export();

import { randomUUID } from "node:crypto";
import { canonical, type KeyPair, sha256, sign } from "./crypto.ts";
import { verifyMandate } from "./mandate.ts";
import { checkPayment } from "./policy.ts";
import {
  type AetherEvent,
  type AetherRecord,
  type EventBody,
  GENESIS,
  type Merchant,
  type PolicyResult,
  RECORD_VERSION,
  type SignedMandate,
  type WitnessReceipt,
} from "./types.ts";

export function eventHash(e: Pick<AetherEvent, "seq" | "at" | "prevHash" | "body">): string {
  return sha256(canonical({ seq: e.seq, at: e.at, prevHash: e.prevHash, body: e.body }));
}

export class Recorder {
  readonly recordId: string;
  readonly signedMandate: SignedMandate;
  #agentKeys: KeyPair;
  #events: AetherEvent[] = [];
  #receipts: WitnessReceipt[] = [];
  #spent = 0;
  #now: () => string;

  private constructor(sm: SignedMandate, agentKeys: KeyPair, recordId: string, now: () => string) {
    this.signedMandate = sm;
    this.#agentKeys = agentKeys;
    this.recordId = recordId;
    this.#now = now;
  }

  static start(input: {
    signedMandate: SignedMandate;
    agentKeys: KeyPair;
    recordId?: string;
    now?: () => string;
  }): Recorder {
    const { signedMandate: sm, agentKeys } = input;
    if (!verifyMandate(sm)) throw new Error("Mandate signature is invalid");
    if (sm.mandate.agent.publicKey !== agentKeys.publicKey) {
      throw new Error("These agent keys are not the agent named in the mandate");
    }
    const rec = new Recorder(
      sm,
      agentKeys,
      input.recordId ?? `rec_${randomUUID()}`,
      input.now ?? (() => new Date().toISOString()),
    );
    rec.#append({ kind: "mandate", signedMandate: sm });
    return rec;
  }

  /** Total paid so far under this mandate (payments that passed the policy check). */
  get spent(): number {
    return this.#spent;
  }

  /** Record a step the agent took: a search, a comparison, a tool call. */
  step(s: { summary: string; tool?: string; input?: unknown; output?: unknown; reasoning?: string }): AetherEvent {
    return this.#append({ kind: "step", ...s });
  }

  /**
   * Check a payment against the mandate and record the request either way.
   * The agent must only pay when `allowed` is true. A refused request is still
   * recorded: it is evidence that the agent respected its limits.
   */
  requestPayment(p: {
    merchant: Merchant;
    amount: number;
    currency: string;
    description?: string;
    reasoning?: string;
    paymentId?: string;
  }): PolicyResult & { paymentId: string; event: AetherEvent } {
    const at = this.#now();
    const policy = checkPayment(this.signedMandate.mandate.constraints, this.#spent, { ...p, at });
    const paymentId = p.paymentId ?? `pay_${randomUUID()}`;
    const event = this.#append(
      {
        kind: "payment",
        paymentId,
        merchant: p.merchant,
        amount: p.amount,
        currency: p.currency,
        description: p.description,
        reasoning: p.reasoning,
        policy,
      },
      at,
    );
    if (policy.allowed) this.#spent += p.amount;
    return { ...policy, paymentId, event };
  }

  /** Record what happened after a payment or at the end of the task. */
  outcome(o: { paymentId?: string; status: "completed" | "failed" | "cancelled"; detail?: string }): AetherEvent {
    return this.#append({ kind: "outcome", ...o });
  }

  /** Attach a witness receipt (see witness.ts). */
  addReceipt(r: WitnessReceipt): void {
    this.#receipts.push(r);
  }

  head(): { seq: number; hash: string } {
    const last = this.#events[this.#events.length - 1];
    return { seq: last.seq, hash: last.hash };
  }

  export(): AetherRecord {
    return structuredClone({
      version: RECORD_VERSION,
      recordId: this.recordId,
      events: this.#events,
      receipts: this.#receipts,
    });
  }

  #append(body: EventBody, at = this.#now()): AetherEvent {
    const prev = this.#events[this.#events.length - 1];
    const partial = { seq: this.#events.length, at, prevHash: prev ? prev.hash : GENESIS, body };
    const hash = eventHash(partial);
    const event: AetherEvent = { ...partial, hash, signature: sign(hash, this.#agentKeys) };
    this.#events.push(event);
    return event;
  }
}
