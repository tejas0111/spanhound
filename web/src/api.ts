import type { AnalysisReport, DemoBundle } from "./types";

const cache = new Map<string, Promise<unknown>>();

/**
 * True when the console is being served as a static site (no API server behind it).
 * The Pages build sets a non-root VITE_BASE, so it skips the API probe entirely.
 */
let staticPreview = Boolean(import.meta.env.BASE_URL && import.meta.env.BASE_URL !== "/");

export function isStaticPreview(): boolean {
  return staticPreview;
}

async function getJson<T>(path: string): Promise<T> {
  const cached = cache.get(path);
  if (cached) return cached as Promise<T>;
  const request = (async () => {
    const response = await fetch(path, { headers: { accept: "application/json" } });
    if (!response.ok) {
      const detail = await response.text().catch(() => "");
      throw new Error(`${response.status} ${response.statusText}${detail ? `: ${detail.slice(0, 180)}` : ""}`);
    }
    return (await response.json()) as T;
  })();
  cache.set(path, request);
  request.catch(() => cache.delete(path));
  return request;
}

export async function getDemo(): Promise<DemoBundle> {
  const base = import.meta.env.BASE_URL || "/";
  // Static preview (GitHub Pages): the demo bundle is baked next to index.html.
  if (staticPreview) return getJson<DemoBundle>(`${base}demo.json`);
  try {
    return await getJson<DemoBundle>("/api/demo");
  } catch (error) {
    staticPreview = true;
    try {
      return await getJson<DemoBundle>(`${base}demo.json`);
    } catch {
      throw error;
    }
  }
}

export async function analyzeTrace(trace: unknown): Promise<AnalysisReport> {
  if (staticPreview) {
    // GitHub Pages has no server: the parser, detectors and ranking run in the browser.
    // Loaded on demand so the console's first paint doesn't carry the token vocabulary.
    try {
      const [{ analyzeGraph }, { buildRunGraph }, { parseTrace }] = await Promise.all([
        import("../../src/analysis/analyze.js"),
        import("../../src/trace/runGraph.js"),
        import("../../src/trace/parse.js"),
      ]);
      const parsed = parseTrace(trace);
      if (!parsed.ok) throw new Error(parsed.error.message);
      return analyzeGraph(buildRunGraph(parsed.value));
    } catch (error) {
      throw new Error(
        `Could not analyze that trace: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
  }
  const response = await fetch("/api/analyze", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ trace }),
  });
  if (!response.ok) {
    const body = (await response.json().catch(() => ({}))) as { error?: { message?: string } };
    throw new Error(body.error?.message ?? `${response.status} ${response.statusText}`);
  }
  return (await response.json()) as AnalysisReport;
}
