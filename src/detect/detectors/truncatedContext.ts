import type { Detector } from "../types.js";
import { clip, nextModelCall, shortHash } from "../util.js";

const MARKER = /\[truncated[^\]]*\]|\.\.\.\s*\(\d+ chars omitted\)|\[\.\.\. omitted[^\]]*\]/i;
const MISSING = /not found|no (?:record|order|match|result)|couldn'?t find|cannot find|unknown|didn'?t see|not available/i;

export const truncatedContext: Detector = {
  id: "truncated_context",
  title: "Tool output truncated without the model noticing",
  run(graph) {
    const findings: ReturnType<Detector["run"]> = [];
    for (const call of graph.toolCalls) {
      const long = call.resultText.length > 400;
      const marked = MARKER.test(call.resultText) || call.truncated;
      if (!long && !marked) continue;
      const next = nextModelCall(graph, call.spanId);
      if (!next) continue;

      // The model complained about missing information right after a huge/truncated payload.
      if (!MISSING.test(next.text)) continue;

      const omitted = Math.max(0, call.resultText.length - 400);
      findings.push({
        id: `truncated_context:${call.tool}:${shortHash(call.spanId)}`,
        detector: this.id,
        severity: 2,
        score: 58,
        title: `${call.tool} output was cut and the model answered "not found"`,
        explanation:
          `The tool returned ${call.resultText.length.toLocaleString()} chars${marked ? " with a truncation marker" : ""}, ` +
          `and the next model response says it could not find something. The information may have been in the omitted tail.`,
        evidence: [
          {
            spanId: call.spanId,
            kind: "tool",
            quote: clip(call.resultText.slice(-240)),
            metric: `${call.resultText.length} chars, tail shown`,
          },
          {
            spanId: next.spanId,
            kind: "model",
            quote: clip(next.text),
            metric: "model reports missing data",
          },
        ],
        metrics: { resultChars: call.resultText.length, omittedChars: omitted },
        fix: {
          id: "explicit_truncation_and_paging",
          kind: "truncation",
          summary: "Mark truncation explicitly and offer a paging tool",
          detail:
            "Cut on a semantic boundary, append `[truncated: N chars omitted; call get_more(cursor=...)]`, and return the cursor. Never silently slice a payload that the answer depends on.",
        },
      });
    }
    return findings;
  },
};
