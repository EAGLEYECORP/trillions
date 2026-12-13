import { test } from "node:test";
import assert from "node:assert/strict";
import {
  type AetherRecord,
  buildEvidence,
  canonical,
  checkPayment,
  createMandate,
  eventHash,
  generateKeys,
  type KeyPair,
  Recorder,
  sign,
  verifyRecord,
  Witness,
} from "../src/index.ts";

function setup(constraints = { currency: "USD", maxPerPayment: 10_000, maxTotal: 15_000 } as const) {
  let t = Date.parse("2026-12-13T09:00:00Z");
  const now = () => new Date((t += 1000)).toISOString();
  const principal = generateKeys();
  const agentKeys = generateKeys();
  const signedMandate = createMandate({
    principal: { id: "u1", keys: principal },
    agent: { id: "a1", publicKey: agentKeys.publicKey },
    intent: "Buy office supplies under $150",
    constraints: { ...constraints },
    issuedAt: "2026-12-13T09:00:00Z",
  });
  const rec = Recorder.start({ signedMandate, agentKeys, recordId: "rec_t", now });
  return { rec, agentKeys, principal, signedMandate, now };
}

const merchant = { id: "m1", name: "Paper Co", category: "office" };

/** Re-hash and re-sign every event, as a dishonest agent holding its own key could. */
function resign(record: AetherRecord, agentKeys: KeyPair): AetherRecord {
  let prev = "0".repeat(64);
  for (const e of record.events) {
    e.prevHash = prev;
    e.hash = eventHash(e);
    e.signature = sign(e.hash, agentKeys);
    prev = e.hash;
  }
  return record;
}

test("canonical JSON ignores key order and drops undefined", () => {
  assert.equal(canonical({ b: 1, a: [2, { d: undefined, c: 3 }] }), '{"a":[2,{"c":3}],"b":1}');
  assert.equal(canonical({ a: 1, b: 2 }), canonical({ b: 2, a: 1 }));
});

test("happy path: valid record, payments tracked, total enforced", () => {
  const { rec } = setup();
  rec.step({ summary: "Compared 3 suppliers" });
  const p1 = rec.requestPayment({ paymentId: "p1", merchant, amount: 9_000, currency: "USD" });
  rec.outcome({ paymentId: "p1", status: "completed" });
  const p2 = rec.requestPayment({ paymentId: "p2", merchant, amount: 9_000, currency: "USD" });
  assert.equal(p1.allowed, true);
  assert.equal(p2.allowed, false, "second payment breaks the $150 total");
  assert.match(p2.violations[0], /exceed the mandate total/);
  assert.equal(rec.spent, 9_000);

  const v = verifyRecord(rec.export());
  assert.equal(v.valid, true, v.errors.join("; "));
  assert.equal(v.totalAuthorizedSpend, 9_000);
  assert.deepEqual(
    v.payments.map((p) => [p.paymentId, p.withinMandate, p.completed]),
    [["p1", true, true], ["p2", false, false]],
  );
});

test("policy checks currency, per-payment limit, merchant, category and expiry", () => {
  const c = {
    currency: "USD",
    maxPerPayment: 100,
    allowedMerchants: ["m1"],
    allowedCategories: ["office"],
    expiresAt: "2026-12-14T00:00:00Z",
  };
  const r = checkPayment(c, 0, {
    merchant: { id: "m2", category: "gambling" },
    amount: 500,
    currency: "EUR",
    at: "2026-12-15T00:00:00Z",
  });
  assert.equal(r.allowed, false);
  assert.equal(r.violations.length, 5);
  assert.equal(checkPayment(c, 0, { merchant, amount: 100, currency: "usd", at: "2026-12-13T00:00:00Z" }).allowed, true);
  assert.equal(checkPayment(c, 0, { merchant, amount: 1.5, currency: "USD", at: "2026-12-13T00:00:00Z" }).allowed, false);
});

test("recorder refuses a forged mandate or the wrong agent keys", () => {
  const { signedMandate, agentKeys } = setup();
  const forged = structuredClone(signedMandate);
  forged.mandate.constraints.maxTotal = 10_000_000;
  assert.throws(() => Recorder.start({ signedMandate: forged, agentKeys }), /Mandate signature is invalid/);
  assert.throws(() => Recorder.start({ signedMandate, agentKeys: generateKeys() }), /not the agent named/);
});

