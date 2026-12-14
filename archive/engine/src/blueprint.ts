// Checks a client blueprint before anything runs, so a typo in a tool or agent
// name fails at load time instead of in front of the client.

import type { AgentSpec, Blueprint, ToolSpec } from "./types.ts";

export const DELEGATE_TOOL = "delegate";

export function defineBlueprint(bp: Blueprint): Blueprint {
  const errors: string[] = [];
  const toolNames = new Set<string>();
  for (const t of bp.tools) {
    if (!/^[a-zA-Z0-9_-]{1,64}$/.test(t.name)) errors.push(`tool name "${t.name}" is invalid`);
    if (t.name === DELEGATE_TOOL) errors.push(`"${DELEGATE_TOOL}" is reserved for hand-offs between agents`);
    if (toolNames.has(t.name)) errors.push(`tool "${t.name}" is defined twice`);
    toolNames.add(t.name);
  }
  const agentNames = new Set<string>();
  for (const a of bp.agents) {
    if (!/^[a-z0-9_-]+$/.test(a.name)) errors.push(`agent name "${a.name}" must be lowercase letters, digits, - or _`);
    if (agentNames.has(a.name)) errors.push(`agent "${a.name}" is defined twice`);
    agentNames.add(a.name);
  }
  for (const a of bp.agents) {
    for (const t of a.tools) if (!toolNames.has(t)) errors.push(`agent "${a.name}" uses unknown tool "${t}"`);
    for (const d of a.delegates ?? []) {
      if (!agentNames.has(d)) errors.push(`agent "${a.name}" delegates to unknown agent "${d}"`);
      if (d === a.name) errors.push(`agent "${a.name}" cannot delegate to itself`);
    }
  }
  if (!agentNames.has(bp.entry)) errors.push(`entry agent "${bp.entry}" does not exist`);
  for (const e of bp.evals ?? []) {
    if (e.entry && !agentNames.has(e.entry)) errors.push(`eval "${e.name}" starts at unknown agent "${e.entry}"`);
    for (const t of [...(e.expect.toolsCalled ?? []), ...(e.expect.toolsNotCalled ?? [])]) {
      if (!toolNames.has(t) && t !== DELEGATE_TOOL) errors.push(`eval "${e.name}" refers to unknown tool "${t}"`);
    }
  }
  if (errors.length) throw new Error(`Invalid blueprint for ${bp.client.name}:\n- ${errors.join("\n- ")}`);
  return bp;
}

export function getAgent(bp: Blueprint, name: string): AgentSpec {
  const a = bp.agents.find((x) => x.name === name);
  if (!a) throw new Error(`Unknown agent "${name}"`);
  return a;
}

export function getTool(bp: Blueprint, name: string): ToolSpec | undefined {
  return bp.tools.find((t) => t.name === name);
}

/** The system prompt. Stable per agent (no timestamps or ids), so it caches. */
export function systemPrompt(bp: Blueprint, agent: AgentSpec): string {
  const c = bp.client;
  const lines = [
    `Agent: ${agent.name}`,
    "",
    `You work for ${c.name}. ${c.does}`,
    c.audience ? `Their customers: ${c.audience}` : "",
    c.tone ? `Tone with customers: ${c.tone}` : "",
    "",
    `Your role: ${agent.role}`,
    "",
    agent.instructions.trim(),
  ];
  if (c.policies?.length) {
    lines.push("", "Company policies you must follow:", ...c.policies.map((p) => `- ${p}`));
  }
  const delegates = (agent.delegates ?? []).map((d) => getAgent(bp, d));
  if (delegates.length) {
    lines.push(
      "",
      `You lead a team. Use the ${DELEGATE_TOOL} tool to hand a self-contained task to a teammate, then use their report:`,
      ...delegates.map((d) => `- ${d.name}: ${d.role}`),
      "Do the work yourself when it is quick and within your own tools.",
    );
  }
  lines.push(
    "",
    "How to work:",
    "- Use your tools to look things up and take actions. Never invent prices, dates, account details or policies.",
    "- Some actions need a person's approval. If an action is denied, do not retry it; say what was denied and suggest a next step.",
    "- If you cannot complete the task with your tools, say exactly what is missing.",
    "- End with a short report of what you did and the result, written for the person or agent who gave you the task.",
  );
  return lines.filter((l, i, arr) => !(l === "" && arr[i - 1] === "")).join("\n");
}
