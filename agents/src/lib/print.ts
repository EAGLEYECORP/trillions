import type { AuditEvent } from "./audit.ts";

const short = (v: unknown, n = 110) => {
  const s = typeof v === "string" ? v : JSON.stringify(v);
  return s.length > n ? s.slice(0, n - 1) + "…" : s;
};

/** One readable line per audit event, for the terminal. */
export function printEvent(e: AuditEvent): void {
  switch (e.type) {
    case "task":
      console.log(`\n▶ ${e.agent} got: ${short(e.text, 140)}`);
      break;
    case "tool": {
      const tool = String(e.tool);
      if (tool.startsWith("agent-")) {
        console.log(`  ${e.agent} ← ${tool.slice(6)} reported: ${short((e.output as { text?: string })?.text ?? e.output)}`);
      } else {
        const res = e.error ? `ERROR ${e.error}` : short(e.output, 90);
        console.log(`  ${e.agent} · ${tool}(${short(e.input, 70)}) → ${res}`);
      }
      break;
    }
    case "approval_requested":
      console.log(`  ⏸  ${e.tool}${e.via ? ` (via ${e.via})` : ""} waits for approval${e.reason ? `: ${e.reason}` : ""}`);
      break;
    case "approval_decision":
      console.log(`  ${e.approved ? "✔ approved" : "✘ declined"} by ${e.by ?? "unknown"}`);
      break;
    case "final":
      console.log(`■ ${e.agent} finished.`);
      break;
    case "error":
      console.log(`✘ ${e.agent} failed: ${e.error}`);
      break;
  }
}
