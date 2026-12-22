import { useDemo } from "../hooks";
import type { AnalysisReport } from "../types";
import { Waterfall, tagsFromFindings } from "./Waterfall";

function TraceCard({ report }: { report: AnalysisReport }) {
  const tags = tagsFromFindings(report.findings, report.spans);
  return (
    <div className="panel">
      <div className="panel-head">
        <span>
          <span className="dot" />
          Run / {report.run.id.replace("shelfmate-damaged-return-", "")}
        </span>
        <span>{report.run.patient}</span>
      </div>
      <div className="panel-body">
        <Waterfall spans={report.spans} tags={tags} maxRows={10} />
        {report.findings[0] ? (
          <div
            style={{
              display: "flex",
              gap: 10,
              alignItems: "baseline",
              flexWrap: "wrap",
              borderTop: "1px solid var(--rule)",
              marginTop: 12,
              paddingTop: 10,
            }}
          >
            <span className="tag tag-signal">
              S{report.findings[0].severity} · {report.findings[0].detector.replace(/_/g, " ")}
            </span>
            <span style={{ fontFamily: "var(--serif)", fontSize: "1.02rem", lineHeight: 1.2 }}>
              {report.findings[0].title}
            </span>
          </div>
        ) : null}
      </div>
      <div className="panel-foot">
        <span>
          {report.run.modelCalls} model calls · {report.run.toolCalls} tool calls ·{" "}
          {report.run.inputTokens.toLocaleString()} input tokens
        </span>
        <span className="stamp">task failed</span>
      </div>
    </div>
  );
}

export function HeroTrace() {
  const demo = useDemo();
  if (demo.loading) {
    return (
      <div className="panel" aria-busy="true" aria-label="Loading the demo trace">
        <div className="panel-head">
          <span>
            <span className="dot" />
            Run / loading
          </span>
          <span>···</span>
        </div>
        <div className="panel-body">
          {Array.from({ length: 8 }, (_, index) => (
            <div className="skeleton" key={index} style={{ width: `${40 + ((index * 17) % 55)}%` }} />
          ))}
        </div>
        <div className="panel-foot">
          <span>fetching /api/demo</span>
          <span>···</span>
        </div>
      </div>
    );
  }
  if (demo.error || !demo.data) {
    return (
      <div className="panel">
        <div className="panel-head">
          <span>
            <span className="dot" />
            Run / unavailable
          </span>
          <span>offline</span>
        </div>
        <div className="panel-body">
          <div className="error-state">
            <strong>The demo API is not running.</strong>
            Start it with <code>npm run dev</code> and reload. The console and docs still build without it.
          </div>
        </div>
        <div className="panel-foot">
          <span>{demo.error?.slice(0, 90)}</span>
        </div>
      </div>
    );
  }
  return <TraceCard report={demo.data.buggy} />;
}
