import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { runAgentLoop } from "../../src/agent/loop.js";
import type { ModelAdapter, ModelResponse } from "../../src/agent/types.js";
import { initTelemetry, type TelemetryHandle } from "../../src/telemetry/sentry.js";
import { withChatSpan } from "../../src/telemetry/spans.js";

let handle: TelemetryHandle | undefined;

afterEach(async () => {
  await handle?.shutdown();
  handle = undefined;
});

interface CapturedItem {
  payload?: { attributes?: Record<string, unknown> };
}

function attributesFor(dir: string, file: string, op: string): Record<string, unknown>[] {
  const spool = JSON.parse(readFileSync(join(dir, file), "utf8")) as { items: CapturedItem[] };
  return spool.items
    .map((item) => item.payload?.attributes)
    .filter((attrs): attrs is Record<string, unknown> =>
      Boolean(attrs && attrs["gen_ai.operation.name"] === op),
    );
}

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

describe("Sentry AI Agents Insights conformance", () => {
  it("records final output messages and aggregate usage on the invoke_agent span", async () => {
    const dir = mkdtempSync(join(tmpdir(), "spanhound-"));
    handle = initTelemetry({ spoolDir: dir, runId: "conform-1", agentName: "Shelfmate" });

    const result = await runAgentLoop({
      agentName: "Shelfmate",
      model: new ScriptedModel([
        {
          text: '{"action":"final","answer":"Order 1042 is on the way."}',
          toolCalls: [],
          usage: { inputTokens: 11, outputTokens: 7 },
          model: "scripted",
        },
      ]),
      modelName: "scripted",
      provider: "test",
      persona: "support agent",
      task: "where is order 1042?",
      tools: [],
      maxSteps: 3,
    });
    await handle.flush();

    const roots = attributesFor(dir, "conform-1.json", "invoke_agent");
    expect(roots).toHaveLength(1);
    const messages = JSON.parse(String(roots[0]?.["gen_ai.output.messages"])) as Array<{
      role: string;
      parts: Array<{ type: string; content?: string }>;
    }>;
    expect(messages[0]?.role).toBe("assistant");
    expect(messages[0]?.parts[0]?.content).toBe(result.finalText);
    expect(roots[0]?.["gen_ai.usage.input_tokens"]).toBe(11);
    expect(roots[0]?.["gen_ai.usage.output_tokens"]).toBe(7);
    expect(roots[0]?.["gen_ai.usage.total_tokens"]).toBe(18);
  }, 20_000);

  it("links native tool calls to tool responses with a shared id", async () => {
    const dir = mkdtempSync(join(tmpdir(), "spanhound-"));
    handle = initTelemetry({ spoolDir: dir, runId: "conform-2", agentName: "Shelfmate" });

    await runAgentLoop({
      agentName: "Shelfmate",
      model: new ScriptedModel([
        {
          text: '{"action":"ping","args":{}}',
          toolCalls: [{ id: "call_abc", name: "ping", args: {} }],
          usage: { inputTokens: 8, outputTokens: 4 },
          model: "scripted",
        },
        {
          text: '{"action":"final","answer":"done"}',
          toolCalls: [],
          usage: { inputTokens: 12, outputTokens: 3 },
          model: "scripted",
        },
      ]),
      modelName: "scripted",
      provider: "test",
      persona: "support agent",
      task: "ping",
      tools: [{ name: "ping", description: "Ping", execute: async () => ({ ok: true }) }],
      maxSteps: 4,
    });
    await handle.flush();

    const chats = attributesFor(dir, "conform-2.json", "chat");
    expect(chats).toHaveLength(2);
    const outputs = JSON.parse(String(chats[0]?.["gen_ai.output.messages"])) as Array<{
      parts: Array<{ type: string; id?: string }>;
    }>;
    expect(outputs[0]?.parts).toContainEqual(
      expect.objectContaining({ type: "tool_call", id: "call_abc" }),
    );
    const inputs = JSON.parse(String(chats[1]?.["gen_ai.input.messages"])) as Array<{
      role: string;
      parts: Array<{ type: string; id?: string; content?: string }>;
    }>;
    expect(inputs).toContainEqual({
      role: "tool",
      parts: [
        expect.objectContaining({
          type: "tool_call_response",
          id: "call_abc",
          content: expect.stringContaining("OBSERVATION from ping"),
        }),
      ],
    });
  }, 20_000);

  it("forwards a real USD cost from the adapter without inventing a price", async () => {
    const dir = mkdtempSync(join(tmpdir(), "spanhound-"));
    handle = initTelemetry({ spoolDir: dir, runId: "conform-3", agentName: "Spanhound" });

    await withChatSpan(
      {
        model: "live-model",
        provider: "openai-compatible",
        agentName: "Spanhound",
        inputMessages: [{ role: "user", parts: [{ type: "text", content: "hi" }] }],
      },
      async () => ({
        text: "hello",
        toolRequests: [],
        usage: { inputTokens: 10, outputTokens: 5, costUsd: 0.00123 },
      }),
    );
    await handle.flush();

    const chats = attributesFor(dir, "conform-3.json", "chat");
    expect(chats).toHaveLength(1);
    expect(chats[0]?.["gen_ai.cost.total_tokens"]).toBe(0.00123);
    expect(chats[0]?.["gen_ai.usage.total_tokens"]).toBe(15);
  }, 20_000);
});
