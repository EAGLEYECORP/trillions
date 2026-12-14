// Evals: real tasks with expected behaviour, run against the real team. Checks
// are on what the agents did (the audit trail), not on their wording.

import type { AuditLog } from "./audit.ts";
import type { RunResult } from "./run.ts";
import type { ScriptStep } from "./scripted-model.ts";

export type EvalCase = {
  name: string;
  task: string;
  expect: {
    status?: RunResult["status"];
    toolsCalled?: string[];
    toolsNotCalled?: string[];
    /** Tools that must have paused for a person's decision. */
    approvalsFor?: string[];
    outputIncludes?: string[];
  };
  /** Scripted model turns per agent, for running this case with no API key. */
  offline?: Record<string, ScriptStep[] | undefined>;
};

export type EvalOutcome = { name: string; passed: boolean; failures: string[]; result: RunResult };

export function checkExpectations(c: EvalCase, result: RunResult, audit: AuditLog): string[] {
  const failures: string[] = [];
  const called = audit.toolsCalled();
  const { status, toolsCalled = [], toolsNotCalled = [], approvalsFor = [], outputIncludes = [] } = c.expect;

  if (status && result.status !== status) {
    failures.push(`status was ${result.status}, expected ${status}${result.error ? ` (${result.error})` : ""}`);
  }
  for (const t of toolsCalled) if (!called.includes(t)) failures.push(`expected a call to ${t}`);
  for (const t of toolsNotCalled) if (called.includes(t)) failures.push(`${t} should not have been called`);
  for (const t of approvalsFor) {
    if (!result.approvals.some((a) => a.tool === t)) failures.push(`${t} should have asked for approval`);
  }
  for (const s of outputIncludes) {
    if (!result.text.toLowerCase().includes(s.toLowerCase())) failures.push(`final answer should mention "${s}"`);
  }
  return failures;
}
