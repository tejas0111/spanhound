import type { Detector } from "../types.js";
import { clip, isEmptyPayload, nextModelCall, shortHash } from "../util.js";

const NON_ANSWER =
  /not found|no (?:record|order|match|result|policy)|could(?:\s?not|n'?t) find|cannot find|unable to find|unknown|does not exist/i;

export const silentEmptyResult: Detector = {
  id: "silent_empty_result",
  title: "Silent empty tool result",
  run(graph) {
    const findings: ReturnType<Detector["run"]> = [];
    for (const call of graph.toolCalls) {
      if (call.isError || !isEmptyPayload(call.resultText)) continue;
      const next = nextModelCall(graph, call.spanId);
      if (!next) continue;
      const answer = next.text.trim();
      if (answer.length < 12 || NON_ANSWER.test(answer)) continue;

      findings.push({
        id: `silent_empty_result:${call.tool}:${shortHash(call.spanId)}`,
        detector: this.id,
        severity: 4,
        score: 80,
        title: `${call.tool} returned nothing and the model answered anyway`,
        explanation:
          `The tool returned an empty payload with a success status, so nothing in the trace looks like a failure. ` +
          `The model then produced a substantive answer that the empty result cannot support.`,
        evidence: [
          {
            spanId: call.spanId,
            kind: "tool",
            quote: clip(call.resultText || "(empty string)"),
            metric: "empty, status OK",
          },
          {
            spanId: next.spanId,
            kind: "answer",
            quote: clip(answer),
            metric: "answer built on nothing",
          },
        ],
        metrics: { emptyResults: 1 },
        fix: {
          id: "typed_not_found",
          kind: "error_contract",
          summary: "Make emptiness explicit instead of an empty success",
          detail:
            "Return `{ ok: true, found: false, hint: '...' }` or a typed `not_found` error. Add an instruction that a not-found result must be reported to the user, never filled in from memory.",
        },
      });
    }
    return findings;
  },
};
