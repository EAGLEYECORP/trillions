# Trillions agent server

Holds the Anthropic API key so client companies never need one. The Agent Desk
(`docs/app/`) signs in with an **access code**; this server checks the code,
enforces a daily request cap per client, and forwards the agent turn to Claude
with server-fixed settings (model, effort, caching). Clients cannot change the
model or exceed their limit.

Live at `https://trillions-agents.netlify.app` (Netlify Functions + Blobs).

## Endpoints
- `GET /api/check` — `Authorization: Bearer <code>` → `{ok, client, usedToday, daily}` or 401.
- `POST /api/agent` — `{system, tools, messages}` → `{content, stop_reason, usage}`.
  429 when the daily cap is hit, 413/400 for oversized or malformed requests.

## Configuration (Netlify → Project configuration → Environment variables)
| Name | Value |
|---|---|
| `ANTHROPIC_API_KEY` | your key (mark as secret) |
| `CLIENTS` | JSON: `{"atlas-7Q2x9":{"name":"Atlas Clim","daily":300}}` — one entry per client company; the key is the code you give them |
| `ALLOWED_ORIGINS` | optional, comma-separated; default `https://eagleyecorp.github.io` |

Redeploy after changing variables. To revoke a client, remove its entry.

## Develop
```
npm install
npm test          # 6 tests against a fake Anthropic server
```
Deploy: `netlify deploy --prod` from this folder (site `trillions-agents`).
