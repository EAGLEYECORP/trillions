// The agent loop shared by every client. One call runs one agent on one task:
// the model picks tools, the engine checks inputs, asks a human when a call is
// risky, runs the tool, and feeds the result back, until the agent reports.
// Swarm leads get a `delegate` tool that runs a teammate the same way.

import { randomUUID } from "node:crypto";
import type Anthropic from "@anthropic-ai/sdk";
import { type Approver, denyAll } from "./approval.ts";
import { AuditLog } from "./audit.ts";
import { DELEGATE_TOOL, getAgent, getTool, systemPrompt } from "./blueprint.ts";
import { DEFAULT_MODEL, type ModelClient } from "./model.ts";
import type { AgentResult, AgentStatus, Blueprint, ToolCallRecord, ToolSpec } from "./types.ts";
import { strictify, validate } from "./validate.ts";

type MessageParam = Anthropic.Beta.Messages.BetaMessageParam;
type ToolDef = Anthropic.Beta.Messages.BetaTool;
type ToolUse = Anthropic.Beta.Messages.BetaToolUseBlock;
type ToolResult = Anthropic.Beta.Messages.BetaToolResultBlockParam;

export type RunOptions = {
  model: ModelClient;
  approver?: Approver; // default: deny every action that needs approval
  audit?: AuditLog;
  runId?: string;
  maxTurns?: number; // per agent; default 12
  maxDepth?: number; // how many levels of hand-off; default 2
};

type Ctx = Required<Omit<RunOptions, "runId">> & { runId: string; bp: Blueprint };

const MAX_OUTPUT_CHARS = 20_000; // keep tool results from flooding the context

export async function runAgent(
  bp: Blueprint,
  task: string,
  opts: RunOptions & { agent?: string },
): Promise<AgentResult> {
  const ctx: Ctx = {
    bp,
    model: opts.model,
    approver: opts.approver ?? denyAll,
    audit: opts.audit ?? new AuditLog(),
    runId: opts.runId ?? `run_${randomUUID()}`,
    maxTurns: opts.maxTurns ?? bp.defaults?.maxTurns ?? 12,
    maxDepth: opts.maxDepth ?? bp.defaults?.maxDepth ?? 2,
  };
  return run(ctx, opts.agent ?? bp.entry, task, 0);
}

async function run(ctx: Ctx, agentName: string, task: string, depth: number): Promise<AgentResult> {
  const { bp, audit, runId } = ctx;
  const agent = getAgent(bp, agentName);
  const log = (type: string, data: unknown) => audit.write({ runId, depth, agent: agent.name, type, data });

  const tools = agent.tools.map((n) => getTool(bp, n)!);
  const canDelegate = (agent.delegates?.length ?? 0) > 0 && depth < ctx.maxDepth;
  const toolDefs: ToolDef[] = tools.map((t) => ({
    name: t.name,
    description: t.description,
    input_schema: strictify(t.input) as ToolDef["input_schema"],
    strict: true,
  }));
  if (canDelegate) toolDefs.push(delegateToolDef(agent.delegates!));

  const system = systemPrompt(bp, agent);
  const messages: MessageParam[] = [{ role: "user", content: task }];
  const toolCalls: ToolCallRecord[] = [];
  const usage = { inputTokens: 0, outputTokens: 0 };
  const finish = (status: AgentStatus, text: string, turns: number): AgentResult => {
    log("finish", { status, text });
    return { status, agent: agent.name, text, turns, toolCalls, usage };
  };

  log("start", { task });

  for (let turn = 1; turn <= ctx.maxTurns; turn++) {
    let response;
    try {
      response = await ctx.model.create({
        model: agent.model ?? bp.defaults?.model ?? DEFAULT_MODEL,
        max_tokens: 16000,
        system,
        tools: toolDefs,
        messages,
        output_config: { effort: agent.effort ?? bp.defaults?.effort ?? "medium" },
        cache_control: { type: "ephemeral" }, // caches the stable prefix across turns
      });
    } catch (err) {
      log("model_error", { message: (err as Error).message });
      return finish("error", `Model call failed: ${(err as Error).message}`, turn);
    }

    usage.inputTokens += response.usage.input_tokens;
    usage.outputTokens += response.usage.output_tokens;
    const text = response.content
      .filter((b) => b.type === "text")
      .map((b) => (b as { text: string }).text)
      .join("\n")
      .trim();
    const toolUses = response.content.filter((b): b is ToolUse => b.type === "tool_use");
    log("model_turn", {
      turn,
      stop_reason: response.stop_reason,
      text,
      tools: toolUses.map((t) => t.name),
      usage: response.usage,
    });

    switch (response.stop_reason) {
      case "refusal":
        return finish("refused", text || "The model declined this request.", turn);
      case "pause_turn":
        messages.push({ role: "assistant", content: response.content });
        continue;
      case "max_tokens":
      case "model_context_window_exceeded":
        // A tool input cut off mid-way must never run.
        return finish("truncated", text || "The response was cut off before it finished.", turn);
    }

    if (toolUses.length === 0) return finish("done", text, turn);

    // Append the whole assistant turn unchanged (thinking blocks included).
    messages.push({ role: "assistant", content: response.content });
    const results: ToolResult[] = [];
    for (const use of toolUses) {
      results.push(await callTool(ctx, agent.name, depth, tools, canDelegate, use, toolCalls, log));
    }
    // All results for one turn go back in one message.
    messages.push({ role: "user", content: results });
  }
  return finish("max_turns", `Stopped after ${ctx.maxTurns} turns without finishing.`, ctx.maxTurns);
}

