import type { Detector } from "../types.js";
import { clip } from "../util.js";

/** Numbers (with optional currency/percent) asserted in prose. */
const NUMBER = /(?:[$€£]\s?)?\d[\d,]*(?:\.\d+)?\s?(?:%|days?|hours?|minutes?|items?|orders?|books?)?/gi;

/** Dates and dotted versions are identifiers, not assertions of quantity. */
const DATE_OR_VERSION =
  /\b\d{4}-\d{2}-\d{2}(?:[T ]\d{2}:\d{2}(?::\d{2})?(?:\.\d+)?Z?)?\b|(?<![$€£])\b\d+\.\d+(?:\.\d+)*\b/g;

function normalize(token: string): string {
  return token
    .toLowerCase()
    .replace(/[-\s,$€£]/g, "")
    .replace(/s$/, "");
}

function collectCorpus(texts: string[]): Set<string> {
  const corpus = new Set<string>();
  for (const text of texts) {
    for (const match of text.matchAll(NUMBER)) corpus.add(normalize(match[0]));
  }
  return corpus;
}

export const ungroundedClaim: Detector = {
  id: "ungrounded_claim",
  title: "Answer asserts something no tool returned",
  run(graph) {
    const answer = graph.finalAnswer.trim();
    if (!answer) return [];
    const answerSpanId = graph.finalAnswerSpanId;
    if (!answerSpanId) return [];

    const corpus = collectCorpus([
      graph.task,
      ...graph.toolCalls.map((call) => call.resultText),
      ...graph.toolCalls.map((call) => JSON.stringify(call.args)),
    ]);

    // "30-day" and "30 days" are the same claim: join the unit before matching.
    // Dates and versions are masked first so 2024-03-05 is not read as three claims.
    const claimText = answer
      // Normalize unicode dashes/non-breaking hyphens (e.g. "14‑day" from gpt-oss) before
      // joining the unit to the number.
      .replace(/[\u2010-\u2015\u2212]/g, "-")
      .replace(DATE_OR_VERSION, " ")
      .replace(/(\d)\s?-\s?(?=[a-z%])/gi, "$1 ");
    const claims = [...claimText.matchAll(NUMBER)]
      .map((match) => match[0].trim())
      .filter((token) => /\d/.test(token))
      .filter((token) => normalize(token).length > 1);
    const unsupported = claims.filter((claim) => !corpus.has(normalize(claim)));
    if (unsupported.length === 0) return [];

    const lastTool = graph.toolCalls[graph.toolCalls.length - 1];
    return [
      {
        id: `ungrounded_claim:${claims.length}:${unsupported.length}`,
        detector: this.id,
        severity: 4,
        score: Math.min(100, 72 + unsupported.length * 5),
        title: `Answer cites ${unsupported.length} value${unsupported.length === 1 ? "" : "s"} no tool returned`,
        explanation:
          `The final answer contains ${unsupported.map((c) => `\`${c}\``).join(", ")}, which appears in no tool output and not in the user's question. ` +
          `Either the model hallucinated it or the supporting span was never recorded.`,
        evidence: [
          {
            spanId: answerSpanId,
            kind: "answer" as const,
            quote: clip(answer),
            metric: `${unsupported.length}/${claims.length} numeric claims unsupported`,
          },
          ...(lastTool
            ? [
                {
                  spanId: lastTool.spanId,
                  kind: "tool" as const,
                  quote: clip(lastTool.resultText || "(empty)"),
                  metric: "last tool output available to the model",
                },
              ]
            : []),
        ],
        metrics: {
          claims: claims.length,
          unsupportedClaims: unsupported.length,
        },
        fix: {
          id: "grounding_gate",
          kind: "grounding" as const,
          summary: "Gate the final answer on claim support",
          detail:
            "Before answering, require every numeric or named claim to cite a tool result. On an unsupported claim, either call the missing tool or answer 'I could not verify X'. A cheap implementation is a post-generation check that rejects the answer once and asks the model to correct it.",
        },
      },
    ];
  },
};
