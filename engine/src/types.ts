// A client blueprint is everything that makes one company's agents theirs:
// who the company is, which agents it has, which tools they may use, which
// actions need a human's approval, and the tests that prove it all works.
// The engine (agent.ts) is shared across every client.

export type JSONSchema = {
  type?: "object" | "string" | "number" | "integer" | "boolean" | "array";
  description?: string;
  properties?: Record<string, JSONSchema>;
  required?: string[];
  items?: JSONSchema;
  enum?: (string | number)[];
  additionalProperties?: boolean;
};

export type Effort = "low" | "medium" | "high" | "xhigh" | "max";

/** Passed to every tool run, so tools can log and know who called them. */
export type ToolContext = {
  runId: string;
  agent: string;
  log: (type: string, data: unknown) => void;
};

export type ToolSpec = {
  name: string;
  description: string;
  input: JSONSchema & { type: "object" };
  /**
   * When a human must approve this call. A function gets the parsed input and
   * returns a reason string (approval needed) or false (no approval needed).
   */
  approval?: "never" | "always" | ((input: Record<string, unknown>) => string | false);
  run: (input: Record<string, unknown>, ctx: ToolContext) => unknown | Promise<unknown>;
};

export type AgentSpec = {
  name: string; // lowercase id, e.g. "scheduler"
  role: string; // one line, e.g. "Books service appointments"
  instructions: string; // how this agent does its job
  tools: string[]; // tool names from the blueprint
  delegates?: string[]; // agents this one may hand work to (makes it a swarm lead)
  model?: string;
  effort?: Effort;
};

export type EvalCase = {
  name: string;
  task: string;
  entry?: string; // agent to start with (default: blueprint.entry)
  expect: {
    status?: AgentStatus;
    toolsCalled?: string[];
    toolsNotCalled?: string[];
    outputIncludes?: string[];
  };
};

export type Blueprint = {
  client: {
    name: string;
    does: string; // "They do X": what the company does, in plain words
    audience?: string;
    tone?: string;
    policies?: string[]; // rules every agent must follow
  };
  entry: string; // the agent that receives incoming work
  agents: AgentSpec[];
  tools: ToolSpec[];
  defaults?: { model?: string; effort?: Effort; maxTurns?: number; maxDepth?: number };
  evals?: EvalCase[];
};

export type AgentStatus = "done" | "refused" | "max_turns" | "truncated" | "error";

export type ToolCallRecord = {
  agent: string;
  tool: string;
  input: unknown;
  ok: boolean;
  approved?: boolean;
  output: string;
};

export type AgentResult = {
  status: AgentStatus;
  agent: string;
  text: string;
  turns: number;
  toolCalls: ToolCallRecord[]; // includes calls made by delegated agents
  usage: { inputTokens: number; outputTokens: number };
};
