/** Primitive values allowed in span attributes (Sentry's schema). */
export type AttributeValue = string | number | boolean | null;

export interface SpanRecord {
  spanId: string;
  parentSpanId?: string;
  traceId: string;
  /** Sentry span op, e.g. gen_ai.chat, gen_ai.execute_tool, gen_ai.invoke_agent. */
  op: string;
  name: string;
  /** Epoch milliseconds. */
  startMs: number;
  /** Epoch milliseconds. */
  endMs: number;
  status: "ok" | "error" | "unknown";
  attributes: Record<string, AttributeValue>;
}

export interface ParseError {
  code: "invalid_json" | "unrecognized_shape" | "empty";
  message: string;
}

export type Result<T, E> = { ok: true; value: T } | { ok: false; error: E };

export interface ToolRequest {
  id: string;
  name: string;
  args: Record<string, unknown>;
}

export interface ModelCall {
  spanId: string;
  model: string;
  provider: string;
  inputTokens: number;
  outputTokens: number;
  cachedInputTokens: number;
  durationMs: number;
  finishReason?: string;
  /** Text the model produced, if any. */
  text: string;
  toolRequests: ToolRequest[];
  inputMessageCount: number;
  /** Concatenated text of the messages sent to the model, for grounding/repeat checks. */
  inputText: string;
}

export interface ToolCall {
  spanId: string;
  tool: string;
  args: Record<string, unknown>;
  resultText: string;
  isError: boolean;
  durationMs: number;
  /** Set when the tool output was cut by a size cap (detected from a marker). */
  truncated: boolean;
}

export interface Turn {
  index: number;
  modelSpanId?: string;
  toolSpanIds: string[];
}

export interface Usage {
  inputTokens: number;
  outputTokens: number;
  totalTokens: number;
  cachedInputTokens: number;
  /** Number of model spans whose token counts had to be estimated with a tokenizer. */
  estimatedSpans: number;
  costUsd?: number;
}

export interface RunGraph {
  id: string;
  traceId: string;
  patient: string;
  task: string;
  model: string;
  startedAtMs: number;
  wallMs: number;
  spans: SpanRecord[];
  modelCalls: ModelCall[];
  toolCalls: ToolCall[];
  turns: Turn[];
  usage: Usage;
  finalAnswer: string;
  finalAnswerSpanId?: string;
  status: "ok" | "error";
}
