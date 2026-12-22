import { describe, expect, it } from "vitest";
import type { SpanRecord } from "../../src/trace/types.js";
import { buildRunGraph } from "../../src/trace/runGraph.js";

let clock = 0;
function span(partial: Partial<SpanRecord> & { op: string }): SpanRecord {
  const startMs = partial.startMs ?? (clock += 100);
  return {
    spanId: partial.spanId ?? `s${Math.random().toString(16).slice(2, 8)}`,
    traceId: "trace-1",
    name: partial.name ?? partial.op,
    startMs,
    endMs: partial.endMs ?? startMs + 50,
    status: partial.status ?? "ok",
    attributes: partial.attributes ?? {},
    ...partial,
  };
}

const chat = (overrides: Partial<SpanRecord> = {}) =>
  span({
    op: "gen_ai.chat",
    name: "chat qwen",
    attributes: {
      "gen_ai.operation.name": "chat",
      "gen_ai.request.model": "qwen2.5-coder-0.5b",
      "gen_ai.provider.name": "llama.cpp",
      "gen_ai.agent.name": "Shelfmate",
      "gen_ai.usage.input_tokens": 100,
      "gen_ai.usage.output_tokens": 20,
      "gen_ai.input.messages": JSON.stringify([
        { role: "user", parts: [{ type: "text", content: "Which book is cheapest?" }] },
      ]),
      "gen_ai.output.messages": JSON.stringify([
        {
          role: "assistant",
          parts: [
            { type: "text", content: "The cheapest is Dune at $9." },
            { type: "tool_call", id: "c1", name: "search_books", arguments: { q: "dune" } },
          ],
        },
      ]),
    },
    ...overrides,
  });

const tool = (overrides: Partial<SpanRecord> = {}) =>
  span({
    op: "gen_ai.execute_tool",
    name: "execute_tool search_books",
    status: "ok",
    attributes: {
      "gen_ai.operation.name": "execute_tool",
      "gen_ai.tool.name": "search_books",
      "gen_ai.tool.call.arguments": JSON.stringify({ q: "dune" }),
      "gen_ai.tool.call.result": JSON.stringify({ books: [{ title: "Dune", price: 9 }] }),
    },
    ...overrides,
  });

