# Trillions: AI agents for companies

**A client company does X. We build the AI agent, or the team of agents, that does X with them.**

- [`agents/`](agents/): client agent teams, built on [Mastra](https://mastra.ai) (TypeScript). Each client gets a folder with its tools, agents, approval rules and evals. Includes an example client (an HVAC company with a four-agent team) and a demo that runs without an API key.
- [`docs/PLAYBOOK.md`](docs/PLAYBOOK.md): the offer, pricing, the client intake questions, delivery steps and who to sell to first.
- [`archive/`](archive/): earlier work (bookkeeping, Aether, our first hand-written agent engine), kept for reference.

```bash
cd agents && npm install && npm run demo && npm test
```
