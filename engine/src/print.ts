// Prints audit events as a readable, indented live trace.

import type { AuditEvent } from "./audit.ts";

export function printEvent(e: AuditEvent): void {
  const pad = "  ".repeat(e.depth);
  const d = e.data as Record<string, unknown>;
  switch (e.type) {
    case "start":
      console.log(`${pad}▶ ${e.agent}: ${String(d.task).slice(0, 140)}`);
      break;
    case "tool_call":
      if (d.tool !== "delegate") console.log(`${pad}  → ${d.tool} ${JSON.stringify(d.input).slice(0, 140)}`);
      break;
    case "approval":
      console.log(`${pad}  ${d.approved ? "✅ approved" : "⛔ denied"} by ${d.by}${d.note ? `: ${d.note}` : ""}`);
      break;
    case "tool_result":
      if (!d.ok && d.approved !== false) console.log(`${pad}  ✗ ${d.tool}: ${String(d.output).slice(0, 140)}`);
      break;
    case "finish":
      console.log(`${pad}■ ${e.agent} ${d.status}`);
      break;
  }
}