test("editing an event is detected, even if the editor recomputes the hash", () => {
  const { rec } = setup();
  rec.requestPayment({ paymentId: "p1", merchant, amount: 5_000, currency: "USD" });
  const r1 = rec.export();
  (r1.events[1].body as { amount: number }).amount = 500;
  assert.match(verifyRecord(r1).errors.join(), /hash mismatch/);

  const r2 = rec.export();
  (r2.events[1].body as { amount: number }).amount = 500;
  r2.events[1].hash = eventHash(r2.events[1]);
  const errs = verifyRecord(r2).errors.join();
  assert.match(errs, /not signed by the mandated agent/);
});

test("raising the limits inside the recorded mandate breaks the principal signature", () => {
  const { rec } = setup();
  const r = rec.export();
  const body = r.events[0].body as { signedMandate: { mandate: { constraints: { maxTotal: number } } } };
  body.signedMandate.mandate.constraints.maxTotal = 99_999_999;
  const v = verifyRecord(r);
  assert.equal(v.valid, false);
  assert.match(v.errors.join(), /mandate signature/);
});

test("an agent that lies about its own policy check is caught", () => {
  const { rec, agentKeys } = setup();
  rec.requestPayment({ paymentId: "big", merchant, amount: 50_000, currency: "USD" }); // refused
  rec.outcome({ paymentId: "big", status: "completed", detail: "paid anyway" });
  const r = rec.export();
  const pay = r.events[1].body as { policy: { allowed: boolean; violations: string[] } };
  pay.policy = { allowed: true, violations: [] };
  resign(r, agentKeys); // the agent signs its own lie

  const v = verifyRecord(r);
  assert.equal(v.valid, false);
  assert.match(v.errors.join(), /agent recorded allowed=true but the mandate says false/);
  assert.equal(v.payments[0].withinMandate, false);
  assert.equal(v.payments[0].completed, true);

  // Even without the lie, a completed out-of-mandate payment is flagged in evidence.
  const honest = setup();
  honest.rec.requestPayment({ paymentId: "big", merchant, amount: 50_000, currency: "USD" });
  honest.rec.outcome({ paymentId: "big", status: "completed" });
  assert.equal(buildEvidence(honest.rec.export(), "big").finding, "OUTSIDE_MANDATE");
});

test("a witness receipt catches a record the agent rewrote after the fact", () => {
  const { rec, agentKeys, now } = setup();
  const witness = new Witness({ id: "w1", keys: generateKeys(), now });
  rec.requestPayment({ paymentId: "p1", merchant, amount: 5_000, currency: "USD" });
  rec.addReceipt(witness.attest(rec.recordId, rec.head()));
  const r = rec.export();

  const ok = verifyRecord(r, { trustedWitnesses: [witness.party.publicKey] });
  assert.equal(ok.valid, true);
  assert.equal(ok.trustedWitness, true);
  assert.equal(ok.witnessedThroughSeq, 1);

  // The agent rewrites history with valid signatures of its own.
  (r.events[1].body as { reasoning?: string }).reasoning = "Customer asked for this by phone";
  resign(r, agentKeys);
  const v = verifyRecord(r);
  assert.equal(v.valid, false);
  assert.match(v.errors.join(), /altered after it was witnessed/);
});

test("evidence package: authorized, not found and invalid", () => {
  const { rec } = setup();
  rec.requestPayment({ paymentId: "p1", merchant, amount: 5_000, currency: "USD" });
  rec.outcome({ paymentId: "p1", status: "completed" });
  const r = rec.export();
  const ev = buildEvidence(r, "p1");
  assert.equal(ev.finding, "AUTHORIZED");
  assert.match(ev.markdown, /Buy office supplies under \$150/);
  assert.equal(buildEvidence(r, "nope").finding, "NOT_FOUND");
  const blocked = setup();
  blocked.rec.requestPayment({ paymentId: "big", merchant, amount: 50_000, currency: "USD" });
  assert.equal(buildEvidence(blocked.rec.export(), "big").finding, "BLOCKED");
  r.events[2].at = "2020-01-01T00:00:00Z";
  assert.equal(buildEvidence(r, "p1").finding, "RECORD_INVALID");
});
