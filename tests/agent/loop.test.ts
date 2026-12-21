import { describe, expect, it } from "vitest";
import { runAgentLoop } from "../../src/agent/loop.js";
import type { ModelAdapter, ModelResponse } from "../../src/agent/types.js";
import { createShelfmateTools } from "../../src/patient/tools.js";

class ScriptedModel implements ModelAdapter {
  readonly id = "scripted";
  private index = 0;
  constructor(private readonly replies: ModelResponse[]) {}
  async chat(): Promise<ModelResponse> {
    const reply = this.replies[this.index];
    if (!reply) throw new Error("script exhausted");
    this.index += 1;
    return reply;
  }
}

const reply = (text: string, inputTokens = 10, outputTokens = 5): ModelResponse => ({
  text,
  toolCalls: [],
  usage: { inputTokens, outputTokens },
  model: "scripted",
});

describe("runAgentLoop", () => {
  it("executes a tool action, captures its error, then finishes", async () => {
    const model = new ScriptedModel([
      reply('{"action":"lookup_order","args":{"orderId":1042}}'),
      reply('{"action":"final","answer":"I could not look up order 1042."}'),
    ]);
    const result = await runAgentLoop({
      agentName: "Shelfmate",
      model,
      modelName: "scripted",
      provider: "test",
      persona: "support agent",
      task: "where is order 1042?",
      tools: createShelfmateTools({ mode: "buggy" }),
      maxSteps: 4,
    });

    expect(result.status).toBe("finished");
    expect(result.steps).toHaveLength(2);
    expect(result.steps[0]?.tool?.isError).toBe(true);
    expect(result.finalText).toContain("1042");
    expect(result.usage.inputTokens).toBe(20);
  });

  it("feeds invalid JSON back as an observation instead of crashing", async () => {
    const model = new ScriptedModel([
      reply("I think I should call the order tool"),
      reply('{"action":"final","answer":"recovered"}'),
    ]);
    const result = await runAgentLoop({
      agentName: "Shelfmate",
      model,
      modelName: "scripted",
      provider: "test",
      persona: "support agent",
      task: "x",
      tools: [],
      maxSteps: 3,
    });
    expect(result.steps[0]?.action.kind).toBe("invalid");
    expect(result.finalText).toBe("recovered");
  });

  it("stops at the step cap", async () => {
    const model = new ScriptedModel([
      reply('{"action":"search_books","args":{"query":"dune"}}'),
      reply('{"action":"search_books","args":{"query":"dune"}}'),
      reply('{"action":"search_books","args":{"query":"dune"}}'),
    ]);
    const result = await runAgentLoop({
      agentName: "Shelfmate",
      model,
      modelName: "scripted",
      provider: "test",
      persona: "support agent",
      task: "x",
      tools: createShelfmateTools({ mode: "buggy" }),
      maxSteps: 2,
    });
    expect(result.status).toBe("step_cap");
    expect(result.steps).toHaveLength(2);
  });
});
