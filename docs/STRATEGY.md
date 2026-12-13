# Trillions — Strategy

> **Superseded on 2026-12-13 by [AETHER.md](AETHER.md).** Research showed AI bookkeeping is now crowded. This plan is kept for reference.

> Goal: the first company to reach a $1T valuation with one person running it for as long as possible.
> This document is meant to be acted on. Every section ends in something you can do.

---

## 0. Reality check (read once, then move on)

- No one-person company has reached even $10B. A $1T solo company is a moonshot. The plan does not depend on hitting $1T. It depends on three things that are each achievable: **revenue in weeks**, **a data and network moat that compounds each month**, and **a path where each stage pays for the next**.
- "One person" means one person *decides and ships*. Licensed partners (a bank sponsor, a CPA firm, a law firm on retainer) are infrastructure, the same way AWS is. They are not employees. Use them.
- The trillion-dollar companies are **systems of record plus money movement plus a network**: Visa, Apple, Microsoft, Alphabet, Amazon. Pick a wedge that becomes a system of record for something that moves money.

---

## 1. Ranked concepts

Score = upside (1–10) × solo feasibility (1–10). Feasibility means time to first revenue, capital needed, regulatory drag, and whether one person can run the critical path.

| # | Concept | Upside | Solo feasibility | Score | Time to first $ |
|---|---------|:-:|:-:|:-:|---|
| 1 | **Autonomous back office for small businesses → their financial OS** | 9 | 8 | **72** | 2–4 weeks |
| 2 | Agent commerce rails: identity, spend limits and payments for AI agents | 10 | 5 | 50 | 2–4 months |
| 3 | Outcome-verified AI work exchange: agents bid on jobs, paid only on verified results | 9 | 5 | 45 | 1–3 months |
| 4 | Compliance-as-code: every business's legal obligations computed and filed by agents | 8 | 5 | 40 | 1–2 months |
| 5 | Vertical ground-truth data network sold to AI labs (real outcomes, not text) | 7 | 5 | 35 | 2–6 months, lumpy |
| 6 | AI fiduciary: an agent that manages a household's money end to end | 10 | 3 | 30 | 6–12 months (licensing) |

### 1. Autonomous back office → financial OS (winner, deep dive below)
AI agents do the bookkeeping, reconciliation, month-end close, bill pay prep and tax prep handoff for small businesses, priced per outcome. The ledger becomes the system of record. From there you move money: bill pay, cards, treasury, credit underwritten from the books you already keep. Every customer's corrections train the next customer's agent.

### 2. Agent commerce rails
When agents buy on behalf of people and companies, someone issues the agent's identity, enforces its spend policy and settles the payment. A Visa-scale position if it works. Why it ranks second: Stripe, Visa, Mastercard, Coinbase and several funded startups are all racing for it, revenue waits on agent adoption, and distribution is a standards war that a solo founder is badly placed to win. **Keep it as the stage-4 expansion of #1**: your SMB customers' agents will need exactly this, and you will already hold their ledgers.

