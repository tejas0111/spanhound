import type { Span } from "@sentry/node";
import { Sentry } from "./sentry.js";
import type { Message } from "../trace/runGraph.js";
import type { ToolRequest } from "../trace/types.js";

export interface ChatSpanOptions {
  model: string;
  provider: string;
  agentName: string;
  inputMessages: Message[];
  systemInstructions?: string;
  toolDefinitions?: Array<{ name: string; description: string }>;
  temperature?: number;
  maxTokens?: number;
  pipelineName?: string;
}

export interface ChatSpanResult {
  text: string;
  toolRequests: ToolRequest[];
  usage: {
    inputTokens: number;
    outputTokens: number;
    cachedInputTokens?: number;
    /** Real USD cost from the provider, when it reports one. Never estimated here. */
    costUsd?: number;
  };
  finishReason?: string;
  responseModel?: string;
  responseId?: string;
}

function errorType(error: unknown): string {
  return error instanceof Error ? error.name : "Error";
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? `${error.name}: ${error.message}` : String(error);
}

/** JSON that survives BigInt and circular tool results instead of turning them into errors. */
function safeJson(value: unknown): string {
  try {
    return (
      JSON.stringify(value, (_key, item) =>
        typeof item === "bigint" ? item.toString() : item,
      ) ?? "null"
    );
  } catch {
    return JSON.stringify(String(value));
  }
}

function markSpanError(
  span: {
    setStatus: (status: { code: 2; message?: string }) => unknown;
    setAttribute: (key: string, value: string) => unknown;
  },
  error: unknown,
): void {
  span.setStatus({ code: 2, message: "internal_error" });
  span.setAttribute("error.type", errorType(error));
}

/**
 * One model request, instrumented exactly as Sentry's manual-instrumentation
 * guide describes: gen_ai.chat op, request attributes before the call, response
 * attributes and token usage after it.
 */
export async function withChatSpan<T extends ChatSpanResult>(
  options: ChatSpanOptions,
  fn: () => Promise<T>,
): Promise<T> {
  const attributes: Record<string, string | number | boolean> = {
    "gen_ai.operation.name": "chat",
    "gen_ai.request.model": options.model,
    "gen_ai.provider.name": options.provider,
    "gen_ai.agent.name": options.agentName,
    "gen_ai.input.messages": JSON.stringify(options.inputMessages),
  };
  if (options.systemInstructions) {
    attributes["gen_ai.system_instructions"] = options.systemInstructions;
  }
  if (options.toolDefinitions && options.toolDefinitions.length > 0) {
    attributes["gen_ai.tool.definitions"] = JSON.stringify(options.toolDefinitions);
  }
  if (options.temperature !== undefined) {
    attributes["gen_ai.request.temperature"] = options.temperature;
  }
  if (options.maxTokens !== undefined) {
    attributes["gen_ai.request.max_tokens"] = options.maxTokens;
  }
  if (options.pipelineName) {
    attributes["gen_ai.pipeline.name"] = options.pipelineName;
  }

  return Sentry.startSpan(
    { op: "gen_ai.chat", name: `chat ${options.model}`, attributes },
    async (span) => {
      try {
        const result = await fn();
        const parts: unknown[] = [];
        if (result.text) parts.push({ type: "text", content: result.text });
        for (const call of result.toolRequests) {
          parts.push({
            type: "tool_call",
            id: call.id,
            name: call.name,
            arguments: call.args,
          });
        }
        span.setAttributes({
          "gen_ai.response.model": result.responseModel ?? options.model,
          "gen_ai.output.messages": JSON.stringify([{ role: "assistant", parts }]),
          "gen_ai.usage.input_tokens": result.usage.inputTokens,
          "gen_ai.usage.output_tokens": result.usage.outputTokens,
          "gen_ai.usage.total_tokens": result.usage.inputTokens + result.usage.outputTokens,
          ...(result.usage.costUsd !== undefined
            ? { "gen_ai.cost.total_tokens": result.usage.costUsd }
            : {}),
        });
        if (result.usage.cachedInputTokens !== undefined) {
          span.setAttribute("gen_ai.usage.cache_read.input_tokens", result.usage.cachedInputTokens);
        }
        if (result.finishReason) {
          span.setAttribute("gen_ai.response.finish_reasons", JSON.stringify([result.finishReason]));
        }
        if (result.responseId) {
          span.setAttribute("gen_ai.response.id", result.responseId);
        }
        return result;
      } catch (error) {
        markSpanError(span, error);
        throw error;
      }
    },
  );
}

