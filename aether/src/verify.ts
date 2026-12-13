// Independent verification. Anyone holding a record (a merchant, a bank, an
// insurer, a dispute reviewer) can run this without trusting the agent.

import { verify } from "./crypto.ts";
import { verifyMandate } from "./mandate.ts";
import { checkPayment } from "./policy.ts";
import { eventHash } from "./recorder.ts";
import { verifyReceipt } from "./witness.ts";
import { type AetherRecord, GENESIS, type Mandate, RECORD_VERSION } from "./types.ts";

export type PaymentVerdict = {
  paymentId: string;
  seq: number;
  amount: number;
  currency: string;
  merchantId: string;
  withinMandate: boolean; // recomputed by the verifier, not taken from the agent
  violations: string[];
  agentClaimedAllowed: boolean;
  completed: boolean;
};

export type Verification = {
  valid: boolean; // signatures, chain and mandate all check out
  errors: string[];
  mandate: Mandate | null;
  payments: PaymentVerdict[];
  totalAuthorizedSpend: number;
  witnessedThroughSeq: number; // highest seq covered by a valid witness receipt, -1 if none
  trustedWitness: boolean; // at least one valid receipt from a witness in `trustedWitnesses`
};

export function verifyRecord(
  record: AetherRecord,
  opts: { trustedWitnesses?: string[] } = {},
): Verification {
  const errors: string[] = [];
  const payments: PaymentVerdict[] = [];
  let mandate: Mandate | null = null;

  if (record.version !== RECORD_VERSION) errors.push(`unsupported version ${record.version}`);
  const events = record.events ?? [];
  if (events.length === 0) errors.push("record has no events");

  const first = events[0];
  if (first) {
    if (first.body.kind !== "mandate") {
      errors.push("event 0 must be the mandate");
    } else if (!verifyMandate(first.body.signedMandate)) {
      errors.push("mandate signature does not match the principal's key");
    } else {
      mandate = first.body.signedMandate.mandate;
    }
  }

  let spent = 0;
  const completedIds = new Set<string>();
  for (const e of events) {
    if (e.body.kind === "outcome" && e.body.paymentId && e.body.status === "completed") {
      completedIds.add(e.body.paymentId);
    }
  }

  events.forEach((e, i) => {
    if (e.seq !== i) errors.push(`event ${i}: sequence number is ${e.seq}`);
    const expectedPrev = i === 0 ? GENESIS : events[i - 1].hash;
    if (e.prevHash !== expectedPrev) errors.push(`event ${i}: chain broken (prevHash mismatch)`);
    if (eventHash(e) !== e.hash) errors.push(`event ${i}: contents changed after signing (hash mismatch)`);
    if (mandate && !verify(e.hash, e.signature, mandate.agent.publicKey)) {
      errors.push(`event ${i}: not signed by the mandated agent`);
    }
    if (i > 0 && e.body.kind === "mandate") errors.push(`event ${i}: a second mandate is not allowed`);

    if (e.body.kind === "payment" && mandate) {
      const p = e.body;
      const policy = checkPayment(mandate.constraints, spent, {
        merchant: p.merchant,
        amount: p.amount,
        currency: p.currency,
        at: e.at,
      });
      if (policy.allowed !== p.policy.allowed) {
        errors.push(`event ${i}: agent recorded allowed=${p.policy.allowed} but the mandate says ${policy.allowed}`);
      }
      if (policy.allowed) spent += p.amount;
      payments.push({
        paymentId: p.paymentId,
        seq: e.seq,
        amount: p.amount,
        currency: p.currency,
        merchantId: p.merchant.id,
        withinMandate: policy.allowed,
        violations: policy.violations,
        agentClaimedAllowed: p.policy.allowed,
        completed: completedIds.has(p.paymentId),
      });
    }
  });

  let witnessedThroughSeq = -1;
  let trustedWitness = false;
  for (const r of record.receipts ?? []) {
    const target = events[r.seq];
    if (r.recordId !== record.recordId) {
      errors.push(`witness receipt from ${r.witness.id} is for another record`);
    } else if (!verifyReceipt(r)) {
      errors.push(`witness receipt from ${r.witness.id} has an invalid signature`);
    } else if (!target || target.hash !== r.headHash) {
      errors.push(`witness receipt from ${r.witness.id} does not match event ${r.seq}: record was altered after it was witnessed`);
    } else {
      witnessedThroughSeq = Math.max(witnessedThroughSeq, r.seq);
      if (opts.trustedWitnesses?.includes(r.witness.publicKey)) trustedWitness = true;
    }
  }

  return {
    valid: errors.length === 0,
    errors,
    mandate,
    payments,
    totalAuthorizedSpend: spent,
    witnessedThroughSeq,
    trustedWitness,
  };
}
