import { useState } from "react";
import { Footer } from "../components/Footer";

const NAV = [
  { group: "Start", id: "getting-started", label: "Getting started" },
  { group: "Start", id: "quick-tour", label: "Quick tour" },
  { group: "Concepts", id: "runs", label: "Runs and spans" },
  { group: "Concepts", id: "findings", label: "Findings and evidence" },
  { group: "Concepts", id: "replay", label: "Replay" },
  { group: "Reference", id: "api", label: "HTTP API" },
  { group: "Reference", id: "cli", label: "CLI" },
  { group: "Reference", id: "sentry", label: "Sentry integration" },
  { group: "Tutorial", id: "tutorial", label: "Autopsy your first run" },
];

function Section({ id, title, children }: { id: string; title: string; children: React.ReactNode }) {
  return (
    <section id={id} aria-labelledby={`${id}-title`}>
      <h2 id={`${id}-title`}>{title}</h2>
      {children}
    </section>
  );
}

export function Docs() {
  const [active, setActive] = useState("getting-started");
  const go = (id: string) => {
    setActive(id);
    document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  return (
    <>
      <div className="wrap docs-layout">
        <aside className="docs-nav" aria-label="Docs index">
          {NAV.map((item, index) => (
            <div key={item.id}>
              {index === 0 || NAV[index - 1]!.group !== item.group ? <h4>{item.group}</h4> : null}
              <a
                href={`#${item.id}`}
                className={active === item.id ? "active" : ""}
                onClick={(event) => {
                  event.preventDefault();
                  go(item.id);
                }}
              >
                {item.label}
              </a>
            </div>
          ))}
        </aside>

        <main id="main" className="prose">
          <p className="eyebrow">Documentation · v0.1</p>
          <h1 className="display" style={{ fontSize: "clamp(2rem, 4vw, 3.2rem)" }}>
            Read a run like an engineer.
          </h1>
          <p className="lede mt4">
            Spanhound turns one agent trace into a ranked, evidence-linked post-mortem, then proves a
            fix by replaying the same task with the patched configuration.
          </p>

          <Section id="getting-started" title="Getting started">
            <p>
              Requirements: Node 22 or newer, npm. No Sentry account and no model API key are needed
              for the demo path.
            </p>
            <pre className="code">
              <code>{`git clone https://github.com/tejas0111/spanhound.git spanhound && cd spanhound
npm ci
npm run build
npm start
# open http://localhost:3000`}</code>
            </pre>
            <p>
              <code>npm run dev</code> starts the Hono API on port 3000. The web app is served from{" "}
              <code>web/dist</code> after <code>npm run build</code>; during development run{" "}
              <code>npm run dev:web</code> (Vite, port 5173) next to it.
            </p>
            <div className="callout">
              <strong>Docker</strong>
              <code>docker compose up</code> builds and serves the same app on port 3000 with a
              healthcheck on <code>/api/health</code>.
            </div>
          </Section>

          <Section id="quick-tour" title="Quick tour">
            <p>Analyze the bundled demo run from the CLI:</p>
            <pre className="code">
              <code>{`npm run demo                      # full post-mortem for the broken run
npm run demo -- --json            # machine-readable bundle
npm run replay                    # before/after verdict
npx tsx src/cli.ts analyze fixtures/traces/shelfmate-damaged-return-buggy.json --out report.md`}</code>
            </pre>
            <p>
              The demo compares two runs of the same task: a broken configuration (four tool-contract
              bugs) and a fixed one. Everything is local and deterministic.
            </p>
            <p>
              Prefer watching?{" "}
              <a href={`${import.meta.env.BASE_URL}demo/spanhound-demo.mp4`}>76-second demo</a> ·{" "}
              <a href={`${import.meta.env.BASE_URL}demo/spanhound-demo-60s.mp4`}>51-second cut</a>.
            </p>
          </Section>

          <Section id="runs" title="Runs and spans">
            <p>
              A <strong>run</strong> is one agent invocation, from the user's message to the final
              answer. A <strong>span</strong> is one timed operation inside it. Spanhound understands
              the Sentry agent trace shape:
            </p>
            <table>
              <thead>
                <tr>
                  <th>op</th>
                  <th>meaning</th>
                  <th>key attributes</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td>
                    <code>gen_ai.invoke_agent</code>
                  </td>
                  <td>the whole run</td>
                  <td>
                    <code>gen_ai.agent.name</code>, <code>gen_ai.input.messages</code>
                  </td>
                </tr>
                <tr>
                  <td>
                    <code>gen_ai.chat</code>
                  </td>
                  <td>one model request</td>
                  <td>
                    <code>gen_ai.request.model</code>, <code>gen_ai.usage.input_tokens</code>,{" "}
                    <code>gen_ai.output.messages</code>
                  </td>
                </tr>
                <tr>
                  <td>
                    <code>gen_ai.execute_tool</code>
                  </td>
                  <td>one tool execution</td>
                  <td>
                    <code>gen_ai.tool.name</code>, <code>gen_ai.tool.call.arguments</code>,{" "}
                    <code>gen_ai.tool.call.result</code>
                  </td>
                </tr>
              </tbody>
            </table>
            <p>
              Accepted inputs: Sentry span or transaction JSON, envelope spool{" "}
              <code>{"{ items: [...] }"}</code>, OTel <code>resourceSpans</code>, or a bare span array.
              Anything else returns a typed <code>unrecognized_shape</code> error instead of an empty
              run.
            </p>
            <p>
              The parser normalizes spans into a <strong>RunGraph</strong>: ordered spans, model calls
              with messages and usage, tool calls with arguments and results, turns, and totals. If a
              span is missing token counts, they are estimated with a tokenizer and counted in{" "}
              <code>estimatedSpans</code> so the report never pretends an estimate is a measurement.
            </p>
          </Section>

          <Section id="findings" title="Findings and evidence">
            <p>
              Detectors are pure functions <code>RunGraph → Finding[]</code>, so they are unit-tested
              without network or SDK. Seven ship in v1:
            </p>
            <ul>
              <li>
                <code>duplicate_tool_call</code> - same tool, same normalized arguments, more than
                once.
              </li>
              <li>
                <code>ignored_tool_error</code> - a failed tool whose error never reaches the next
                model call.
              </li>
              <li>
                <code>silent_empty_result</code> - an empty success followed by a substantive answer.
              </li>
              <li>
                <code>context_bloat</code> - one tool payload dominates input tokens across resends.
              </li>
              <li>
                <code>retry_storm</code> - three or more consecutive attempts at the same tool.
              </li>
              <li>
                <code>ungrounded_claim</code> - the answer asserts a value no tool returned.
              </li>
              <li>
                <code>truncated_context</code> - a cut payload followed by “not found”.
              </li>
            </ul>
            <p>
              Each finding has a severity (1-5), a 0-100 score, a list of evidence{" "}
              <code>{"{ spanId, kind, quote, metric }"}</code>, numeric metrics, and usually a fix. The
              engine sorts by score, then detector id, so output is deterministic.
            </p>
          </Section>

          <Section id="replay" title="Replay and the trace diff">
            <p>
              A finding without a measured after-state is a hypothesis. Replay applies a fix set to
              the same task, runs the patient again, and compares the traces: input tokens, model
              calls, tool errors, findings and task success. The demo's verdict is computed from the
              two frozen runs, not written by hand.
            </p>
            <p>
              The console's <strong>trace diff</strong> goes one level deeper: it matches findings by
              detector, counts tool calls per tool before and after, and shows which pathologies were
              resolved, persisted or introduced. Select the fixed run in the console to see it.
            </p>
            <p>
              An <strong>ablation</strong> repairs one tool contract at a time with the agent's
              behaviour held constant (<code>npm run ablate</code> → <code>docs/fix-ablation.md</code>). On the
              demo run, repairing <code>lookup_order</code> removed two findings but added 924 input
              tokens, while the history cap saved 208: the trace, not intuition, decides which fix
              pays.
            </p>
            <p>
              Spanhound also audits itself. The investigator run is captured with the same Sentry
              instrumentation, analyzed by the same detectors, fixed, and re-run - the console lists{" "}
              <code>investigator · before</code> and <code>investigator · after</code> next to the
              patient runs.
            </p>
          </Section>

          <Section id="api" title="HTTP API">
            <table>
              <thead>
                <tr>
                  <th>endpoint</th>
                  <th>returns</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td>
                    <code>GET /api/health</code>
                  </td>
                  <td>
                    <code>{"{ ok, version, sentryConfigured }"}</code>
                  </td>
                </tr>
                <tr>
                  <td>
                    <code>GET /api/demo</code>
                  </td>
                  <td>
                    <code>{"{ buggy, fixed, comparison }"}</code> analysis reports
                  </td>
                </tr>
                <tr>
                  <td>
                    <code>GET /api/demo/:which</code>
                  </td>
                  <td>
                    one of <code>buggy</code>, <code>fixed</code>, <code>comparison</code>
                  </td>
                </tr>
                <tr>
                  <td>
                    <code>POST /api/analyze</code>
                  </td>
                  <td>
                    body <code>{"{ trace }"}</code> (or the trace itself) → an analysis report
                  </td>
                </tr>
                <tr>
                  <td>
                    <code>POST /api/replay</code>
                  </td>
                  <td>the demo comparison</td>
                </tr>
                <tr>
                  <td>
                    <code>GET /api/runs</code>
                  </td>
                  <td>compact list of the demo runs</td>
                </tr>
              </tbody>
            </table>
            <pre className="code">
              <code>{`curl -s localhost:3000/api/demo | jq '.comparison.verdict'
curl -s -X POST localhost:3000/api/analyze \\
  -H 'content-type: application/json' \\
  -d "{\\"trace\\": $(cat fixtures/traces/shelfmate-damaged-return-buggy.json)}" | jq '.findings[0].title'`}</code>
            </pre>
          </Section>

          <Section id="cli" title="CLI">
            <pre className="code">
              <code>{`npm run demo -- [--json] [--out <file>]
npm run analyze -- <trace.json> [--json] [--out <file>]
npm run replay -- [--json]`}</code>
            </pre>
            <p>
              <code>analyze</code> accepts the same trace shapes as the API. Markdown is the default
              output; <code>--json</code> emits the full analysis report.
            </p>
          </Section>

          <Section id="sentry" title="Sentry integration">
            <p>
              Spanhound initializes the official <code>@sentry/node</code> SDK and instruments itself
              with Sentry's manual agent-tracing schema: one <code>invoke_agent</code> span per run,
              sibling <code>chat</code> spans with messages and usage, <code>execute_tool</code> spans
              with arguments and results, and a custom <code>spanhound.forensics</code> span carrying
              findings, detector count and token waste. Conversations are grouped with{" "}
              <code>setConversationId()</code>.
            </p>
            <p>
              With <code>SENTRY_DSN</code> set, spans go to your Sentry project. Without it, the SDK
              runs against a placeholder DSN and a file transport, writing the exact same envelopes to{" "}
              <code>spool/&lt;runId&gt;.json</code>. Instrumentation is identical in both modes; only
              the destination changes. <code>npm run sentry:local</code> streams the same spans into
              Sentry's local dev server (the Sentry CLI's Local sidecar) when you want to inspect them
              without an account. Set <code>dataCollection.genAI</code> if you handle sensitive
              prompts.
            </p>
          </Section>

          <Section id="tutorial" title="Autopsy your first run">
            <ol>
              <li>
                <p>
                  Run <code>npm run demo</code>. You get a Markdown post-mortem with a run table, a
                  severity mix, and ranked findings.
                </p>
              </li>
              <li>
                <p>
                  Read the run table first: 6 model calls, 5 tool calls with 3 errors, 3,251 input
                  tokens. The agent never crashed.
                </p>
              </li>
              <li>
                <p>
                  Open the top finding. Its evidence rows are real span IDs. Search one in the
                  console waterfall: it is the same span, same arguments, same quoted error.
                </p>
              </li>
              <li>
                <p>
                  Read the fix. <code>retry_storm</code> recommends a circuit breaker: after two
                  identical failures, refuse the third and change strategy.
                </p>
              </li>
              <li>
                <p>
                  Run <code>npm run replay</code>. The fixed run uses fewer model calls, zero tool
                  errors, 60% fewer input tokens, and the task passes.
                </p>
              </li>
              <li>
                <p>
                  Bring your own trace: <code>npx tsx src/cli.ts analyze your-run.json</code>.
                  Export spans from Sentry, or point the spool at an existing envelope file.
                </p>
              </li>
            </ol>
          </Section>
        </main>
      </div>
      <Footer />
    </>
  );
}