export interface ToolSpanOptions {
  name: string;
  description?: string;
  agentName: string;
  args: Record<string, unknown>;
}

/** One tool execution, with arguments and result recorded on the span. */
export async function withToolSpan<T>(options: ToolSpanOptions, fn: () => Promise<T>): Promise<T> {
  const attributes: Record<string, string> = {
    "gen_ai.operation.name": "execute_tool",
    "gen_ai.tool.name": options.name,
    "gen_ai.agent.name": options.agentName,
    "gen_ai.tool.call.arguments": JSON.stringify(options.args),
  };
  if (options.description) attributes["gen_ai.tool.description"] = options.description;

  return Sentry.startSpan(
    { op: "gen_ai.execute_tool", name: `execute_tool ${options.name}`, attributes },
    async (span) => {
      try {
        const result = await fn();
        span.setAttribute("gen_ai.tool.call.result", safeJson(result));
        return result;
      } catch (error) {
        span.setAttribute(
          "gen_ai.tool.call.result",
          JSON.stringify({ error: errorMessage(error) }),
        );
        markSpanError(span, error);
        throw error;
      }
    },
  );
}

export interface AgentSpanOptions {
  name: string;
  inputMessages: Message[];
  pipelineName?: string;
}

/** Root span for one agent run (gen_ai.invoke_agent). */
export async function withAgentSpan<T>(
  options: AgentSpanOptions,
  fn: (span: Span) => Promise<T>,
): Promise<T> {
  const attributes: Record<string, string> = {
    "gen_ai.operation.name": "invoke_agent",
    "gen_ai.agent.name": options.name,
    "gen_ai.input.messages": JSON.stringify(options.inputMessages),
  };
  if (options.pipelineName) attributes["gen_ai.pipeline.name"] = options.pipelineName;

  return Sentry.startSpan(
    { op: "gen_ai.invoke_agent", name: `invoke_agent ${options.name}`, attributes },
    async (span) => {
      try {
        return await fn(span);
      } catch (error) {
        markSpanError(span, error);
        throw error;
      }
    },
  );
}

export interface ForensicsSpanResult {
  findings: number;
  detectors: number;
  tokensWasted: number;
  wasteShare: number;
  taskSuccess?: boolean;
}

/**
 * Custom instrumentation point: the forensics pass is not an LLM call, but it
 * is the work the product exists for, so it gets its own span and outcome
 * attributes that are queryable in Sentry.
 */
export async function withForensicsSpan<T>(
  runId: string,
  fn: () => Promise<T & ForensicsSpanResult>,
): Promise<T & ForensicsSpanResult> {
  return Sentry.startSpan(
    {
      op: "spanhound.forensics",
      name: "forensics evaluate",
      attributes: { "spanhound.run_id": runId },
    },
    async (span) => {
      try {
        const result = await fn();
        span.setAttributes({
          "spanhound.findings": result.findings,
          "spanhound.detectors": result.detectors,
          "spanhound.tokens_wasted": result.tokensWasted,
          "spanhound.waste_share": result.wasteShare,
          ...(result.taskSuccess !== undefined
            ? { "spanhound.task_success": result.taskSuccess }
            : {}),
        });
        return result;
      } catch (error) {
        markSpanError(span, error);
        throw error;
      }
    },
  );
}

/** Record a caught error with the run context Sentry needs to group it usefully. */
export function captureRunError(error: unknown, context: Record<string, string | number>): void {
  Sentry.withScope((scope) => {
    scope.setContext("spanhound_run", context);
    Sentry.captureException(error);
  });
}