### 3. Outcome-verified AI work exchange
A marketplace where buyers post a job with a machine-checkable acceptance test, and agents (yours and third parties') compete to deliver. You take 10–20% of GMV. Huge if it works. Two-sided cold start, plus verification is hard outside code and data work.

### 4. Compliance-as-code
Payroll tax, sales tax nexus, annual reports, licenses, 1099s, all computed from the business's data and filed by agents. Strong pull and high retention. Overlaps with #1 and is better entered as a module of it than as a standalone company.

### 5. Ground-truth data network
Collect real-world outcome data (what happened after a decision) in one vertical and license it for model training and evaluation. Revenue is lumpy enterprise deals with a few buyers who can build it themselves. Not a trillion-dollar shape on its own.

### 6. AI fiduciary
The highest consumer upside (it manages household money), but it needs investment adviser registration, custody partners and a level of trust that takes years. Wrong first move for one person.

---

## 2. Deep dive: the autonomous back office

Working name: **Ledger0** (placeholder: check trademark and domain before you use it publicly).

### 2.1 Exact product

**Today (MVP):** "Your books, closed in 48 hours after month-end, done by AI and checked line by line. $299 a month. No bookkeeper."

For Stripe-native internet businesses (SaaS, indie software, creators, small e-commerce) in the US:

1. Connect Stripe (read-only), bank and card accounts (Plaid), and the customer's QuickBooks Online or Xero.
2. Agents categorize every transaction, reconcile Stripe payouts to bank deposits down to fees, refunds and disputes, book revenue correctly (deferred revenue for annual plans), accrue obvious expenses, and post journal entries into the customer's own ledger.
3. Anything below a confidence threshold goes to an exception queue. You answer it once and the rule is stored for that customer (and, anonymized, as a prior for similar customers).
4. On day 2 after month-end the customer gets a close package: P&L, balance sheet, cash flow, MRR/ARR that ties to the books, burn and runway, plus a plain-English note of what changed and why.
5. At year-end: a tax-ready package handed to their CPA, or to a partner CPA firm on revenue share.

**Later (the OS):** you hold the ledger, so you add the things that move money: bill pay, corporate cards, treasury (sweep idle cash into T-bills), revenue-based and invoice financing underwritten from books you keep, then payroll, then the agent wallet for their purchasing agents (concept #2).

### 2.2 Why it can reach trillion-dollar scale

- **Market:** roughly 400M small businesses worldwide and about 33M in the US. Accounting and bookkeeping services alone are a market of several hundred billion dollars a year. The bigger prize is the money that flows through those businesses, measured in tens of trillions of dollars a year, of which a financial OS captures basis points through payments, interchange, float and credit.
- **Precedent:** Intuit (books plus tax for small businesses and consumers) is worth roughly $150–200B with mostly software revenue. Stripe and Adyen show what owning money movement is worth. No one owns both the books *and* the money for small businesses. The books are the hard part, and AI just made them cheap.
- **Moats that compound:**
  1. *Data:* every correction is labeled training data on real ledgers. After 10,000 businesses your categorization, accrual and anomaly models beat anyone starting from zero.
  2. *Switching costs:* the ledger is the system of record. Nobody migrates their books mid-year.
  3. *Network:* when customer A pays customer B and both use you, both sides are reconciled automatically, invoices and payments match, and you can settle between them for free. That is a payments network that grows out of accounting.
  4. *Underwriting:* you see real-time, reconciled financials, which is better credit data than any bank has for a small business.
- **Shape of the curve:** SaaS revenue funds the company, financial services revenue makes it large, and the network makes it a monopoly.

### 2.3 Why one person can run the critical path for a long time

- The work is digital, repetitive and verifiable. Debits must equal credits, and bank balances must tie out. **Accounting has a built-in correctness check**, which is rare and is what makes AI agents safe to run at scale here.
- Bookkeeping needs no license in the US. Tax filing needs a PTIN (anyone can get one), and attestation needs a CPA, which you never offer yourself and route to partners.
- Customer support is mostly "why is this categorized as X?", and the agent can answer that from its own audit trail.
- Your job becomes **reviewing exceptions and improving the agents**. Track one number: exceptions per customer-month. Halve it every quarter and one person can serve 1,000, then 5,000, then 20,000+ customers.
- The first things to hand off, in order: exception review (to a partner firm paid per exception), tax handoff (to a CPA partner), and later regulated money movement (to a bank sponsor or banking-as-a-service provider). None of these needs to be a hire.

### 2.4 Go-to-market that works for one person

Sell to people like you first: technical founders with a Stripe account and messy books. You know where they gather and how they talk.

1. **Free tool as the funnel: Stripe Books Health Check.** Upload a Stripe payouts export and a bank CSV (later: connect them), and in 30 seconds you get "$X of deposits don't match Stripe; here are the 7 payouts, the fees you're not booking, and your real revenue vs. what your P&L says". This is the first code to build (§4). Every report ends with: "Want this fixed and kept fixed every month? $299."
2. **Build in public.** Post the actual numbers: customers, exceptions per customer, agent accuracy, MRR. Solo founders building a hard thing with AI is a story people follow. Post on X, LinkedIn, Indie Hackers and Hacker News (Show HN for the health check).
3. **Programmatic SEO from real data:** "How to record Stripe fees in QuickBooks", "Stripe payout doesn't match bank deposit", "deferred revenue for annual SaaS plans", one high-quality page per question, generated from your own reconciliation logic and checked by you.
4. **Rescue campaigns:** whenever a bookkeeping provider shuts down, raises prices or fails (Bench shut down abruptly in Dec 2024 and stranded thousands of customers), be the obvious migration path with a "we'll catch up your books free" offer.
5. **Integrations as distribution:** a Stripe App Marketplace listing and the QuickBooks/Xero app stores. Customers search these directly.
6. **Founder-led sales, no meetings:** a 3-minute Loom of *their* health-check results, then a checkout link. Do not run sales calls unless the account is above $1,000 a month.

### 2.5 Technical architecture

**Build yourself (the moat):**
- Reconciliation engine: matching Stripe balance transactions to payouts to bank deposits, plus invoice-to-payment matching. Deterministic code first, AI only where needed.
- Categorization agent with per-customer rule memory, global priors, confidence scoring and an exception queue.
- Journal entry generator and validator (balanced entries, period locks, idempotent posting, full audit trail).
- Close orchestrator: a state machine per customer per month (ingest → reconcile → categorize → accrue → review → post → report).
- Eval harness: a frozen, labeled set of real (anonymized) transactions. No prompt or model change ships unless accuracy holds or improves.

**Buy or use, don't build:**
- Bank and card data: Plaid (later add Teller or MX for redundancy).
- Payments data: the Stripe API (read-only restricted keys, then Stripe Connect OAuth).
- Ledger in year 1: the customer's QuickBooks Online or Xero, through their APIs. Write into what they already use. Build your own ledger only when you add money movement (stage 3).
- LLM: the Claude API. Use a fast, cheaper model for bulk categorization with structured output, and the strongest model for exceptions, accruals and the month-end narrative. Cache per-customer context.
- Jobs and workflows: Trigger.dev or Inngest. Database: Postgres (Neon or Supabase). App: Next.js and TypeScript on Vercel. Email: Resend. Billing: Stripe. Auth: Clerk or Supabase Auth. Errors: Sentry. Product analytics: PostHog.
- Security from day 1: encrypt tokens at rest (KMS), use read-only scopes wherever they exist, keep an audit log of every agent action, and start SOC 2 automation (Vanta or Drata) once you have about 50 customers.

**Data model (core tables):** `org`, `connection` (stripe/plaid/qbo), `source_txn` (raw, immutable), `match` (reconciliation links), `categorization` (account, confidence, rationale, model version), `rule` (per-org learned rules), `journal_entry` / `journal_line`, `close_period` (state machine), `exception` (queue item plus resolution, which becomes training data).

**AI workflow (how you develop):** Claude Code or Cursor writes the code. You write the specs and the eval set. Every agent behavior has a test fixture made from real data. Ship daily.

### 2.6 MVP to ship in 30–60 days

Scope it brutally:
- US only, USD only, Stripe and one or two bank accounts, QuickBooks Online only (add Xero in month 3).
- Cash-basis books plus Stripe revenue recognition. Deferred revenue for annual plans is the one accrual-basis feature, because SaaS founders care about it.
- Manual onboarding: you do the first catch-up month by hand with agent assistance. That *is* the product research.

| Week | Ship |
|---|---|
| 1 | Stripe Books Health Check (CSV upload), landing page, waitlist and checkout |
| 2 | Stripe and Plaid connections, raw transaction ingestion, reconciliation engine on live data |
| 3 | Categorization agent, exception queue UI (just for you), QBO journal posting in a sandbox |
| 4 | First 5 paying customers with catch-up books done mostly by you, close package v1 (PDF and email) |
| 5–6 | Rule memory, eval harness, monthly close automation, 20 paying customers |
| 7–8 | Stripe App listing, SEO pages, deferred revenue, a referral credit (one free month for both sides) |

### 2.7 Revenue model and milestones

Pricing: **$299 a month** (up to $50k monthly spend), **$599 a month** (up to $250k), and **custom** above that. Catch-up books are $500 per year of history. Annual prepay gets two months free.

| Milestone | What it takes | Main lever |
|---|---|---|
| **$1M ARR** | ~250 customers at about $330 average | Health check funnel, build in public, Stripe App listing. Target: 12 months. |
| **$10M ARR** | ~2,000 customers at about $420 average, plus tax-package revenue share | SEO at scale, QBO/Xero marketplaces, accountant partners who resell you, exceptions under 2 per customer-month. One person still runs the core, with partner firms handling exception review. Target: 24–36 months. |
| **$100M ARR** | ~12,000 software customers (about $60M) plus financial services (about $40M): bill pay, cards (interchange), treasury yield share, revenue-based financing | Your own ledger, a bank sponsor or BaaS partner, underwriting from the books you keep. This is where the company stops being solo in practice, so raise money on your terms here with founder voting control. |
| **$1B+ ARR → $1T path** | Millions of SMBs, cross-customer settlement network, agent wallets (concept #2), international | Network effects between customers, take rate on money flows, and an agent that acts as the business's CFO. |

Unit economics to target: gross margin above 80% (LLM and data costs under $25 per customer-month), CAC payback under 3 months, net revenue retention above 110% as financial products attach.

### 2.8 Key risks and solo mitigations

| Risk | Mitigation |
|---|---|
| **Wrong books harm customers** (tax errors, bad decisions) | Deterministic tie-outs (bank, Stripe and ledger balances must match before close). Confidence thresholds, every entry reversible, period locks, a clear scope of service ("bookkeeping, not attest or tax advice"), errors-and-omissions insurance from day 1. |
| **Security breach** (you hold financial data) | Read-only scopes, encryption with KMS, no raw credentials stored (OAuth and token exchange only), least-privilege infrastructure, SOC 2 by about 100 customers. A breach is the existential risk, so treat it like one. |
| **Incumbents** (Intuit puts AI into QBO; Pilot, Digits and others) | Win on outcomes and price for the Stripe-native niche first. Incumbents sell software you still have to operate; you sell finished books. Your learned-rule data on this niche is the moat. |
| **You are the single point of failure** | Runbooks, agents that can run the close without you for 2 weeks, a partner firm on standby for exception review, and everything in code and documented. |
| **Exception volume outgrows you** | Measure exceptions per customer-month weekly. Stop taking new customers if it rises two weeks in a row, and fix the agent before selling more. |
| **Regulation when you move money** | Don't hold funds yourself. Use a sponsor bank or BaaS partner and a lending partner. Get a fintech lawyer on retainer before stage 3. |
| **Bookkeeping is not a $1T business** | True. It is the wedge. The $1T path is the ledger → money movement → network sequence. Revisit the sequence every quarter and attach financial products as soon as you have about 1,000 customers. |

### 2.9 Tools and AI workflows

- **Build:** Claude Code (primary agent in the repo), Cursor for hands-on editing, GitHub Actions for CI with the eval suite as a required check.
- **Product:** Next.js, TypeScript, Postgres, Drizzle ORM, Trigger.dev, Plaid, Stripe, QuickBooks Online API, Claude API.
- **Ops:** Stripe Billing, Resend, Intercom-style support answered by an agent drafting from the audit trail, and Linear or a single TASKS.md.
- **Content:** Claude drafts the SEO pages from your engine's real logic, and you edit every one before it goes live. Record Looms for sales.
- **Daily loop:** (1) clear the exception queue, (2) turn the most common exception into a rule or agent fix with a regression test, (3) ship one customer-visible improvement, (4) one distribution action, (5) post the numbers.

---

## 3. Next actions

### Day 1–7

| Day | Do this | Done when |
|---|---|---|
| 1 | Run the health-check engine in this repo (`healthcheck/`) on your own or a friend's Stripe and bank exports. Pick the name and buy the domain. | You find at least one real discrepancy in real data. |
| 2 | Wrap the engine in a web page: upload two CSVs, get the report in the browser, with no data stored. | It works on a stranger's files. |
| 3 | Landing page (copy in §3.3), Stripe checkout for $299 a month, and a "free catch-up for the first 10" offer. | A live URL that takes money. |
| 4 | DM 50 founders you know or follow who run Stripe businesses, offering a free health check on their data. | 10 health checks run. |
| 5 | Show HN and an X/LinkedIn thread showing anonymized discrepancies found ("we found $41k of unbooked Stripe fees across 10 startups"). | 200+ visitors, 30+ health checks. |
| 6 | Do the books for your first 1–3 customers by hand with AI help, writing down every judgment call. Those notes become the agent spec. | First payment received. |
| 7 | Write the categorization agent spec and eval set from day 6's notes. Plan weeks 2–4 against §2.6. | 100+ labeled transactions in an eval file. |

### 3.2 The first code: Stripe Books Health Check

It is in this repo under `healthcheck/` (no dependencies, Node 22+). It takes a Stripe payouts export, a Stripe balance-transactions export and a bank CSV, then:

1. Matches every Stripe payout to a bank deposit (same amount, arrival date within a window).
2. Flags payouts with no deposit, Stripe-looking deposits with no payout, and payouts whose balance transactions don't add up to the payout amount.
3. Summarizes gross charges, refunds, disputes and Stripe fees, so the founder sees what their P&L should show.

This engine becomes the core reconciliation module of the product. It is also the free tool that brings in customers. See `healthcheck/README.md`.

### 3.3 Messaging and landing page copy

**Headline:** Your books, closed 48 hours after month-end. By AI, checked to the cent.

**Subhead:** Built for Stripe-native businesses. We reconcile every payout, fee and refund, book your revenue correctly and post it all into your QuickBooks. $299 a month. No bookkeeper, no spreadsheets, no surprises at tax time.

**Primary CTA:** Run a free Books Health Check (60 seconds, nothing stored)
**Secondary CTA:** Start for $299 a month

**Three proof points:**
1. **Ties out or it doesn't ship.** Stripe, bank and ledger balances must match before we close your month. You see the proof.
2. **Learns your business once.** Answer a question once and it's never asked again.
3. **Your ledger, your data.** Everything is posted to your own QuickBooks. Leave any time and keep everything.

**Objection block:**
- *"Can I trust AI with my books?"* Every entry has a reason, a confidence score and an audit trail. Anything uncertain is reviewed by a human before it posts.
- *"What about taxes?"* At year-end you get a tax-ready package for your CPA, or we introduce you to a partner CPA.
- *"What if you disappear?"* Your books live in your QuickBooks, not with us. (After the Bench shutdown, say this plainly.)

**Founder note (bottom of page):** "I'm building this alone, in public, with AI agents doing the work a bookkeeping firm would. Here are this month's numbers: [customers] [exceptions per customer] [accuracy]."

### 3.4 Early distribution plan

- **Week 1:** 50 personal DMs, Show HN, one build-in-public thread with real anonymized findings.
- **Weeks 2–4:** publish 3 SEO pages a week on Stripe accounting questions, each with an embedded health check. Post weekly numbers.
- **Month 2:** Stripe App Marketplace listing, QuickBooks App Store listing, and an offer to 20 fractional CFOs and accountants to resell at a 20% recurring share.
- **Month 3+:** a public "State of Stripe Books" report built from aggregate anonymized data (how much the average startup misbooks). It works as PR, SEO and a credibility moat in one.

---

## 4. Push

- Your first 30 days are judged on one thing: **paying customers whose books tie out**. Not features, not architecture.
- Do the first customers' books mostly by hand. If you won't do the work manually, you don't understand it well enough to automate it.
- Track every week: paying customers, MRR, exceptions per customer-month, hours you spent per customer, and health checks run.
- If you have fewer than 10 paying customers by day 45, the wedge is wrong, not the vision. Change the niche (try Shopify sellers or agencies) before you change the company.
