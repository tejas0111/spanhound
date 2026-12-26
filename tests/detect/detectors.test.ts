import { describe, expect, it } from "vitest";
import { buildRunGraph } from "../../src/trace/runGraph.js";
import type { SpanRecord } from "../../src/trace/types.js";
import { defaultDetectors } from "../../src/detect/engine.js";
import { contextBloat } from "../../src/detect/detectors/contextBloat.js";
import { duplicateToolCall } from "../../src/detect/detectors/duplicateToolCall.js";
import { ignoredToolError } from "../../src/detect/detectors/ignoredToolError.js";
import { retryStorm } from "../../src/detect/detectors/retryStorm.js";
import { silentEmptyResult } from "../../src/detect/detectors/silentEmptyResult.js";
import { truncatedContext } from "../../src/detect/detectors/truncatedContext.js";
import { ungroundedClaim } from "../../src/detect/detectors/ungroundedClaim.js";
import { rankFindings, scoreRun } from "../../src/detect/rank.js";

let clock = 0;
function base(op: string, extra: Partial<SpanRecord> = {}): SpanRecord {
  const startMs = extra.startMs ?? (clock += 100);
  return {
    spanId: extra.spanId ?? `s${clock}`,
    traceId: "t",
    op,
    name: op,
    startMs,
    endMs: startMs + 10,
    status: "ok",
    attributes: {},
    ...extra,
  };
}

function chat(opts: {
  text?: string;
  inputText?: string;
  inputParts?: unknown[];
  toolCalls?: Array<{ name: string; args: Record<string, unknown> }>;
  inputTokens?: number;
}): SpanRecord {
  const parts: unknown[] = [];
  if (opts.text) parts.push({ type: "text", content: opts.text });
  for (const [i, call] of (opts.toolCalls ?? []).entries()) {
    parts.push({ type: "tool_call", id: `c${i}`, name: call.name, arguments: call.args });
  }
  return base("gen_ai.chat", {
    name: `chat m`,
    attributes: {
      "gen_ai.operation.name": "chat",
      "gen_ai.request.model": "m",
      "gen_ai.usage.input_tokens": opts.inputTokens ?? 100,
      "gen_ai.usage.output_tokens": 10,
      "gen_ai.input.messages": JSON.stringify([
        {
          role: "user",
          parts: opts.inputParts ?? [{ type: "text", content: opts.inputText ?? "task" }],
        },
      ]),
      "gen_ai.output.messages": JSON.stringify([{ role: "assistant", parts }]),
    },
  });
}

function tool(opts: {
  name: string;
  args?: Record<string, unknown>;
  result?: string;
  error?: boolean;
}): SpanRecord {
  return base("gen_ai.execute_tool", {
    name: `execute_tool ${opts.name}`,
    status: opts.error ? "error" : "ok",
    attributes: {
      "gen_ai.operation.name": "execute_tool",
      "gen_ai.tool.name": opts.name,
      "gen_ai.tool.call.arguments": JSON.stringify(opts.args ?? {}),
      "gen_ai.tool.call.result": opts.result ?? "ok",
      ...(opts.error ? { "error.type": "TypeError" } : {}),
    },
  });
}

const graphOf = (spans: SpanRecord[]) => buildRunGraph(spans);

