import { describe, expect, it } from "vitest";
import { parseTrace } from "../../src/trace/parse.js";
import { buildRunGraph } from "../../src/trace/runGraph.js";
import { runDetectors } from "../../src/detect/engine.js";

/** Deterministic PRNG so a failure is reproducible from the seed. */
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function pick<T>(random: () => number, values: T[]): T {
  return values[Math.floor(random() * values.length)]!;
}

function randomValue(random: () => number, depth = 0): unknown {
  const kind = Math.floor(random() * (depth > 2 ? 6 : 9));
  switch (kind) {
    case 0:
      return null;
    case 1:
      return random() > 0.5;
    case 2:
      return Math.floor(random() * 1e9);
    case 3:
      return random() * 1e6;
    case 4:
      return pick(random, ["", "ok", "error", "internal_error", "gen_ai.chat", "execute_tool", "30 days"]);
    case 5:
      return pick(random, [undefined, Number.NaN, Infinity, -1]);
    case 6:
      return [randomValue(random, depth + 1), randomValue(random, depth + 1)];
    case 7:
      return { code: Math.floor(random() * 4), message: "status" };
    default: {
      const obj: Record<string, unknown> = {};
      for (let i = 0; i < 4; i++) obj[`k${i}`] = randomValue(random, depth + 1);
      return obj;
    }
  }
}

function randomSpan(random: () => number, index: number): Record<string, unknown> {
  const start = pick(random, [
    1_797_900_000,
    1_797_900_000_000,
    "2026-12-22T00:00:00.000Z",
    "1797900000000000000",
    undefined,
    Number.NaN,
  ]);
  const end = pick(random, [
    start,
    1_797_900_001,
    1_797_900_001_000,
    "2026-12-22T00:00:01.000Z",
    "1797900001000000000",
    undefined,
  ]);
  const attributes = random() > 0.3 ? randomValue(random) : undefined;
  return {
    span_id: random() > 0.1 ? `span-${index}` : undefined,
    parent_span_id: random() > 0.5 ? `span-${Math.max(0, index - 1)}` : undefined,
    trace_id: random() > 0.2 ? "trace-fuzz" : undefined,
    op: random() > 0.2 ? pick(random, ["gen_ai.chat", "gen_ai.execute_tool", "gen_ai.invoke_agent", "http", ""]) : undefined,
    name: random() > 0.3 ? "fuzz span" : undefined,
    start_timestamp: start,
    timestamp: end,
    status: randomValue(random),
    data: attributes,
    attributes,
  };
}

function randomTrace(random: () => number): unknown {
  const count = Math.floor(random() * 8);
  const spans = Array.from({ length: count }, (_, index) => randomSpan(random, index));
  return pick(random, [spans, { spans }, { items: spans.map((payload) => ({ type: "span", payload })) }, { resourceSpans: [{ scopeSpans: [{ spans }] }] }]);
}

describe("fuzz: trace pipeline is total", () => {
  it("never throws and keeps invariants across 1,500 random traces", () => {
    let parsedOk = 0;
    for (const seed of [0x5ea17, 0xbadf00d, 0xc0ffee, 0x1234abcd, 0xfeedface])
    for (let iteration = 0; iteration < 300; iteration++) {
      const random = mulberry32(seed + iteration);
      const input = randomTrace(random);
      let parsed: ReturnType<typeof parseTrace>;
      expect(() => {
        parsed = parseTrace(input);
      }).not.toThrow();

      if (!parsed!.ok) continue;
      parsedOk++;
      const spans = parsed!.value;
      expect(spans.length).toBeGreaterThan(0);
      for (const span of spans) {
        expect(Number.isFinite(span.startMs)).toBe(true);
        expect(span.endMs).toBeGreaterThanOrEqual(span.startMs);
        expect(typeof span.spanId).toBe("string");
      }
      const ids = spans.map((span) => span.spanId);
      expect(new Set(ids).size).toBe(ids.length);
      for (let i = 1; i < spans.length; i++) {
        expect(spans[i]!.startMs).toBeGreaterThanOrEqual(spans[i - 1]!.startMs);
      }

      let graph: ReturnType<typeof buildRunGraph> | undefined;
      expect(() => {
        graph = buildRunGraph(spans);
      }).not.toThrow();
      const g = graph!;
      expect(Number.isFinite(g.usage.inputTokens)).toBe(true);
      expect(g.usage.inputTokens).toBeGreaterThanOrEqual(0);
      expect(g.usage.outputTokens).toBeGreaterThanOrEqual(0);
      expect(g.usage.totalTokens).toBe(g.usage.inputTokens + g.usage.outputTokens);
      expect(Number.isFinite(g.wallMs)).toBe(true);
      expect(g.wallMs).toBeGreaterThanOrEqual(0);
      const spanIds = new Set(g.spans.map((span) => span.spanId));
      for (const turn of g.turns) {
        if (turn.modelSpanId) expect(spanIds.has(turn.modelSpanId)).toBe(true);
        for (const toolId of turn.toolSpanIds) expect(spanIds.has(toolId)).toBe(true);
      }

      expect(() => runDetectors(g)).not.toThrow();
      const { findings } = runDetectors(g);
      for (const finding of findings) {
        expect(finding.evidence.length).toBeGreaterThan(0);
        for (const evidence of finding.evidence) expect(spanIds.has(evidence.spanId)).toBe(true);
        expect(Number.isFinite(finding.score)).toBe(true);
        expect(finding.score).toBeGreaterThanOrEqual(0);
        expect(finding.score).toBeLessThanOrEqual(100);
      }
    }
    // The generator must actually exercise the happy path often enough to be useful.
    expect(parsedOk).toBeGreaterThan(150);
  });
});
