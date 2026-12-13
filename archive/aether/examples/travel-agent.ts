// Demo: a travel agent books a flight for Alice, tries an upsell it isn't allowed
// to buy, and the record proves both. Then someone tampers with the record and
// verification catches it.
//
//   node examples/travel-agent.ts

import { writeFileSync } from "node:fs";
import { buildEvidence, createMandate, generateKeys, Recorder, verifyRecord, Witness } from "../src/index.ts";

// Fixed clock so the demo output is stable.
let t = Date.parse("2026-12-13T09:00:00Z");
const now = () => new Date((t += 60_000)).toISOString();

const aliceKeys = generateKeys();
const agentKeys = generateKeys();
const witness = new Witness({ id: "aether-witness-1", name: "Aether Witness", keys: generateKeys(), now });

// 1. Alice signs a mandate in her app: her words plus hard limits.
const signedMandate = createMandate({
  principal: { id: "user_alice", name: "Alice", keys: aliceKeys },
  agent: { id: "agent_tripbot", name: "TripBot v2", publicKey: agentKeys.publicKey },
  intent: "Book me a round-trip flight New York to Lisbon, March 6–14, economy, under $700 total.",
  constraints: {
    currency: "USD",
    maxPerPayment: 70_000,
    maxTotal: 70_000,
    allowedCategories: ["airline"],
    expiresAt: "2026-12-20T00:00:00Z",
  },
  issuedAt: "2026-12-13T09:00:00Z",
});

// 2. The agent works, and every step is recorded and signed.
const rec = Recorder.start({ signedMandate, agentKeys, recordId: "rec_demo_lisbon", now });
rec.step({
  summary: "Searched JFK→LIS round trips for Mar 6–14",
  tool: "flights.search",
  input: { from: "JFK", to: "LIS", depart: "2027-03-06", return: "2027-03-14" },
  output: { results: 23, cheapest: 58_900 },
});
rec.step({
  summary: "Chose TAP nonstop at $642",
  reasoning: "Cheapest nonstop; the $589 option had a 9h layover",
});
const flight = rec.requestPayment({
  paymentId: "pay_flight",
  merchant: { id: "m_tap", name: "TAP Air Portugal", category: "airline" },
  amount: 64_200,
  currency: "USD",
  description: "JFK–LIS round trip, 1 adult, economy",
});
if (flight.allowed) rec.outcome({ paymentId: "pay_flight", status: "completed", detail: "PNR X7K2QD" });

// The agent tries an upsell. The mandate blocks it and the refusal is recorded.
const upsell = rec.requestPayment({
  paymentId: "pay_seat_upsell",
  merchant: { id: "m_seatplus", name: "SeatPlus", category: "travel_addon" },
  amount: 4_900,
  currency: "USD",
  reasoning: "Extra legroom offer",
});
if (!upsell.allowed) rec.step({ summary: "Skipped extra legroom: outside mandate" });
rec.outcome({ status: "completed", detail: "Trip booked" });

// 3. A neutral witness countersigns the record head.
rec.addReceipt(witness.attest(rec.recordId, rec.head()));
const record = rec.export();
writeFileSync(new URL("./record.json", import.meta.url), JSON.stringify(record, null, 2));

console.log(`Flight payment allowed: ${flight.allowed}`);
console.log(`Upsell payment allowed: ${upsell.allowed} (${upsell.violations.join("; ")})`);
const v = verifyRecord(record, { trustedWitnesses: [witness.party.publicKey] });
console.log(`Record valid: ${v.valid}, witnessed through event ${v.witnessedThroughSeq}, spent ${v.totalAuthorizedSpend}`);

// 4. Alice later disputes the flight ("my agent did it"). The merchant attaches this:
console.log("\n" + buildEvidence(record, "pay_flight", { trustedWitnesses: [witness.party.publicKey] }).markdown);

// 5. Someone edits the record after the fact to make the flight look cheaper.
const tampered = structuredClone(record);
const ev = tampered.events.find((e) => e.body.kind === "payment" && e.body.paymentId === "pay_flight");
if (ev && ev.body.kind === "payment") ev.body.amount = 54_200;
const tv = verifyRecord(tampered);
console.log(`\nTampered record valid: ${tv.valid}`);
for (const e of tv.errors) console.log(`  - ${e}`);
