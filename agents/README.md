# Agents

Client agent teams, built on [Mastra](https://mastra.ai), the open-source TypeScript agent framework. Claude Opus 5.5 is the default model.

A client company does X. Each client gets a folder in `src/clients/` with the team that does X:

| File | What it holds |
|---|---|
| `team.ts` | The company brief (who they are, tone, rules no agent may break) and the agents. A lead agent delegates to specialist subagents. |
| `tools.ts` | One Mastra tool per system the agents touch: CRM, calendar, price list, email, help docs. |
| `evals.ts` | Real tasks with the expected behaviour. Run them before go-live and after every change. |
| `offline.ts` | Scripted model replies for each eval, so tests run with no API key. |
| `data.ts` | Demo data. For a live client, tools call the client's real systems instead. |

## Try it

```bash
npm install
npm run demo              # full team run, no API key needed
npm test                  # 7 tests, no API key needed
npm run eval -- --offline # the client's evals, scripted
```

With `ANTHROPIC_API_KEY` set:

```bash
npm start -- "New email from sam@example.com: 'How much for a heat pump?'"
npm run eval              # evals against the live model
npm run dev               # Mastra Studio at http://localhost:4111: chat with each agent, see traces
```

## Example client: Northwind HVAC

A heating and air-conditioning company in Portland. Four agents:

- **frontdesk** (lead) reads each customer message, looks up the customer, delegates, and emails the customer.
- **scheduler** books visits. Emergencies get the first open slot.
- **estimator** quotes from the official price list only.
- **support** answers from the knowledge base only.

Two approval rules, enforced in code, not left to the prompt:

- `send_email` always waits for a person (Mastra `requireApproval`).
- `create_quote` pauses itself with `suspend()` when the total is over $2,000. The pause happens inside the estimator subagent; Mastra brings it up to the lead agent, and the manager's decision goes back down.

`src/lib/run.ts` runs a task and handles both kinds of pause through one `Approver` function: the terminal, a Slack button, or a dashboard. `src/lib/audit.ts` records every tool call by every agent, plus every approval, as the client's audit trail. The evals check that trail.

## Adding a client

1. Copy `src/clients/northwind-hvac/` and fill in the brief from the intake call (see `docs/PLAYBOOK.md`).
2. Write a tool for each system the agents need. Mark anything that reaches a customer or moves money with `requireApproval`, or `suspend()` above a limit.
3. Write evals from real tasks the client gave you, then make them pass.
4. Register the team in `src/mastra/index.ts`.

For production, replace `InMemoryStore` with a persistent Mastra store (Postgres, LibSQL) so paused runs survive restarts.
