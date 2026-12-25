/** Default key-free OpenAI-compatible endpoint used by the demo runner. */
export const DEFAULT_LIVE_ENDPOINT = "https://text.pollinations.ai/openai";

export interface LiveModelConfig {
  endpoint: string;
  apiKey?: string;
  model: string;
  label: string;
  provider: string;
  timeoutMs: number;
  retries: number;
  retryDelayMs: number;
}

function clean(value: string | undefined): string | undefined {
  const trimmed = value?.trim();
  return trimmed ? trimmed : undefined;
}

/**
 * Resolve the live model settings from the environment documented in .env.example.
 * Blank variables fall back to the key-free default instead of sending an empty key.
 */
export function resolveLiveModelConfig(
  env: Record<string, string | undefined>,
  requestedModel: string,
): LiveModelConfig {
  const endpoint = clean(env.OPENAI_COMPAT_ENDPOINT) ?? DEFAULT_LIVE_ENDPOINT;
  const isDefault = endpoint === DEFAULT_LIVE_ENDPOINT;
  const apiKey = clean(env.OPENAI_API_KEY);
  return {
    endpoint,
    ...(apiKey ? { apiKey } : {}),
    model: clean(env.OPENAI_MODEL) ?? requestedModel,
    label: isDefault ? "pollinations" : "openai-compatible",
    provider: isDefault ? "pollinations" : "openai-compatible",
    timeoutMs: isDefault ? 120_000 : 90_000,
    retries: isDefault ? 4 : 2,
    retryDelayMs: isDefault ? 10_000 : 3_000,
  };
}
