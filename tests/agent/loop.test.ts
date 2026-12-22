import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { runAgentLoop } from "../../src/agent/loop.js";
import type { ModelAdapter, ModelResponse } from "../../src/agent/types.js";
import { createShelfmateTools } from "../../src/patient/tools.js";
import { initTelemetry } from "../../src/telemetry/sentry.js";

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

  it("records the served model, response id and tool definitions on the chat span", async () => {
    const dir = mkdtempSync(join(tmpdir(), "spanhound-loop-"));
    const handle = initTelemetry({ spoolDir: dir, runId: "loop-attrs", agentName: "Shelfmate" });
    try {
      const model: ModelAdapter = {
        id: "scripted",
        async chat() {
          return {
            text: '{"action":"final","answer":"ok"}',
            toolCalls: [],
            usage: { inputTokens: 5, outputTokens: 2 },
            model: "served-model",
            id: "resp_1",
          };
        },
      };
      await runAgentLoop({
        agentName: "Shelfmate",
        model,
        modelName: "requested-model",
        provider: "test",
        persona: "x",
        task: "t",
        tools: createShelfmateTools({ mode: "buggy" }),
        maxSteps: 2,
      });
      await handle.flush();
    } finally {
      await handle.shutdown();
    }

    const spool = JSON.parse(readFileSync(join(dir, "loop-attrs.json"), "utf8")) as {
      items: Array<{ payload: { attributes?: Record<string, unknown> } }>;
    };
    const chatSpan = spool.items
      .map((item) => item.payload)
      .find((payload) => payload.attributes?.["sentry.op"] === "gen_ai.chat");
    expect(chatSpan?.attributes?.["gen_ai.response.model"]).toBe("served-model");
    expect(chatSpan?.attributes?.["gen_ai.response.id"]).toBe("resp_1");
    expect(String(chatSpan?.attributes?.["gen_ai.tool.definitions"])).toContain("lookup_order");
  }, 20_000);

  it("survives an undefined tool observation when an observation budget is set", async () => {
    const model = new ScriptedModel([
      reply('{"action":"noop","args":{}}'),
      reply('{"action":"final","answer":"done"}'),
    ]);
    const result = await runAgentLoop({
      agentName: "Shelfmate",
      model,
      modelName: "scripted",
      provider: "test",
      persona: "x",
      task: "t",
      tools: [
        {
          name: "noop",
          description: "does nothing",
          async execute() {
            return undefined;
          },
        },
      ],
      maxObservationChars: 100,
      maxSteps: 3,
    });
    expect(result.status).toBe("finished");
    expect(result.finalText).toBe("done");
  });
});
