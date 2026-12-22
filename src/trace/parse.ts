import type {
  AttributeValue,
  ParseError,
  Result,
  SpanRecord,
} from "./types.js";

type Obj = Record<string, unknown>;

function isObj(v: unknown): v is Obj {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

function str(v: unknown): string | undefined {
  return typeof v === "string" && v.length > 0 ? v : undefined;
}

/** Normalize a single attribute value (plain, OTel AnyValue, or array). */
export function normalizeAttrValue(v: unknown): AttributeValue | undefined {
  if (v === null) return null;
  if (typeof v === "string" || typeof v === "number" || typeof v === "boolean") {
    return v;
  }
  if (Array.isArray(v)) {
    const parts = v
      .map((item) => normalizeAttrValue(item))
      .map((item) => (item === null || item === undefined ? "" : String(item)));
    return parts.join(",");
  }
  if (isObj(v)) {
    for (const key of ["stringValue", "intValue", "doubleValue", "boolValue"]) {
      if (key in v) return normalizeAttrValue(v[key]);
    }
    if ("arrayValue" in v && isObj(v.arrayValue)) {
      return normalizeAttrValue(v.arrayValue.values);
    }
    try {
      return JSON.stringify(v);
    } catch {
      return String(v);
    }
  }
  return undefined;
}

/** Normalize Sentry `data` or OTel attribute lists into a flat primitive map. */
export function normalizeAttrs(raw: unknown): Record<string, AttributeValue> {
  const out: Record<string, AttributeValue> = {};
  if (Array.isArray(raw)) {
    for (const item of raw) {
      if (!isObj(item) || typeof item.key !== "string") continue;
      const value = normalizeAttrValue(isObj(item.value) ? item.value : item);
      if (value !== undefined) out[item.key] = value;
    }
    return out;
  }
  if (isObj(raw)) {
    for (const [key, value] of Object.entries(raw)) {
      const normalized = normalizeAttrValue(value);
      if (normalized !== undefined) out[key] = normalized;
    }
  }
  return out;
}

/**
 * Convert a timestamp in seconds, ms, micros or nanos (number or numeric string),
 * or an ISO date string, to epoch milliseconds.
 */
export function toEpochMs(v: unknown): number | undefined {
  if (typeof v === "number" && Number.isFinite(v)) {
    if (v > 1e17) return v / 1e6; // nanos
    if (v > 1e14) return v / 1e3; // micros
    if (v > 1e11) return v; // ms
    return v * 1000; // seconds
  }
  if (typeof v === "string") {
    if (/^\d+(\.\d+)?$/.test(v)) return toEpochMs(Number(v));
    const parsed = Date.parse(v);
    if (!Number.isNaN(parsed)) return parsed;
  }
  return undefined;
}

function normalizeStatus(raw: unknown): SpanRecord["status"] {
  if (typeof raw === "object" && raw !== null) {
    const code = (raw as { code?: unknown }).code;
    if (code === 2 || code === "2" || code === "ERROR") return "error";
    if (code === 1 || code === 0 || code === "1" || code === "0") return "ok";
    return "unknown";
  }
  if (typeof raw !== "string") return "unknown";
  const s = raw.toLowerCase();
  if (s === "ok" || s === "unset" || s === "success") return "ok";
  if (s === "error" || s.includes("error") || s === "internal_error" || s === "invalid_argument") {
    return "error";
  }
  return "unknown";
}

/** Parse one Sentry/OTel-ish span object. Returns undefined if it isn't span-shaped. */
export function parseSpanObject(o: Obj): SpanRecord | undefined {
  const spanId = str(o.span_id) ?? str(o.spanId) ?? str(o.id);
  const startMs = toEpochMs(
    o.start_timestamp ?? o.startTimestamp ?? o.start_time ?? o.startTimeUnixNano ?? o.start,
  );
  const endMs = toEpochMs(
    o.timestamp ?? o.end_timestamp ?? o.endTimestamp ?? o.end_time ?? o.endTimeUnixNano ?? o.end,
  );
  if (!spanId || startMs === undefined) return undefined;
  const attrs = normalizeAttrs(o.data ?? o.attributes);
  const op = str(o.op) ?? str(o["sentry.op"]) ?? str(attrs["sentry.op"]) ?? str(o.name) ?? "";
  const operationName = attrs["gen_ai.operation.name"];
  const name =
    str(o.description) ??
    str(o.name) ??
    (typeof operationName === "string" ? `${operationName} span` : op);
  const parentSpanId =
    str(o.parent_span_id) ?? str(o.parentSpanId) ?? str(o.parentId) ?? undefined;
  const traceId = str(o.trace_id) ?? str(o.traceId) ?? spanId;
  const status = normalizeStatus(o.status ?? o.statusCode ?? attrs["otel.status_code"]);
  return {
    spanId,
    ...(parentSpanId ? { parentSpanId } : {}),
    traceId,
    op,
    name,
    startMs,
    endMs: endMs !== undefined && endMs >= startMs ? endMs : startMs,
    status,
    attributes: attrs,
  };
}

function collectFromItems(items: unknown[]): SpanRecord[] {
  const spans: SpanRecord[] = [];
  for (const item of items) {
    if (!isObj(item)) continue;
    // Envelope item wrappers: { type: "span", payload: {...} } or the span itself.
    const payload = isObj(item.payload) ? item.payload : item;
    const span = parseSpanObject(payload);
    if (span) spans.push(span);
    // Transaction items nest spans.
    if (Array.isArray(payload.spans)) spans.push(...collectFromItems(payload.spans));
  }
  return spans;
}

function collectFromOtel(container: unknown): SpanRecord[] {
  const spans: SpanRecord[] = [];
  if (!isObj(container)) return spans;
  const resourceSpans = container.resourceSpans;
  if (!Array.isArray(resourceSpans)) return spans;
  for (const rs of resourceSpans) {
    if (!isObj(rs)) continue;
    const scopeSpans = rs.scopeSpans ?? rs.instrumentationLibrarySpans;
    if (!Array.isArray(scopeSpans)) continue;
    for (const ss of scopeSpans) {
      if (!isObj(ss) || !Array.isArray(ss.spans)) continue;
      spans.push(...collectFromItems(ss.spans));
    }
  }
  return spans;
}

function dedupe(spans: SpanRecord[]): SpanRecord[] {
  const byId = new Map<string, SpanRecord>();
  for (const span of spans) {
    const existing = byId.get(span.spanId);
    // Keep the richer record (more attributes).
    if (!existing || Object.keys(span.attributes).length > Object.keys(existing.attributes).length) {
      byId.set(span.spanId, span);
    }
  }
  return [...byId.values()].sort((a, b) => a.startMs - b.startMs);
}

/**
 * Parse a trace from any of: Spanhound export, Sentry envelope spool, Sentry
 * transaction/span JSON, OTel resourceSpans, or a bare span array.
 */
export function parseTrace(input: unknown): Result<SpanRecord[], ParseError> {
  let data = input;
  if (typeof data === "string") {
    try {
      data = JSON.parse(data);
    } catch (error) {
      return {
        ok: false,
        error: { code: "invalid_json", message: (error as Error).message },
      };
    }
  }

  let raw: SpanRecord[] = [];
  if (Array.isArray(data)) {
    raw = collectFromItems(data);
  } else if (isObj(data)) {
    raw = collectFromOtel(data);
    if (raw.length === 0) {
      if (Array.isArray(data.items)) raw = collectFromItems(data.items);
      else if (Array.isArray(data.spans)) raw = collectFromItems(data.spans);
      else if (isObj(data.transaction)) raw = collectFromItems([data.transaction]);
      else {
        const single = parseSpanObject(data);
        if (single) raw = [single];
      }
    }
  }

  const spans = dedupe(raw);
  if (spans.length === 0) {
    return {
      ok: false,
      error: {
        code: "unrecognized_shape",
        message:
          "No spans found. Expected a Sentry span/transaction, an envelope spool, an OTel resourceSpans payload, or a span array.",
      },
    };
  }
  return { ok: true, value: spans };
}