describe("buildRunGraph", () => {
  it("reconstructs turns, usage and final answer", () => {
    const root = span({
      op: "gen_ai.invoke_agent",
      name: "invoke_agent Shelfmate",
      attributes: {
        "gen_ai.operation.name": "invoke_agent",
        "gen_ai.agent.name": "Shelfmate",
        "gen_ai.input.messages": JSON.stringify([
          { role: "user", parts: [{ type: "text", content: "Which book is cheapest?" }] },
        ]),
      },
    });
    const c1 = chat();
    const t1 = tool();
    const c2 = chat({
      attributes: {
        ...chat().attributes,
        "gen_ai.usage.input_tokens": 140,
        "gen_ai.output.messages": JSON.stringify([
          { role: "assistant", parts: [{ type: "text", content: "Dune, $9." }] },
        ]),
      },
    });
    const graph = buildRunGraph([root, c1, t1, c2]);

    expect(graph.patient).toBe("Shelfmate");
    expect(graph.task).toBe("Which book is cheapest?");
    expect(graph.modelCalls).toHaveLength(2);
    expect(graph.toolCalls).toHaveLength(1);
    expect(graph.turns).toHaveLength(2);
    expect(graph.turns[0]?.toolSpanIds).toEqual([t1.spanId]);
    expect(graph.usage.inputTokens).toBe(240);
    expect(graph.usage.outputTokens).toBe(40);
    expect(graph.usage.totalTokens).toBe(280);
    expect(graph.finalAnswer).toBe("Dune, $9.");
    expect(graph.finalAnswerSpanId).toBe(c2.spanId);
  });

  it("never throws on a tool-only trace and reports zero usage", () => {
    const graph = buildRunGraph([tool()]);
    expect(graph.modelCalls).toHaveLength(0);
    expect(graph.usage.totalTokens).toBe(0);
    expect(graph.model).toBe("unknown-model");
    expect(graph.finalAnswer).toBe("");
  });

  it("estimates missing token counts with the tokenizer and marks them", () => {
    const attrs = { ...chat().attributes };
    delete attrs["gen_ai.usage.input_tokens"];
    const c = chat({ attributes: attrs });
    const graph = buildRunGraph([c]);
    expect(graph.usage.inputTokens).toBeGreaterThan(0);
    expect(graph.usage.estimatedSpans).toBe(1);
  });

  it("marks tool spans with error status and truncation markers", () => {
    const t = tool({
      status: "error",
      attributes: {
        "gen_ai.operation.name": "execute_tool",
        "gen_ai.tool.name": "lookup_order",
        "gen_ai.tool.call.arguments": JSON.stringify({ orderId: 42 }),
        "gen_ai.tool.call.result": "TypeError: orderId must be a string",
        "error.type": "TypeError",
      },
    });
    const graph = buildRunGraph([t]);
    expect(graph.toolCalls[0]?.isError).toBe(true);
    expect(graph.toolCalls[0]?.args).toEqual({ orderId: 42 });
  });

  it("computes wall time from the first start to the last end", () => {
    const a = span({ op: "gen_ai.invoke_agent", startMs: 1000, endMs: 5000 });
    const b = span({ op: "gen_ai.chat", startMs: 1100, endMs: 4500 });
    const graph = buildRunGraph([b, a]);
    expect(graph.wallMs).toBe(4000);
    expect(graph.startedAtMs).toBe(1000);
  });

  it("uses Sentry's reported cost attribute instead of guessing prices", () => {
    const c = chat({
      attributes: { ...chat().attributes, "gen_ai.cost.total_tokens": 0.012 },
    });
    expect(buildRunGraph([c]).usage.costUsd).toBe(0.012);
  });

  it("reports no cost when the spans carry none", () => {
    expect(buildRunGraph([chat()]).usage.costUsd).toBeUndefined();
  });

  it("returns an empty graph instead of throwing when there are no spans", () => {
    const graph = buildRunGraph([]);
    expect(graph.modelCalls).toEqual([]);
    expect(graph.toolCalls).toEqual([]);
    expect(graph.task).toBe("(no task recorded)");
    expect(graph.patient).toBe("unknown-agent");
    expect(graph.usage.totalTokens).toBe(0);
  });

  it("includes tool response parts in the model input text", () => {
    const c = chat({
      attributes: {
        ...chat().attributes,
        "gen_ai.input.messages": JSON.stringify([
          {
            role: "tool",
            parts: [{ type: "tool_call_response", id: "c1", name: "read", content: "PAYLOAD-123" }],
          },
        ]),
      },
    });
    expect(buildRunGraph([c]).modelCalls[0]?.inputText).toContain("PAYLOAD-123");
  });

  it("unwraps a JSON final action into the human answer", () => {
    const c = chat({
      attributes: {
        ...chat().attributes,
        "gen_ai.output.messages": JSON.stringify([
          {
            role: "assistant",
            parts: [
              {
                type: "text",
                content: '{"action":"final","answer":"Your order shipped."}',
              },
            ],
          },
        ]),
      },
    });
    expect(buildRunGraph([c]).finalAnswer).toBe("Your order shipped.");
  });

  it("unwraps content and fenced final actions too", () => {
    const withText = (content: string) =>
      chat({
        attributes: {
          ...chat().attributes,
          "gen_ai.output.messages": JSON.stringify([
            { role: "assistant", parts: [{ type: "text", content }] },
          ]),
        },
      });
    expect(buildRunGraph([withText('{"action":"final","content":"Shipped."}')]).finalAnswer).toBe(
      "Shipped.",
    );
    expect(
      buildRunGraph([withText('```json\n{"action":"final","answer":"Done."}\n```')]).finalAnswer,
    ).toBe("Done.");
  });
});
