import type { Detector } from "../types.js";
import { clip, modelCallsAfter, round, shortHash, tokensOf } from "../util.js";

export const contextBloat: Detector = {
  id: "context_bloat",
  title: "One payload dominates the context",
  run(graph) {
    if (graph.usage.inputTokens === 0) return [];
    const scored = graph.toolCalls
      .map((call) => {
        const resultTokens = tokensOf(call.resultText);
        const resends = modelCallsAfter(graph, call.spanId).length;
        const resentTokens = resultTokens * resends;
        const share = resentTokens / graph.usage.inputTokens;
        return { call, resultTokens, resends, resentTokens, share };
      })
      .filter((row) => row.resends > 0 && row.share >= 0.25 && row.resentTokens >= 200)
      .sort((a, b) => b.share - a.share)
      .slice(0, 3);

    return scored.map((row) => {
      const nextCall = modelCallsAfter(graph, row.call.spanId)[0];
      return {
        id: `context_bloat:${row.call.tool}:${shortHash(row.call.spanId)}`,
        detector: this.id,
        severity: 3 as const,
        score: Math.min(100, 50 + row.share * 50),
        title: `${Math.round(row.share * 100)}% of input tokens is one tool payload`,
        explanation:
          `\`${row.call.tool}\` returned ${row.resultTokens.toLocaleString()} tokens, and that payload is re-sent on each of the ` +
          `${row.resends} model calls after it: ${row.resentTokens.toLocaleString()} input tokens in total. ` +
          `Trimming or summarizing this one result is the highest-leverage change in the run.`,
        evidence: [
          {
            spanId: row.call.spanId,
            kind: "tool" as const,
            quote: clip(row.call.resultText),
            metric: `${row.resultTokens} tokens × ${row.resends} resends`,
          },
          ...(nextCall
            ? [
                {
                  spanId: nextCall.spanId,
                  kind: "model" as const,
                  quote: clip(nextCall.inputText),
                  metric: `${nextCall.inputTokens} input tokens on the next call`,
                },
              ]
            : []),
        ],
        metrics: {
          resultTokens: row.resultTokens,
          resends: row.resends,
          resentTokens: row.resentTokens,
          shareOfInputTokens: round(row.share),
        },
        fix: {
          id: "cap_tool_output",
          kind: "truncation" as const,
          summary: `Cap ${row.call.tool} output and page on demand`,
          detail:
            "Return a compact projection by default (ids + salient fields), cap at ~500 tokens with an explicit `[truncated: N chars omitted]` marker, and expose a `get_more(cursor)` tool for the tail. Summarize large documents before putting them in context.",
        },
      };
    });
  },
};
