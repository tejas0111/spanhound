/**
 * Converts a Sentry spool file into an OTel resourceSpans payload, so the
 * parser and detectors are exercised on both wire formats.
 *
 *   npx tsx scripts/to-otel.ts fixtures/traces/x.json fixtures/eval/x.otel.json
 */
import { readFileSync, writeFileSync } from "node:fs";
import { parseArgs } from "node:util";
import { parseTrace } from "../src/trace/parse.js";

const { positionals } = parseArgs({ allowPositionals: true });
const [input, output] = positionals;
if (!input || !output) {
  console.error("usage: npx tsx scripts/to-otel.ts <sentry-spool.json> <out.otel.json>");
  process.exit(2);
}

const parsed = parseTrace(readFileSync(input, "utf8"));
if (!parsed.ok) throw new Error(parsed.error.message);

const spans = parsed.value.map((span) => ({
  traceId: span.traceId,
  spanId: span.spanId,
  ...(span.parentSpanId ? { parentSpanId: span.parentSpanId } : {}),
  name: span.name,
  startTimeUnixNano: String(Math.round(span.startMs * 1e6)),
  endTimeUnixNano: String(Math.round(span.endMs * 1e6)),
  status: { code: span.status === "error" ? 2 : 1 },
  attributes: Object.entries(span.attributes).map(([key, value]) => ({
    key,
    value:
      typeof value === "number"
        ? { doubleValue: value }
        : typeof value === "boolean"
          ? { boolValue: value }
          : { stringValue: value === null ? "" : String(value) },
  })),
}));

writeFileSync(
  output,
  `${JSON.stringify({ resourceSpans: [{ scopeSpans: [{ spans }] }] }, null, 2)}\n`,
);
console.log(`wrote ${output} (${spans.length} spans)`);
