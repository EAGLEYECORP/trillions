// The model behind the agents. ClaudeModel calls the Claude API; ScriptedModel
// replays canned responses so demos and tests run with no API key and no cost.

import Anthropic from "@anthropic-ai/sdk";

export type CreateParams = Anthropic.Beta.Messages.MessageCreateParamsNonStreaming;
export type Message = Anthropic.Beta.Messages.BetaMessage;

export interface ModelClient {
  create(params: CreateParams): Promise<Message>;
}

export const DEFAULT_MODEL = "claude-opus-5-5";

export class ClaudeModel implements ModelClient {
  #client: Anthropic;

  constructor(client?: Anthropic) {
    // Credentials come from the environment: ANTHROPIC_API_KEY or an `ant auth login` profile.
    this.#client = client ?? new Anthropic();
  }

  create(params: CreateParams): Promise<Message> {
    return this.#client.beta.messages.create({
      ...params,
      // If the model declines a request, the API retries it on a fallback model
      // in the same call instead of stopping the client's workflow.
      betas: [...(params.betas ?? []), "server-side-fallback-2026-07-01"],
      fallbacks: params.fallbacks ?? "default",
    });
  }
}

// ---------- scripted model for demos and tests ----------

type ScriptStep =
  | { text: string }
  | { tools: { name: string; input: Record<string, unknown> }[]; text?: string }
  | { stop: "refusal" | "max_tokens" | "pause_turn"; text?: string };

/** The agent name is the first line of every system prompt the engine builds. */
export function agentOf(params: CreateParams): string {
  const system = typeof params.system === "string" ? params.system : (params.system?.[0]?.text ?? "");
  return /^Agent: (\S+)/.exec(system)?.[1] ?? "?";
}

let idCounter = 0;

export function fakeMessage(step: ScriptStep, model = DEFAULT_MODEL): Message {
  const content: unknown[] = [];
  if ("text" in step && step.text) content.push({ type: "text", text: step.text, citations: null });
  let stop: string = "end_turn";
  if ("tools" in step) {
    for (const t of step.tools) {
      content.push({ type: "tool_use", id: `toolu_${++idCounter}`, name: t.name, input: t.input });
    }
    stop = "tool_use";
  }
  if ("stop" in step) stop = step.stop;
  return {
    id: `msg_${++idCounter}`,
    type: "message",
    role: "assistant",
    model,
    content,
    stop_reason: stop,
    stop_sequence: null,
    stop_details: null,
    container: null,
    context_management: null,
    usage: { input_tokens: 100, output_tokens: 20 },
  } as unknown as Message;
}

/** Replays a script per agent: { receptionist: [step, step], scheduler: [step] }. */
export class ScriptedModel implements ModelClient {
  readonly calls: CreateParams[] = [];
  #scripts: Map<string, ScriptStep[]>;

  constructor(scripts: Record<string, ScriptStep[]>) {
    this.#scripts = new Map(Object.entries(scripts).map(([k, v]) => [k, [...v]]));
  }

  async create(params: CreateParams): Promise<Message> {
    this.calls.push(structuredClone(params));
    const agent = agentOf(params);
    const step = this.#scripts.get(agent)?.shift();
    if (!step) throw new Error(`ScriptedModel: no scripted response left for agent "${agent}"`);
    return fakeMessage(step, params.model);
  }
}
