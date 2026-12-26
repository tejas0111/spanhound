import type { AnalysisReport, DemoBundle } from "./types";

const cache = new Map<string, Promise<unknown>>();

/** True when the console is being served as a static site (no API server behind it). */
let staticPreview = false;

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
  try {
    return await getJson<DemoBundle>("/api/demo");
  } catch (error) {
    // Static preview (GitHub Pages): the demo bundle is baked next to index.html.
    const base = import.meta.env.BASE_URL || "/";
    try {
      const bundle = await getJson<DemoBundle>(`${base}demo.json`);
      staticPreview = true;
      return bundle;
    } catch {
      throw error;
    }
  }
}

export async function analyzeTrace(trace: unknown): Promise<AnalysisReport> {
  if (staticPreview) {
    throw new Error(
      "Trace import needs the local server. Run `npm start` and open http://localhost:3000/app to analyze your own traces.",
    );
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
