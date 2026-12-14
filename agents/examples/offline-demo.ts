// The whole Northwind HVAC team working with no API key: the model's replies
// are scripted, everything else (Mastra's agent loop, subagent delegation,
// tools, approvals, audit log) is real.
//
//   npm run demo

import { AuditLog } from "../src/lib/audit.ts";
import { printEvent } from "../src/lib/print.ts";
import { runTask, type Approver } from "../src/lib/run.ts";
import { db, northwind } from "../src/clients/northwind-hvac/index.ts";
import { heatPumpQuote } from "../src/clients/northwind-hvac/offline.ts";

// Stand-in for a manager tapping "approve" in Slack or a dashboard.
const manager: Approver = async () => ({ approved: true, by: "manager (simulated)" });

const audit = new AuditLog({ onEvent: printEvent });
const { lead } = northwind({ audit, offline: heatPumpQuote });
const result = await runTask(
  lead,
  "New email from sam@example.com: 'How much to replace our old AC with a heat pump?'",
  { approver: manager, audit },
);

console.log(`\nFinal report: ${result.text}`);
console.log(`Status: ${result.status}, approvals: ${result.approvals.map((a) => a.tool).join(", ")}`);
console.log(`Quotes in the system: ${JSON.stringify(db.quotes)}`);
console.log(`Emails sent: ${db.outbox.length}`);
console.log(`Audit events recorded: ${audit.events.length}`);
