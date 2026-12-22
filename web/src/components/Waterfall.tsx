import type { Finding, SpanView } from "../types";

export interface WaterfallProps {
  spans: SpanView[];
  highlight?: Set<string>;
  tags?: Record<string, string>;
  onSelect?: (spanId: string) => void;
  selectedSpanId?: string | null;
  maxRows?: number;
  animate?: boolean;
}

/** Tags the pathological spans of a run with the detector that flagged them. */
export function tagsFromFindings(findings: Finding[], spans: SpanView[] = []): Record<string, string> {
  const labels: Record<string, string> = {
    retry_storm: "retry loop",
    silent_empty_result: "empty result",
    context_bloat: "re-sent payload",
    duplicate_tool_call: "duplicate call",
    ignored_tool_error: "error ignored",
    ungrounded_claim: "ungrounded",
    truncated_context: "truncated",
  };
  const kindById = new Map(spans.map((span) => [span.spanId, span.kind]));
  const tags: Record<string, string> = {};
  for (const finding of findings) {
    const label = labels[finding.detector] ?? finding.detector;
    const preferred =
      finding.evidence.find((evidence) => kindById.get(evidence.spanId) === "tool") ??
      finding.evidence[0];
    if (preferred && !tags[preferred.spanId]) tags[preferred.spanId] = label;
  }
  return tags;
}

export function Waterfall({
  spans,
  highlight,
  tags = {},
  onSelect,
  selectedSpanId,
  maxRows,
  animate = true,
}: WaterfallProps) {
  const ordered = [...spans].sort((a, b) => a.startMs - b.startMs);
  const shown = maxRows ? ordered.slice(0, maxRows) : ordered;
  const start = Math.min(...ordered.map((s) => s.startMs));
  const end = Math.max(...ordered.map((s) => s.endMs), start + 1);
  const total = Math.max(1, end - start);

  return (
    <div className="wf" role={onSelect ? "group" : "list"} aria-label="Span waterfall">
      <div className="wf-grid" aria-hidden="true">
        <span />
        <span />
        <span />
        <span />
        <span />
      </div>
      {shown.map((span, index) => {
        const offset = ((span.startMs - start) / total) * 100;
        const width = Math.max(0.8, (span.durationMs / total) * 100);
        const isError =
          span.status === "error" || (span.kind === "tool" && span.summary.includes("error"));
        const isHit = highlight?.has(span.spanId) ?? false;
        const tag = tags[span.spanId];
        const className = [
          "wf-row",
          `k-${span.kind}`,
          isError ? "k-error" : "",
          isHit ? "is-hit" : "",
          selectedSpanId === span.spanId ? "is-hit" : "",
        ]
          .filter(Boolean)
          .join(" ");
        const content = (
          <>
            <span className="wf-label" title={span.name}>
              {span.kind === "agent" ? "agent" : span.kind === "model" ? "model" : span.kind === "tool" ? "tool" : span.op}
            </span>
            <span className="wf-track">
              <span
                className="wf-bar"
                style={{
                  left: `${offset}%`,
                  width: `${width}%`,
                  animationDelay: animate ? `${index * 24}ms` : undefined,
                  animationDuration: animate ? undefined : "0ms",
                }}
              />
              {tag ? <span className="wf-tag">{tag}</span> : null}
            </span>
            <span className="wf-time">{span.durationMs < 1 ? "<1" : Math.round(span.durationMs)}ms</span>
          </>
        );
        return onSelect ? (
          <button
            key={span.spanId}
            type="button"
            className={className}
            onClick={() => onSelect(span.spanId)}
            aria-label={`${span.kind} span ${span.name}, ${Math.round(span.durationMs)} milliseconds${isError ? ", error" : ""}`}
          >
            {content}
          </button>
        ) : (
          <div
            key={span.spanId}
            className={className}
            role="listitem"
            aria-label={`${span.kind} span ${span.name}, ${Math.round(span.durationMs)} milliseconds`}
          >
            {content}
          </div>
        );
      })}
      {maxRows && ordered.length > maxRows ? (
        <div className="wf-legend">
          <span>+ {ordered.length - maxRows} more spans in the console</span>
        </div>
      ) : null}
      <div className="wf-legend" aria-hidden="true">
        <span>
          <i className="lg-agent" /> agent
        </span>
        <span>
          <i className="lg-model" /> model
        </span>
        <span>
          <i className="lg-tool" /> tool
        </span>
        <span>
          <i className="lg-error" /> error
        </span>
      </div>
    </div>
  );
}
