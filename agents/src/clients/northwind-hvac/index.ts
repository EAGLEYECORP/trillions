import { Mastra } from "@mastra/core";
import { InMemoryStore } from "@mastra/core/storage";
import type { AuditLog } from "../../lib/audit.ts";
import { scriptedModel, type ScriptStep } from "../../lib/scripted-model.ts";
import { createTeam, type AgentId } from "./team.ts";

export { createTeam, brief, LIVE_MODEL } from "./team.ts";
export { evals } from "./evals.ts";
export { db, resetDb } from "./data.ts";

/**
 * A ready-to-run Northwind HVAC team inside a Mastra instance. Pass `offline`
 * scripts to run with no API key. Storage holds paused runs while a person
 * decides; swap InMemoryStore for Postgres/LibSQL in production so approvals
 * survive restarts.
 */
export function northwind(opts: { offline?: Partial<Record<string, ScriptStep[]>>; audit?: AuditLog } = {}) {
  const { offline, audit } = opts;
  const team = createTeam({
    audit,
    model: offline ? (id: AgentId) => scriptedModel(id, offline[id] ?? []) : undefined,
  });
  const mastra = new Mastra({ agents: team, storage: new InMemoryStore(), logger: false });
  return { mastra, lead: mastra.getAgent("frontdesk") };
}
