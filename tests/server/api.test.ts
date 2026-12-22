import { describe, expect, it } from "vitest";
import { createApp } from "../../src/server.js";

const app = createApp();

describe("API", () => {
  it("reports health without leaking configuration", async () => {
    const res = await app.request("/api/health");
    expect(res.status).toBe(200);
    const body = (await res.json()) as { ok: boolean; sentryConfigured: boolean };
    expect(body.ok).toBe(true);
    expect(typeof body.sentryConfigured).toBe("boolean");
  });

  it("serves the demo bundle with both runs and a comparison", async () => {
    const res = await app.request("/api/demo");
    expect(res.status).toBe(200);
    const body = (await res.json()) as {
      buggy: { findings: unknown[] };
      fixed: { findings: unknown[] };
      comparison: { deltas: { inputTokens: number } };
    };
    expect(body.buggy.findings.length).toBeGreaterThan(0);
    expect(body.fixed.findings).toHaveLength(0);
    expect(body.comparison.deltas.inputTokens).toBeLessThan(0);
  });

  it("serves submission screenshots from docs/assets without duplicating them", async () => {
    const res = await app.request("/screens/console-broken.png");
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toContain("image/png");
  });

  it("rejects malformed trace input with a typed error", async () => {
    const res = await app.request("/api/analyze", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ trace: { nope: true } }),
    });
    expect(res.status).toBe(400);
    const body = (await res.json()) as { error: { code: string } };
    expect(body.error.code).toBe("unrecognized_shape");
  });

  it("analyzes a valid span array", async () => {    const res = await app.request("/api/analyze", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        trace: [
          {
            span_id: "a",
            op: "gen_ai.chat",
            start_timestamp: 1000,
            timestamp: 1001,
            data: { "gen_ai.usage.input_tokens": 10, "gen_ai.usage.output_tokens": 2 },
          },
        ],
      }),
    });
    expect(res.status).toBe(200);
    const body = (await res.json()) as { run: { inputTokens: number } };
    expect(body.run.inputTokens).toBe(10);
  });
});
