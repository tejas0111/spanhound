import type { Finding } from "../types";

export function Severity({ value }: { value: number }) {
  return (
    <span className="severity" role="img" aria-label={`severity ${value} of 5`}>
      {[1, 2, 3, 4, 5].map((tick) => (
        <i key={tick} className={tick <= value ? "on" : ""} />
      ))}
    </span>
  );
}

export function FindingCard({ finding, rank }: { finding: Finding; rank?: number }) {
  return (
    <article className="finding" aria-label={finding.title}>
      <header className="finding-head">
        {rank !== undefined ? <span className="rank">{String(rank).padStart(2, "0")}</span> : null}
        <div>
          <h3 className="finding-title">{finding.title}</h3>
          <div className="finding-sub">
            <span>
              <Severity value={finding.severity} /> severity {finding.severity}/5
            </span>
            <span>score {Math.round(finding.score)}</span>
            <span>{finding.detector}</span>
          </div>
        </div>
      </header>
      <div className="evidence">
        <p className="mono" style={{ fontSize: 12, margin: "0 0 8px" }}>
          {finding.explanation}
        </p>
        {finding.evidence.map((evidence, index) => (
          <div className="ev-row" key={`${evidence.spanId}-${index}`}>
            <span className="ev-span" title={evidence.spanId}>
              {evidence.spanId}
            </span>
            <span>
              <span className="ev-quote">{evidence.quote}</span>
              {evidence.metric ? <span className="ev-metric">{evidence.metric}</span> : null}
            </span>
          </div>
        ))}
      </div>
      {finding.fix ? (
        <div className="fix">
          <div className="fix-label">Fix · {finding.fix.kind}</div>
          <div className="fix-title">{finding.fix.summary}</div>
          <p>{finding.fix.detail}</p>
        </div>
      ) : null}
    </article>
  );
}
