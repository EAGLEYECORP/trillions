# Aether SDK v0.1

**A flight recorder for AI agents that spend money.**

When an agent pays for something on someone's behalf, Aether keeps a tamper-proof record of:

1. **What the person asked for**, in their own words, signed by them (the *mandate*).
2. **What the agent was allowed to do**: budget, per-payment limit, merchants, categories, expiry.
3. **What the agent actually did, and why**: every step and payment request, signed by the agent and hash-chained.

A neutral **witness** can countersign the record so it can't be quietly rewritten later. Anyone (a merchant, a bank, an insurer, a dispute reviewer) can verify the record without trusting the agent, and turn it into a **dispute evidence package** for one payment.

No dependencies. Node 22.18 or later, which runs TypeScript directly.

```bash
npm run demo    # travel agent books a flight, gets an upsell blocked, a tampered record is caught
npm test        # 9 tests, including forgery, re-signed rewrites and an agent lying about its policy check
node src/cli.ts verify examples/record.json
node src/cli.ts evidence examples/record.json pay_flight
```

## Use it in an agent

```ts
import { createMandate, generateKeys, Recorder } from "./src/index.ts";

// In the user's app: the person signs what the agent may do.
const signedMandate = createMandate({
  principal: { id: "user_123", keys: userKeys },
  agent: { id: "tripbot", publicKey: agentKeys.publicKey },
  intent: "Book a flight NYC to Lisbon, March 6-14, under $700",
  constraints: { currency: "USD", maxTotal: 70_000, allowedCategories: ["airline"] },
});

// In the agent: record as you go.
const rec = Recorder.start({ signedMandate, agentKeys });
rec.step({ summary: "Searched flights", tool: "flights.search", input, output });
const pay = rec.requestPayment({ merchant: { id: "m_tap", category: "airline" }, amount: 64_200, currency: "USD" });
if (pay.allowed) {
  // pay through Stripe, Visa Intelligent Commerce, Mastercard Agent Pay, x402...
  rec.outcome({ paymentId: pay.paymentId, status: "completed" });
}
const record = rec.export(); // JSON: store it, send it to the merchant, attach it to a dispute
```

Amounts are integers in minor units (cents).

## What verification catches

| Attack | Caught by |
|---|---|
| Editing any event | hash chain and agent signature |
| Raising the limits in the mandate | principal signature |
| Agent recording "allowed" for a payment the mandate forbids | verifier recomputes every policy check |
| Agent paying anyway after a refusal | `completed` outcome on an out-of-mandate payment, reported as `OUTSIDE_MANDATE` |
| Agent rewriting history and re-signing it with its own key | witness receipt no longer matches |

## Evidence findings

- `AUTHORIZED`: inside the mandate.
- `OUTSIDE_MANDATE`: the agent paid, or claimed it could pay, beyond the mandate.
- `BLOCKED`: outside the mandate, and the agent did not pay.
- `RECORD_INVALID`: fails verification, so it can't be relied on.
- `NOT_FOUND`: no such payment in the record.

## Limits of v0.1 (the roadmap)

1. **Omission.** An agent can leave a payment out of its record. The fix is to bind payments to records: pass the record id and head hash in the payment's metadata (Stripe metadata, Visa/Mastercard agent token fields, x402 headers), so a payment without a matching record is itself a red flag. → *Next: adapters for Stripe and x402.*
2. **Key custody.** Keys are raw strings here. Production needs passkeys or wallet keys for principals and a KMS or HSM for agents.
3. **The witness is a class, not a service.** → *Next: the hosted Aether Witness API, with append-only storage and public key transparency. This is the network and the business.*
4. **No standard yet.** The record format should be published as an open spec and aligned with Visa's Trusted Agent Protocol, Mastercard Agent Pay, x402, and EMVCo's agentic payments work.
