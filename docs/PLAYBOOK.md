# Playbook: we build AI agents for companies

**The client is a company. They do X. We build the agent, or the team of agents, that does X with them.**

## The offer

> We find the work your team repeats every day, build AI agents that do it inside your existing tools, and keep a person in charge of anything risky. You pay for results.

| Package | What they get | Price (starting point) |
|---|---|---|
| **Pilot** (2–3 weeks) | One agent doing one job, live on real work, with approvals on | $5,000 setup |
| **Team** | 2–5 agents working together on one workflow (intake → specialists → reply) | $10,000–$25,000 setup |
| **Run** (monthly) | Hosting, monitoring, eval runs, fixes and improvements | $1,000–$5,000/month, **or** a fee per result (per ticket resolved, lead qualified, quote sent, invoice processed) |

Charge per result wherever the result can be counted. Then the faster our agents get, the more we earn.

## Intake: "They do X" (one 45-minute call)
1. **What does the company do,** and who are its customers?
2. **Which job eats the most hours?** Who does it today, how many times a week, and how long does each take?
3. **Walk me through the last 5 times it happened.** Get real examples: emails, tickets, documents. These become the eval cases.
4. **Which systems does it touch?** (email, CRM, calendar, accounting, spreadsheets, internal tools) And how do we get access: API, export, or a shared inbox?
5. **What must never go wrong?** (wrong price, wrong customer, a missed emergency) These become policies and approval rules.
6. **Who approves risky actions today,** and where do they want to be asked (Slack, email, a dashboard)?
7. **What does success look like in numbers?** (hours saved, response time, tickets closed) That number is what we report and bill on.

## Delivery steps
1. **Day 1–2:** Set up the client folder in `agents/src/clients/`: company brief, agents, tools, policies, approvals.
2. **Day 2–4:** Turn the intake examples into 10–20 evals, including cases that should be refused or escalated.
3. **Day 3–7:** Connect tools to the client's systems with the narrowest access possible: read-only first, writes behind approval.
4. **Week 2:** Pilot on live work with every outgoing action approved by a person. Fix every miss and add it as an eval.
5. **Week 3:** Loosen approvals where the agent has been right for two weeks. Start billing per result.
6. **Every month:** Report the numbers, run the evals, and propose the next job to automate.

## Who to sell to first
Any business with a repeated, rules-based job and a person drowning in it. Good first targets:
- **Home services** (HVAC, plumbing, roofing): inbound leads, booking, quotes.
- **Clinics and dental offices:** scheduling, reminders, insurance paperwork.
- **Accounting and law firms:** document intake, chasing clients for missing items.
- **E-commerce brands:** support tickets, returns, order problems.
- **Recruiting agencies:** screening, scheduling interviews.

## How this grows
1. **Studio:** custom agents for many clients, all on one stack (Mastra + our client template). Cash now.
2. **Product:** when 3 clients in one industry need the same agent team, package it and sell it to the whole industry.
3. **Platform:** open the client template, connectors and approval dashboard to other builders.
