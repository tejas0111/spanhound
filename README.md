# Spanhound

**Trace forensics for AI agents.** Point Spanhound at one agent run and it reconstructs what happened, finds the pathologies with span-level evidence, and recommends a fix you can replay.

[Live console](https://tejas0111.github.io/spanhound/app/) · [Docs](https://tejas0111.github.io/spanhound/docs/) · [76-second demo video](video/out/spanhound-demo.mp4)

[![CI](https://github.com/tejas0111/spanhound/actions/workflows/ci.yml/badge.svg)](https://github.com/tejas0111/spanhound/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)
[![Node](https://img.shields.io/badge/node-%E2%89%A522-339933.svg)](https://nodejs.org)
[![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178C6.svg)](https://www.typescriptlang.org/)
[![Telemetry](https://img.shields.io/badge/telemetry-Sentry-362D59.svg)](https://sentry.io)

---

## The problem

Agent runs usually fail politely. The HTTP call is 200, the answer sounds confident, and nothing in the logs says *why* it is wrong. Meanwhile the trace already contains the story:

- a tool returned an error and the model never acknowledged it;
- the same tool call with the same arguments ran three times;
- one tool payload was re-sent into every later model call;
- the tool found nothing and the model answered as if it had;
- the final answer asserts a policy or order fact that no tool ever returned;
- a result was silently truncated by a size cap.

Dashboards show latency and cost. They do not show causality. Spanhound reads the spans, reconstructs the run, and produces findings that each cite **exact span IDs and quoted payloads** - then proposes a concrete fix and compares the fixed configuration against the buggy one.

## 60-second quick start

Requires Node.js 22+ and npm. The demo analyzes bundled traces offline; no API key or Sentry account is required.

```bash
git clone https://github.com/tejas0111/spanhound.git spanhound
cd spanhound
npm ci
npm run demo
```

`npm run demo` prints a forensic Markdown report for the bundled Shelfmate run: findings, evidence, fixes, and the before/after comparison.

To run the API and the console:

```bash
npm run dev          # Hono API on http://localhost:3000
npm run dev:web      # Vite console on http://localhost:5173 (proxies /api)
```

After `npm run build`, `npm start` serves the API and the built console together at <http://localhost:3000>.

Other useful commands:

```bash
npm run analyze -- fixtures/traces/shelfmate-damaged-return-buggy.json
npm run replay
npm test
npm run typecheck
npm run lint
npm run build
```

Export the variables documented in `.env.example` before running telemetry or live-model scripts. Everything has an offline default.

## Measured demo: Shelfmate, a bookstore support agent

The demo patient is **Shelfmate**, a support agent for an independent bookstore, answering: *"Hi, my order 1042 arrived damaged. Can I return it, and how long do I have?"* Four tool-contract bugs are planted in the buggy configuration. The fixed configuration changes the agent's rules and the tool contracts. Numbers below come from `npx tsx scripts/build-demo-fixtures.ts` - they are measured, not estimated:

| Metric | Buggy run | Fixed run | Delta |
| --- | ---: | ---: | --- |
| Model calls | 6 | 3 | -3 |
| Tool calls | 5 (3 errors) | 2 (0 errors) | errors 3 -> 0 |
| Input tokens | 3,251 | 1,292 | **down 60%** |
| Output tokens | 120 | 82 | -38 |
| Findings | 6 | 0 | **6 -> 0** |
| Task outcome | FAILED | PASSED | fixed |

The interesting part is not that the fixed run is cheaper. It is that the buggy run *looked* fine: it produced a fluent answer. The trace shows the answer was built on a failed tool call and an invented policy.

A second task on the same harness (`cheapest-book`): **3 findings and 6,055 input tokens became 0 findings and 1,164 tokens (-81%)**, and the task went from failed to passed. Same detectors, different trace.

An ablation ([`docs/fix-ablation.md`](docs/fix-ablation.md)) repairs one tool contract at a time with the agent's behaviour held constant: repairing `lookup_order` removed two findings but **added 924 input tokens** (the retries continued, each success re-sent a bigger payload), while the history cap was the only single fix that saved tokens (-208). Findings alone mislead; read both columns.

### The investigator audits itself

The same detectors run on Spanhound's own investigator trace. The first investigation was captured, audited, then fixed:

| Metric | First investigation | After fixes | Delta |
| --- | ---: | ---: | --- |
| Input tokens | 9,459 | 4,404 | **down 53%** |
| Model calls | 6 | 5 | -1 |
| Tool calls | 5 | 4 | -1 |
| Findings on itself | 2 (duplicate detector pass, 27% context waste) | 0 | **2 -> 0** |

What the self-audit changed in the product: detector observations are now capped in the conversation history
(`maxObservationChars`), `run_detectors` returns a compact top-5, `get_span` clips long attributes, and
`context_bloat` now measures the payload that *actually* appears in later model inputs instead of assuming a
full re-send. It also exposed a false positive in `ungrounded_claim` (unit-attached numbers), which is fixed.
Reproduce with `npx tsx scripts/run-investigator.ts --variant broken` and `--variant fixed`.

## Architecture

```mermaid
flowchart LR
  subgraph inputs["Trace inputs"]
    A["Recorded run JSON<br/>(fixtures/traces)"]
    B["Sentry envelope spool<br/>(spool/runId.json)"]
    C["OTel resourceSpans<br/>or bare span array"]
  end

  subgraph trace["src/trace"]
    P["parseTrace()<br/>normalize + dedupe spans"]
    G["buildRunGraph()<br/>turns, model calls, tool calls, usage"]
  end

  subgraph detect["src/detect"]
    E["runDetectors()<br/>7 pure detectors"]
    R["scoreRun()<br/>rank + token waste"]
  end

  subgraph agent["src/agent"]
    I["Investigator loop"]
    M["ModelAdapter<br/>recorded / openai-compatible"]
    T["Investigation tools<br/>spans, tokens, repeats, claims"]
  end

  subgraph telemetry["src/telemetry"]
    S["Sentry SDK<br/>gen_ai.* spans"]
    L["Local spool<br/>when no DSN"]
  end

  subgraph outputs["Outputs"]
    API["Hono API<br/>/api/demo, /api/analyze, /api/replay"]
    W["React console"]
    CLI["spanhound CLI<br/>demo, analyze, replay"]
    MD["Markdown post-mortem"]
  end

  A --> P
  B --> P
  C --> P
  P --> G
  G --> E
  E --> R
  G --> I
  I <--> M
  I <--> T
  T --> G
  R --> API
  R --> CLI
  R --> MD
  API --> W
  I -.-> S
  S -.-> L
```

More detail lives in [`docs/architecture.md`](docs/architecture.md), and the design decisions are recorded in [`docs/adr/`](docs/adr/).

## Sentry integration

Spanhound instruments itself with the same `gen_ai.*` schema it analyzes. The root of a run is a `gen_ai.invoke_agent` span, each model request is a `gen_ai.chat` span, each tool execution is a `gen_ai.execute_tool` span, and the forensics pass gets a custom `spanhound.forensics` span with queryable outcome attributes (`spanhound.findings`, `spanhound.tokens_wasted`, ...).

This is a real excerpt from [`src/telemetry/spans.ts`](src/telemetry/spans.ts) - the request attributes recorded around a chat span:

```ts
  const attributes: Record<string, string | number | boolean> = {
    "gen_ai.operation.name": "chat",
    "gen_ai.request.model": options.model,
    "gen_ai.provider.name": options.provider,
    "gen_ai.agent.name": options.agentName,
    "gen_ai.input.messages": JSON.stringify(options.inputMessages),
  };
  if (options.systemInstructions) {
    attributes["gen_ai.system_instructions"] = options.systemInstructions;
  }
  if (options.toolDefinitions && options.toolDefinitions.length > 0) {
    attributes["gen_ai.tool.definitions"] = JSON.stringify(options.toolDefinitions);
  }
  if (options.temperature !== undefined) {
    attributes["gen_ai.request.temperature"] = options.temperature;
  }
  if (options.maxTokens !== undefined) {
    attributes["gen_ai.request.max_tokens"] = options.maxTokens;
  }
```

After the model responds, the same span records `gen_ai.response.model`, `gen_ai.output.messages`, `gen_ai.usage.input_tokens`, `gen_ai.usage.output_tokens`, cached input tokens, finish reasons and the response ID. Tool spans record their arguments and result (or error) the same way.

With `SENTRY_DSN` set, these spans and error events go to Sentry. `npm run sentry:demo` sends one trace per run, labelled by environment (`buggy-config` / `fixed-config` for Shelfmate, `investigator-broken` / `investigator-fixed` for the self-audit), and each run adds a `spanhound.forensics` span whose attributes make the outcome queryable in Sentry Explore:

| Attribute | Meaning |
| --- | --- |
| `spanhound.findings` | number of findings the detectors produced for the run |
| `spanhound.tokens_wasted` / `spanhound.waste_share` | re-sent tool-payload tokens and their share of input tokens |
| `spanhound.task_success` | whether the task's success check passed |

For example, `avg(tags[spanhound.findings,number])` grouped by `environment` returns 6 for `buggy-config` and 0 for `fixed-config`. Without a DSN, `initTelemetry` still initializes the real SDK, using a placeholder DSN with a file transport that writes captured spans to `spool/<runId>.json`; with a DSN the local spool copy is kept too, so the console and replay work in both modes. See [`src/telemetry/sentry.ts`](src/telemetry/sentry.ts) and [ADR 0004](docs/adr/0004-local-spool-without-dsn.md).

## Screenshots

Real captures of the running app, produced by `npx tsx scripts/screenshots.ts` - not mock-ups:

| Landing | Console: broken run |
| --- | --- |
| ![Landing page](docs/assets/screens/landing-desktop.png) | ![Console showing the broken run](docs/assets/screens/console-broken.png) |

| Console: fixed run | Docs |
| --- | --- |
| ![Console showing the fixed run](docs/assets/screens/console-fixed.png) | ![Documentation](docs/assets/screens/docs.png) |

The self-audit, where Spanhound investigates its own investigator run:

![Console showing the self-audit](docs/assets/screens/console-self-audit.png)

At 375px: [landing](docs/assets/screens/landing-mobile.png), [console](docs/assets/screens/console-mobile.png).

### Sentry screenshots

Captured from the live Sentry project after `npm run sentry:demo` with `SENTRY_DSN` set:

| Broken run trace (`buggy-config`, 13 spans) | Failing tool span |
| --- | --- |
| ![Sentry trace waterfall for the broken run](docs/assets/sentry/trace-buggy-waterfall.png) | ![Sentry span details: lookup_order TypeError](docs/assets/sentry/trace-buggy-span.png) |

| Agent Activity (6 LLM calls, 3 errors) | Conversation transcript |
| --- | --- |
| ![Sentry Agent Activity timeline](docs/assets/sentry/trace-buggy-activity.png) | ![Sentry conversation showing the repeated lookup_order call](docs/assets/sentry/conversation-buggy.png) |

| Conversations (buggy 12 errors, fixed 0) | Fixed run trace (7 spans) |
| --- | --- |
| ![Sentry Conversations list](docs/assets/sentry/conversations.png) | ![Sentry trace waterfall for the fixed run](docs/assets/sentry/trace-fixed-waterfall.png) |

| AI Agents Overview dashboard | Findings by configuration (6 vs 0) |
| --- | --- |
| ![Sentry AI Agents Overview dashboard](docs/assets/sentry/ai-agents-dashboard.png) | ![Sentry dashboard: avg spanhound.findings by environment](docs/assets/sentry/spanhound-dashboard.png) |

A failed run raises a Sentry Issue linked to its trace (`SPANHOUND-2`); a provider rate limit from a
live run shows up as `SPANHOUND-1`:

| Issues | Issue detail (trace linked) |
| --- | --- |
| ![Sentry Issues list](docs/assets/sentry/issues-list.png) | ![Sentry issue detail with trace id](docs/assets/sentry/issue-shelfmate-failed.png) |

Live open-weight evaluation (`meta-llama/Llama-3.1-8B-Instruct`, 5 runs per configuration, recordings in
`fixtures/recorded-live/eval/`): **buggy 5/5 hit the step cap with 1 `duplicate_tool_call` finding; fixed 5/5 finished, passed the task, and produced 0 findings and 0 tool errors**.

The failure is model-dependent: on the same buggy configuration, `zai-org/GLM-5.3-Flash` finished
2/2 (4 steps, one transient `orderId` TypeError that it corrected, 0 findings) and
`openai/gpt-oss-120b` finished its one completed trial in 2 steps with 0 findings — stronger models
routed around the broken branches (their recordings are in the same directory).

On the second task (`cheapest-book`), live Llama-3.1-8B failed both configurations 3/3: buggy hit the
step cap with 5 `silent_empty_result` findings; fixed finished but named the wrong book and Spanhound
flagged it (`retry_storm`, `duplicate_tool_call` from three identical `search_books` calls). A green
config does not guarantee a green run.

A live run that failed the buggy configuration (20 spans, 18.9s, `buggy-config`):

| Live trace waterfall | Live conversation (Errors 1, 6 LLM calls) |
| --- | --- |
| ![Sentry trace waterfall for the live Llama-8B run](docs/assets/sentry/trace-live-llama8b-waterfall.png) | ![Sentry conversation for live-llama8b-buggy](docs/assets/sentry/conversation-live-llama8b.png) |

The investigator's own run in Sentry (`investigator-broken`): two `run_detectors` tool calls expose the
duplicate detector pass the self-audit found:

![Sentry trace waterfall for the investigator run: 12 spans, two run_detectors calls](docs/assets/sentry/trace-investigator-waterfall.png)

Sentry's Seer assistant, asked on the same trace whether the model repeated the failed call:

![Sentry Ask Seer answer: lookup_order failed three times with the identical argument](docs/assets/sentry/seer-answer.png)

## Live demo

- Hosted preview: <https://tejas0111.github.io/spanhound/> · console <https://tejas0111.github.io/spanhound/app/> · docs <https://tejas0111.github.io/spanhound/docs/> (static build with the demo bundle baked in; imported traces are parsed and analyzed in the browser, no server needed)
- Local: <http://localhost:3000> after `npm run build && npm start` (during development the Vite console runs at <http://localhost:5173>).

## Demo video

[![Spanhound demo](video/out/poster.jpg)](video/out/spanhound-demo.mp4)

[`video/out/spanhound-demo.mp4`](video/out/spanhound-demo.mp4) - 76 seconds, 1920x1080, with a
[51-second cut](video/out/spanhound-demo-60s.mp4) and [captions](video/out/spanhound-demo.srt).

## Tech stack, and why

| Layer | Choice | Why |
| --- | --- | --- |
| Language | TypeScript (strict) | Span payloads are messy JSON; strict types plus `noUncheckedIndexedAccess` make parsing defensible. One language across server, CLI, detectors and web. |
| Runtime | Node.js 22 | Native `fetch`, modern ESM, and the same runtime in CI, Docker and the CLI. |
| API | [Hono](https://hono.dev) + `@hono/node-server` | Tiny, fast, typed routes; easy to read and to mount a static console. |
| Console | React 19 + Vite | Fast dev loop for the demo UI; static build served by the same Node process in production. |
| Token counting | `gpt-tokenizer` | Exact counts for authored replays and for estimating usage when a span omits token attributes. |
| Telemetry | `@sentry/node` | Real gen_ai spans from the real SDK; the product is instrumented with its own subject matter. |
| Tests | Vitest | Fast unit tests for pure detectors and the trace pipeline. |
| Lint | oxlint | Fast, zero-config lint over `src`, `tests` and `web/src`. |
| TS runner | tsx | Run the CLI and fixture scripts directly from TypeScript with no build step. |

## How it works

1. **Ingest.** `parseTrace` accepts a Sentry envelope spool, Sentry span/transaction JSON, OTel `resourceSpans`, or a bare span array. It normalizes attribute shapes (plain values, OTel `AnyValue`, arrays), timestamps in seconds/ms/micros/nanos or ISO strings, and statuses, then dedupes spans by ID.
2. **Reconstruct.** `buildRunGraph` separates model spans from tool spans, groups them into turns, extracts input/output messages, tool requests, tool results, token usage, the final answer and the run status. Missing token counts are estimated with a tokenizer and flagged in `usage.estimatedSpans`.
3. **Detect.** Seven pure detectors run over the `RunGraph` and return evidence-linked findings. A detector that throws is reported as a failure instead of taking down the analysis.
4. **Rank and explain.** Findings are ranked by score, severity and token-waste share. The investigator agent can call `list_spans`, `get_span`, `token_rollup`, `find_repeats`, `tool_health`, `claim_support` and `run_detectors` to examine the run, but it narrates the detectors' evidence - it does not invent findings. A template narrative is the deterministic fallback.
5. **Prove.** The demo replays the fixed configuration and compares it with the buggy one: task success, findings, tool errors and input tokens.

### The seven detectors

| Detector | Catches |
| --- | --- |
| `duplicate_tool_call` | The same tool call with the same arguments repeated. |
| `ignored_tool_error` | A tool failed and the next model call never acknowledged the error or retried. |
| `silent_empty_result` | A tool returned nothing and the model answered as if it had data. |
| `context_bloat` | One payload dominating the context and being re-sent. |
| `retry_storm` | Repeated retries without a change in approach or backoff. |
| `ungrounded_claim` | The answer asserts something no tool output or task text supports. |
| `truncated_context` | Tool output was cut by a cap and the model reasoned over the remainder. |

Every finding carries `evidence[]` entries of `{ spanId, kind, quote, metric? }`, where `quote` is an exact excerpt from the span payload, never a paraphrase.

**Calibration:** `npm run eval:detectors` scores the detectors against a labelled corpus
(`fixtures/eval/corpus.json`) whose labels come from the planted conditions in each run, not from
detector output. Current result: **100% precision, 90.9% recall over 10 runs (Sentry spool and OTel formats)**; the misses are
`truncated_context`, which only fires when the model visibly complains about missing data. See
[`docs/detector-eval.md`](docs/detector-eval.md).

## Demo limitations

Read this before citing the demo as production proof:

- **The demo model conversation is an explicitly-labelled authored replay** (`fixtures/recorded/*.json`, `source: "authored"`). The agent loop, tool execution and Sentry spans are real, and token counts are recounted from the exact strings exchanged. A live OpenAI-compatible model can be configured instead (`src/agent/adapters/openaiCompatible.ts`).
- **The demo runs without a Sentry account.** The code initializes the real Sentry SDK and emits `gen_ai` span envelopes; without `SENTRY_DSN` they are written to a local spool (`spool/<runId>.json`) rather than sent. With `SENTRY_DSN` set, the same instrumentation sends them to Sentry.

Also worth knowing: the demo runs are frozen fixtures, cost is only shown when a span carries Sentry's own `gen_ai.cost.total_tokens` attribute (no local price table), and the web console is a local demo UI rather than a multi-tenant product. Detector results are only as good as the spans they are given - missing attributes mean estimated tokens or skipped checks, not magic recovery.

## Roadmap

- [x] Deploy a public demo and add the hosted URL.
- [x] Capture console screenshots and a walkthrough video.
- [x] Verify the Sentry path end-to-end against a real Sentry project and add dashboard screenshots.
- [x] Analyze arbitrary uploaded traces in the console, not only the bundled Shelfmate pair.
- [ ] More model adapters, including local inference.
- [ ] Detector calibration against a corpus of real-world traces; expose per-detector precision notes.
- [ ] Export findings as SARIF / GitHub annotations for CI.
- [ ] Redaction policy for prompt and tool payloads before they leave the machine.
- [ ] Detector plugin API so third parties can add checks without forking the engine.

Roadmap items are intentions, not shipped features.

## Contributing

Contributions are welcome. Setup, commands, the TDD expectation, conventional-commit style and a step-by-step guide to adding a detector are in [`CONTRIBUTING.md`](CONTRIBUTING.md).

Short version:

```bash
npm ci
npm test            # write the failing test first
npm run typecheck
npm run lint
```

For security issues, do not open a public issue - see [`SECURITY.md`](SECURITY.md).

## License

MIT - see [`LICENSE`](LICENSE). Copyright (c) 2026 Spanhound contributors.
