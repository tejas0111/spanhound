import type { ModelAdapter, ModelRequest, ModelResponse } from "../types.js";

export interface OpenAICompatibleOptions {
  /** Full chat-completions URL. Defaults to the key-free Pollinations endpoint. */
  endpoint?: string;
  apiKey?: string;
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
  retries?: number;
  retryDelayMs?: number;
  label?: string;
}

const DEFAULT_ENDPOINT = "https://text.pollinations.ai/openai";

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Adapter for any OpenAI-compatible chat-completions endpoint (OpenAI,
 * Pollinations, Together, Groq, vLLM, Ollama's /v1). No vendor SDK needed.
 */
export class OpenAICompatibleModel implements ModelAdapter {
  readonly id: string;
  private readonly endpoint: string;
  private readonly fetchImpl: typeof fetch;

  constructor(private readonly options: OpenAICompatibleOptions = {}) {
    this.id = options.label ?? "openai-compatible";
    this.endpoint = options.endpoint ?? DEFAULT_ENDPOINT;
    this.fetchImpl = options.fetchImpl ?? fetch;
  }

  async chat(request: ModelRequest): Promise<ModelResponse> {
    const retries = this.options.retries ?? 3;
    const retryDelay = this.options.retryDelayMs ?? 8_000;
    const body = {
      model: request.model,
      messages: request.messages,
      temperature: request.temperature ?? 0,
      ...(request.maxTokens !== undefined ? { max_tokens: request.maxTokens } : {}),
      stream: false,
    };

    let lastError: unknown;
    for (let attempt = 0; attempt <= retries; attempt++) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), this.options.timeoutMs ?? 90_000);
      try {
        const response = await this.fetchImpl(this.endpoint, {
          method: "POST",
          headers: {
            "content-type": "application/json",
            ...(this.options.apiKey ? { authorization: `Bearer ${this.options.apiKey}` } : {}),
          },
          body: JSON.stringify(body),
          signal: controller.signal,
        });

        if (!response.ok) {
          const text = await response.text();
          const retryable =
            response.status === 429 ||
            response.status >= 500 ||
            (response.status === 400 && /invalid model or alias|at its limit/i.test(text));
          if (retryable && attempt < retries) {
            lastError = new Error(`HTTP ${response.status}`);
            await sleep(retryDelay * (attempt + 1));
            continue;
          }
          throw new Error(`Model request failed (${response.status}): ${text.slice(0, 300)}`);
        }

        const json = (await response.json()) as {
          id?: string;
          model?: string;
          choices?: Array<{
            message?: { content?: string };
            finish_reason?: string;
          }>;
          usage?: {
            prompt_tokens?: number;
            completion_tokens?: number;
            prompt_tokens_details?: { cached_tokens?: number };
          };
        };
        const choice = json.choices?.[0];
        return {
          text: choice?.message?.content ?? "",
          toolCalls: [],
          usage: {
            inputTokens: json.usage?.prompt_tokens ?? 0,
            outputTokens: json.usage?.completion_tokens ?? 0,
            ...(json.usage?.prompt_tokens_details?.cached_tokens !== undefined
              ? { cachedInputTokens: json.usage.prompt_tokens_details.cached_tokens }
              : {}),
          },
          ...(choice?.finish_reason ? { finishReason: choice.finish_reason } : {}),
          model: json.model ?? request.model,
          ...(json.id ? { id: json.id } : {}),
        };
      } catch (error) {
        lastError = error;
        if (attempt < retries) {
          await sleep(retryDelay * (attempt + 1));
          continue;
        }
        throw error;
      } finally {
        clearTimeout(timer);
      }
    }
    throw lastError instanceof Error ? lastError : new Error(String(lastError));
  }
}