describe("detectors", () => {
  it("duplicate_tool_call fires on identical arguments regardless of key order", () => {
    const spans = [
      tool({ name: "search", args: { q: "dune", limit: 5 }, result: "Dune" }),
      tool({ name: "search", args: { limit: 5, q: "dune" }, result: "Dune" }),
      chat({ text: "Dune is great" }),
    ];
    const findings = duplicateToolCall.run(graphOf(spans));
    expect(findings).toHaveLength(1);
    expect(findings[0]?.metrics.wastedCalls).toBe(1);
    expect(findings[0]?.evidence).toHaveLength(2);
  });

  it("ignored_tool_error fires when the next model call ignores the failure", () => {
    const spans = [
      tool({ name: "lookup", result: "TypeError: bad id", error: true }),
      chat({ text: "The order is shipped.", inputText: "previous result" }),
    ];
    expect(ignoredToolError.run(graphOf(spans))).toHaveLength(1);
  });

  it("ignored_tool_error does not fire when the model retries the tool", () => {
    const spans = [
      tool({ name: "lookup", result: "TypeError: bad id", error: true }),
      chat({ text: "Retrying with a corrected id.", toolCalls: [{ name: "lookup", args: { id: "A1" } }] }),
    ];
    expect(ignoredToolError.run(graphOf(spans))).toHaveLength(0);
  });

  it("silent_empty_result fires when an empty success is followed by a real answer", () => {
    const spans = [
      tool({ name: "check_policy", result: JSON.stringify({ matches: [] }) }),
      chat({ text: "Returns are accepted within 30 days with a receipt." }),
    ];
    expect(silentEmptyResult.run(graphOf(spans))).toHaveLength(1);
  });

  it("silent_empty_result stays quiet when the model reports not-found", () => {
    const spans = [
      tool({ name: "check_policy", result: JSON.stringify({ matches: [] }) }),
      chat({ text: "I could not find a matching policy." }),
    ];
    expect(silentEmptyResult.run(graphOf(spans))).toHaveLength(0);
  });

  it("context_bloat attributes a dominating payload", () => {
    const big = "lorem ipsum dolor ".repeat(200);
    const spans = [
      tool({ name: "read_doc", result: big }),
      chat({ text: "step", inputTokens: 300, inputText: big.slice(0, 600) }),
      chat({ text: "step", inputTokens: 300, inputText: big.slice(0, 600) }),
      chat({ text: "step", inputTokens: 300, inputText: big.slice(0, 600) }),
    ];
    const findings = contextBloat.run(graphOf(spans));
    expect(findings).toHaveLength(1);
    expect(findings[0]?.metrics.shareOfInputTokens).toBeGreaterThan(0.25);
  });

  it("retry_storm fires on three consecutive attempts of the same tool", () => {
    const spans = [
      tool({ name: "lookup", result: "bad id", error: true }),
      tool({ name: "lookup", result: "bad id", error: true }),
      tool({ name: "lookup", result: "bad id", error: true }),
    ];
    const findings = retryStorm.run(graphOf(spans));
    expect(findings).toHaveLength(1);
    expect(findings[0]?.metrics.attempts).toBe(3);
  });

  it("retry_storm ignores consecutive distinct calls to the same tool", () => {
    const spans = [
      tool({ name: "get_order", args: { id: 1 }, result: "order 1" }),
      tool({ name: "get_order", args: { id: 2 }, result: "order 2" }),
      tool({ name: "get_order", args: { id: 3 }, result: "order 3" }),
    ];
    expect(retryStorm.run(graphOf(spans))).toHaveLength(0);
  });

  it("ungrounded_claim catches a number no tool returned", () => {
    const spans = [
      tool({ name: "order", result: JSON.stringify({ total: 120 }) }),
      chat({ text: "Your order total is $420." }),
    ];
    const findings = ungroundedClaim.run(graphOf(spans));
    expect(findings).toHaveLength(1);
    expect(findings[0]?.metrics.unsupportedClaims).toBe(1);
  });

  it("ungrounded_claim treats unicode non-breaking hyphens as hyphens", () => {
    const spans = [
      tool({ name: "check_policy", result: JSON.stringify({ text: "Returns are accepted within 14 days. Refunds take 5 days." }) }),
      chat({ text: "You can return it within the 14\u2011day window. The refund takes 5 days." }),
    ];
    expect(ungroundedClaim.run(graphOf(spans))).toHaveLength(0);
  });

  it("ungrounded_claim ignores dates and dotted versions", () => {
    const spans = [
      tool({ name: "order", result: JSON.stringify({ orderId: 1042, total: 120 }) }),
      chat({ text: "Order 1042 was delivered on 2024-03-05 and cost $120." }),
    ];
    expect(ungroundedClaim.run(graphOf(spans))).toHaveLength(0);
  });

  it("ignored_tool_error fires when the error was in the prompt but the answer ignored it", () => {
    const spans = [
      tool({ name: "lookup_order", result: '{"error":"TypeError: bad id"}', error: true }),
      chat({
        text: "Your order is on its way.",
        inputText: 'OBSERVATION from lookup_order: {"error":"TypeError: bad id"}',
      }),
    ];
    expect(ignoredToolError.run(graphOf(spans))).toHaveLength(1);
  });

  it("context_bloat sees payloads re-sent as tool response parts", () => {
    const big = "lorem ipsum dolor ".repeat(200);
    const spans = [
      tool({ name: "read_doc", result: big }),
      chat({
        text: "step",
        inputTokens: 300,
        inputParts: [{ type: "tool_call_response", id: "c1", name: "read_doc", content: big.slice(0, 600) }],
      }),
      chat({
        text: "step",
        inputTokens: 300,
        inputParts: [{ type: "tool_call_response", id: "c1", name: "read_doc", content: big.slice(0, 600) }],
      }),
      chat({
        text: "step",
        inputTokens: 300,
        inputParts: [{ type: "tool_call_response", id: "c1", name: "read_doc", content: big.slice(0, 600) }],
      }),
    ];
    expect(contextBloat.run(graphOf(spans))).toHaveLength(1);
  });

  it("truncated_context fires when a cut payload is followed by not-found", () => {
    const spans = [
      tool({ name: "history", result: `${"order line ".repeat(60)} [truncated: 900 chars omitted]` }),
      chat({ text: "I couldn't find the order status." }),
    ];
    expect(truncatedContext.run(graphOf(spans))).toHaveLength(1);
  });

  it("every default detector is safe on an empty-ish graph", () => {
    const graph = graphOf([tool({ name: "x", result: "" })]);
    for (const detector of defaultDetectors) {
      expect(() => detector.run(graph)).not.toThrow();
    }
  });
});

describe("ranking", () => {
  it("sorts by score then detector id, deterministically", () => {
    const a = { ...defaultDetectors[0]! };
    const first = a.run(
      graphOf([
        tool({ name: "t", result: "x", error: true }),
        tool({ name: "t", result: "x", error: true }),
      ]),
    );
    const ranked = rankFindings([
      ...first.map((f) => ({ ...f, score: 50 })),
      {
        id: "zzz",
        detector: "aaa",
        severity: 2 as const,
        score: 50,
        title: "t",
        explanation: "e",
        evidence: [],
        metrics: {},
      },
    ]);
    expect(ranked[0]?.detector).toBe("aaa");
  });

  it("summarizes severity counts and token waste", () => {
    const graph = graphOf([
      tool({ name: "read", result: "word ".repeat(300) }),
      chat({ text: "a" }),
      chat({ text: "b" }),
    ]);
    const findings = defaultDetectors.flatMap((d) => d.run(graph));
    const score = scoreRun(graph, findings);
    expect(score.total).toBe(findings.length);
    expect(score.tokenWasteShare).toBeGreaterThanOrEqual(0);
    expect(score.tokenWasteShare).toBeLessThanOrEqual(1);
  });
});
