import { countTokens } from "gpt-tokenizer";
import { tryParseObject } from "../shared/json.js";
import type {
  ModelCall,
  RunGraph,
  SpanRecord,
  ToolCall,
  ToolRequest,
  Turn,
  Usage,
} from "./types.js";

export interface MessagePart {
  type: string;
  content?: string;
  id?: string;
  name?: string;
  arguments?: unknown;
}

export interface Message {
  role: string;
  parts: MessagePart[];
}

function isObj(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

export function num(v: unknown): number | undefined {
  if (typeof v === "number" && Number.isFinite(v)) return v;
  if (typeof v === "string" && v.trim() !== "" && Number.isFinite(Number(v))) return Number(v);
  return undefined;
}

/** Parse a Sentry message list (JSON string or array), accepting the legacy `{role, content}` shape. */
export function parseMessages(raw: unknown): Message[] {
  let value = raw;
  if (typeof value === "string") {
    try {
      value = JSON.parse(value);
    } catch {
      return [];
    }
  }
  if (!Array.isArray(value)) return [];
  const out: Message[] = [];
  for (const item of value) {
    if (!isObj(item) || typeof item.role !== "string") continue;
    const parts: MessagePart[] = [];
    if (Array.isArray(item.parts)) {
      for (const part of item.parts) {
        if (!isObj(part) || typeof part.type !== "string") continue;
        parts.push({
          type: part.type,
          ...(typeof part.content === "string" ? { content: part.content } : {}),
          ...(typeof part.id === "string" ? { id: part.id } : {}),
          ...(typeof part.name === "string" ? { name: part.name } : {}),
          ...(part.arguments !== undefined ? { arguments: part.arguments } : {}),
        });
      }
    } else if (typeof item.content === "string") {
      parts.push({ type: "text", content: item.content });
    }
    out.push({ role: item.role, parts });
  }
  return out;
}

export function messageText(message: Message): string {
  return message.parts
    .filter((part) => part.type === "text" || part.type === "reasoning")
    .map((part) => part.content ?? "")
    .filter(Boolean)
    .join("\n");
}

export function messagesText(messages: Message[]): string {
  return messages.map(messageText).filter(Boolean).join("\n");
}

/** Every part's content, including tool responses, so context checks see re-sent payloads. */
export function messagesRawText(messages: Message[]): string {
  return messages
    .map((message) =>
      message.parts
        .map((part) => part.content ?? "")
        .filter(Boolean)
        .join("\n"),
    )
    .filter(Boolean)
    .join("\n");
}

export function extractToolRequests(messages: Message[]): ToolRequest[] {
  const out: ToolRequest[] = [];
  for (const message of messages) {
    for (const part of message.parts) {
      if (part.type !== "tool_call") continue;
      let args: Record<string, unknown> = {};
      if (typeof part.arguments === "string") {
        try {
          const parsed = JSON.parse(part.arguments);
          if (isObj(parsed)) args = parsed;
        } catch {
          args = { raw: part.arguments };
        }
      } else if (isObj(part.arguments)) {
        args = part.arguments;
      }
      out.push({ id: part.id ?? `call_${out.length}`, name: part.name ?? "unknown", args });
    }
  }
  return out;
}

export function extractToolResponses(
  messages: Message[],
): Array<{ id: string; name: string; content: string }> {
  const out: Array<{ id: string; name: string; content: string }> = [];
  for (const message of messages) {
    for (const part of message.parts) {
      if (part.type !== "tool_call_response") continue;
      out.push({
        id: part.id ?? `call_${out.length}`,
        name: part.name ?? "unknown",
        content: part.content ?? "",
      });
    }
  }
  return out;
}

export function parseMaybeJson(raw: unknown): Record<string, unknown> {
  if (isObj(raw)) return raw;
  if (typeof raw === "string") {
    try {
      const parsed = JSON.parse(raw);
      if (isObj(parsed)) return parsed;
      return { value: parsed };
    } catch {
      return { raw };
    }
  }
  if (raw === undefined) return {};
  return { value: raw };
}

/** Rough per-million-token pricing used only when a known hosted model is named. */
const PRICING: Record<string, { input: number; output: number }> = {
  "gpt-4o-mini": { input: 0.15, output: 0.6 },
  "gpt-4o": { input: 2.5, output: 10 },
  "gpt-4.1-mini": { input: 0.4, output: 1.6 },
  "claude-sonnet-4-5": { input: 3, output: 15 },
  "claude-haiku-4-5": { input: 1, output: 5 },
};

export function estimateCostUsd(
  model: string,
  inputTokens: number,
  outputTokens: number,
): number | undefined {
  const price = PRICING[model];
  if (!price) return undefined;
  return (inputTokens / 1e6) * price.input + (outputTokens / 1e6) * price.output;
}

function isModelSpan(span: SpanRecord): boolean {
  const op = span.attributes["gen_ai.operation.name"];
  return span.op.startsWith("gen_ai.chat") || op === "chat" || span.op === "ai_client";
}

function isToolSpan(span: SpanRecord): boolean {
  const op = span.attributes["gen_ai.operation.name"];
  return span.op.startsWith("gen_ai.execute_tool") || op === "execute_tool";
}

function isAgentSpan(span: SpanRecord): boolean {
  const op = span.attributes["gen_ai.operation.name"];
  return span.op.startsWith("gen_ai.invoke_agent") || op === "invoke_agent";
}

export function spanAttrString(span: SpanRecord, key: string): string | undefined {
  const value = span.attributes[key];
  return typeof value === "string" ? value : value === undefined || value === null ? undefined : String(value);
}

function finalAnswerText(text: string): string {
  const parsed = tryParseObject(text);
  if (parsed && parsed.action === "final") {
    const answer =
      typeof parsed.answer === "string"
        ? parsed.answer
        : typeof parsed.content === "string"
          ? parsed.content
          : undefined;
    if (answer) return answer;
  }
  return text;
}

/**
 * Reconstruct a RunGraph from normalized spans. Pure and total: a tool-only
 * trace yields a graph with zero model calls rather than throwing.
 */
export function buildRunGraph(
  spans: SpanRecord[],
  options: { id?: string; patient?: string; task?: string } = {},
): RunGraph {
  const ordered = [...spans].sort((a, b) => a.startMs - b.startMs);
  const root = ordered.find(isAgentSpan);

  const modelCallSpans = ordered.filter(isModelSpan);
  const toolSpans = ordered.filter(isToolSpan);

  let estimatedSpans = 0;

  const modelCalls: ModelCall[] = modelCallSpans.map((span) => {
    const inputMessages = parseMessages(span.attributes["gen_ai.input.messages"]);
    const outputMessages = parseMessages(span.attributes["gen_ai.output.messages"]);
    const system = spanAttrString(span, "gen_ai.system_instructions") ?? "";
    const tools = spanAttrString(span, "gen_ai.tool.definitions") ?? "";

    let inputTokens = num(span.attributes["gen_ai.usage.input_tokens"]);
    if (inputTokens === undefined) {
      inputTokens = countTokens(system + tools + JSON.stringify(inputMessages));
      estimatedSpans++;
    }
    let outputTokens = num(span.attributes["gen_ai.usage.output_tokens"]);
    if (outputTokens === undefined) {
      outputTokens = countTokens(JSON.stringify(outputMessages));
      estimatedSpans++;
    }
    const cachedInputTokens = num(span.attributes["gen_ai.usage.cache_read.input_tokens"]) ?? 0;
    const finish = spanAttrString(span, "gen_ai.response.finish_reasons");

    return {
      spanId: span.spanId,
      model:
        spanAttrString(span, "gen_ai.response.model") ??
        spanAttrString(span, "gen_ai.request.model") ??
        "unknown-model",
      provider: spanAttrString(span, "gen_ai.provider.name") ?? "unknown",
      inputTokens,
      outputTokens,
      cachedInputTokens,
      durationMs: Math.max(0, span.endMs - span.startMs),
      ...(finish ? { finishReason: finish } : {}),
      text: messagesText(outputMessages),
      toolRequests: extractToolRequests(outputMessages),
      inputMessageCount: inputMessages.length,
      inputText: messagesRawText(inputMessages),
    };
  });

  const toolCalls: ToolCall[] = toolSpans.map((span) => {
    const resultText = spanAttrString(span, "gen_ai.tool.call.result") ?? "";
    return {
      spanId: span.spanId,
      tool:
        spanAttrString(span, "gen_ai.tool.name") ??
        span.name.replace(/^execute_tool\s*/, "") ??
        "unknown-tool",
      args: parseMaybeJson(span.attributes["gen_ai.tool.call.arguments"]),
      resultText,
      isError:
        span.status === "error" ||
        span.attributes["error.type"] !== undefined ||
        span.attributes["spanhound.tool.is_error"] === true,
      durationMs: Math.max(0, span.endMs - span.startMs),
      truncated: /\[truncated[^\]]*\]|\.\.\.\s*\(\d+ chars omitted\)/i.test(resultText),
    };
  });

  const turns: Turn[] = [];
  for (const span of ordered) {
    if (isModelSpan(span)) {
      turns.push({ index: turns.length, modelSpanId: span.spanId, toolSpanIds: [] });
    } else if (isToolSpan(span)) {
      let current = turns[turns.length - 1];
      if (!current) {
        current = { index: 0, toolSpanIds: [] };
        turns.push(current);
      }
      current.toolSpanIds.push(span.spanId);
    }
  }

  const usage: Usage = modelCalls.reduce(
    (acc, call) => {
      acc.inputTokens += call.inputTokens;
      acc.outputTokens += call.outputTokens;
      acc.cachedInputTokens += call.cachedInputTokens;
      return acc;
    },
    {
      inputTokens: 0,
      outputTokens: 0,
      totalTokens: 0,
      cachedInputTokens: 0,
      estimatedSpans,
    },
  );
  usage.totalTokens = usage.inputTokens + usage.outputTokens;
  const primaryModel = modelCalls[0]?.model ?? "unknown-model";
  const cost = estimateCostUsd(primaryModel, usage.inputTokens, usage.outputTokens);
  if (cost !== undefined) usage.costUsd = Number(cost.toFixed(6));

  const lastCall = modelCalls[modelCalls.length - 1];
  const rawFinal =
    lastCall && lastCall.text.trim().length > 0
      ? lastCall.text
      : [...modelCalls].reverse().find((call) => call.text.trim().length > 0)?.text ?? "";
  const finalAnswer = finalAnswerText(rawFinal);

  const taskFromRoot = root
    ? messagesText(parseMessages(root.attributes["gen_ai.input.messages"]))
    : "";
  const primary = root ?? ordered[0];
  const task =
    options.task ??
    (taskFromRoot.trim() ||
      (primary ? spanAttrString(primary, "spanhound.task") : undefined) ||
      "(no task recorded)");
  const patient =
    options.patient ??
    (primary ? spanAttrString(primary, "gen_ai.agent.name") : undefined) ??
    root?.name.replace(/^invoke_agent\s*/, "") ??
    "unknown-agent";

  const startedAtMs = ordered.length > 0 ? ordered[0]!.startMs : 0;
  const endMs = ordered.reduce((max, s) => Math.max(max, s.endMs), startedAtMs);
  const traceId = ordered[0]?.traceId ?? "trace";

  return {
    id: options.id ?? traceId,
    traceId,
    patient,
    task,
    model: primaryModel,
    startedAtMs,
    wallMs: Math.max(0, endMs - startedAtMs),
    spans: ordered,
    modelCalls,
    toolCalls,
    turns,
    usage,
    finalAnswer,
    ...(lastCall ? { finalAnswerSpanId: lastCall.spanId } : {}),
    status: root?.status === "error" ? "error" : "ok",
  };
}
