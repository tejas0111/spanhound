import type { ChatMessage, ModelAdapter } from "./types.js";
import type { Message } from "../trace/runGraph.js";
import { parseAction, systemPrompt, type ParsedAction } from "./protocol.js";
import { withAgentSpan, withChatSpan, withToolSpan } from "../telemetry/spans.js";
import { captureRunError } from "../telemetry/spans.js";

export interface AgentTool {
  name: string;
  description: string;
  /** Short argument hint shown to the model, e.g. `orderId: string`. */
  signature?: string;
  parameters?: Record<string, unknown>;
  execute(args: Record<string, unknown>): Promise<unknown>;
}

export interface AgentLoopOptions {
  agentName: string;
  model: ModelAdapter;
  /** Requested model string recorded on the span. */
  modelName: string;
  provider: string;
  persona: string;
  task: string;
  tools: AgentTool[];
  maxSteps?: number;
  maxTokens?: number;
  /** Clip each tool observation stored in the conversation history (not the span). */
  maxObservationChars?: number;
  rules?: string[];
  systemPrompt?: string;
  temperature?: number;
}

export interface AgentToolExecution {
  name: string;
  args: Record<string, unknown>;
  result: unknown;
  isError: boolean;
  durationMs: number;
}

export interface AgentStep {
  index: number;
  modelText: string;
  model: string;
  usage: { inputTokens: number; outputTokens: number };
  action: ParsedAction;
  tool?: AgentToolExecution;
}

export interface AgentRunResult {
  steps: AgentStep[];
  finalText: string;
  usage: { inputTokens: number; outputTokens: number };
  status: "finished" | "step_cap" | "error";
  error?: string;
}

function toSentryMessages(messages: ChatMessage[]): Message[] {
  return messages.map((message) =>
    message.role === "tool"
      ? {
          role: "tool",
          parts: [
            {
              type: "tool_call_response",
              ...(message.id ? { id: message.id } : {}),
              ...(message.name ? { name: message.name } : {}),
              content: message.content,
            },
          ],
        }
      : { role: message.role, parts: [{ type: "text", content: message.content }] },
  );
}

/**
 * The traced agent loop shared by the patient agent and the investigator.
 * Model calls are gen_ai.chat spans, tool executions are gen_ai.execute_tool
 * spans, and the whole run is one gen_ai.invoke_agent span.
 */
export async function runAgentLoop(options: AgentLoopOptions): Promise<AgentRunResult> {
  const tools = options.tools;
  const system =
    options.systemPrompt ??
    systemPrompt({ persona: options.persona, tools, rules: options.rules });
  const history: ChatMessage[] = [{ role: "user", content: options.task }];
  const steps: AgentStep[] = [];
  const usage = { inputTokens: 0, outputTokens: 0 };
  const maxSteps = options.maxSteps ?? 8;

  return withAgentSpan(
    {
      name: options.agentName,
      inputMessages: [{ role: "user", parts: [{ type: "text", content: options.task }] }],
      pipelineName: "spanhound",
    },
    async (span) => {
      const recordOutcome = (finalText: string) => {
        span.setAttributes({
          "gen_ai.output.messages": JSON.stringify([
            { role: "assistant", parts: [{ type: "text", content: finalText }] },
          ]),
          "gen_ai.usage.input_tokens": usage.inputTokens,
          "gen_ai.usage.output_tokens": usage.outputTokens,
          "gen_ai.usage.total_tokens": usage.inputTokens + usage.outputTokens,
        });
      };

      for (let index = 0; index < maxSteps; index++) {
        let response;
        try {
          response = await withChatSpan(
          {
            model: options.modelName,
            provider: options.provider,
            agentName: options.agentName,
            inputMessages: toSentryMessages(history),
            systemInstructions: system,
            toolDefinitions: tools.map((tool) => ({
              name: tool.name,
              description: tool.description,
            })),
            temperature: options.temperature ?? 0,
            ...(options.maxTokens !== undefined ? { maxTokens: options.maxTokens } : {}),
          },
          async () =>
            {
              const result = await options.model.chat({
                model: options.modelName,
                messages: [{ role: "system", content: system }, ...history],
                temperature: options.temperature ?? 0,
                ...(options.maxTokens !== undefined ? { maxTokens: options.maxTokens } : {}),
              });
              return {
                ...result,
                responseModel: result.model,
                ...(result.id ? { responseId: result.id } : {}),
                toolRequests: result.toolCalls,
              };
            },
        );
        } catch (error) {
          captureRunError(error, {
            agent: options.agentName,
            model: options.modelName,
            step: index,
          });
          throw error;
        }
        usage.inputTokens += response.usage.inputTokens;
        usage.outputTokens += response.usage.outputTokens;

        const action = parseAction(response.text);
        const step: AgentStep = {
          index,
          modelText: response.text,
          model: response.model,
          usage: response.usage,
          action,
        };
        steps.push(step);

        if (action.kind === "final") {
          recordOutcome(action.answer);
          return { steps, finalText: action.answer, usage, status: "finished" as const };
        }

        let observation: unknown;
        const tool = action.kind === "tool" ? tools.find((t) => t.name === action.action) : undefined;

        if (action.kind === "invalid") {
          observation = {
            ok: false,
            error: `Invalid reply: ${action.reason}. Reply with exactly one JSON object.`,
          };
        } else if (action.kind === "tool" && !tool) {
          observation = {
            ok: false,
            error: `Unknown tool "${action.action}". Available: ${tools.map((t) => t.name).join(", ")}`,
          };
        } else if (tool && action.kind === "tool") {
          const started = Date.now();
          let result: unknown;
          let isError = false;
          try {
            result = await withToolSpan(
              {
                name: tool.name,
                description: tool.description,
                agentName: options.agentName,
                args: action.args,
              },
              () => tool.execute(action.args),
            );
          } catch (error) {
            isError = true;
            result = {
              ok: false,
              error: error instanceof Error ? `${error.name}: ${error.message}` : String(error),
            };
          }
          const execution: AgentToolExecution = {
            name: tool.name,
            args: action.args,
            result,
            isError,
            durationMs: Date.now() - started,
          };
          step.tool = execution;
          observation = result;
        }

        history.push({ role: "assistant", content: response.text });
        const observationText = JSON.stringify(observation) ?? String(observation);
        const budget = options.maxObservationChars;
        const storedObservation =
          budget !== undefined && observationText.length > budget
            ? `${observationText.slice(0, budget)}… [truncated ${observationText.length - budget} chars]`
            : observationText;
        const observationContent = `OBSERVATION${tool ? ` from ${tool.name}` : ""}: ${storedObservation}`;
        const nativeCallId = response.toolRequests[0]?.id;
        history.push(
          nativeCallId
            ? {
                role: "tool",
                id: nativeCallId,
                ...(tool ? { name: tool.name } : {}),
                content: observationContent,
              }
            : { role: "user", content: observationContent },
        );
      }

      const finalText = steps[steps.length - 1]?.modelText ?? "";
      recordOutcome(finalText);
      return {
        steps,
        finalText,
        usage,
        status: "step_cap" as const,
      };
    },
  );
}
