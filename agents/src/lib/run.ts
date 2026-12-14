// Runs one task through a team's lead agent and handles every pause on the way:
// tools that always need sign-off (Mastra `requireApproval`) and tools that
// pause themselves (`suspend()`, e.g. a quote over the limit). Pauses from
// subagents surface here at the lead agent; Mastra routes the decision back.

import type { Agent } from "@mastra/core/agent";
import type { AuditLog } from "./audit.ts";

export type ApprovalRequest = {
  /** The tool that is waiting, e.g. "send_email" or "create_quote". */
  tool: string;
  /** The subagent the lead delegated to, if the pause came from one. */
  via?: string;
  args: unknown;
  /** Why the tool paused, when it said so. */
  reason?: string;
};

export type Decision = { approved: boolean; by?: string; reason?: string };
export type Approver = (req: ApprovalRequest) => Promise<Decision>;

export type RunResult = {
  status: "done" | "error" | "too_many_pauses";
  text: string;
  error?: string;
  approvals: (ApprovalRequest & Decision)[];
};

type Paused = {
  toolCallId: string;
  toolName: string;
  args?: unknown;
  delegatedToolName?: string;
  // For a subagent pause this wraps the subagent's own paused call; for a
  // lead-agent tool that called suspend(), it is the tool's payload.
  suspendPayload?: Inner & { reason?: string };
};
type Inner = { args?: unknown; suspendPayload?: { reason?: string } };

export async function runTask(
  agent: Agent,
  task: string,
  opts: { approver: Approver; audit?: AuditLog; maxPauses?: number },
): Promise<RunResult> {
  const { approver, audit, maxPauses = 10 } = opts;
  const approvals: RunResult["approvals"] = [];
  audit?.record({ type: "task", agent: agent.id, text: task });

  try {
    let out = await agent.generate(task);
    let pauses = 0;

    while (out.finishReason === "suspended") {
      if (++pauses > maxPauses) {
        return { status: "too_many_pauses", text: out.text, approvals };
      }
      const p = out.suspendPayload as Paused;
      // A pause inside a subagent arrives wrapped in the lead's delegation call.
      const delegated = p.delegatedToolName ? p.suspendPayload : undefined;
      const req: ApprovalRequest = {
        tool: p.delegatedToolName ?? p.toolName,
        via: p.delegatedToolName ? p.toolName.replace(/^agent-/, "") : undefined,
        args: delegated?.args ?? p.args,
        reason: delegated ? delegated.suspendPayload?.reason : p.suspendPayload?.reason,
      };
      // suspend() pauses carry the tool's own payload; plain approvals don't.
      const selfSuspended = Boolean(delegated ? delegated.suspendPayload : p.suspendPayload);

      audit?.record({ type: "approval_requested", ...req });
      const decision = await approver(req);
      approvals.push({ ...req, ...decision });
      audit?.record({ type: "approval_decision", tool: req.tool, ...decision });

      const ids = { runId: out.runId!, toolCallId: p.toolCallId };
      if (selfSuspended) {
        out = await agent.resumeGenerate({ approved: decision.approved, by: decision.by }, ids);
      } else if (decision.approved) {
        out = await agent.approveToolCallGenerate(ids);
      } else {
        out = await agent.declineToolCallGenerate({ ...ids, reason: decision.reason });
      }
    }

    if (out.finishReason === "error" || out.error) {
      const error = String(out.error ?? "unknown error");
      audit?.record({ type: "error", agent: agent.id, error });
      return { status: "error", text: out.text, error, approvals };
    }
    audit?.record({ type: "final", agent: agent.id, text: out.text });
    return { status: "done", text: out.text, approvals };
  } catch (err) {
    const error = err instanceof Error ? err.message : String(err);
    audit?.record({ type: "error", agent: agent.id, error });
    return { status: "error", text: "", error, approvals };
  }
}

// Ready-made approvers.

export const autoApprove: Approver = async () => ({ approved: true, by: "auto" });
export const denyAll: Approver = async () => ({ approved: false, by: "auto", reason: "Declined by policy" });

/** Ask a person at the terminal. Stand-in for a Slack button or dashboard. */
export const askInTerminal: Approver = async (req) => {
  const { createInterface } = await import("node:readline/promises");
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  console.log(`\n  ⏸  ${req.tool}${req.via ? ` (via ${req.via})` : ""} needs approval${req.reason ? `: ${req.reason}` : ""}`);
  console.log(`     ${JSON.stringify(req.args)}`);
  const answer = (await rl.question("     Approve? [y/N] ")).trim().toLowerCase();
  rl.close();
  return answer === "y" || answer === "yes"
    ? { approved: true, by: "terminal" }
    : { approved: false, by: "terminal", reason: "A person declined this at the terminal." };
};
