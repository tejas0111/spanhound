import { describe, expect, it } from "vitest";
import { buildDemoBundle } from "../../src/analysis/demo.js";
import { renderMarkdown } from "../../src/report/markdown.js";

describe("demo bundle", () => {
  const bundle = buildDemoBundle();

  it("finds pathologies in the buggy run and none in the fixed run", () => {
    expect(bundle.buggy.findings.length).toBeGreaterThanOrEqual(3);
    expect(bundle.fixed.findings).toHaveLength(0);
  });

  it("proves the fix: success up, tokens down", () => {
    expect(bundle.comparison.before.taskSuccess).toBe(false);
    expect(bundle.comparison.after.taskSuccess).toBe(true);
    expect(bundle.comparison.deltas.inputTokens).toBeLessThan(0);
    expect(bundle.comparison.deltas.toolErrors).toBeLessThan(0);
  });

  it("keeps every finding pointing at real span ids", () => {
    const spanIds = new Set(bundle.buggy.spans.map((span) => span.spanId));
    for (const finding of bundle.buggy.findings) {
      expect(finding.evidence.length).toBeGreaterThan(0);
      for (const evidence of finding.evidence) {
        expect(spanIds.has(evidence.spanId)).toBe(true);
      }
    }
  });

  it("produces a span-level diff that explains the replay", () => {
    const diff = bundle.comparison.diff;
    expect(diff.inputTokens.saved).toBeGreaterThan(0);
    expect(diff.inputTokens.savedPct).toBeGreaterThan(50);
    const retry = diff.findings.find((finding) => finding.key === "retry_storm");
    expect(retry).toEqual({ key: "retry_storm", before: 1, after: 0 });
    const lookup = diff.tools.find((tool) => tool.key === "lookup_order");
    expect(lookup?.after).toBeLessThan(lookup?.before ?? 0);
    expect(diff.toolErrors.after).toBe(0);
  });

  it("carries a second patient task with the same before/after shape", () => {
    const cheapest = bundle.extraTasks!.find((task) => task.id === "cheapest-book");
    expect(cheapest).toBeDefined();
    expect(cheapest!.buggy.findings.length).toBeGreaterThan(0);
    expect(cheapest!.fixed.findings).toHaveLength(0);
    expect(cheapest!.comparison.before.taskSuccess).toBe(false);
    expect(cheapest!.comparison.after.taskSuccess).toBe(true);
    expect(cheapest!.comparison.deltas.inputTokens).toBeLessThan(0);
  });

  it("carries the live Llama-3.1-8B pair so the console shows the run the post opens with", () => {
    const live = bundle.extraTasks!.find((task) => task.id === "live-llama8b");
    expect(live).toBeDefined();
    expect(live!.label).toBe("live Llama-3.1-8B");
    expect(live!.buggy.findings.map((finding) => finding.detector)).toEqual(["duplicate_tool_call"]);
    expect(live!.fixed.findings).toHaveLength(0);
    expect(live!.comparison.before.taskSuccess).toBe(false);
    expect(live!.comparison.after.taskSuccess).toBe(true);
    expect(live!.buggy.run.toolErrors).toBe(1);
    expect(live!.fixed.run.toolErrors).toBe(0);
  });
});

describe("markdown report", () => {
  const bundle = buildDemoBundle();

  it("renders findings, evidence span ids and the before/after table", () => {
    const md = renderMarkdown(bundle.buggy);
    for (const finding of bundle.buggy.findings) {
      expect(md).toContain(finding.title);
      expect(md).toContain(finding.evidence[0]!.spanId);
    }
    expect(md).toContain("Before / after");
    expect(md).toContain("task success");
  });
});
