# Trillions: AI agents for companies

**A client company does X. We build the AI agent, or the team of agents, that does X with them.**

- [`engine/`](engine/): the shared engine. One blueprint file per client describes its agents, tools, approval rules and tests. Includes an example client (an HVAC company with a four-agent team) and a demo that runs without an API key.
- [`docs/PLAYBOOK.md`](docs/PLAYBOOK.md): the offer, pricing, the client intake questions, delivery steps and who to sell to first.
- [`archive/`](archive/): earlier ideas (bookkeeping, Aether), kept for reference.

```bash
cd engine && npm install && npm run demo && npm test
```
