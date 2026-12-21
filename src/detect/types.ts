import type { RunGraph } from "../trace/types.js";

export type Severity = 1 | 2 | 3 | 4 | 5;

export interface Evidence {
  spanId: string;
  kind: "model" | "tool" | "answer" | "span";
  /** Exact excerpt from the span payload, never paraphrased. */
  quote: string;
  /** Human-readable measurement attached to this piece of evidence. */
  metric?: string;
}

export type FixKind =
  | "tool_schema"
  | "cache"
  | "error_contract"
  | "truncation"
  | "grounding"
  | "prompt"
  | "circuit_breaker";

export interface Fix {
  id: string;
  kind: FixKind;
  summary: string;
  detail: string;
  diff?: string;
}

export interface Finding {
  id: string;
  detector: string;
  severity: Severity;
  /** 0-100; higher is more urgent. */
  score: number;
  title: string;
  explanation: string;
  evidence: Evidence[];
  metrics: Record<string, number>;
  fix?: Fix;
}

export interface Detector {
  id: string;
  title: string;
  run(graph: RunGraph): Finding[];
}

export interface RunScore {
  total: number;
  bySeverity: Record<Severity, number>;
  /** Share of input tokens attributable to duplicate or re-sent payloads. */
  tokenWasteShare: number;
  topFindingId?: string;
}
