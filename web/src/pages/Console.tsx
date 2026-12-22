import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { analyzeTrace, getDemo } from "../api";
import { Severity } from "../components/FindingCard";
import { Waterfall, tagsFromFindings } from "../components/Waterfall";
import type { AnalysisReport, RunEntry, SpanView, TraceDiff } from "../types";

type MobileTab = "run" | "findings" | "evidence";

function counterpartKey(key: string): string | undefined {
  if (key === "buggy") return "fixed";
  if (key === "fixed") return "buggy";
  if (key === "self-before") return "self-after";
  if (key === "self-after") return "self-before";
  if (key.endsWith("-buggy")) return `${key.slice(0, -"buggy".length)}fixed`;
  if (key.endsWith("-fixed")) return `${key.slice(0, -"fixed".length)}buggy`;
  return undefined;
}

function entryFromReport(
  report: AnalysisReport,
  taskSuccess: boolean,
  kind: RunEntry["kind"],
  label: string,
  key: string,
): RunEntry {
  return { report, taskSuccess, kind, label, key };
}

function Metrics({
  report,
  taskSuccess,
  audit = false,
}: {
  report: AnalysisReport;
  taskSuccess: boolean;
  audit?: boolean;
}) {
  return (
    <div className="metrics" style={{ marginBottom: 16 }}>
      <div className="metric">
        <span className="metric-label">Input tokens</span>
        <div className="metric-value">{report.run.inputTokens.toLocaleString()}</div>
      </div>
      <div className="metric">
        <span className="metric-label">Model calls</span>
        <div className="metric-value">
          {report.run.modelCalls}
          <small> / {report.run.toolCalls} tools</small>
        </div>
      </div>
      <div className="metric">
        <span className="metric-label">Tool errors</span>
        <div className="metric-value" style={{ color: report.run.toolErrors ? "#f0a08c" : undefined }}>
          {report.run.toolErrors}
        </div>
      </div>
      <div className="metric">
        <span className="metric-label">Findings · {audit ? "audit" : "task"}</span>
        <div className="metric-value">
          {report.score.total}
          <small className={taskSuccess ? "pass" : "fail"}>
            {" "}
            {audit ? (taskSuccess ? "CLEAN" : "DIRTY") : taskSuccess ? "PASS" : "FAIL"}
          </small>
        </div>
      </div>
    </div>
  );
}

function SpanInspector({
  span,
  onClose,
  closeRef,
}: {
  span: SpanView;
  onClose: () => void;
  closeRef?: React.RefObject<HTMLButtonElement | null>;
}) {
  return (
    <div className="panel" style={{ marginBottom: 16 }}>
      <div className="panel-head">
        <span>
          Span <strong>{span.spanId}</strong>
        </span>
        <button ref={closeRef} type="button" className="btn" style={{ padding: "2px 8px", fontSize: 10 }} onClick={onClose}>
          Close ✕
        </button>
      </div>
      <div className="panel-body" style={{ fontFamily: "var(--mono)", fontSize: 11 }}>
        <div style={{ marginBottom: 8 }}>
          <span className="tag">{span.kind}</span>{" "}
          <span className="tag tag-signal">{span.status}</span>{" "}
          <span className="muted">{span.durationMs} ms</span>
        </div>
        <div style={{ marginBottom: 8 }}>{span.name}</div>
        {Object.entries(span.attributes).map(([key, value]) => (
          <div key={key} style={{ borderTop: "1px dotted var(--console-rule)", padding: "4px 0" }}>
            <div style={{ color: "var(--console-60)", fontSize: 9, textTransform: "uppercase" }}>{key}</div>
            <div style={{ overflowWrap: "anywhere", color: "var(--console-ink)" }}>{value}</div>
          </div>
        ))}
      </div>
    </div>
  );
}

