import type { AnalysisReport } from "./types.js";

export interface CountDelta {
  key: string;
  before: number;
  after: number;
}

export interface TraceDiff {
  findings: CountDelta[];
  tools: CountDelta[];
  modelCalls: CountDelta;
  toolErrors: CountDelta;
  steps: CountDelta;
  inputTokens: { before: number; after: number; saved: number; savedPct: number };
}

function countBy<T>(items: T[], key: (item: T) => string): Map<string, number> {
  const counts = new Map<string, number>();
  for (const item of items) {
    const k = key(item);
    counts.set(k, (counts.get(k) ?? 0) + 1);
  }
  return counts;
}

function deltas(before: Map<string, number>, after: Map<string, number>): CountDelta[] {
  const keys = [...new Set([...before.keys(), ...after.keys()])].sort();
  return keys
    .map((key) => ({ key, before: before.get(key) ?? 0, after: after.get(key) ?? 0 }))
    .filter((delta) => delta.before !== delta.after);
}

/**
 * Span-level comparison of two runs of the same task. Pure: everything is
 * derived from the two analysis reports, so the numbers on screen are the
 * numbers the detectors produced.
 */
export function diffReports(before: AnalysisReport, after: AnalysisReport): TraceDiff {
  const saved = before.run.inputTokens - after.run.inputTokens;
  const savedPct =
    before.run.inputTokens > 0 ? Math.round((saved / before.run.inputTokens) * 100) : 0;
  return {
    findings: deltas(
      countBy(before.findings, (finding) => finding.detector),
      countBy(after.findings, (finding) => finding.detector),
    ),
    tools: (() => {
      const b = new Map<string, number>();
      const a = new Map<string, number>();
      for (const span of before.spans) {
        const tool = span.kind === "tool" ? span.attributes["gen_ai.tool.name"] ?? span.name : undefined;
        if (tool) b.set(tool, (b.get(tool) ?? 0) + 1);
      }
      for (const span of after.spans) {
        const tool = span.kind === "tool" ? span.attributes["gen_ai.tool.name"] ?? span.name : undefined;
        if (tool) a.set(tool, (a.get(tool) ?? 0) + 1);
      }
      return deltas(b, a);
    })(),
    modelCalls: { key: "model calls", before: before.run.modelCalls, after: after.run.modelCalls },
    toolErrors: { key: "tool errors", before: before.run.toolErrors, after: after.run.toolErrors },
    steps: { key: "steps", before: before.run.steps, after: after.run.steps },
    inputTokens: { before: before.run.inputTokens, after: after.run.inputTokens, saved, savedPct },
  };
}
