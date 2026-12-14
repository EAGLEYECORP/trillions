// Agent Desk server. It holds the Anthropic API key, so clients never need one.
//
//   GET  /api/check   -> who am I, how much of today's allowance is used
//   POST /api/agent   -> one agent step: { system, tools, messages } -> Claude's reply
//
// Clients sign in with an access code (Authorization: Bearer <code>).
// Environment variables (set in Netlify, never in the repo):
//   ANTHROPIC_API_KEY  your key
//   CLIENTS            JSON: {"<access code>": {"name": "Northwind HVAC", "daily": 300}}
//   ALLOWED_ORIGINS    comma-separated sites allowed to call this (default: the GitHub Pages site)
//
// The model, effort and limits are fixed here, not chosen by the browser, so an
// access code can only be used for Agent Desk steps.

import Anthropic from "@anthropic-ai/sdk";
import { getStore } from "@netlify/blobs";

export const config = { path: ["/api/agent", "/api/check"] };

const MODEL = "claude-opus-5-5";
const DEFAULT_DAILY = 300; // agent steps per client per day (~20-40 customer messages)
const LIMITS = { bodyBytes: 400_000, systemChars: 20_000, tools: 12, messages: 80 };

const origins = () =>
  (process.env.ALLOWED_ORIGINS || "https://eagleyecorp.github.io").split(",").map((s) => s.trim()).filter(Boolean);

function cors(req) {
  const origin = req.headers.get("origin");
  const h = { "access-control-allow-headers": "authorization, content-type", "access-control-allow-methods": "GET, POST, OPTIONS", vary: "origin" };
  if (origin && origins().includes(origin)) h["access-control-allow-origin"] = origin;
  return h;
}

const json = (req, status, body) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", ...cors(req) } });

function clients() {
  try {
    return JSON.parse(process.env.CLIENTS || "{}");
  } catch {
    return {};
  }
}

function findClient(req) {
  const code = (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "").trim();
  if (!code || code.length > 200) return null;
  const all = clients();
  const match = Object.keys(all).find((k) => k.length === code.length && k === code);
  return match ? { code: match, name: all[match].name ?? "Client", daily: Number(all[match].daily ?? DEFAULT_DAILY) } : null;
}

// Usage counter per client per day. Netlify Blobs in production; memory when
// running outside Netlify (tests).
const memory = new Map();
function usageStore() {
  try {
    return getStore("usage");
  } catch {
    return {
      get: async (k) => memory.get(k) ?? null,
      set: async (k, v) => void memory.set(k, v),
    };
  }
}
const today = () => new Date().toISOString().slice(0, 10);
const usageKey = (code) => `${today()}/${code.replace(/[^\w-]/g, "_")}`;
async function usedToday(store, code) {
  return Number((await store.get(usageKey(code))) ?? 0);
}

function validate(body) {
  if (!body || typeof body !== "object") return "Body must be JSON.";
  const { system, tools, messages } = body;
  if (typeof system !== "string" || !system.length || system.length > LIMITS.systemChars) return "Bad system prompt.";
  if (!Array.isArray(tools) || tools.length > LIMITS.tools) return "Bad tools.";
  for (const t of tools) {
    if (typeof t?.name !== "string" || !/^[a-z_]{1,40}$/.test(t.name) || typeof t.input_schema !== "object") return "Bad tool.";
  }
  if (!Array.isArray(messages) || !messages.length || messages.length > LIMITS.messages) return "Bad messages.";
  if (messages.some((m) => m?.role !== "user" && m?.role !== "assistant")) return "Bad message role.";
  return null;
}

export default async function handler(req) {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: cors(req) });

  const client = findClient(req);
  if (!client) return json(req, 401, { error: "Unknown access code." });
  const store = usageStore();
  const path = new URL(req.url).pathname;

  if (path.endsWith("/check")) {
    return json(req, 200, { ok: true, client: client.name, usedToday: await usedToday(store, client.code), daily: client.daily });
  }
  if (req.method !== "POST") return json(req, 405, { error: "Use POST." });

  const used = await usedToday(store, client.code);
  if (used >= client.daily) {
    return json(req, 429, { error: `Today's limit of ${client.daily} agent steps is used up. It resets at midnight UTC.` });
  }

  const raw = await req.text();
  if (raw.length > LIMITS.bodyBytes) return json(req, 413, { error: "Request too large." });
  let body;
  try {
    body = JSON.parse(raw);
  } catch {
    return json(req, 400, { error: "Body must be JSON." });
  }
  const problem = validate(body);
  if (problem) return json(req, 400, { error: problem });

  await store.set(usageKey(client.code), String(used + 1));

  try {
    const anthropic = new Anthropic(); // reads ANTHROPIC_API_KEY
    const res = await anthropic.beta.messages.create({
      model: MODEL,
      max_tokens: 16000,
      system: body.system,
      tools: body.tools,
      messages: body.messages,
      output_config: { effort: "medium" },
      cache_control: { type: "ephemeral" },
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
    });
    return json(req, 200, { content: res.content, stop_reason: res.stop_reason, usage: res.usage });
  } catch (err) {
    if (err instanceof Anthropic.RateLimitError) return json(req, 503, { error: "The AI is busy. Try again in a minute." });
    if (err instanceof Anthropic.AuthenticationError) return json(req, 500, { error: "Server key problem. Tell the administrator." });
    if (err instanceof Anthropic.APIError) return json(req, 502, { error: `AI error ${err.status ?? ""}: ${err.message}`.trim() });
    return json(req, 500, { error: "Server error." });
  }
}