function TraceDiffPanel({ diff }: { diff: TraceDiff }) {
  const signed = (pct: number) => (pct === 0 ? "0%" : pct > 0 ? `-${pct}%` : `+${Math.abs(pct)}%`);
  const row = (label: string, before: number, after: number, suffix?: string) => (
    <div className="compare-row" key={label}>
      <span>{label}</span>
      <span>
        {before.toLocaleString()} → {after.toLocaleString()}{" "}
        <span className={after <= before ? "pass" : "fail"}>{suffix ?? (after <= before ? "better" : "worse")}</span>
      </span>
    </div>
  );
  return (
    <div className="panel" style={{ marginBottom: 16 }}>
      <div className="panel-head">
        <span>
          <span className="dot" /> Trace diff
        </span>
        <span>same task · patched config</span>
      </div>
      <div className="panel-body" style={{ fontFamily: "var(--mono)", fontSize: 11 }}>
        {row(
          "input tokens",
          diff.inputTokens.before,
          diff.inputTokens.after,
          signed(diff.inputTokens.savedPct),
        )}
        {row("model calls", diff.modelCalls.before, diff.modelCalls.after)}
        {row("tool errors", diff.toolErrors.before, diff.toolErrors.after)}
        {row("steps", diff.steps.before, diff.steps.after)}
        <div className="metric-label" style={{ marginTop: 12 }}>
          Findings resolved
        </div>
        {diff.findings.length === 0 ? <div className="muted">none</div> : null}
        {diff.findings.map((finding) => (
          <div className="compare-row" key={finding.key}>
            <span>{finding.key}</span>
            <span>
              {finding.before} →{" "}
              <span className={finding.after === 0 ? "pass" : "fail"}>{finding.after}</span>
            </span>
          </div>
        ))}
        <div className="metric-label" style={{ marginTop: 12 }}>
          Tool calls
        </div>
        {diff.tools.map((tool) => (
          <div className="compare-row" key={tool.key}>
            <span>{tool.key}</span>
            <span>
              {tool.before} → {tool.after}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

export function Console() {
  const [runs, setRuns] = useState<RunEntry[]>([]);
  const [selectedKey, setSelectedKey] = useState<string>();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string>();
  const [activeFindingId, setActiveFindingId] = useState<string>();
  const [selectedSpanId, setSelectedSpanId] = useState<string>();
  const [mobileTab, setMobileTab] = useState<MobileTab>("run");
  const [uploadError, setUploadError] = useState<string>();
  const [uploading, setUploading] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);
  const sideRef = useRef<HTMLElement>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const lastTriggerRef = useRef<HTMLElement | null>(null);

  const load = useCallback(() => {
    setLoading(true);
    setError(undefined);
    getDemo()
      .then((bundle) => {
        const entries = [
          entryFromReport(bundle.buggy, bundle.comparison.before.taskSuccess, "broken", "broken config", "buggy"),
          entryFromReport(bundle.fixed, bundle.comparison.after.taskSuccess, "fixed", "fixed config", "fixed"),
        ];
        if (bundle.selfAudit) {
          entries.push(
            entryFromReport(bundle.selfAudit.before, false, "self", "investigator · before", "self-before"),
            entryFromReport(bundle.selfAudit.after, true, "self", "investigator · after", "self-after"),
          );
        }
        for (const extra of bundle.extraTasks ?? []) {
          entries.push(
            entryFromReport(extra.buggy, extra.comparison.before.taskSuccess, "broken", `${extra.label} · broken`, `${extra.id}-buggy`),
            entryFromReport(extra.fixed, extra.comparison.after.taskSuccess, "fixed", `${extra.label} · fixed`, `${extra.id}-fixed`),
          );
        }
        setRuns(entries);
        setSelectedKey((current) => current ?? "buggy");
      })
      .catch((err: unknown) => setError(err instanceof Error ? err.message : String(err)))
      .finally(() => setLoading(false));
  }, []);

  useEffect(load, [load]);

  const entry = runs.find((run) => run.key === selectedKey) ?? runs[0];
  const report = entry?.report;
  const activeFinding = report?.findings.find((finding) => finding.id === activeFindingId);
  const selectedSpan = report?.spans.find((span) => span.spanId === selectedSpanId);
  const highlight = useMemo(
    () => new Set(activeFinding?.evidence.map((evidence) => evidence.spanId) ?? []),
    [activeFinding],
  );
  const tags = useMemo(
    () => (report ? tagsFromFindings(report.findings, report.spans) : {}),
    [report],
  );

  useEffect(() => {
    if (selectedSpanId) closeButtonRef.current?.focus();
  }, [selectedSpanId]);

  const closeInspector = () => {
    setSelectedSpanId(undefined);
    window.setTimeout(() => {
      const trigger = lastTriggerRef.current;
      if (trigger && trigger.isConnected && trigger.offsetParent !== null) trigger.focus();
      else document.querySelector<HTMLElement>(".side-finding-head")?.focus();
    }, 0);
  };

  const selectRun = (key: string) => {
    setSelectedKey(key);
    setActiveFindingId(undefined);
    setSelectedSpanId(undefined);
    setMobileTab("run");
  };

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (target && ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName)) return;
      const findings = report?.findings ?? [];
      if (event.key === "j" || event.key === "k") {
        // Character shortcuts must not fire globally (WCAG 2.1.4): only while the findings panel has focus.
        const active = document.activeElement;
        if (!sideRef.current || !active || !sideRef.current.contains(active)) return;
        if (findings.length === 0) return;
        event.preventDefault();
        const index = findings.findIndex((finding) => finding.id === activeFindingId);
        const next = event.key === "j" ? Math.min(findings.length - 1, index + 1) : Math.max(0, index - 1);
        setActiveFindingId(findings[next]?.id);
        setMobileTab("findings");
      } else if (event.key === "Enter" && activeFindingId) {
        setMobileTab("findings");
      } else if (event.key === "Escape") {
        if (selectedSpanId) closeInspector();
        else {
          setActiveFindingId(undefined);
          setMobileTab("run");
        }
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [report, activeFindingId, selectedSpanId]);

  const onFile = async (file: File) => {
    setUploading(true);
    setUploadError(undefined);
    try {
      const trace = JSON.parse(await file.text()) as unknown;
      const analyzed = await analyzeTrace(trace);
      const created = entryFromReport(analyzed, false, "custom", file.name, `custom-${Date.now()}`);
      setRuns((current) => [created, ...current]);
      setSelectedKey(created.key);
      setActiveFindingId(undefined);
      setSelectedSpanId(undefined);
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : String(err));
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="console-page">
      <div className="sr-only" aria-live="polite">
        {activeFinding
          ? `Finding ${activeFinding.title}. Its evidence spans are highlighted in the waterfall.`
          : ""}
      </div>
      <div className="console-bar">
        <span style={{ color: "var(--console-ink)" }}>Spanhound console</span>
        <span className="spacer" />
        <label htmlFor="run-select" className="sr-only">
          Select run
        </label>
        <select
          id="run-select"
          value={entry?.key ?? ""}
          onChange={(event) => selectRun(event.target.value)}
          disabled={runs.length === 0}
        >
          {runs.map((run) => (
            <option key={run.key} value={run.key}>
              {run.label} · {run.report.run.inputTokens.toLocaleString()} tok
            </option>
          ))}
        </select>
        <span className="kbd-hint" aria-label="Keyboard shortcuts">
          <span>
            <kbd>j</kbd>/<kbd>k</kbd> findings
          </span>
          <span>
            <kbd>esc</kbd> reset
          </span>
        </span>
      </div>

      <div className="console-grid">
        <aside className="rail" aria-label="Runs">
          <div className="rail-title">Runs</div>
          {runs.map((run) => (
            <button
              key={run.key}
              type="button"
              className={`rail-item ${run.key === entry?.key ? "active" : ""}`}
              onClick={() => selectRun(run.key)}
            >
              {run.label}
              <small>
                {run.report.run.patient} · {run.report.score.total} findings
              </small>
            </button>
          ))}
          <button
            type="button"
            className="rail-item"
            onClick={() => fileInput.current?.click()}
            disabled={uploading}
          >
            {uploading ? "analyzing…" : "+ import trace"}
            <small>json · sentry · otel</small>
          </button>
          <input
            ref={fileInput}
            type="file"
            accept="application/json,.json"
            className="sr-only"
            tabIndex={-1}
            aria-label="Import a trace JSON file"
            onChange={(event) => {
              const file = event.target.files?.[0];
              if (file) void onFile(file);
              event.target.value = "";
            }}
          />
          {uploadError ? (
            <div style={{ padding: "8px 16px", fontSize: 10, color: "#f0a08c" }}>{uploadError}</div>
          ) : null}
        </aside>

        <div className="console-tabs" aria-label="Console panels">
          {(["run", "findings", "evidence"] as const).map((tab) => (
            <button
              key={tab}
              type="button"
              aria-pressed={mobileTab === tab}
              className={mobileTab === tab ? "active" : ""}
              onClick={() => setMobileTab(tab)}
            >
              {tab}
            </button>
          ))}
        </div>

        <main id="main" className={`console-main ${mobileTab !== "run" ? "hide-mobile" : ""}`} aria-label="Run detail">
          {loading ? (
            <div className="panel">
              <div className="panel-head">
                <span>Loading run</span>
                <span>···</span>
              </div>
              <div className="panel-body">
                {Array.from({ length: 10 }, (_, index) => (
                  <div key={index} className="skeleton" style={{ width: `${35 + ((index * 13) % 60)}%` }} />
                ))}
              </div>
            </div>
          ) : error ? (
            <div className="error-state">
              <strong>Could not load the demo runs.</strong>
              {error}
              <div className="mt4">
                <button type="button" className="btn" onClick={load}>
                  Retry
                </button>
              </div>
            </div>
          ) : !entry || !report ? (
            <div className="empty">
              <strong>No run loaded</strong>
              Import a trace JSON file from the rail, or start the API with `npm run dev`.
            </div>
          ) : (
            <>
              {entry.kind === "fixed" && report.comparison ? (
                <div className="banner" role="status">
                  <span>Replay with fix applied · {report.comparison.verdict}</span>
                  <button type="button" className="btn" style={{ padding: "2px 8px" }} onClick={() => selectRun(counterpartKey(entry.key) ?? "buggy")}>
                    Back to the broken run
                  </button>
                </div>
              ) : null}
              {entry.kind === "broken" ? (
                <div className="banner signal" role="status">
                  <span>
                    This run looks healthy and produced an unsupported answer. {report.findings.length} findings below.
                  </span>
                  <button type="button" className="btn" style={{ padding: "2px 8px" }} onClick={() => selectRun(counterpartKey(entry.key) ?? "fixed")}>
                    Replay with fix →
                  </button>
                </div>
              ) : null}
              {entry.kind === "custom" ? (
                <div className="banner" role="status">
                  <span>Imported trace · analyzed in this session · task success not evaluated</span>
                </div>
              ) : null}

              {entry.kind === "self" ? (
                <div className={`banner ${entry.key === "self-before" ? "signal" : ""}`} role="status">
                  <span>
                    Self-audit · Spanhound analyzing its own investigator run
                    {entry.key === "self-after"
                      ? " after the fixes: observation budget, compact tool output, evidence-based context matching."
                      : ": a duplicate detector pass and one payload re-sent on every turn."}
                  </span>
                  <button
                    type="button"
                    className="btn"
                    style={{ padding: "2px 8px" }}
                    onClick={() => selectRun(counterpartKey(entry.key) ?? "self-after")}
                  >
                    {entry.key === "self-before" ? "See the fixed audit →" : "Back to the first audit"}
                  </button>
                </div>
              ) : null}

              <Metrics
                report={report}
                taskSuccess={entry.taskSuccess}
                audit={entry.kind === "self"}
              />

              <div className="panel">
                <div className="panel-head">
                  <span>
                    <span className="dot" /> Waterfall · {report.run.patient}
                  </span>
                  <span>{report.spans.length} spans</span>
                </div>
                <div className="panel-body">
                  <p style={{ fontFamily: "var(--mono)", fontSize: 11, color: "var(--console-60)", marginTop: 0 }}>
                    Task:{" "}
                    {report.run.task.length > 220
                      ? `${report.run.task.slice(0, 220)}…`
                      : report.run.task}
                  </p>
                  <Waterfall
                    spans={report.spans}
                    highlight={highlight}
                    tags={tags}
                    selectedSpanId={selectedSpanId}
                    onSelect={(spanId) => {
                      lastTriggerRef.current = document.activeElement as HTMLElement | null;
                      setSelectedSpanId(spanId);
                      setMobileTab("evidence");
                    }}
                  />
                </div>
                <div className="panel-foot">
                  <span>
                    wall {report.run.wallMs} ms · model {report.run.model}
                  </span>
                  <span>
                    waste {Math.round(report.score.tokenWasteShare * 100)}% · {report.findings.length} findings
                  </span>
                </div>
              </div>

              {report.run.finalAnswer ? (
                <div className="panel" style={{ marginTop: 16 }}>
                  <div className="panel-head">
                    <span>Agent answer</span>
                    <span>{entry.kind === "self" ? "investigator narrative" : "final response"}</span>
                  </div>
                  <div
                    className="panel-body"
                    style={{
                      fontFamily: "var(--mono)",
                      fontSize: 12,
                      whiteSpace: "pre-wrap",
                      color: "var(--console-ink)",
                    }}
                  >
                    {report.run.finalAnswer}
                  </div>
                </div>
              ) : null}
            </>
          )}
        </main>

        <aside
          ref={sideRef}
          className={`console-side ${mobileTab !== "run" ? "mobile-open" : ""}`}
          aria-label="Findings and evidence"
        >
          {selectedSpan ? (
            <SpanInspector span={selectedSpan} onClose={closeInspector} closeRef={closeButtonRef} />
          ) : null}

          {entry?.kind === "fixed" && report?.comparison?.diff ? (
            <TraceDiffPanel diff={report.comparison.diff} />
          ) : null}

          {report ? (
            <>
              <div className="panel-head" style={{ padding: "0 0 8px" }}>
                <span>
                  Findings <strong>{report.findings.length}</strong>
                </span>
                <span>ranked</span>
              </div>
              {report.findings.length === 0 ? (
                <div className="empty" style={{ padding: 24 }}>
                  <strong>No findings</strong>
                  Every detector is clean on this run.
                </div>
              ) : null}
              {report.findings.map((finding, index) => {
                const active = finding.id === activeFindingId;
                return (
                  <div key={finding.id} className={`side-finding ${active ? "active" : ""}`}>
                    <button
                      type="button"
                      className="side-finding-head"
                      aria-expanded={active}
                      onClick={() => setActiveFindingId(active ? undefined : finding.id)}
                    >
                      <span className="rank" style={{ borderColor: "var(--console-rule)", color: "var(--console-ink)" }}>
                        {String(index + 1).padStart(2, "0")}
                      </span>
                      <span>
                        <span className="side-finding-title">{finding.title}</span>
                        <span className="side-finding-sub">
                          S{finding.severity}/5 · score {Math.round(finding.score)} · {finding.detector}
                        </span>
                      </span>
                    </button>
                    {active ? (
                      <div className="side-finding-body">
                        <div style={{ marginBottom: 8 }}>
                          <Severity value={finding.severity} />
                        </div>
                        <p style={{ margin: "0 0 8px" }}>{finding.explanation}</p>
                        {finding.evidence.map((evidence, evidenceIndex) => (
                          <button
                            key={`${evidence.spanId}-${evidenceIndex}`}
                            type="button"
                            className="ev-row"
                            style={{ width: "100%", background: "none", border: 0, textAlign: "left" }}
                            onClick={() => {
                              lastTriggerRef.current = document.activeElement as HTMLElement | null;
                              setSelectedSpanId(evidence.spanId);
                              setMobileTab("evidence");
                            }}
                          >
                            <span className="ev-span">{evidence.spanId}</span>
                            <span>
                              <span className="ev-quote">{evidence.quote}</span>
                              {evidence.metric ? <span className="ev-metric">{evidence.metric}</span> : null}
                            </span>
                          </button>
                        ))}
                        {finding.fix ? (
                          <div className="fix">
                            <div className="fix-label">Fix · {finding.fix.kind}</div>
                            <div className="fix-title">{finding.fix.summary}</div>
                            <p>{finding.fix.detail}</p>
                          </div>
                        ) : null}
                      </div>
                    ) : null}
                  </div>
                );
              })}
              {entry?.kind !== "custom" ? (
                <div style={{ marginTop: 16, fontSize: 11, color: "var(--console-60)", fontFamily: "var(--mono)" }}>
                  Investigated by Spanhound ·{" "}
                  <Link to="/docs#sentry" style={{ color: "var(--amber)" }}>
                    how this is traced
                  </Link>
                </div>
              ) : null}
            </>
          ) : null}
        </aside>
      </div>
    </div>
  );
}
