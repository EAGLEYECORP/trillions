import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import type Anthropic from "@anthropic-ai/sdk";
import blueprint from "../clients/northwind-hvac/blueprint.ts";
import { db, resetDb } from "../clients/northwind-hvac/data.ts";
import {
  AuditLog,
  autoApprove,
  checkExpectations,
  ClaudeModel,
  defineBlueprint,
  denyAll,
  runAgent,
  ScriptedModel,
  type Approver,
  type Blueprint,
} from "../src/index.ts";

beforeEach(() => resetDb());

const task = "New email from sam@example.com: 'How much for a heat pump?'";

test("blueprint validation catches broken references", () => {
  assert.throws(
    () =>
      defineBlueprint({
        client: { name: "X", does: "Y" },
        entry: "missing",
        agents: [{ name: "a", role: "r", instructions: "i", tools: ["nope"], delegates: ["a", "ghost"] }],
        tools: [{ name: "delegate", description: "d", input: { type: "object" }, run: () => 1 }],
      }),
    (err: Error) =>
      /unknown tool "nope"/.test(err.message) &&
      /cannot delegate to itself/.test(err.message) &&
      /unknown agent "ghost"/.test(err.message) &&
      /entry agent "missing"/.test(err.message) &&
      /reserved/.test(err.message),
  );
});

test("swarm: lead delegates, approval gates the big quote, results flow back", async () => {
  const model = new ScriptedModel({
    frontdesk: [
      { tools: [{ name: "delegate", input: { agent: "estimator", task: "Quote a heat pump for sam@example.com" } }] },
      { text: "Quote Q-1001 created." },
    ],
    estimator: [
      {
        tools: [
          { name: "get_price", input: { item: "heat pump" } },
          { name: "get_price", input: { item: "removal" } },
        ],
      },
      {
        tools: [
          {
            name: "create_quote",
            input: { customer_email: "sam@example.com", lines: [{ item: "Heat pump", price: 8900 }] },
          },
        ],
      },
      { text: "Q-1001 total $8,900" },
    ],
  });
  const asked: string[] = [];
  const approver: Approver = async (r) => {
    asked.push(`${r.tool}: ${r.reason}`);
    return { approved: true, by: "test" };
  };
  const audit = new AuditLog();
  const r = await runAgent(blueprint, task, { model, approver, audit });

  assert.equal(r.status, "done");
  assert.deepEqual(asked, ["create_quote: Quote total $8900 is over the $2,000 limit"]);
  assert.deepEqual(db.quotes, [{ id: "Q-1001", customer_email: "sam@example.com", total: 8900 }]);
  assert.deepEqual(r.toolCalls.map((t) => t.tool), ["get_price", "get_price", "create_quote", "delegate"]);

  // Request shape: default model, explicit effort, strict tools, stable system prompt.
  const first = model.calls[0];
  assert.equal(first.model, "claude-opus-5-5");
  assert.deepEqual(first.output_config, { effort: "medium" });
  assert.match(String(first.system), /^Agent: frontdesk\n/);
  const names = (first.tools ?? []).map((t) => (t as { name: string }).name);
  assert.deepEqual(names, ["find_customer", "send_email", "delegate"]);
  for (const t of first.tools ?? []) {
    assert.equal((t as { strict?: boolean }).strict, true);
    assert.equal((t as { input_schema: { additionalProperties?: boolean } }).input_schema.additionalProperties, false);
  }
  // The estimator is not a lead, so it gets no delegate tool.
  const est = model.calls.find((c) => String(c.system).startsWith("Agent: estimator"))!;
  assert.ok(!(est.tools ?? []).some((t) => (t as { name: string }).name === "delegate"));
  // Two parallel tool calls come back as one user message with two results.
  const secondEst = model.calls.filter((c) => String(c.system).startsWith("Agent: estimator"))[1];
  const last = secondEst.messages[secondEst.messages.length - 1];
  assert.equal(last.role, "user");
  assert.equal((last.content as unknown[]).length, 2);
  assert.ok(audit.events.some((e) => e.type === "approval"));
});

