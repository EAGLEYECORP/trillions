# Aether: the trust layer of the AI economy

*Decision date: 2026-12-13. This supersedes the bookkeeping-first plan in `STRATEGY.md`, which stays as history.*

## Why we changed course

Market research done on 2026-12-13 showed:

**AI bookkeeping is now crowded.**
- [Rillet reached a $1B valuation](https://techcrunch.com/2026/08/19/rillet-raises-100m-series-c-at-1b-valuation-2-years-after-emerging-from-stealth).
- [Dougs raised €50M](https://expedition.capital/dougs-raises-e50-million-to-accelerate-its-full-stack-ai-powered-accounting-platform) and [Sumary raised a $25M seed](https://tech.eu/2026/11/10/sumary-secures-25m-to-expand-its-accounting-software-across-europe). Integral, Kabilio and Count also raised.
- Intuit is piloting [agents that close the books inside QuickBooks](https://sociodigitals.com/resources/intuit-connect-2026-agentic-books-close-ai-agents-small-business-2026) and launched [QuickBooks in Claude](https://investors.intuit.com/news-events/press-releases/detail/1336/intuit-and-anthropic-announce-quickbooks-in-claude-frontier-ai-meets-the-trusted-financial-platform-behind-millions-of-businessesODUCT) on Dec 8.

**The payment rails for agents are being built by giants.** Visa, Mastercard, AWS, Stripe, PayPal, Ant International and the x402 foundation are all building them ([AWS](https://aws.amazon.com/blogs/machine-learning/agentcore-payments-now-supports-agentic-commerce-with-stripe-paypal-and-amazon-pay), [Visa](https://usa.visa.com/about-visa/newsroom/press-releases.releaseId.22856.html), [Ant](https://finews.asia/finance/45089-aint-ai-agents-payment-network?format=pdf&tmpl=component), [Block / x402](https://block.xyz/inside/block-joins-the-x402-foundation-to-advance-open-agentic-commerce)).

**What happens when an agent gets it wrong is unsolved:**
- No card network has a dispute code for "my agent bought it, not me" ([Chargewood](https://chargewood.com/blog/ai-agent-friendly-fraud.pdf)).
- No network has a liability shift for agent orders, so merchants usually absorb the loss ([Endertech](https://endertech.com/blog/who-pays-for-fraud-ai-agent-orders)).
- Regulation E has no answer for "I authorized the agent but it misunderstood me" ([Worldpay](https://worldpay.com/en/insights/articles/agentic-commerce-liability-is-still-being-written)).
- Insurers are just starting to cover AI agents and need data to price the risk ([Klaimee](https://klaimee.ai), [Mount](https://ycombinator.com/launches/QUI-mount-the-ai-agent-insurance-carrier), [Cowbell from Jan 2027](https://insurancejournal.com/news/national/2026/11/13/892540.htm)).

**Developer tools are one of the three categories** Anthropic's CEO named as most likely for a one-person $1B company ([source](https://greyjournal.net/hustle/grow/one-person-billion-dollar-company-2026)).

## The product

A signed, tamper-proof record of what a person asked an agent to do, what the agent was allowed to do, and what it actually did with their money. It is verifiable by anyone, and can be turned into dispute evidence with one call.

## The ladder

| Step | Product | Who pays | How |
|---|---|---|---|
| 1 | **SDK + open record spec** (built: `aether/`) | Free | Distribution: every agent builder adds a few lines |
| 2 | **Hosted Witness API** | Agent builders | Per witnessed record, with a free tier |
| 3 | **Dispute evidence** for merchants | Merchants | A share of chargebacks won or avoided on agent orders |
| 4 | **Agent trust scores** | Insurers, banks, merchants | Per check or subscription. The credit score for AI agents |
| 5 | **The standard** | Everyone | A fraction of a cent on every agent transaction. Visa-like position |

## Risks
- Card networks or EMVCo define the evidence format themselves. **Mitigation:** publish the open spec first and align with them, so Aether is the reference implementation and the hosted witness.
- Someone is already building this quietly. **Mitigation:** verify in week 1 (below).
- Omission: an agent can leave a payment out of its record. **Mitigation:** bind records to payments through rail metadata (Stripe, x402, agent tokens).

## Next 14 days
1. **Gap check (days 1–2).** Search specifically for "agent intent receipts," "mandate verification" and "agent audit trail" startups, and read EMVCo's and Visa's Trusted Agent Protocol specs. Write down exactly how Aether differs.
2. **Customer discovery (days 1–7).** Talk to 10 agent builders and 10 merchants selling to agents. Ask: "Have you had a disputed agent purchase? What did it cost? Would you add 5 lines of code to never lose one again?"
3. **Stripe adapter (days 3–7).** Write the record id and head hash into PaymentIntent metadata, and generate dispute evidence from a Stripe dispute webhook.
4. **Witness API (days 5–10).** A hosted append-only service with a free tier.
5. **Launch (days 10–14).** Publish the open spec, the SDK on npm, a Show HN, and a post titled "Who pays when your AI agent buys the wrong thing?"
