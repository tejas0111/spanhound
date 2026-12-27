import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import * as Sentry from "@sentry/node";

export interface TelemetryOptions {
  /** Real Sentry DSN. When absent, spans are captured to the local spool instead. */
  dsn?: string;
  spoolDir: string;
  runId: string;
  agentName: string;
  conversationId?: string;
  environment?: string;
  release?: string;
  /** Disable all telemetry (tests that don't care). */
  enabled?: boolean;
}

export interface CapturedSpan {
  span_id?: string;
  trace_id?: string;
  parent_span_id?: string;
  /** v1 span shape. */
  op?: string;
  description?: string;
  timestamp?: number | string;
  data?: Record<string, unknown>;
  /** v11 streaming span shape (standalone `span` envelope items). */
  name?: string;
  attributes?: Record<string, unknown>;
  start_timestamp?: number | string;
  end_timestamp?: number | string;
  is_segment?: boolean;
  status?: string;
  [key: string]: unknown;
}

export interface TelemetryHandle {
  mode: "sentry" | "spool" | "off";
  runId: string;
  captured: CapturedSpan[];
  envelopeItems: Array<{ type: string; payload: unknown }>;
  flush(): Promise<void>;
  shutdown(): Promise<void>;
}

/** Routes and spans that must never be sampled away: the whole agent run hangs off them. */
export interface SamplingContext {
  name?: string;
  attributes?: Record<string, unknown>;
  inheritOrSampleWith?: (fallback: number) => number;
}

/**
 * Sentry's recommended strategy for agents: head sampling decides once at the
 * root, so the root of an AI request must be kept at 100%. Everything else
 * inherits the parent decision or falls back to 20%.
 */
export function agentTracesSampler(context: SamplingContext): number {
  if (context.attributes?.["gen_ai.operation.name"]) return 1;
  if (context.name && /\/(api\/(analyze|replay|demo|runs)|invoke_agent)/.test(context.name)) {
    return 1;
  }
  if (context.name && /forensics/i.test(context.name)) return 1;
  if (context.inheritOrSampleWith) return context.inheritOrSampleWith(0.2);
  return 0.2;
}

/** Placeholder accepted by the SDK so the transport pipeline runs without a real project. */
const SPOOL_DSN = "https://public@spool.spanhound.invalid/1";

let activeHandle: TelemetryHandle | undefined;

class SpoolTransport {
  constructor(private readonly handle: TelemetryHandle) {}

  send(envelope: unknown): PromiseLike<{ statusCode: number }> {
    const visit = (node: unknown): void => {
      if (!Array.isArray(node)) return;
      const header = node[0];
      if (
        node.length === 2 &&
        header &&
        typeof header === "object" &&
        !Array.isArray(header) &&
        typeof (header as Record<string, unknown>).type === "string"
      ) {
        const type = (header as Record<string, unknown>).type as string;
        const payload = node[1];
        this.handle.envelopeItems.push({ type, payload });
        if (type === "span" || type === "transaction") {
          const span = payload as CapturedSpan;
          // beforeSendSpan already captured spans; keep one copy per span id.
          const duplicate = span.span_id
            ? this.handle.captured.some((item) => item.span_id === span.span_id)
            : false;
          if (!duplicate) this.handle.captured.push(span);
        }
        return;
      }
      for (const child of node) visit(child);
    };
    visit(envelope);
    return Promise.resolve({ statusCode: 200 });
  }

  flush(): PromiseLike<boolean> {
    return Promise.resolve(true);
  }
}

/**
 * Initialize Sentry for one run. With a DSN, spans go to Sentry. Without one,
 * a placeholder DSN plus a file transport captures the exact same envelopes
 * locally, so the instrumentation path is identical in both modes.
 */
export function initTelemetry(options: TelemetryOptions): TelemetryHandle {
  const handle: TelemetryHandle = {
    mode: options.enabled === false ? "off" : options.dsn ? "sentry" : "spool",
    runId: options.runId,
    captured: [],
    envelopeItems: [],
    async flush() {
      await Sentry.flush(2000);
      // Always keep a local spool copy: the console, replay and self-audit read it,
      // whether or not the same envelopes were also delivered to Sentry.
      writeSpool(handle, options);
      // Free the payloads; the spool file keeps the full history.
      handle.captured.length = 0;
      handle.envelopeItems.length = 0;
    },
    async shutdown() {
      await Sentry.close(2000);
      activeHandle = undefined;
    },
  };

  if (handle.mode === "off") return handle;

  // A run id identifies one run: start its spool file fresh. Within a process,
  // later flushes append to it. This also applies with a real DSN, where the
  // spool is the local audit copy of what was sent.
  mkdirSync(options.spoolDir, { recursive: true });
  rmSync(join(options.spoolDir, `${options.runId}.json`), { force: true });

  Sentry.init({
    dsn: options.dsn ?? SPOOL_DSN,
    environment: options.environment ?? process.env.NODE_ENV ?? "development",
    release: options.release,
    // With a real DSN, keep 100% of agent runs and sample other traffic.
    // The local spool is a demo: it keeps everything so the fixture is complete.
    ...(options.dsn
      ? {
          tracesSampler: (context) =>
            agentTracesSampler({
              name: context.name,
              attributes: context.attributes,
              inheritOrSampleWith: context.inheritOrSampleWith,
            }),
        }
      : { tracesSampleRate: 1 }),
    sampleRate: 1,
    ...(handle.mode === "spool"
      ? { transport: () => new SpoolTransport(handle) }
      : {}),
    beforeSendSpan(span) {
      handle.captured.push(span as unknown as CapturedSpan);
      return span;
    },
  });

  Sentry.setTag("spanhound.run_id", options.runId);
  Sentry.setConversationId(options.conversationId ?? options.runId);
  Sentry.setUser({ id: "demo-user", username: "spanhound-demo" });

  activeHandle = handle;
  return handle;
}

function writeSpool(handle: TelemetryHandle, options: TelemetryOptions): void {
  mkdirSync(options.spoolDir, { recursive: true });
  const file = join(options.spoolDir, `${options.runId}.json`);
  let previous: unknown[] = [];
  try {
    const existing = JSON.parse(readFileSync(file, "utf8")) as { items?: unknown[] };
    previous = existing.items ?? [];
  } catch {
    // first flush
  }
  const items = [...previous, ...handle.captured.map((payload) => ({ type: "span", payload }))];
  writeFileSync(
    file,
    `${JSON.stringify(
      {
        version: 1,
        runId: options.runId,
        agentName: options.agentName,
        capturedAt: new Date().toISOString(),
        source: options.dsn ? "sentry-dsn" : "local-spool",
        items,
      },
      null,
      2,
    )}\n`,
  );
}

export function currentTelemetry(): TelemetryHandle | undefined {
  return activeHandle;
}

export { Sentry };
