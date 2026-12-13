// Every model turn, tool call, approval and hand-off is logged. Clients get a
// full trail of what their agents did, and we get the data to improve them.

import { appendFileSync } from "node:fs";

export type AuditEvent = {
  at: string;
  runId: string;
  depth: number;
  agent: string;
  type: string;
  data: unknown;
};

export class AuditLog {
  readonly events: AuditEvent[] = [];
  #file?: string;
  #onEvent?: (e: AuditEvent) => void;

  constructor(opts: { file?: string; onEvent?: (e: AuditEvent) => void } = {}) {
    this.#file = opts.file;
    this.#onEvent = opts.onEvent;
  }

  write(e: Omit<AuditEvent, "at">): void {
    const event = { at: new Date().toISOString(), ...e };
    this.events.push(event);
    if (this.#file) appendFileSync(this.#file, JSON.stringify(event) + "\n");
    this.#onEvent?.(event);
  }
}