function delegateToolDef(delegates: string[]): ToolDef {
  return {
    name: DELEGATE_TOOL,
    description:
      "Hand a self-contained task to a teammate agent and get back their report. " +
      "Include every detail they need; they cannot see this conversation.",
    input_schema: {
      type: "object",
      properties: {
        agent: { type: "string", enum: delegates, description: "Which teammate" },
        task: { type: "string", description: "The full task, with all needed details" },
      },
      required: ["agent", "task"],
      additionalProperties: false,
    },
    strict: true,
  };
}

async function callTool(
  ctx: Ctx,
  agentName: string,
  depth: number,
  tools: ToolSpec[],
  canDelegate: boolean,
  use: ToolUse,
  toolCalls: ToolCallRecord[],
  log: (type: string, data: unknown) => void,
): Promise<ToolResult> {
  const input = (use.input ?? {}) as Record<string, unknown>;
  const record = (ok: boolean, output: string, approved?: boolean): ToolResult => {
    toolCalls.push({ agent: agentName, tool: use.name, input, ok, approved, output });
    log("tool_result", { tool: use.name, ok, approved, output: output.slice(0, 2000) });
    return { type: "tool_result", tool_use_id: use.id, content: output, ...(ok ? {} : { is_error: true }) };
  };
  log("tool_call", { tool: use.name, input });

  // Hand-off to a teammate.
  if (use.name === DELEGATE_TOOL && canDelegate) {
    const errs = validate(input, {
      type: "object",
      properties: { agent: { type: "string", enum: getAgent(ctx.bp, agentName).delegates }, task: { type: "string" } },
      required: ["agent", "task"],
    });
    if (errs.length) return record(false, `Invalid input: ${errs.join("; ")}`);
    const child = await run(ctx, input.agent as string, input.task as string, depth + 1);
    toolCalls.push(...child.toolCalls);
    return record(child.status === "done", `[${child.agent} · ${child.status}]\n${child.text}`);
  }

  const tool = tools.find((t) => t.name === use.name);
  if (!tool) return record(false, `Unknown tool "${use.name}". Use only the tools you were given.`);

  const errs = validate(input, tool.input);
  if (errs.length) return record(false, `Invalid input: ${errs.join("; ")}`);

  // Human approval for risky actions.
  const reason =
    tool.approval === "always"
      ? `${tool.name} always needs approval`
      : typeof tool.approval === "function"
        ? tool.approval(input)
        : false;
  let approved: boolean | undefined;
  if (reason) {
    const decision = await ctx.approver({ runId: ctx.runId, agent: agentName, tool: tool.name, input, reason });
    log("approval", { tool: tool.name, reason, ...decision });
    approved = decision.approved;
    if (!decision.approved) {
      return record(false, `Denied by ${decision.by}${decision.note ? `: ${decision.note}` : ""}. Do not retry this action.`, false);
    }
  }

  try {
    const out = await tool.run(input, { runId: ctx.runId, agent: agentName, log });
    const text = typeof out === "string" ? out : JSON.stringify(out ?? null);
    return record(true, text.length > MAX_OUTPUT_CHARS ? text.slice(0, MAX_OUTPUT_CHARS) + "\n[truncated]" : text, approved);
  } catch (err) {
    return record(false, `Tool failed: ${(err as Error).message}`, approved);
  }
}
