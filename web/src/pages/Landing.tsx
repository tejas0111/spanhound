import { Link } from "react-router-dom";
import { FindingCard } from "../components/FindingCard";
import { Footer } from "../components/Footer";
import { HeroTrace } from "../components/HeroTrace";
import { useDemo } from "../hooks";

const CHAIN = [
  {
    n: "01",
    title: "Ingest",
    body: "Sentry gen_ai spans, OTel resourceSpans, or an envelope export. Traces only: no logs, no source code.",
  },
  {
    n: "02",
    title: "Reconstruct",
    body: "Model calls, tool calls, turns and token usage collapse into one RunGraph with stable span IDs.",
  },
  {
    n: "03",
    title: "Detect",
    body: "Seven pure detectors rank pathologies. Every finding cites span IDs and quotes the payload it blames.",
  },
  {
    n: "04",
    title: "Replay",
    body: "Apply the fix set to the same task, run it again, and diff the two traces side by side.",
  },
];

const CODE = `await Sentry.startSpan({
  op: "gen_ai.chat",
  name: \`chat \${model}\`,
  attributes: {
    "gen_ai.operation.name": "chat",
    "gen_ai.request.model": model,
    "gen_ai.provider.name": provider,
    "gen_ai.agent.name": "Spanhound",
    "gen_ai.input.messages": JSON.stringify(messages),
  },
}, async (span) => {
  const result = await model.chat(messages);
  span.setAttributes({
    "gen_ai.response.model": result.model,
    "gen_ai.output.messages": JSON.stringify(result.messages),
    "gen_ai.usage.input_tokens": result.usage.inputTokens,
    "gen_ai.usage.output_tokens": result.usage.outputTokens,
  });
  return result;
});`;

