import assert from "node:assert/strict";
import { createServer } from "node:http";
import { after, before, test } from "node:test";

// A fake Anthropic API so the test needs no key and makes no paid calls.
let lastBody;
const fake = createServer((req, res) => {
  let data = "";
  req.on("data", (c) => (data += c));
  req.on("end", () => {
    lastBody = { headers: req.headers, json: JSON.parse(data) };
    res.writeHead(200, { "content-type": "application/json" });
    res.end(JSON.stringify({
      id: "msg_1", type: "message", role: "assistant", model: "claude-opus-5-5", stop_reason: "tool_use",
      content: [{ type: "tool_use", id: "tu_1", name: "find_customer", input: { email: "sam@example.com" } }],
      usage: { input_tokens: 10, output_tokens: 5 },
    }));
  });
});

let handler;
before(async () => {
  await new Promise((r) => fake.listen(0, r));
  process.env.ANTHROPIC_BASE_URL = `http://127.0.0.1:${fake.address().port}`;
  process.env.ANTHROPIC_API_KEY = "test-key";
  process.env.CLIENTS = JSON.stringify({ "code-northwind": { name: "Northwind HVAC", daily: 2 } });
  process.env.ALLOWED_ORIGINS = "https://eagleyecorp.github.io";
  ({ default: handler } = await import("../netlify/functions/agent.mjs"));
});
after(() => fake.close());

const step = { system: "Agent: frontdesk\nYou work for Northwind HVAC.", tools: [{ name: "find_customer", description: "x", input_schema: { type: "object" } }], messages: [{ role: "user", content: "Task: hi" }] };
const call = (path, { code, body, method = body ? "POST" : "GET", origin = "https://eagleyecorp.github.io" } = {}) =>
  handler(new Request(`https://server.test${path}`, {
    method,
    headers: { origin, ...(code ? { authorization: `Bearer ${code}` } : {}), ...(body ? { "content-type": "application/json" } : {}) },
    body: body ? (typeof body === "string" ? body : JSON.stringify(body)) : undefined,
  }));

test("unknown access codes are refused", async () => {
  assert.equal((await call("/api/check")).status, 401);
  assert.equal((await call("/api/check", { code: "wrong" })).status, 401);
});

test("check returns the client name and allowance", async () => {
  const res = await call("/api/check", { code: "code-northwind" });
  assert.equal(res.status, 200);
  assert.equal(res.headers.get("access-control-allow-origin"), "https://eagleyecorp.github.io");
  assert.deepEqual(await res.json(), { ok: true, client: "Northwind HVAC", usedToday: 0, daily: 2 });
});

test("a step is sent to Claude with the server's model and settings", async () => {
  const res = await call("/api/agent", { code: "code-northwind", body: { ...step, model: "something-else", max_tokens: 999999 } });
  assert.equal(res.status, 200);
  const out = await res.json();
  assert.equal(out.content[0].name, "find_customer");
  const sent = lastBody.json;
  assert.equal(sent.model, "claude-opus-5-5");
  assert.equal(sent.max_tokens, 16000);
  assert.equal(sent.fallbacks, "default");
  assert.equal(sent.output_config.effort, "medium");
  // The SDK sends the server's key (header name depends on the SDK version).
  assert.ok(lastBody.headers["x-api-key"] === "test-key" || lastBody.headers.authorization === "Bearer test-key");
  assert.match(lastBody.headers["anthropic-beta"], /server-side-fallback-2026-07-01/);
});

test("bad requests are rejected before reaching Claude", async () => {
  assert.equal((await call("/api/agent", { code: "code-northwind", body: "not json" })).status, 400);
  assert.equal((await call("/api/agent", { code: "code-northwind", body: { ...step, system: "" } })).status, 400);
  assert.equal((await call("/api/agent", { code: "code-northwind", body: { ...step, tools: [{ name: "Bad Name!", input_schema: {} }] } })).status, 400);
});

test("the daily limit stops further steps", async () => {
  // daily is 2; one step was used above
  assert.equal((await call("/api/agent", { code: "code-northwind", body: step })).status, 200);
  const res = await call("/api/agent", { code: "code-northwind", body: step });
  assert.equal(res.status, 429);
  assert.match((await res.json()).error, /limit/);
});

test("other websites get no CORS permission", async () => {
  const res = await call("/api/check", { code: "code-northwind", origin: "https://evil.example" });
  assert.equal(res.headers.get("access-control-allow-origin"), null);
});
