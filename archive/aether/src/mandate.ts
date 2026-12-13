// Creating and checking mandates: the person's signed instruction to an agent.

import { randomUUID } from "node:crypto";
import { canonical, type KeyPair, sign, verify } from "./crypto.ts";
import type { Constraints, Mandate, Party, SignedMandate } from "./types.ts";

export function createMandate(input: {
  principal: { id: string; name?: string; keys: KeyPair };
  agent: Party;
  intent: string;
  constraints: Constraints;
  issuedAt?: string;
  id?: string;
}): SignedMandate {
  const mandate: Mandate = {
    id: input.id ?? `mdt_${randomUUID()}`,
    principal: { id: input.principal.id, name: input.principal.name, publicKey: input.principal.keys.publicKey },
    agent: input.agent,
    intent: input.intent,
    constraints: input.constraints,
    issuedAt: input.issuedAt ?? new Date().toISOString(),
  };
  return { mandate, signature: sign(canonical(mandate), input.principal.keys) };
}

export function verifyMandate(sm: SignedMandate): boolean {
  return verify(canonical(sm.mandate), sm.signature, sm.mandate.principal.publicKey);
}
