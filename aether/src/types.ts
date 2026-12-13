// The Aether record format, version aether/0.1.
//
// A record is a hash chain of events written by one agent acting under one mandate.
// Event 0 is always the mandate, signed by the person (or business) who gave it.
// Every later event is signed by the agent. A witness can countersign the chain
// head at any time, which proves the record existed in that form at that moment.

export const RECORD_VERSION = "aether/0.1";

/** Amounts are integers in the currency's minor unit (cents for USD). */
export type Constraints = {
  currency: string; // ISO 4217, e.g. "USD"
  maxPerPayment?: number;
  maxTotal?: number;
  allowedMerchants?: string[]; // merchant ids; omit to allow any
  allowedCategories?: string[]; // e.g. "airline", "hotel"; omit to allow any
  expiresAt?: string; // ISO 8601
};

export type Party = { id: string; publicKey: string; name?: string };

/** What the person asked for and what the agent may do. */
export type Mandate = {
  id: string;
  principal: Party; // the person or business giving the instruction
  agent: Party; // the agent acting for them
  intent: string; // the instruction in the person's own words
  constraints: Constraints;
  issuedAt: string;
};

export type SignedMandate = { mandate: Mandate; signature: string }; // signed by the principal

export type Merchant = { id: string; name?: string; category?: string };

export type PolicyResult = { allowed: boolean; violations: string[] };

export type EventBody =
  | { kind: "mandate"; signedMandate: SignedMandate }
  | { kind: "step"; summary: string; tool?: string; input?: unknown; output?: unknown; reasoning?: string }
  | {
      kind: "payment";
      paymentId: string;
      merchant: Merchant;
      amount: number;
      currency: string;
      description?: string;
      reasoning?: string;
      policy: PolicyResult; // the agent's own check at the time; verifiers recompute it
    }
  | { kind: "outcome"; paymentId?: string; status: "completed" | "failed" | "cancelled"; detail?: string };

export type AetherEvent = {
  seq: number;
  at: string;
  prevHash: string; // hash of the previous event, or GENESIS for event 0
  body: EventBody;
  hash: string; // sha256(canonical({ seq, at, prevHash, body }))
  signature: string; // agent signature over hash (principal signature lives inside the mandate)
};

/** A witness countersignature over the chain head. */
export type WitnessReceipt = {
  witness: Party;
  recordId: string;
  seq: number; // last event seq covered
  headHash: string;
  at: string;
  signature: string;
};

export type AetherRecord = {
  version: typeof RECORD_VERSION;
  recordId: string;
  events: AetherEvent[];
  receipts: WitnessReceipt[];
};

export const GENESIS = "0".repeat(64);
