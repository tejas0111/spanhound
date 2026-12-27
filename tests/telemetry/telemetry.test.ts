import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { initTelemetry, type TelemetryHandle } from "../../src/telemetry/sentry.js";
import {
  captureRunError,
  withAgentSpan,
  withChatSpan,
  withForensicsSpan,
  withToolSpan,
} from "../../src/telemetry/spans.js";
import { parseTrace } from "../../src/trace/parse.js";
import { buildRunGraph } from "../../src/trace/runGraph.js";

let handle: TelemetryHandle | undefined;

afterEach(async () => {
  await handle?.shutdown();
  handle = undefined;
});

describe("Sentry telemetry", () => {
  it("captures gen_ai spans to the local spool when no DSN is configured", async () => {
    const dir = mkdtempSync(join(tmpdir(), "spanhound-"));
    handle = initTelemetry({ spoolDir: dir, runId: "run-1", agentName: "Spanhound" });
    expect(handle.mode).toBe("spool");

    await withAgentSpan(
      {
        name: "Spanhound",
        inputMessages: [
          { role: "user", parts: [{ type: "text", content: "investigate the run" }] },
        ],
      },
      async () => {
        await withChatSpan(
          {
            model: "qwen2.5-coder-0.5b",
            provider: "llama.cpp",
            agentName: "Spanhound",
            inputMessages: [{ role: "user", parts: [{ type: "text", content: "hi" }] }],
            systemInstructions: "You are a forensic agent.",
          },
          async () => ({
            text: "Looking at the spans.",
            toolRequests: [{ id: "c1", name: "list_spans", args: { limit: 5 } }],
            usage: { inputTokens: 12, outputTokens: 3 },
            finishReason: "stop",
          }),
        );
        await withToolSpan(
          { name: "list_spans", agentName: "Spanhound", args: { limit: 5 }, description: "List spans" },
          async () => ({ spans: 3 }),
        );
        await withForensicsSpan("run-1", async () => ({
          findings: 2,
          detectors: 7,
          tokensWasted: 100,
          wasteShare: 0.4,
        }));
      },
    );

    await handle.flush();
    const spool = JSON.parse(readFileSync(join(dir, "run-1.json"), "utf8")) as {
      items: unknown[];
    };
    expect(spool.items.length).toBeGreaterThanOrEqual(4);

    const parsed = parseTrace(spool);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    const graph = buildRunGraph(parsed.value);
    const chat = graph.modelCalls[0];
    expect(chat?.inputTokens).toBe(12);
    expect(chat?.outputTokens).toBe(3);
    expect(graph.toolCalls[0]?.tool).toBe("list_spans");
    expect(graph.toolCalls[0]?.args).toEqual({ limit: 5 });
  }, 20_000);

  it("sends an error event with run context when a run fails", async () => {
    const dir = mkdtempSync(join(tmpdir(), "spanhound-"));
    handle = initTelemetry({ spoolDir: dir, runId: "run-error", agentName: "Spanhound" });
    captureRunError(new Error("Shelfmate task failed: damaged-return (buggy)"), {
      runId: "run-error",
      mode: "buggy",
    });
    await new Promise((resolve) => setTimeout(resolve, 200));
    const event = handle.envelopeItems.find((item) => item.type === "event");
    expect(event).toBeTruthy();
    expect(JSON.stringify(event?.payload)).toContain("Shelfmate task failed");
  }, 20_000);

  it("records tool errors with error status", async () => {    const dir = mkdtempSync(join(tmpdir(), "spanhound-"));
    handle = initTelemetry({ spoolDir: dir, runId: "run-2", agentName: "Spanhound" });

    await expect(
      withToolSpan(
        { name: "lookup_order", agentName: "Shelfmate", args: { orderId: 42 } },
        async () => {
          throw new TypeError("orderId must be a string");
        },
      ),
    ).rejects.toThrow("orderId must be a string");

    await handle.flush();
    const spool = JSON.parse(readFileSync(join(dir, "run-2.json"), "utf8"));
    const parsed = parseTrace(spool);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    const graph = buildRunGraph(parsed.value);
    expect(graph.toolCalls[0]?.isError).toBe(true);
    expect(graph.toolCalls[0]?.resultText).toContain("must be a string");
  }, 20_000);

  it("records non-JSON-serializable tool results without marking them failed", async () => {
    const dir = mkdtempSync(join(tmpdir(), "spanhound-"));
    handle = initTelemetry({ spoolDir: dir, runId: "run-3", agentName: "Spanhound" });

    const value = await withToolSpan(
      { name: "count", agentName: "Spanhound", args: {} },
      async () => 10n,
    );
    expect(value).toBe(10n);

    await handle.flush();
    const parsed = parseTrace(readFileSync(join(dir, "run-3.json"), "utf8"));
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    const graph = buildRunGraph(parsed.value);
    expect(graph.toolCalls[0]?.isError).toBe(false);
    expect(graph.toolCalls[0]?.resultText).toBe('"10"');
  }, 20_000);

  it("releases captured payloads after a flush but keeps the spool history", async () => {
    const dir = mkdtempSync(join(tmpdir(), "spanhound-"));
    handle = initTelemetry({ spoolDir: dir, runId: "run-4", agentName: "Spanhound" });

    await withToolSpan({ name: "first", agentName: "Spanhound", args: {} }, async () => ({ ok: 1 }));
    expect(handle.captured.length).toBeGreaterThan(0);
    await handle.flush();
    expect(handle.captured.length).toBe(0);

    const first = JSON.parse(readFileSync(join(dir, "run-4.json"), "utf8")) as { items: unknown[] };
    expect(first.items.length).toBeGreaterThan(0);

    await withToolSpan({ name: "second", agentName: "Spanhound", args: {} }, async () => ({ ok: 2 }));
    await handle.flush();
    const second = JSON.parse(readFileSync(join(dir, "run-4.json"), "utf8")) as { items: unknown[] };
    expect(second.items.length).toBeGreaterThan(first.items.length);
  }, 20_000);

  it("starts a fresh spool for a new run that reuses an old run id", async () => {
    const dir = mkdtempSync(join(tmpdir(), "spanhound-"));
    handle = initTelemetry({ spoolDir: dir, runId: "same-id", agentName: "Spanhound" });
    await withToolSpan({ name: "one", agentName: "Spanhound", args: {} }, async () => ({ ok: 1 }));
    await handle.flush();
    const first = JSON.parse(readFileSync(join(dir, "same-id.json"), "utf8")) as { items: unknown[] };
    await handle.shutdown();

    handle = initTelemetry({ spoolDir: dir, runId: "same-id", agentName: "Spanhound" });
    await withToolSpan({ name: "two", agentName: "Spanhound", args: {} }, async () => ({ ok: 2 }));
    await handle.flush();
    const second = JSON.parse(readFileSync(join(dir, "same-id.json"), "utf8")) as { items: unknown[] };
    expect(second.items).toHaveLength(first.items.length);
  }, 20_000);
});
