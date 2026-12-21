import { existsSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { serve } from "@hono/node-server";
import { serveStatic } from "@hono/node-server/serve-static";
import { Hono } from "hono";
import { analyzeGraph } from "./analysis/analyze.js";
import { buildDemoBundle, type DemoBundle } from "./analysis/demo.js";
import { buildRunGraph } from "./trace/runGraph.js";
import { parseTrace } from "./trace/parse.js";

let cachedBundle: DemoBundle | undefined;

function demoBundle(): DemoBundle {
  cachedBundle ??= buildDemoBundle();
  return cachedBundle;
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
    return c.json(analyzeGraph(graph));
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
  if (existsSync(webDist)) {
    app.use("/*", serveStatic({ root: webDist }));
    app.get("*", serveStatic({ path: `${webDist}/index.html` }));
  }

  return app;
}

const entry = process.argv[1];
if (entry && import.meta.url === pathToFileURL(entry).href) {
  const port = Number(process.env.PORT ?? 3000);
  serve({ fetch: createApp().fetch, port }, (info) => {
    console.log(`Spanhound listening on http://localhost:${info.port}`);
  });
}
