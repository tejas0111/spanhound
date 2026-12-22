import type { Finding, RunScore } from "../detect/types.js";
import type { TraceDiff } from "./diff.js";

export interface SpanView {
  spanId: string;
  parentSpanId?: string;
  op: string;
  name: string;
  kind: "agent" | "model" | "tool" | "other";
  startMs: number;
  endMs: number;
  durationMs: number;
  status: "ok" | "error" | "unknown";
  summary: string;
  attributes: Record<string, string>;
}

export interface RunSummary {
  id: string;
  patient: string;
  task: string;
  model: string;
  startedAtMs: number;
  wallMs: number;
  modelCalls: number;
  toolCalls: number;
  toolErrors: number;
  steps: number;
  inputTokens: number;
  outputTokens: number;
  totalTokens: number;
  cachedInputTokens: number;
  estimatedSpans: number;
  costUsd?: number;
  /** The agent's last answer, verbatim. */
  finalAnswer: string;
}

export interface InvestigatorSummary {
  model: string;
  status: "finished" | "step_cap" | "error";
  steps: number;
  inputTokens: number;
  outputTokens: number;
  toolNames: string[];
}

export interface ComparisonReport {
  before: { runId: string; taskSuccess: boolean; summary: RunSummary; score: RunScore };
  after: { runId: string; taskSuccess: boolean; summary: RunSummary; score: RunScore };
  deltas: {
    inputTokens: number;
    inputTokensPct: number;
    modelCalls: number;
    toolErrors: number;
    findings: number;
    steps: number;
  };
  diff: TraceDiff;
  verdict: string;
}

export interface AnalysisReport {
  version: 1;
  generatedAt: string;
  run: RunSummary;
  spans: SpanView[];
  findings: Finding[];
  score: RunScore;
  narrative: string;
  detectorFailures: Array<{ detector: string; message: string }>;
  investigator?: InvestigatorSummary;
  comparison?: ComparisonReport;
}
