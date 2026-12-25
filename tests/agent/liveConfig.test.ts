import { describe, expect, it } from "vitest";
import { DEFAULT_LIVE_ENDPOINT, resolveLiveModelConfig } from "../../src/agent/liveConfig.js";

describe("resolveLiveModelConfig", () => {
  it("defaults to the key-free Pollinations endpoint and the requested model", () => {
    const config = resolveLiveModelConfig({}, "openai");
    expect(config.endpoint).toBe(DEFAULT_LIVE_ENDPOINT);
    expect(config.model).toBe("openai");
    expect(config.apiKey).toBeUndefined();
    expect(config.provider).toBe("pollinations");
  });

  it("honors OPENAI_COMPAT_ENDPOINT, OPENAI_API_KEY and OPENAI_MODEL", () => {
    const config = resolveLiveModelConfig(
      {
        OPENAI_COMPAT_ENDPOINT: "https://api.example.test/v1/chat/completions",
        OPENAI_API_KEY: "sk-test",
        OPENAI_MODEL: "live-model-1",
      },
      "openai",
    );
    expect(config.endpoint).toBe("https://api.example.test/v1/chat/completions");
    expect(config.apiKey).toBe("sk-test");
    expect(config.model).toBe("live-model-1");
    expect(config.provider).toBe("openai-compatible");
    expect(config.label).toBe("openai-compatible");
  });

  it("ignores blank environment values instead of sending an empty key", () => {
    const config = resolveLiveModelConfig(
      { OPENAI_COMPAT_ENDPOINT: "  ", OPENAI_API_KEY: "", OPENAI_MODEL: " " },
      "fallback-model",
    );
    expect(config.endpoint).toBe(DEFAULT_LIVE_ENDPOINT);
    expect(config.apiKey).toBeUndefined();
    expect(config.model).toBe("fallback-model");
  });

  it("uses shorter retry delays for a custom endpoint than for the public default", () => {
    const custom = resolveLiveModelConfig(
      { OPENAI_COMPAT_ENDPOINT: "https://api.example.test/v1/chat/completions" },
      "m",
    );
    const fallback = resolveLiveModelConfig({}, "m");
    expect(custom.retryDelayMs).toBeLessThan(fallback.retryDelayMs);
  });
});
