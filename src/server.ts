import { existsSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { serve } from "@hono/node-server";
import { serveStatic } from "@hono/node-server/serve-static";
import { Hono } from "hono";
import { analyzeGraph } from "./analysis/analyze.js";
import { buildDemoBundle, type DemoBundle } from "./analysis/demo.js";
import { defaultDetectors } from "./detect/engine.js";
import { tokenWaste } from "./detect/rank.js";
import { initTelemetry, type TelemetryHandle } from "./telemetry/sentry.js";
import { withForensicsSpan } from "./telemetry/spans.js";
import { captureRunError } from "./telemetry/spans.js";
import { buildRunGraph } from "./trace/runGraph.js";
import { parseTrace } from "./trace/parse.js";
import type { RunGraph } from "./trace/types.js";

let cachedBundle: DemoBundle | undefined;
let apiTelemetry: TelemetryHandle | undefined;

function demoBundle(): DemoBundle {
  cachedBundle ??= buildDemoBundle();
  return cachedBundle;
}

/**
 * Turn on Sentry instrumentation for the HTTP flow. Off by default so tests
 * stay hermetic; the server entrypoint calls it.
 */
export function enableApiTelemetry(options: { spoolDir?: string } = {}): TelemetryHandle {
  apiTelemetry ??= initTelemetry({
    dsn: process.env.SENTRY_DSN,
    spoolDir: options.spoolDir ?? process.env.SENTRY_SPOOL_DIR ?? "spool",
    runId: `api-${new Date().toISOString().replace(/[:.]/g, "-")}`,
    agentName: "Spanhound",
  });
  return apiTelemetry;
}

export async function disableApiTelemetry(): Promise<void> {
  await apiTelemetry?.shutdown();
  apiTelemetry = undefined;
}

async function analyzeTraced(graph: RunGraph) {
  if (!apiTelemetry) return analyzeGraph(graph);
  const waste = tokenWaste(graph);
  const result = await withForensicsSpan(graph.id, async () => {
    const report = analyzeGraph(graph);
    return {
      report,
      findings: report.findings.length,
      detectors: defaultDetectors.length,
      tokensWasted: waste.wasted,
      wasteShare: waste.share,
    };
  });
  return result.report;
}

export function createApp(): Hono {
  const app = new Hono();

  app.get("/api/health", (c) =>
    c.json({ ok: true, version: "0.1.0", sentryConfigured: Boolean(process.env.SENTRY_DSN) }),
  );

  app.get("/api/demo", (c) => c.json(demoBundle()));

  app.get("/api/demo/:which", (c) => {
    const which = c.req.param("which");
    const bundle = demoBundle();
    if (which === "buggy") return c.json(bundle.buggy);
    if (which === "fixed") return c.json(bundle.fixed);
    if (which === "comparison") return c.json(bundle.comparison);
    return c.json({ error: "unknown demo run; use buggy, fixed or comparison" }, 404);
  });

  app.post("/api/analyze", async (c) => {
    let body: unknown;
    try {
      body = await c.req.json();
    } catch {
      return c.json({ error: { code: "invalid_json", message: "Body must be JSON." } }, 400);
    }
    const trace = (body as { trace?: unknown })?.trace ?? body;
    const parsed = parseTrace(trace);
    if (!parsed.ok) return c.json({ error: parsed.error }, 400);
    const graph = buildRunGraph(parsed.value);
    try {
      return c.json(await analyzeTraced(graph));
    } catch (error) {
      captureRunError(error, { route: "/api/analyze", runId: graph.id });
      return c.json({ error: { code: "analysis_failed", message: "Analysis failed." } }, 500);
    }
  });

  app.post("/api/replay", (c) => c.json(demoBundle().comparison));

  app.get("/api/runs", (c) => {
    const bundle = demoBundle();
    return c.json(
      [bundle.buggy, bundle.fixed].map((report) => ({
        id: report.run.id,
        patient: report.run.patient,
        task: report.run.task,
        findings: report.score.total,
        inputTokens: report.run.inputTokens,
        toolErrors: report.run.toolErrors,
      })),
    );
  });

  const webDist = "./web/dist";
  // Submission media lives with the docs; no need to duplicate it into the build.
  app.use(
    "/screens/*",
    serveStatic({
      root: "./docs/assets/screens",
      rewriteRequestPath: (path) => path.replace(/^\/screens/, ""),
    }),
  );
  // The demo video lives with the other video artifacts; no need to duplicate it into the build.
  app.use(
    "/demo/*",
    serveStatic({
      root: "./video/out",
      rewriteRequestPath: (path) => path.replace(/^\/demo/, ""),
    }),
  );
  if (existsSync(webDist)) {
    app.use(
      "/*",
      serveStatic({
        root: webDist,
        onFound: (path, c) => {
          if (path.includes("/assets/")) {
            c.header("cache-control", "public, max-age=31536000, immutable");
          } else {
            c.header("cache-control", "no-cache");
          }
        },
      }),
    );
    app.get("*", serveStatic({ path: `${webDist}/index.html` }));
  }

  return app;
}

const entry = process.argv[1];
if (entry && import.meta.url === pathToFileURL(entry).href) {
  const port = Number(process.env.PORT ?? 3000);
  enableApiTelemetry();
  serve({ fetch: createApp().fetch, port }, (info) => {
    console.log(`Spanhound listening on http://localhost:${info.port}`);
  });
}
