import type { Detector } from "../types.js";
import { clip, round, shortHash, stableStringify, tokensOf } from "../util.js";

export const duplicateToolCall: Detector = {
  id: "duplicate_tool_call",
  title: "Duplicate tool calls",
  run(graph) {
    const groups = new Map<string, typeof graph.toolCalls>();
    for (const call of graph.toolCalls) {
      const key = `${call.tool}:${stableStringify(call.args)}`;
      const list = groups.get(key) ?? [];
      list.push(call);
      groups.set(key, list);
    }

    const findings: ReturnType<Detector["run"]> = [];
    for (const [key, calls] of groups) {
      if (calls.length < 2) continue;
      const first = calls[0]!;
      const wastedCalls = calls.length - 1;
      const resultTokens = tokensOf(first.resultText);
      const wastedInputTokens = resultTokens * wastedCalls;
      const share = graph.usage.inputTokens > 0 ? wastedInputTokens / graph.usage.inputTokens : 0;

      findings.push({
        id: `duplicate_tool_call:${first.tool}:${shortHash(key)}`,
        detector: this.id,
        severity: 3,
        score: Math.min(100, 58 + share * 38 + wastedCalls * 2),
        title: `${first.tool} called ${calls.length}× with identical arguments`,
        explanation:
          `The agent re-requested the same tool with byte-identical arguments ${calls.length} times. ` +
          `Each duplicate result is re-sent to the model on later turns, so it costs about ` +
          `${wastedInputTokens.toLocaleString()} extra input tokens (${Math.round(share * 100)}% of the run).`,
        evidence: calls.map((call) => ({
          spanId: call.spanId,
          kind: "tool" as const,
          quote: clip(`args ${stableStringify(call.args)} → ${call.resultText}`),
          metric: `${tokensOf(call.resultText)} result tokens`,
        })),
        metrics: {
          calls: calls.length,
          wastedCalls,
          wastedInputTokens,
          shareOfInputTokens: round(share),
        },
        fix: {
          id: "memoize_tool_results",
          kind: "cache",
          summary: `Memoize ${first.tool} by normalized arguments`,
          detail:
            "Key a per-run cache on tool name + stable-stringified arguments. Return the cached result with a `cached: true` marker instead of re-executing and re-appending the payload. If the tool is non-idempotent, cache only reads or require an explicit `refresh` argument.",
        },
      });
    }
    return findings;
  },
};
