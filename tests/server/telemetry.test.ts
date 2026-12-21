import { mkdtempSync, readFileSync, readdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import { createApp, disableApiTelemetry, enableApiTelemetry } from "../../src/server.js";

interface SpoolItem {
  payload: {
    name?: string;
    attributes?: Record<string, unknown>;
  };
}

describe("API telemetry", () => {
  afterAll(async () => {
    await disableApiTelemetry();
  });

  it("emits a spanhound.forensics span with outcome attributes on the analyze flow", async () => {
    const spoolDir = mkdtempSync(join(tmpdir(), "spanhound-api-"));
    const handle = enableApiTelemetry({ spoolDir });
    const app = createApp();
    const trace = JSON.parse(
      readFileSync("fixtures/traces/shelfmate-damaged-return-buggy.json", "utf8"),
    ) as unknown;

    const response = await app.request("/api/analyze", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ trace }),
    });
    expect(response.status).toBe(200);

    await handle.flush();
    const file = readdirSync(spoolDir).find((name) => name.endsWith(".json"));
    expect(file).toBeTruthy();
    const spool = JSON.parse(readFileSync(join(spoolDir, file!), "utf8")) as { items: SpoolItem[] };
    const ops = spool.items.map((item) => item.payload.attributes?.["sentry.op"]);
    expect(ops).toContain("spanhound.forensics");

    const forensics = spool.items.find(
      (item) => item.payload.attributes?.["sentry.op"] === "spanhound.forensics",
    );
    const attributes = forensics!.payload.attributes!;
    expect(attributes["spanhound.detectors"]).toBe(7);
    expect(Number(attributes["spanhound.findings"])).toBeGreaterThan(0);
    expect(Number(attributes["spanhound.tokens_wasted"])).toBeGreaterThanOrEqual(0);
    expect(Number(attributes["spanhound.waste_share"])).toBeGreaterThan(0);
  }, 30_000);
});
