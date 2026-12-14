// node src/cli.ts run "<customer message>"     live run, approvals asked in the terminal
// node src/cli.ts eval [--offline]             run the client's evals
//
// Live runs need ANTHROPIC_API_KEY. --offline uses scripted model turns.

import { AuditLog } from "./lib/audit.ts";
import { checkExpectations } from "./lib/evals.ts";
import { printEvent } from "./lib/print.ts";
import { askInTerminal, autoApprove, runTask } from "./lib/run.ts";
import { evals, northwind, resetDb } from "./clients/northwind-hvac/index.ts";

const [command, ...rest] = process.argv.slice(2);
const offline = rest.includes("--offline");
const args = rest.filter((a) => !a.startsWith("--"));

function needKey(): boolean {
  if (offline || process.env.ANTHROPIC_API_KEY) return false;
  console.error("Set ANTHROPIC_API_KEY to run live, or add --offline (eval) / try `npm run demo`.");
  process.exitCode = 1;
  return true;
}

if (command === "run") {
  const task = args.join(" ");
  if (!task) {
    console.error('Usage: node src/cli.ts run "<customer message>"');
    process.exitCode = 1;
  } else if (!needKey()) {
    const audit = new AuditLog({ file: "runs.jsonl", onEvent: printEvent });
    const { lead } = northwind({ audit });
    const result = await runTask(lead, task, { approver: askInTerminal, audit });
    console.log(`\n${result.text}\n\nStatus: ${result.status}${result.error ? ` (${result.error})` : ""}`);
  }
} else if (command === "eval") {
  if (!needKey()) {
    let failed = 0;
    for (const c of evals) {
      resetDb();
      const audit = new AuditLog();
      const { lead } = northwind({ audit, offline: offline ? c.offline : undefined });
      const result = await runTask(lead, c.task, { approver: autoApprove, audit });
      const failures = checkExpectations(c, result, audit);
      if (failures.length) failed++;
      console.log(`${failures.length ? "✘" : "✔"} ${c.name}`);
      for (const f of failures) console.log(`    ${f}`);
    }
    console.log(`\n${evals.length - failed}/${evals.length} passed${offline ? " (offline)" : ""}`);
    if (failed) process.exitCode = 1;
  }
} else {
  console.log('Usage:\n  node src/cli.ts run "<customer message>"\n  node src/cli.ts eval [--offline]');
}
