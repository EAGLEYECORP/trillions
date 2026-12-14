// A stand-in for Claude that replays scripted turns, so demos and tests run with
// no API key. Everything else (Mastra's agent loop, subagent delegation, tool
// execution, approvals, suspend/resume) is the real thing.
//
// Each agent gets its own script. Which step to play is worked out from the
// prompt (the number of assistant turns already in it), so the model gives the
// same answer when Mastra re-sends a prompt after a resume.

import type { Agent } from "@mastra/core/agent";

/** Anything an Agent accepts as its `model`. */
export type Model = ConstructorParameters<typeof Agent>[0]["model"];

export type ScriptStep = {
  text?: string;
  tools?: { name: string; input: Record<string, unknown> }[];
};

type Part = Record<string, unknown>;

let callCounter = 0;

function stepIndex(prompt: { role: string }[]): number {
  return prompt.filter((m) => m.role === "assistant").length;
}

function partsFor(step: ScriptStep): Part[] {
  const parts: Part[] = [{ type: "stream-start", warnings: [] }];
  if (step.text) {
    const id = `t${++callCounter}`;
    parts.push({ type: "text-start", id }, { type: "text-delta", id, delta: step.text }, { type: "text-end", id });
  }
  for (const call of step.tools ?? []) {
    parts.push({
      type: "tool-call",
      toolCallId: `call_${++callCounter}`,
      toolName: call.name,
      input: JSON.stringify(call.input),
    });
  }
  parts.push({
    type: "finish",
    finishReason: step.tools?.length ? "tool-calls" : "stop",
    usage: { inputTokens: 0, outputTokens: 0, totalTokens: 0 },
  });
  return parts;
}

export function scriptedModel(name: string, script: ScriptStep[]): Model {
  const pick = (prompt: { role: string }[]): ScriptStep => {
    const i = stepIndex(prompt);
    return script[i] ?? { text: `[${name}: script has no step ${i + 1}]` };
  };

  return {
    specificationVersion: "v2",
    provider: "scripted",
    modelId: name,
    supportedUrls: {},
    async doGenerate(options: { prompt: { role: string }[] }) {
      const step = pick(options.prompt);
      const content: Part[] = [];
      if (step.text) content.push({ type: "text", text: step.text });
      for (const call of step.tools ?? []) {
        content.push({
          type: "tool-call",
          toolCallId: `call_${++callCounter}`,
          toolName: call.name,
          input: JSON.stringify(call.input),
        });
      }
      return {
        content,
        finishReason: step.tools?.length ? "tool-calls" : "stop",
        usage: { inputTokens: 0, outputTokens: 0, totalTokens: 0 },
        warnings: [],
      };
    },
    async doStream(options: { prompt: { role: string }[] }) {
      const parts = partsFor(pick(options.prompt));
      return {
        stream: new ReadableStream({
          start(controller) {
            for (const p of parts) controller.enqueue(p);
            controller.close();
          },
        }),
      };
    },
  } as unknown as Model;
}
