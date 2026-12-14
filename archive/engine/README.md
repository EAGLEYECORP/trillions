# Agent Engine

> Archived: replaced by [`agents/`](../../agents/), which runs the same client teams on Mastra.

The shared engine behind every agent we build for a client. A client is described by one **blueprint** file: who the company is, its agents, their tools, which actions need a human's approval, and the tests. The engine does the rest.

```
clients/<client>/blueprint.ts   ← the only file that changes per client
src/                            ← shared by every client
```

## What the engine handles
- **The agent loop:** runs on Claude through the Messages API with tool use. The default model is `claude-opus-5-5` at `medium` effort, and both can be changed per agent.
- **Teams of agents ("swarms"):** an agent with `delegates` becomes a lead and gets a `delegate` tool that hands self-contained tasks to teammates, up to `maxDepth` levels of hand-off.
- **Safe tools:** strict schemas, plus the engine's own input check before any tool touches a client system. Unknown tools, bad input and tool crashes become error results that the agent can recover from.
- **Human approval:** a tool's `approval` can be `"always"` or a rule. For example, "quotes over $2,000" pauses for a person. A denied action never runs.
- **Audit log:** every model turn, tool call, approval and hand-off, in memory or as a JSONL file per run.
- **Evals:** test cases ship with each client. Run them before go-live and after every change.
- **Guardrails:** turn limits, depth limits, truncated tool calls never run, refusals handled, and refusal fallbacks to another model are on by default. The stable system prompt is cached.

## Try it
```bash
npm install
npm run demo        # the full team on a scripted model: no API key, no cost
npm test            # 8 tests

# On real Claude (`ant auth login`, or set ANTHROPIC_API_KEY):
node src/cli.ts run clients/northwind-hvac "New email from dana@example.com: 'Furnace died, it's 28 degrees out!'"
node src/cli.ts run clients/northwind-hvac "..." --approve auto --log run.jsonl
node src/cli.ts eval clients/northwind-hvac
node src/cli.ts prompt clients/northwind-hvac frontdesk   # print an agent's system prompt
```

`--approve` is `ask` (prompt in the terminal, the default), `auto` or `deny`.

## Example client: Northwind HVAC
A heating and AC company. The **frontdesk** agent reads every customer email, looks up the customer, and leads three specialists:

| Agent | Tools | Needs approval |
|---|---|---|
| frontdesk (lead) | find_customer, send_email, delegate | every email, during the pilot |
| scheduler | list_open_slots, book_visit | — |
| estimator | get_price, create_quote | quotes over $2,000 |
| support | search_kb | — |

The tools use demo data (`data.ts`). For a real client, each tool's `run` calls their actual systems: CRM, calendar, price list, email.

## Adding a client
1. Copy `clients/northwind-hvac` to `clients/<new-client>`.
2. Fill in `client`: what they do, their customers, their tone and policies.
3. Define one agent per job, with the fewest tools that job needs.
4. Write tools against the client's systems, and put `approval` on anything that sends, pays, deletes or commits.
5. Write 10 or more eval cases from real past requests, including some the agent should refuse or escalate.
6. `node src/cli.ts eval clients/<new-client>` until everything passes, then pilot with `--approve ask`.

## Not built yet
- Connectors to common systems (Gmail, Google Calendar, HubSpot, QuickBooks, Slack approvals), reusable across clients.
- A hosted runner: a webhook or inbox trigger, a queue, and an approval dashboard.
- Per-client cost and usage reports, for billing per result.
