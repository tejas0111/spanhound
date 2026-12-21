import { countTokens } from "gpt-tokenizer";
import type { ModelCall, RunGraph } from "../trace/types.js";

export function tokensOf(text: string): number {
  if (!text) return 0;
  return countTokens(text);
}

/** Small deterministic hash for finding IDs. */
export function shortHash(text: string): string {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(36);
}

export function round(value: number, digits = 3): number {
  const f = 10 ** digits;
  return Math.round(value * f) / f;
}

export function clip(text: string, max = 240): string {
  const oneLine = text.replace(/\s+/g, " ").trim();
  return oneLine.length <= max ? oneLine : `${oneLine.slice(0, max - 1)}…`;
}

export function parseJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}

/** JSON with sorted keys, so argument objects compare by value. */
export function stableStringify(value: unknown): string {
  if (value === null || typeof value !== "object") return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(stableStringify).join(",")}]`;
  const entries = Object.entries(value as Record<string, unknown>).sort(([a], [b]) =>
    a < b ? -1 : a > b ? 1 : 0,
  );
  return `{${entries.map(([k, v]) => `${JSON.stringify(k)}:${stableStringify(v)}`).join(",")}}`;
}

export function isEmptyPayload(text: string): boolean {
  const trimmed = text.trim();
  if (trimmed === "" || trimmed === "null" || trimmed === "{}" || trimmed === "[]") return true;
  const parsed = parseJson(trimmed);
  if (parsed === null) return true;
  if (Array.isArray(parsed) && parsed.length === 0) return true;
  if (parsed && typeof parsed === "object") {
    const obj = parsed as Record<string, unknown>;
    if (Object.keys(obj).length === 0) return true;
    if (obj.found === false || obj.ok === false) return true;
    for (const key of ["matches", "results", "items", "rows", "books", "orders"]) {
      if (Array.isArray(obj[key]) && (obj[key] as unknown[]).length === 0) return true;
    }
  }
  return false;
}

export function spanIndex(graph: RunGraph, spanId: string): number {
  return graph.spans.findIndex((span) => span.spanId === spanId);
}

export function modelCallsAfter(graph: RunGraph, spanId: string): ModelCall[] {
  const index = spanIndex(graph, spanId);
  if (index < 0) return [];
  const ids = new Set(
    graph.spans
      .slice(index + 1)
      .map((span) => span.spanId),
  );
  return graph.modelCalls.filter((call) => ids.has(call.spanId));
}

export function nextModelCall(graph: RunGraph, spanId: string): ModelCall | undefined {
  return modelCallsAfter(graph, spanId)[0];
}
