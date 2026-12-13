// Human-in-the-loop. Risky actions (sending email, issuing refunds, big quotes)
// pause for a person to approve or deny. Each client decides which actions
// count as risky in its blueprint.

import { createInterface } from "node:readline/promises";

export type ApprovalRequest = {
  runId: string;
  agent: string;
  tool: string;
  input: Record<string, unknown>;
  reason: string;
};

export type ApprovalDecision = { approved: boolean; by: string; note?: string };

export type Approver = (req: ApprovalRequest) => Promise<ApprovalDecision>;

export const autoApprove: Approver = async () => ({ approved: true, by: "auto" });

export const denyAll: Approver = async () => ({
  approved: false,
  by: "policy",
  note: "No human approver is available for this run",
});

/** Asks in the terminal. For production, swap in Slack, email or a dashboard queue. */
export const askInTerminal: Approver = async (req) => {
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  try {
    console.log(`\n⏸  Approval needed: ${req.agent} wants to call ${req.tool}`);
    console.log(`   Why: ${req.reason}`);
    console.log(`   Input: ${JSON.stringify(req.input, null, 2).replace(/\n/g, "\n   ")}`);
    const answer = (await rl.question("   Approve? [y/N, or type a note to deny] ")).trim();
    if (/^y(es)?$/i.test(answer)) return { approved: true, by: "operator" };
    return { approved: false, by: "operator", note: answer || "Denied" };
  } finally {
    rl.close();
  }
};
