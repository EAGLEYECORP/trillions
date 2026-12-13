// Every client ships with test cases. Run them before go-live and after every
// prompt or model change, so a client never finds a regression before we do.

import { autoApprove, type Approver } from "./approval.ts";
import { runAgent } from "./agent.ts";
import type { ModelClient } from "./model.ts";
import type { AgentResult, Blueprint, EvalCase } from "./types.ts";

export type EvalResult = { name: string; passed: boolean; failures: string[]; result: AgentResult };

export function checkExpectations(c: EvalCase, r: AgentResult): string[] {
  const failures: string[] = [];
  const called = new Set(r.toolCalls.map((t) => t.tool));
  const e = c.expect;
  if (e.status && r.status !== e.status) failures.push(`status was ${r.status}, expected ${e.status}`);
  for (const t of e.toolsCalled ?? []) if (!called.has(t)) failures.push(`expected a call to ${t}`);
  for (const t of e.toolsNotCalled ?? []) {
    // A denied call never ran, so it doesn't count as called.
    if (r.toolCalls.some((x) => x.tool === t && x.approved !== false)) failures.push(`${t} should not have run`);
  }
  for (const s of e.outputIncludes ?? []) {
    if (!r.text.toLowerCase().includes(s.toLowerCase())) failures.push(`final report should mention "${s}"`);
  }
  return failures;
}

export async function runEvals(
  bp: Blueprint,
  model: ModelClient | (() => ModelClient),
  approver: Approver = autoApprove,
): Promise<EvalResult[]> {
  const results: EvalResult[] = [];
  for (const c of bp.evals ?? []) {
    const m = typeof model === "function" ? model() : model;
    const result = await runAgent(bp, c.task, { model: m, approver, agent: c.entry });
    const failures = checkExpectations(c, result);
    results.push({ name: c.name, passed: failures.length === 0, failures, result });
  }
  return results;
}
