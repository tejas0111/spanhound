import type { Detector } from "../types.js";
import { clip, modelCallsAfter, round, shortHash, tokensOf } from "../util.js";

/** Undo one or more JSON-escape layers so payloads compare across span and message encodings. */
export function normalizeForMatch(text: string): string {
  return text
    .replace(/\\+"/g, '"')
    .replace(/\\+n/g, "\n")
    .replace(/\\+t/g, "\t")
    .replace(/\\+u([0-9a-f]{4})/gi, (_, hex: string) => String.fromCharCode(Number.parseInt(hex, 16)));
}

/**
 * Fraction of `result` that appears verbatim in `input`, measured on normalized
 * text so double-encoded span payloads still match the single-encoded history.
 */
export function matchedFraction(result: string, input: string): number {
  const resultNorm = normalizeForMatch(result);
  const inputNorm = normalizeForMatch(input);
  const signatureLength = Math.min(60, resultNorm.length);
  if (signatureLength === 0) return 0;
  const at = inputNorm.indexOf(resultNorm.slice(0, signatureLength));
  if (at < 0) return 0;
  let length = signatureLength;
  while (length < resultNorm.length && inputNorm[at + length] === resultNorm[length]) length += 1;
  return length / resultNorm.length;
}

export const contextBloat: Detector = {
  id: "context_bloat",
  title: "One payload dominates the context",
  run(graph) {
    if (graph.usage.inputTokens === 0) return [];
    const scored = graph.toolCalls
      .map((call) => {
        const resultTokens = tokensOf(call.resultText);
        // What was actually re-sent, measured against the messages of later calls,
        // instead of assuming the whole payload came back every time.
        let resentTokens = 0;
        let resends = 0;
        for (const next of modelCallsAfter(graph, call.spanId)) {
          const fraction = matchedFraction(call.resultText, next.inputText);
          if (fraction < 0.1) continue;
          resends += 1;
          resentTokens += resultTokens * fraction;
        }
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
          `\`${row.call.tool}\` returned ${row.resultTokens.toLocaleString()} tokens, and ${row.resends} later model ` +
          `call${row.resends === 1 ? "" : "s"} re-sent ${row.resentTokens.toLocaleString()} of them: ` +
          `${Math.round(row.share * 100)}% of all input tokens. Trimming or summarizing this one result is the ` +
          `highest-leverage change in the run.`,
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
