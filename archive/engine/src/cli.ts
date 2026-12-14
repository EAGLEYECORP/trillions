// Usage:
//   node src/cli.ts run <client-dir> "<task>" [--approve ask|auto|deny] [--agent <name>] [--log <file.jsonl>]
//   node src/cli.ts eval <client-dir>
//   node src/cli.ts prompt <client-dir> <agent>
//
// Needs Claude API credentials for run and eval: `ant auth login`, or set ANTHROPIC_API_KEY.

import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { parseArgs } from "node:util";
import Anthropic from "@anthropic-ai/sdk";
import { askInTerminal, autoApprove, denyAll } from "./approval.ts";
import { AuditLog } from "./audit.ts";
import { printEvent } from "./print.ts";
import { runAgent } from "./agent.ts";
import { getAgent, systemPrompt } from "./blueprint.ts";
import { runEvals } from "./evals.ts";
import { ClaudeModel } from "./model.ts";
import type { Blueprint } from "./types.ts";

const { positionals, values } = parseArgs({
  allowPositionals: true,
  options: {
    approve: { type: "string", default: "ask" },
    agent: { type: "string" },
    log: { type: "string" },
  },
});
const [command, clientDir, arg] = positionals;
const usage = `Usage:
  node src/cli.ts run <client-dir> "<task>" [--approve ask|auto|deny] [--agent <name>] [--log <file.jsonl>]
  node src/cli.ts eval <client-dir>
  node src/cli.ts prompt <client-dir> <agent>`;

if (!command || !clientDir) {
  console.error(usage);
  process.exit(2);
}

const bp = (await import(pathToFileURL(resolve(clientDir, "blueprint.ts")).href)).default as Blueprint;

try {
  if (command === "prompt") {
    console.log(systemPrompt(bp, getAgent(bp, arg ?? bp.entry)));
  } else if (command === "run") {
    if (!arg) throw new Error(usage);
    const approver = values.approve === "auto" ? autoApprove : values.approve === "deny" ? denyAll : askInTerminal;
    const audit = new AuditLog({ file: values.log, onEvent: printEvent });
    const r = await runAgent(bp, arg, { model: new ClaudeModel(), approver, audit, agent: values.agent });
    console.log(`\n${r.text}\n`);
    console.log(
      `[${r.status}] ${r.toolCalls.length} tool calls, ${r.usage.inputTokens} input / ${r.usage.outputTokens} output tokens (lead agent)`,
    );
    if (r.status === "error") {
      console.error("If this is a credentials problem: run `ant auth login`, or set ANTHROPIC_API_KEY.");
    }
    process.exit(r.status === "done" ? 0 : 1);
  } else if (command === "eval") {
    const results = await runEvals(bp, () => new ClaudeModel());
    for (const r of results) {
      console.log(`${r.passed ? "PASS" : "FAIL"}  ${r.name}`);
      for (const f of r.failures) console.log(`      - ${f}`);
    }
    const passed = results.filter((r) => r.passed).length;
    console.log(`\n${passed}/${results.length} passed`);
    process.exit(passed === results.length ? 0 : 1);
  } else {
    throw new Error(usage);
  }
} catch (err) {
  if (err instanceof Anthropic.AuthenticationError) {
    console.error("No valid Claude API credentials. Run `ant auth login`, or set ANTHROPIC_API_KEY.");
  } else {
    console.error((err as Error).message);
  }
  process.exit(1);
}
