import type { Investigation } from "../agent/investigator.js";
import { runDetectors } from "../detect/engine.js";
import { scoreRun } from "../detect/rank.js";
import type { RunGraph, SpanRecord } from "../trace/types.js";
import { diffReports } from "./diff.js";
import type {
  AnalysisReport,
  ComparisonReport,
  InvestigatorSummary,
  RunSummary,
  SpanView,
} from "./types.js";

function spanKind(span: SpanRecord): SpanView["kind"] {
  const op = String(span.attributes["gen_ai.operation.name"] ?? span.op);
  if (op.startsWith("invoke_agent") || op === "gen_ai.invoke_agent") return "agent";
  if (op.startsWith("chat") || op === "gen_ai.chat") return "model";
  if (op.startsWith("execute_tool") || op === "gen_ai.execute_tool") return "tool";
  return "other";
}

function spanSummary(graph: RunGraph, span: SpanRecord, kind: SpanView["kind"]): string {
  if (kind === "model") {
    const call = graph.modelCalls.find((c) => c.spanId === span.spanId);
    if (call) return `${call.model} · ${call.inputTokens.toLocaleString()} in / ${call.outputTokens.toLocaleString()} out`;
  }
  if (kind === "tool") {
    const call = graph.toolCalls.find((c) => c.spanId === span.spanId);
    if (call) return `${call.tool} · ${call.isError ? "error" : "ok"} · ${call.resultText.length.toLocaleString()} chars`;
  }
  if (kind === "agent") {
    return `${graph.modelCalls.length} model calls · ${graph.toolCalls.length} tool calls`;
  }
  return span.name;
}

function clipAttribute(value: unknown, max = 2000): string {
  const text = typeof value === "string" ? value : String(value);
  return text.length > max ? `${text.slice(0, max)}… [clipped ${text.length - max} chars]` : text;
}

export function toSpanViews(graph: RunGraph): SpanView[] {
  return graph.spans.map((span) => {
    const kind = spanKind(span);
    const attributes: Record<string, string> = {};
    for (const [key, value] of Object.entries(span.attributes)) attributes[key] = clipAttribute(value);
    return {
      spanId: span.spanId,
      ...(span.parentSpanId ? { parentSpanId: span.parentSpanId } : {}),
      op: span.op,
      name: span.name,
      kind,
      startMs: span.startMs,
      endMs: span.endMs,
      durationMs: Math.round(span.endMs - span.startMs),
      status: span.status,
      summary: spanSummary(graph, span, kind),
      attributes,
    };
  });
}

export function summarizeRun(graph: RunGraph): RunSummary {
  return {
    id: graph.id,
    patient: graph.patient,
    task: graph.task,
    model: graph.model,
    startedAtMs: graph.startedAtMs,
    wallMs: Math.round(graph.wallMs),
    modelCalls: graph.modelCalls.length,
    toolCalls: graph.toolCalls.length,
    toolErrors: graph.toolCalls.filter((call) => call.isError).length,
    steps: Math.max(graph.modelCalls.length, graph.toolCalls.length),
    inputTokens: graph.usage.inputTokens,
    outputTokens: graph.usage.outputTokens,
    totalTokens: graph.usage.totalTokens,
    cachedInputTokens: graph.usage.cachedInputTokens,
    estimatedSpans: graph.usage.estimatedSpans,
    ...(graph.usage.costUsd !== undefined ? { costUsd: graph.usage.costUsd } : {}),
    finalAnswer: graph.finalAnswer,
  };
}

/** Deterministic fallback narrative when no model is available. */
export function templateNarrative(graph: RunGraph, findings: ReturnType<typeof runDetectors>["findings"]): string {
  if (findings.length === 0) {
    return `No pathology fired on this run (${graph.modelCalls.length} model calls, ${graph.toolCalls.length} tool calls, ${graph.usage.inputTokens.toLocaleString()} input tokens). That is not proof of correctness, but there is no trace-level evidence of waste, ignored errors or ungrounded claims.`;
  }
  const top = findings[0]!;
  const lines = [
    `The run looks healthy at a glance: ${graph.modelCalls.length} model calls, ${graph.toolCalls.length} tool calls, no crash. The trace says otherwise.`,
    ``,
    `**${top.title}.** ${top.explanation}`,
    top.fix ? `**Fix:** ${top.fix.summary}. ${top.fix.detail}` : "",
  ];
  if (findings.length > 1) {
    lines.push("", `That is the headline; ${findings.length - 1} more finding${findings.length === 2 ? "" : "s"} are ranked below it.`);
  }
  return lines.filter((line) => line !== undefined).join("\n");
}

function investigatorSummary(investigation: Investigation | undefined): InvestigatorSummary | undefined {
  if (!investigation) return undefined;
  return {
    model: investigation.agent.steps[0]?.model ?? "unknown",
    status: investigation.agent.status,
    steps: investigation.agent.steps.length,
    inputTokens: investigation.agent.usage.inputTokens,
    outputTokens: investigation.agent.usage.outputTokens,
    toolNames: investigation.agent.steps
      .map((step) => (step.action.kind === "tool" ? step.action.action : step.action.kind))
      .filter((name) => name !== "final"),
  };
}

export interface AnalyzeOptions {
  investigation?: Investigation;
  comparison?: ComparisonReport;
  generatedAt?: string;
}

/** Pure assembly of the analysis report from a reconstructed run. */
export function analyzeGraph(graph: RunGraph, options: AnalyzeOptions = {}): AnalysisReport {
  const { findings, failures } = runDetectors(graph);
  const score = scoreRun(graph, findings);
  const narrative =
    options.investigation && options.investigation.narrative.trim().length > 0
      ? options.investigation.narrative
      : templateNarrative(graph, findings);
  const investigator = investigatorSummary(options.investigation);
  return {
    version: 1,
    generatedAt: options.generatedAt ?? new Date().toISOString(),
    run: summarizeRun(graph),
    spans: toSpanViews(graph),
    findings,
    score,
    narrative,
    detectorFailures: failures,
    ...(investigator ? { investigator } : {}),
    ...(options.comparison ? { comparison: options.comparison } : {}),
  };
}

export function compareReports(
  before: AnalysisReport,
  after: AnalysisReport,
  taskSuccess: { before: boolean; after: boolean },
): ComparisonReport {
  const inputTokens = after.run.inputTokens - before.run.inputTokens;
  const pct =
    before.run.inputTokens > 0 ? Math.round((inputTokens / before.run.inputTokens) * 100) : 0;
  return {
    before: {
      runId: before.run.id,
      taskSuccess: taskSuccess.before,
      summary: before.run,
      score: before.score,
    },
    after: {
      runId: after.run.id,
      taskSuccess: taskSuccess.after,
      summary: after.run,
      score: after.score,
    },
    deltas: {
      inputTokens,
      inputTokensPct: pct,
      modelCalls: after.run.modelCalls - before.run.modelCalls,
      toolErrors: after.run.toolErrors - before.run.toolErrors,
      findings: after.score.total - before.score.total,
      steps: after.run.steps - before.run.steps,
    },
    diff: diffReports(before, after),
    verdict:
      `Task success ${taskSuccess.before ? "passed" : "failed"} before and ${taskSuccess.after ? "passed" : "failed"} after; ` +
      `input tokens ${pct <= 0 ? "down" : "up"} ${Math.abs(pct)}% (${Math.abs(inputTokens).toLocaleString()}); ` +
      `tool errors ${before.run.toolErrors} → ${after.run.toolErrors}; findings ${before.score.total} → ${after.score.total}.`,
  };
}
