import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { initTelemetry, type TelemetryHandle } from "../../src/telemetry/sentry.js";
import { withToolSpan } from "../../src/telemetry/spans.js";
import { parseTrace } from "../../src/trace/parse.js";
import { buildRunGraph } from "../../src/trace/runGraph.js";

let handle: TelemetryHandle | undefined;

afterEach(async () => {
  await handle?.shutdown();
  handle = undefined;
});

describe("real DSN mode", () => {
  it("still writes the local spool copy so the console and replay have the run", async () => {
    const dir = mkdtempSync(join(tmpdir(), "spanhound-"));
    handle = initTelemetry({
      dsn: "http://public@127.0.0.1:9/1",
      spoolDir: dir,
      runId: "dsn-run",
      agentName: "Spanhound",
    });
    expect(handle.mode).toBe("sentry");

    await withToolSpan(
      { name: "lookup_order", agentName: "Shelfmate", args: { orderId: "1042" } },
      async () => ({ ok: true }),
    );
    await handle.flush();

    const spool = JSON.parse(readFileSync(join(dir, "dsn-run.json"), "utf8")) as {
      source: string;
      items: unknown[];
    };
    expect(spool.source).toBe("sentry-dsn");
    expect(spool.items.length).toBeGreaterThan(0);

    const parsed = parseTrace(spool);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    const graph = buildRunGraph(parsed.value);
    expect(graph.toolCalls[0]?.tool).toBe("lookup_order");
  }, 20_000);
});
