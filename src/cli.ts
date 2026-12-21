#!/usr/bin/env node
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { parseArgs } from "node:util";
import { buildDemoBundle, loadTraceGraph } from "./analysis/demo.js";
import { analyzeGraph } from "./analysis/analyze.js";
import { renderMarkdown } from "./report/markdown.js";

const USAGE = `spanhound - trace forensics for AI agents

Usage:
  spanhound demo [--json] [--out <file>]
  spanhound analyze <trace.json> [--json] [--out <file>]
  spanhound replay [--json]

Examples:
  spanhound demo
  spanhound analyze fixtures/traces/shelfmate-damaged-return-buggy.json --out report.md
  spanhound replay --json
`;

function writeOut(path: string, content: string): void {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, content.endsWith("\n") ? content : `${content}\n`);
  console.error(`wrote ${path}`);
}

async function main(): Promise<void> {
  const { positionals, values } = parseArgs({
    allowPositionals: true,
    options: {
      json: { type: "boolean", default: false },
      out: { type: "string" },
      help: { type: "boolean", short: "h", default: false },
    },
  });

  const command = positionals[0];
  if (!command || values.help) {
    console.log(USAGE);
    return;
  }

  if (command === "demo") {
    const bundle = buildDemoBundle();
    const report = bundle.buggy;
    const text = values.json ? JSON.stringify(bundle, null, 2) : renderMarkdown(report);
    if (values.out) writeOut(values.out, text);
    else console.log(text);
    return;
  }

  if (command === "analyze") {
    const file = positionals[1];
    if (!file) {
      console.error("analyze needs a trace file\n");
      console.log(USAGE);
      process.exitCode = 2;
      return;
    }
    const graph = loadTraceGraph(file, { id: file.split("/").pop() ?? file });
    const report = analyzeGraph(graph);
    const text = values.json ? JSON.stringify(report, null, 2) : renderMarkdown(report);
    if (values.out) writeOut(values.out, text);
    else console.log(text);
    return;
  }

  if (command === "replay") {
    const { comparison } = buildDemoBundle();
    console.log(values.json ? JSON.stringify(comparison, null, 2) : comparison.verdict);
    return;
  }

  console.error(`unknown command "${command}"\n`);
  console.log(USAGE);
  process.exitCode = 2;
}

main().catch((error) => {
  console.error(error instanceof Error ? error.stack : String(error));
  process.exit(1);
});

export { join };
