// A witness is a neutral third party (Aether's hosted service, later a network of
// them) that countersigns the head of a record with a timestamp. An agent's own
// signatures prove who wrote the record. A witness receipt proves the record
// existed in that exact form at that time, so it can't be quietly rewritten
// after a dispute starts. This is the part that becomes the network business.

import { canonical, type KeyPair, sign, verify } from "./crypto.ts";
import type { Party, WitnessReceipt } from "./types.ts";

export class Witness {
  readonly party: Party;
  #keys: KeyPair;
  #now: () => string;

  constructor(input: { id: string; name?: string; keys: KeyPair; now?: () => string }) {
    this.party = { id: input.id, name: input.name, publicKey: input.keys.publicKey };
    this.#keys = input.keys;
    this.#now = input.now ?? (() => new Date().toISOString());
  }

  attest(recordId: string, head: { seq: number; hash: string }): WitnessReceipt {
    const body = { witness: this.party, recordId, seq: head.seq, headHash: head.hash, at: this.#now() };
    return { ...body, signature: sign(canonical(body), this.#keys) };
  }
}

export function verifyReceipt(r: WitnessReceipt): boolean {
  const { signature, ...body } = r;
  return verify(canonical(body), signature, r.witness.publicKey);
}
