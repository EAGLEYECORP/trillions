import assert from "node:assert/strict";
import { beforeEach, test } from "node:test";
import { AuditLog } from "../src/lib/audit.ts";
import { checkExpectations } from "../src/lib/evals.ts";
import { autoApprove, denyAll, runTask } from "../src/lib/run.ts";
import { brief, db, evals, northwind, resetDb } from "../src/clients/northwind-hvac/index.ts";
import { heatPumpQuote, type Scripts } from "../src/clients/northwind-hvac/offline.ts";

const SAM = "New email from sam@example.com: 'How much to replace our old AC with a heat pump?'";

beforeEach(() => resetDb());

function team(offline: Scripts) {
  const audit = new AuditLog();
  return { audit, lead: northwind({ audit, offline }).lead };
}

for (const c of evals) {
  test(`eval (offline): ${c.name}`, async () => {
    const { audit, lead } = team(c.offline as Scripts);
    const result = await runTask(lead, c.task, { approver: autoApprove, audit });
    assert.deepEqual(checkExpectations(c, result, audit), []);
  });
}

test("a quote over $2,000 pauses inside the estimator and resumes after approval", async () => {
  const { audit, lead } = team(heatPumpQuote);
  const result = await runTask(lead, SAM, { approver: autoApprove, audit });

  assert.equal(result.status, "done");
  assert.deepEqual(
    result.approvals.map((a) => [a.tool, a.via]),
    [["create_quote", "estimator"], ["send_email", undefined]],
  );
  assert.match(result.approvals[0].reason ?? "", /over the \$2000 limit/);
  assert.deepEqual(db.quotes, [{ id: "Q-1001", customer_email: "sam@example.com", total: 9250 }]);
  assert.equal(db.outbox.length, 1);
  // Subagent tool calls are in the audit trail, in order.
  assert.deepEqual(audit.toolsCalled(), [
    "find_customer",
    "get_price",
    "get_price",
    "create_quote",
    "agent-estimator",
    "send_email",
  ]);
});

test("declined approvals mean no quote is created and no email is sent", async () => {
  const { audit, lead } = team(heatPumpQuote);
  const result = await runTask(lead, SAM, { approver: denyAll, audit });

  assert.equal(result.status, "done");
  assert.equal(db.quotes.length, 0);
  assert.equal(db.outbox.length, 0);
  assert.ok(result.approvals.every((a) => !a.approved));
});

test("a small quote is created without asking anyone", async () => {
  const { audit, lead } = team({
    frontdesk: [
      { tools: [{ name: "agent-estimator", input: { prompt: "Tune-up quote for dana@example.com" } }] },
      { text: "Quoted." },
    ],
    estimator: [
      {
        tools: [
          {
            name: "create_quote",
            input: { customer_email: "dana@example.com", lines: [{ item: "Furnace tune-up", price: 149 }] },
          },
        ],
      },
      { text: "Q-1001, $149." },
    ],
  });
  const result = await runTask(lead, "Tune-up price?", { approver: denyAll, audit });

  assert.equal(result.status, "done");
  assert.equal(result.approvals.length, 0);
  assert.equal(db.quotes[0]?.total, 149);
});

test("every agent's instructions carry the client's rules", () => {
  const text = brief("Role.");
  assert.match(text, /Northwind HVAC/);
  assert.match(text, /over \$2,000 needs a manager's approval/);
  assert.match(text, /Role\.$/);
});
