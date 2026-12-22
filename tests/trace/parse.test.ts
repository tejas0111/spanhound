import { describe, expect, it } from "vitest";
import { normalizeAttrs, parseTrace, toEpochMs } from "../../src/trace/parse.js";

describe("parseTrace", () => {
  it("parses a standalone Sentry span", () => {
    const result = parseTrace({
      span_id: "abc",
      trace_id: "t1",
      op: "gen_ai.chat",
      description: "chat qwen",
      start_timestamp: "2026-12-21T10:00:00.000Z",
      timestamp: "2026-12-21T10:00:01.000Z",
      status: "ok",
      data: { "gen_ai.usage.input_tokens": 10, "gen_ai.request.model": "qwen" },
    });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value).toHaveLength(1);
    expect(result.value[0]?.spanId).toBe("abc");
    expect(result.value[0]?.attributes["gen_ai.usage.input_tokens"]).toBe(10);
  });

  it("parses envelope items with payload wrappers and nested transaction spans", () => {
    const result = parseTrace({
      items: [
        {
          type: "transaction",
          payload: {
            span_id: "root",
            trace_id: "t1",
            op: "gen_ai.invoke_agent",
            start_timestamp: 1000,
            timestamp: 1005,
            spans: [
              {
                span_id: "child",
                parent_span_id: "root",
                op: "gen_ai.chat",
                start_timestamp: 1001,
                timestamp: 1002,
              },
            ],
          },
        },
        {
          type: "span",
          payload: {
            span_id: "standalone",
            trace_id: "t1",
            op: "gen_ai.execute_tool",
            start_timestamp: 1003,
            timestamp: 1004,
          },
        },
      ],
    });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value.map((s) => s.spanId).sort()).toEqual(["child", "root", "standalone"]);
  });

  it("parses OTel resourceSpans with attribute lists and nanosecond timestamps", () => {
    const result = parseTrace({
      resourceSpans: [
        {
          scopeSpans: [
            {
              spans: [
                {
                  spanId: "otel1",
                  traceId: "trace-otel",
                  name: "chat model",
                  startTimeUnixNano: "1700000000000000000",
                  endTimeUnixNano: "1700000001000000000",
                  attributes: [
                    { key: "gen_ai.operation.name", value: { stringValue: "chat" } },
                    { key: "gen_ai.usage.input_tokens", value: { intValue: "42" } },
                  ],
                },
              ],
            },
          ],
        },
      ],
    });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value[0]?.attributes["gen_ai.operation.name"]).toBe("chat");
    expect(result.value[0]?.attributes["gen_ai.usage.input_tokens"]).toBe("42");
    expect(result.value[0]?.startMs).toBe(1700000000000);
  });

  it("returns invalid_json for malformed text", () => {
    const result = parseTrace("{not json");
    expect(result).toEqual({
      ok: false,
      error: expect.objectContaining({ code: "invalid_json" }),
    });
  });

  it("returns unrecognized_shape for valid JSON that is not a trace", () => {
    const result = parseTrace({ hello: "world" });
    expect(result).toEqual({
      ok: false,
      error: expect.objectContaining({ code: "unrecognized_shape" }),
    });
  });

  it("maps OTel status objects to error and ok", () => {
    const traceWith = (code: number) => ({
      resourceSpans: [
        {
          scopeSpans: [
            {
              spans: [
                {
                  spanId: `s${code}`,
                  startTimeUnixNano: "1700000000000000000",
                  endTimeUnixNano: "1700000001000000000",
                  status: { code, message: "boom" },
                },
              ],
            },
          ],
        },
      ],
    });
    const errored = parseTrace(traceWith(2));
    expect(errored.ok).toBe(true);
    if (!errored.ok) return;
    expect(errored.value[0]?.status).toBe("error");

    const ok = parseTrace(traceWith(1));
    expect(ok.ok).toBe(true);
    if (!ok.ok) return;
    expect(ok.value[0]?.status).toBe("ok");
  });

  it("dedupes spans by spanId, keeping the richer record", () => {
    const result = parseTrace([
      { span_id: "x", start_timestamp: 1, timestamp: 2, op: "a" },
      { span_id: "x", start_timestamp: 1, timestamp: 2, op: "a", data: { k: "v" } },
    ]);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value).toHaveLength(1);
    expect(result.value[0]?.attributes.k).toBe("v");
  });
});

describe("toEpochMs", () => {
  it("handles seconds, ms, micros, nanos and ISO", () => {
    expect(toEpochMs(1_700_000_000)).toBe(1_700_000_000_000);
    expect(toEpochMs(1_700_000_000_000)).toBe(1_700_000_000_000);
    expect(toEpochMs(1_700_000_000_000_000)).toBe(1_700_000_000_000);
    expect(toEpochMs("1700000000000000000")).toBe(1_700_000_000_000);
    expect(toEpochMs("2026-12-21T00:00:00.000Z")).toBe(Date.parse("2026-12-21T00:00:00.000Z"));
  });
});

describe("normalizeAttrs", () => {
  it("flattens OTel AnyValues and stringifies objects", () => {
    const attrs = normalizeAttrs([
      { key: "a", value: { stringValue: "s" } },
      { key: "b", value: { intValue: 3 } },
      { key: "c", value: { arrayValue: { values: [{ stringValue: "x" }, { stringValue: "y" }] } } },
      { key: "d", value: { kvlistValue: { values: [] } } },
    ]);
    expect(attrs.a).toBe("s");
    expect(attrs.b).toBe(3);
    expect(attrs.c).toBe("x,y");
    expect(typeof attrs.d).toBe("string");
  });
});