export function Landing() {
  const demo = useDemo();
  const buggy = demo.data?.buggy;
  const comparison = demo.data?.comparison;
  const top = buggy?.findings[0];

  return (
    <main id="main">
      <div className="wrap hero">
        <div className="hero-copy">
          <p className="eyebrow">Trace forensics for AI agents</p>
          <h1 className="display">
            A green trace
            <br />
            is not a<br />
            correct answer.
          </h1>
          <p className="lede mt5">
            Spanhound reads an agent run, points at the span that wasted your tokens, and proves a
            fix by replaying it. Span-level evidence, ranked. No dashboard archaeology.
          </p>
          <div className="hero-actions">
            <Link className="btn btn-primary" to="/app">
              Autopsy a demo run →
            </Link>
            <Link className="btn" to="/docs">
              Read the docs
            </Link>
          </div>
          <div className="hero-meta">
            <span>Sentry gen_ai spans in</span>
            <span>Ranked findings out</span>
            <span>MIT</span>
          </div>
        </div>
        <div>
          <HeroTrace />
          <p className="mono muted" style={{ fontSize: 10, marginTop: 8, textTransform: "uppercase", letterSpacing: "0.08em" }}>
            From /api/demo · the console runs the real detector engine
          </p>
        </div>
      </div>

      <section className="section">
        <div className="wrap">
          <div className="section-head">
            <div>
              <p className="eyebrow">The problem</p>
              <h2 className="section-title">Agents fail quietly. Dashboards don't say why.</h2>
            </div>
            <p className="section-kicker">
              A run can finish with HTTP 200, every span green, and the wrong answer. You still have
              to read the waterfall yourself.
            </p>
          </div>
          <div className="facts">
            <div className="fact">
              <div className="fact-num">
                3<em>×</em>
              </div>
              <p>The same failing tool call, retried with identical arguments in the demo run.</p>
            </div>
            <div className="fact">
              <div className="fact-num">{buggy ? buggy.run.inputTokens.toLocaleString() : "3,251"}</div>
              <p>Input tokens spent before the demo agent produced an answer it could not support.</p>
            </div>
            <div className="fact">
              <div className="fact-num">
                0
              </div>
              <p>Errors visible in the final response. The run reported success to the user.</p>
            </div>
          </div>
        </div>
      </section>

      <section className="section">
        <div className="wrap">
          <div className="section-head">
            <div>
              <p className="eyebrow">The method</p>
              <h2 className="section-title">Evidence in, evidence out.</h2>
            </div>
            <p className="section-kicker">Four steps, each one inspectable.</p>
          </div>
          <div className="chain">
            {CHAIN.map((step) => (
              <div className="chain-step" key={step.n}>
                <span className="chain-num">{step.n}</span>
                <h3>{step.title}</h3>
                <p>{step.body}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="section">
        <div className="wrap">
          <div className="section-head">
            <div>
              <p className="eyebrow">One finding, end to end</p>
              <h2 className="section-title">The trace said fine. This is what it missed.</h2>
            </div>
            <p className="section-kicker">The top finding from the demo run, exactly as the engine ranked it.</p>
          </div>
          <div className="split">
            <div>
              {top ? (
                <FindingCard finding={top} rank={1} />
              ) : (
                <div className="panel">
                  <div className="panel-body">
                    {demo.error ? "Demo API offline." : "Loading finding…"}
                  </div>
                </div>
              )}
            </div>
            <div>
              <div className="metrics">
                <div className="metric">
                  <span className="metric-label">Input tokens</span>
                  <div className="metric-value">
                    {comparison ? comparison.after.summary.inputTokens.toLocaleString() : "1,292"}
                    <small> from {comparison ? comparison.before.summary.inputTokens.toLocaleString() : "3,251"}</small>
                  </div>
                  <span className="metric-delta">
                    {comparison ? `${comparison.deltas.inputTokensPct}%` : "-60%"}
                  </span>
                </div>
                <div className="metric">
                  <span className="metric-label">Tool errors</span>
                  <div className="metric-value">
                    {comparison ? comparison.after.summary.toolErrors : 0}
                    <small> from {comparison ? comparison.before.summary.toolErrors : 3}</small>
                  </div>
                  <span className="metric-delta">fixed contracts</span>
                </div>
                <div className="metric">
                  <span className="metric-label">Findings</span>
                  <div className="metric-value">
                    {comparison ? comparison.after.score.total : 0}
                    <small> from {comparison ? comparison.before.score.total : 5}</small>
                  </div>
                  <span className="metric-delta">ranked to zero</span>
                </div>
                <div className="metric">
                  <span className="metric-label">Task</span>
                  <div className="metric-value">
                    <span className={comparison?.after.taskSuccess ? "pass" : ""}>
                      {comparison ? (comparison.after.taskSuccess ? "PASS" : "FAIL") : "PASS"}
                    </span>
                  </div>
                  <span className="metric-delta">was FAIL</span>
                </div>
              </div>
              <div className="panel mt5">
                <div className="panel-head">
                  <span>Replay verdict</span>
                  <span>same task · patched config</span>
                </div>
                <div className="panel-body">
                  <p className="mono" style={{ fontSize: 12, margin: 0 }}>
                    {comparison?.verdict ??
                      "Task success failed before and passed after; input tokens down 60%; tool errors 3 → 0; findings 6 → 0."}
                  </p>
                  <div className="mt4">
                    <Link className="btn btn-signal" to="/app">
                      Open the console
                    </Link>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="section">
        <div className="wrap">
          <div className="section-head">
            <div>
              <p className="eyebrow">Demo</p>
              <h2 className="section-title">Seventy-six seconds, one run, no slides.</h2>
            </div>
            <p className="section-kicker">Recorded in the console: load, inspect, fix, replay.</p>
          </div>
          <div className="video-frame">
            <video
              controls
              preload="metadata"
              poster={`${import.meta.env.BASE_URL}demo/poster.svg`}
              aria-label="Spanhound demo video"
            >
              <source src={`${import.meta.env.BASE_URL}demo/spanhound-demo.mp4`} type="video/mp4" />
              Your browser cannot play this video. The same walkthrough is in the docs.
            </video>
          </div>
          <div className="video-caption">
            <span>Spanhound · demo cut · 1920×1080</span>
            <span>Captions included · no voiceover buzzwords</span>
          </div>
        </div>
      </section>

      <section className="section">
        <div className="wrap">
          <div className="split">
            <div>
              <p className="eyebrow">Sentry-native</p>
              <h2 className="section-title">Built on the gen_ai schema, not around it.</h2>
              <p className="mt4 muted">
                Spanhound speaks Sentry's agent trace format natively: model calls, tool calls and
                token usage as <code>gen_ai.*</code> span attributes, grouped by conversation.
              </p>
              <ul className="checklist">
                <li>
                  <span>
                    <strong>Manual instrumentation</strong> follows Sentry's Node.js guide: one
                    <code> invoke_agent</code> span, sibling <code>chat</code> and <code>execute_tool</code> spans.
                  </span>
                </li>
                <li>
                  <span>
                    <strong>Conversations</strong> via <code>setConversationId()</code>, so multi-turn runs group
                    in Sentry's Conversations view.
                  </span>
                </li>
                <li>
                  <span>
                    <strong>A custom span</strong>, <code>spanhound.forensics</code>, carries findings, detector
                    count and token waste as queryable attributes.
                  </span>
                </li>
                <li>
                  <span>
                    <strong>Errors with context</strong>: run id, patient and step are attached before
                    capture, so issues group by what actually failed.
                  </span>
                </li>
              </ul>
            </div>
            <div>
              <div className="code-head">
                <span>src/telemetry/spans.ts</span>
                <span>gen_ai.chat</span>
              </div>
              <pre className="code">
                <code>{CODE}</code>
              </pre>
            </div>
          </div>
        </div>
      </section>

      <section className="section">
        <div className="wrap">
          <div className="section-head">
            <div>
              <p className="eyebrow">The recursion</p>
              <h2 className="section-title">It audits itself, too.</h2>
            </div>
            <p className="section-kicker">
              Same detectors. Same evidence rules. Applied to Spanhound's own investigator run.
            </p>
          </div>
          <div className="metrics">
            <div className="metric">
              <span className="metric-label">Investigator input tokens</span>
              <div className="metric-value">
                4,404<small> from 9,459</small>
              </div>
              <span className="metric-delta">-53% after the fixes</span>
            </div>
            <div className="metric">
              <span className="metric-label">Findings on itself</span>
              <div className="metric-value">
                0<small> from 2</small>
              </div>
              <span className="metric-delta">duplicate pass removed</span>
            </div>
            <div className="metric">
              <span className="metric-label">Product fixes it forced</span>
              <div className="metric-value">4</div>
              <span className="metric-delta">observation budget, compact output, detector precision</span>
            </div>
            <div className="metric">
              <span className="metric-label">Detector false positive</span>
              <div className="metric-value">1</div>
              <span className="metric-delta">found in my own grounding check</span>
            </div>
          </div>
          <div className="row mt5">
            <Link className="btn" to="/app">
              Open the self-audit in the console →
            </Link>
            <span className="mono muted" style={{ fontSize: 10, textTransform: "uppercase", letterSpacing: "0.08em" }}>
              Measured 2026-12-21 · fixtures/traces/spanhound-investigation-*
            </span>
          </div>
        </div>
      </section>

      <div className="wrap">
        <div className="cta-band">
          <h2>Bring a trace. Leave with a diagnosis.</h2>
          <div className="row">
            <Link className="btn btn-primary" to="/app">
              Open the console →
            </Link>
            <Link className="btn" to="/docs">
              Read the docs
            </Link>
          </div>
        </div>
      </div>
      <Footer />
    </main>
  );
}
