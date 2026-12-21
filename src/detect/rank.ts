import type { RunGraph } from "../trace/types.js";
import type { Finding, RunScore, Severity } from "./types.js";
import { tokensOf } from "./util.js";
import { modelCallsAfter } from "./util.js";

/** Stable ordering shared by the engine and the UI. */
export function rankFindings(findings: Finding[]): Finding[] {
  return [...findings].sort(
    (a, b) =>
      b.score - a.score ||
      a.detector.localeCompare(b.detector) ||
      a.id.localeCompare(b.id),
  );
}

/**
 * Token waste: a tool result only needs to enter the context once. Every
 * later model call that re-sends it is waste, summed across tool calls and
 * capped at the total input tokens.
 */
export function tokenWaste(graph: RunGraph): { wasted: number; share: number } {
  let wasted = 0;
  for (const call of graph.toolCalls) {
    const resends = modelCallsAfter(graph, call.spanId).length;
    if (resends > 1) wasted += tokensOf(call.resultText) * (resends - 1);
  }
  const share = graph.usage.inputTokens > 0 ? Math.min(1, wasted / graph.usage.inputTokens) : 0;
  return { wasted, share };
}

export function scoreRun(graph: RunGraph, findings: Finding[]): RunScore {
  const bySeverity: Record<Severity, number> = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
  for (const finding of findings) bySeverity[finding.severity] += 1;
  const ranked = rankFindings(findings);
  return {
    total: findings.length,
    bySeverity,
    tokenWasteShare: Number(tokenWaste(graph).share.toFixed(3)),
    ...(ranked[0] ? { topFindingId: ranked[0].id } : {}),
  };
}