test("a denied action never runs, and the agent is told not to retry", async () => {
  const model = new ScriptedModel({
    frontdesk: [
      { tools: [{ name: "send_email", input: { to: "sam@example.com", subject: "Hi", body: "Hello" } }] },
      { text: "Email was denied." },
    ],
  });
  const r = await runAgent(blueprint, task, { model, approver: denyAll });
  assert.equal(r.status, "done");
  assert.equal(db.outbox.length, 0);
  assert.equal(r.toolCalls[0].approved, false);
  const results = model.calls[1].messages[2].content as Anthropic.Beta.Messages.BetaToolResultBlockParam[];
  assert.equal(results[0].is_error, true);
  assert.match(String(results[0].content), /Denied by policy.*Do not retry/);
});

test("bad input, unknown tools and tool crashes become error results, not crashes", async () => {
  const model = new ScriptedModel({
    scheduler: [
      {
        tools: [
          { name: "book_visit", input: { slot_id: "S1" } }, // missing fields
          { name: "drop_database", input: {} }, // not its tool
          { name: "book_visit", input: { slot_id: "S99", customer_email: "a@b.c", job: "x", urgent: false } }, // throws
        ],
      },
      { text: "Could not book." },
    ],
  });
  const r = await runAgent(blueprint, "Book something", { model, approver: autoApprove, agent: "scheduler" });
  assert.equal(r.status, "done");
  const outs = r.toolCalls.map((t) => [t.tool, t.ok, t.output.split(":")[0]]);
  assert.deepEqual(outs, [
    ["book_visit", false, "Invalid input"],
    ["drop_database", false, 'Unknown tool "drop_database". Use only the tools you were given.'],
    ["book_visit", false, "Tool failed"],
  ]);
  assert.ok(db.slots.every((s) => !s.bookedFor));
});

test("refusal and truncation stop the run; a cut-off tool call never runs", async () => {
  const refused = await runAgent(blueprint, task, {
    model: new ScriptedModel({ frontdesk: [{ stop: "refusal" }] }),
  });
  assert.equal(refused.status, "refused");

  const truncated = await runAgent(blueprint, task, {
    model: new ScriptedModel({ frontdesk: [{ stop: "max_tokens", text: "partial" }] }),
  });
  assert.equal(truncated.status, "truncated");
  assert.equal(truncated.toolCalls.length, 0);
});

test("max turns and max depth are enforced", async () => {
  const loop = Array.from({ length: 3 }, () => ({ tools: [{ name: "search_kb", input: { query: "filter" } }] }));
  const r = await runAgent(blueprint, "Loop", {
    model: new ScriptedModel({ support: loop }),
    agent: "support",
    maxTurns: 3,
  });
  assert.equal(r.status, "max_turns");
  assert.equal(r.toolCalls.length, 3);

  const model = new ScriptedModel({ frontdesk: [{ text: "ok" }] });
  await runAgent(blueprint, task, { model, maxDepth: 0 });
  assert.ok(!(model.calls[0].tools ?? []).some((t) => (t as { name: string }).name === "delegate"));
});

test("eval expectations", () => {
  const bp: Blueprint = blueprint;
  const c = bp.evals![2];
  const base = { status: "done" as const, agent: "frontdesk", turns: 2, usage: { inputTokens: 0, outputTokens: 0 } };
  assert.deepEqual(
    checkExpectations(c, { ...base, text: "", toolCalls: [{ agent: "support", tool: "search_kb", input: {}, ok: true, output: "" }] }),
    [],
  );
  const bad = checkExpectations(c, {
    ...base,
    text: "",
    toolCalls: [{ agent: "scheduler", tool: "book_visit", input: {}, ok: true, output: "" }],
  });
  assert.deepEqual(bad, ["expected a call to search_kb", "book_visit should not have run"]);
});

test("ClaudeModel sends refusal fallbacks on every request", async () => {
  let sent: Record<string, unknown> = {};
  const fake = { beta: { messages: { create: async (p: Record<string, unknown>) => ((sent = p), {}) } } };
  await new ClaudeModel(fake as unknown as Anthropic).create({ model: "claude-opus-5-5", max_tokens: 10, messages: [] });
  assert.equal(sent.fallbacks, "default");
  assert.deepEqual(sent.betas, ["server-side-fallback-2026-07-01"]);
});
