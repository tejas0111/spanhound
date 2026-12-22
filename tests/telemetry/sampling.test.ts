import { describe, expect, it } from "vitest";
import { agentTracesSampler } from "../../src/telemetry/sentry.js";

describe("agentTracesSampler", () => {
  it("keeps every span that is part of an agent operation", () => {
    expect(agentTracesSampler({ attributes: { "gen_ai.operation.name": "chat" } })).toBe(1);
    expect(agentTracesSampler({ attributes: { "gen_ai.operation.name": "execute_tool" } })).toBe(1);
  });

  it("keeps the HTTP routes that serve the agent", () => {
    expect(agentTracesSampler({ name: "POST /api/analyze" })).toBe(1);
    expect(agentTracesSampler({ name: "POST /api/replay" })).toBe(1);
  });

  it("inherits the parent decision or falls back to 20% for unrelated traffic", () => {
    expect(agentTracesSampler({ name: "GET /health", inheritOrSampleWith: () => 0.2 })).toBe(0.2);
    expect(agentTracesSampler({ name: "GET /health", inheritOrSampleWith: () => 1 })).toBe(1);
    expect(agentTracesSampler({})).toBe(0.2);
  });
});
