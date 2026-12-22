export interface Evidence {
  spanId: string;
  kind: "model" | "tool" | "answer" | "span";
  quote: string;
  metric?: string;
}

export interface Fix {
  id: string;
  kind: string;
  summary: string;
  detail: string;
  diff?: string;
}

export interface Finding {
  id: string;
  detector: string;
  severity: number;
  score: number;
  title: string;
  explanation: string;
  evidence: Evidence[];
  metrics: Record<string, number>;
  fix?: Fix;
}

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
  finalAnswer: string;
}

export interface RunScore {
  total: number;
  bySeverity: Record<string, number>;
  tokenWasteShare: number;
  topFindingId?: string;
}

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
  investigator?: {
    model: string;
    status: string;
    steps: number;
    inputTokens: number;
    outputTokens: number;
    toolNames: string[];
  };
  comparison?: ComparisonReport;
}

export interface DemoTaskRuns {
  id: string;
  label: string;
  task: string;
  buggy: AnalysisReport;
  fixed: AnalysisReport;
  comparison: ComparisonReport;
}

export interface DemoBundle {
  buggy: AnalysisReport;
  fixed: AnalysisReport;
  comparison: ComparisonReport;
  selfAudit?: { before: AnalysisReport; after: AnalysisReport };
  extraTasks?: DemoTaskRuns[];
}

export interface RunEntry {
  key: string;
  report: AnalysisReport;
  taskSuccess: boolean;
  label: string;
  kind: "broken" | "fixed" | "custom" | "self";
}
