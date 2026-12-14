// A plain record of everything the team did: tasks, every tool call by every
// agent, approvals and the final answer. Clients get this as their audit trail;
// evals check it. Optionally appended to a JSONL file.

import { appendFileSync } from "node:fs";

export type AuditEvent = { type: string; [key: string]: unknown };

export class AuditLog {
  readonly events: (AuditEvent & { at: string })[] = [];
  private file?: string;
  private onEvent?: (e: AuditEvent) => void;

  constructor(opts: { file?: string; onEvent?: (e: AuditEvent) => void } = {}) {
    this.file = opts.file;
    this.onEvent = opts.onEvent;
  }

  record(event: AuditEvent): void {
    const e = { at: new Date().toISOString(), ...event };
    this.events.push(e);
    if (this.file) appendFileSync(this.file, JSON.stringify(e) + "\n");
    this.onEvent?.(e);
  }

  /** Names of the tools that actually ran, in order (subagent calls included). */
  toolsCalled(): string[] {
    return this.events.filter((e) => e.type === "tool").map((e) => e.tool as string);
  }

  /**
   * Mastra agent hooks that write every tool call into this log. Pass the
   * result as an Agent's `hooks`.
   */
  hooksFor(agentId: string) {
    return {
      afterToolCall: ({ toolName, input, output, error }: { toolName: string; input: unknown; output?: unknown; error?: unknown }) => {
        // A tool that paused itself has not run yet; it is logged when it resumes.
        if (isSuspension(output)) return;
        this.record({
          type: "tool",
          agent: agentId,
          tool: toolName,
          input,
          ...(error ? { error: String(error) } : { output }),
        });
      },
    };
  }
}

function isSuspension(output: unknown): boolean {
  return output === undefined;
}
