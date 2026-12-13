// Usage:
//   node src/cli.ts --payouts payouts.csv --bank bank.csv [--balance balance.csv] [--window 3] [--json]

import { readFileSync } from "node:fs";
import { parseArgs } from "node:util";
import { parseCsv } from "./csv.ts";
import { runHealthCheck } from "./reconcile.ts";
import { renderReport } from "./report.ts";

const { values } = parseArgs({
  options: {
    payouts: { type: "string" },
    bank: { type: "string" },
    balance: { type: "string" },
    window: { type: "string", default: "3" },
    json: { type: "boolean", default: false },
  },
});

if (!values.payouts || !values.bank) {
  console.error(
    "Usage: node src/cli.ts --payouts <payouts.csv> --bank <bank.csv> [--balance <balance.csv>] [--window <days>] [--json]",
  );
  process.exit(2);
}

const load = (path: string) => parseCsv(readFileSync(path, "utf8"));

const report = runHealthCheck({
  payouts: load(values.payouts),
  bank: load(values.bank),
  balance: values.balance ? load(values.balance) : undefined,
  windowDays: Number(values.window),
});

console.log(values.json ? JSON.stringify(report, null, 2) : renderReport(report));

const issues =
  report.missingDeposits.length + report.orphanDeposits.length + report.integrityIssues.length;
process.exit(issues > 0 ? 1 : 0);
