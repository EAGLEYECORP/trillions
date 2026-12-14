// Shows the whole swarm working with no API key: the model's responses are
// scripted, everything else (routing, tools, approvals, audit log) is real.
//
//   node examples/offline-demo.ts

import blueprint from "../clients/northwind-hvac/blueprint.ts";
import { db } from "../clients/northwind-hvac/data.ts";
import { AuditLog, runAgent, ScriptedModel, type Approver } from "../src/index.ts";
import { printEvent } from "../src/print.ts";

const model = new ScriptedModel({
  frontdesk: [
    { tools: [{ name: "find_customer", input: { email: "sam@example.com" } }] },
    {
      text: "Sam wants a heat pump price. Asking the estimator.",
      tools: [
        {
          name: "delegate",
          input: {
            agent: "estimator",
            task: "Quote for sam@example.com (Sam Lee, 88 NE Going St): replace a 2004 central AC with a heat pump. Include removal of the old AC.",
          },
        },
      ],
    },
    {
      tools: [
        {
          name: "send_email",
          input: {
            to: "sam@example.com",
            subject: "Your heat pump quote",
            body: "Hi Sam, your quote Q-1001 is $9,250 (3-ton heat pump installed + old AC removal). Energy Trust rebates may lower it; we file the paperwork. Reply to book a free on-site check.",
          },
        },
      ],
    },
    { text: "Sam Lee asked for a heat pump price. Quote Q-1001 for $9,250 was approved by a manager and emailed to Sam." },
  ],
  estimator: [
    {
      tools: [
        { name: "get_price", input: { item: "heat pump" } },
        { name: "get_price", input: { item: "old AC removal" } },
      ],
    },
    {
      tools: [
        {
          name: "create_quote",
          input: {
            customer_email: "sam@example.com",
            lines: [
              { item: "Heat pump, 3-ton, installed", price: 8900 },
              { item: "Old AC removal", price: 350 },
            ],
          },
        },
      ],
    },
    { text: "Quote Q-1001: heat pump 3-ton installed $8,900 + old AC removal $350 = $9,250." },
  ],
});

// Stand-in for a manager clicking "approve" in Slack or a dashboard.
const manager: Approver = async (req) => {
  console.log(`      ⏸  approval requested for ${req.tool}: ${req.reason}`);
  return { approved: true, by: "manager (simulated)" };
};

const audit = new AuditLog({ onEvent: printEvent });
const result = await runAgent(
  blueprint,
  "New email from sam@example.com: 'How much to replace our old AC with a heat pump?'",
  { model, approver: manager, audit },
);

console.log(`\nFinal report: ${result.text}`);
console.log(`Status: ${result.status}, tool calls: ${result.toolCalls.map((t) => t.tool).join(", ")}`);
console.log(`Quotes in the system: ${JSON.stringify(db.quotes)}`);
console.log(`Emails sent: ${db.outbox.length}`);
console.log(`Audit events recorded: ${audit.events.length}`);
