# Spanhound v1 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use subagent-driven-development or executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Ship Spanhound: a trace-forensics agent that ingests an agent run, produces evidence-linked findings, proposes fixes, and proves them by replay.

**Architecture:** One TypeScript package (`src/`) with pure core modules (trace parsing, detectors, ranking), a Sentry-instrumented investigator agent, a demo patient agent, and a Hono API; a Vite React app (`web/`) for landing, docs and console; fixtures captured from real runs.

**Tech Stack:** Node 22, TypeScript 5, ESM, `@sentry/node` 11, Hono, Zod, React 19, Vite, Vitest, `gpt-tokenizer`.

**Spec:** `docs/product-spec.md`, `docs/architecture.md`

## Global Constraints

- Every finding must cite span IDs and be derivable from span attributes alone.
- Sentry instrumentation follows the `gen_ai.*` schema from Sentry's manual-instrumentation docs exactly: `gen_ai.operation.name`, `gen_ai.request.model`, `gen_ai.provider.name`, `gen_ai.agent.name`, `gen_ai.input.messages`, `gen_ai.output.messages`, `gen_ai.usage.input_tokens`, `gen_ai.usage.output_tokens`, tool spans with `gen_ai.tool.call.arguments` / `gen_ai.tool.call.result`.
- No invented metrics. Numbers in docs and the UI are produced by the app's own runs and labelled demo data.
- No secrets in the repo. `.env.example` has empty values.
- Demo must show value within 10 seconds of opening the live URL: the console preloads a recorded run.
- Node 22+, npm, no native dependencies required for the demo path.

## Review Focus

- A trace file that is valid JSON but not a Sentry/OTel shape → the parser must return a typed error, not crash or silently produce an empty run.
- A tool span with `isError` but a model that continues as if it succeeded → `ignored_tool_error` must fire and cite both spans.
- Duplicate tool calls with equal arguments but different key order → `duplicate_tool_call` must normalize arguments before comparing.
- A run with zero model spans (tool-only trace) → detectors must not divide by zero; token-share findings must be skipped.
- Very large tool outputs (100k chars) → the console must truncate for display without losing the span evidence.

---

### Task 1: Scaffold

**Files:** `package.json`, `tsconfig.json`, `vitest.config.ts`, `.gitignore`, `.editorconfig`, `src/index.ts`, `tests/smoke.test.ts`

**Interfaces:**
- Produces: npm scripts `dev`, `build`, `test`, `typecheck`, `lint`; ESM package named `spanhound`.

- [ ] Init package, install runtime deps (`@sentry/node`, `hono`, `@hono/node-server`, `zod`, `gpt-tokenizer`) and dev deps (`typescript`, `tsx`, `vitest`, `@types/node`).
- [ ] Add strict `tsconfig.json` (ES2022, NodeNext, `noUncheckedIndexedAccess`).
- [ ] Write failing smoke test importing `src/index.ts`; run `npm test` (fails); create `src/index.ts`; run (passes).
- [ ] Commit `chore: scaffold spanhound`.

### Task 2: Trace schema, parser, reconstruction

**Files:** `src/trace/types.ts`, `src/trace/parse.ts`, `src/trace/runGraph.ts`, `tests/trace/*.test.ts`, `fixtures/traces/raw/*.json`

**Interfaces:**
- Produces: `SpanRecord { spanId, parentSpanId?, traceId, op, name, startMs, endMs, attributes }`; `parseTrace(input: unknown): Result<SpanRecord[], ParseError>`; `buildRunGraph(spans: SpanRecord[]): RunGraph` with `RunGraph { id, patient, task, model, spans, modelCalls, toolCalls, turns, usage }`.

- [ ] Test: a Sentry span envelope fixture parses into 1 run with N spans.
- [ ] Implement `parseTrace` for `{ spans: [...] }`, Sentry envelope items, and bare OTel span arrays; unknown shape returns `{ ok: false, error: { code: "unrecognized_shape" } }`.
- [ ] Test: malformed JSON → typed error, no throw.
- [ ] Test: `buildRunGraph` pairs each `gen_ai.chat` with the following `gen_ai.execute_tool` from the same turn, sums `gen_ai.usage.*`, computes `wallMs` from min start / max end.
- [ ] Implement `buildRunGraph`; test fails first.
- [ ] Commit `feat(trace): parse and reconstruct agent runs`.

### Task 3: Detectors + ranking

**Files:** `src/detect/types.ts`, `src/detect/detectors/*.ts`, `src/detect/engine.ts`, `src/detect/rank.ts`, `tests/detect/*.test.ts`

**Interfaces:**
- Produces: `Detector { id, title, run(graph: RunGraph): Finding[] }`; `Finding { id, detector, severity: 1|2|3|4|5, score, title, explanation, evidence: Evidence[], metrics: Record<string, number>, fix?: Fix }`; `runDetectors(graph, detectors?): Finding[]` sorted by `score` desc.

Detectors (each own file, pure):
1. `duplicate_tool_call` — same tool + normalized args ≥2 times; evidence cites each span; metric `wastedCalls`, `wastedInputTokens`.
2. `ignored_tool_error` — tool span status error/`isError` followed by a chat span whose input does not contain the error text; cites both.
3. `silent_empty_result` — tool returns `{}`/`""`/`null`/`found:false`-style payload with no error status, and the next answer asserts content; cites tool + chat.
4. `context_bloat` — for each tool output, `tokens(output) × timesResent` share of total input tokens; emit when share ≥ 0.25.
5. `retry_storm` — ≥3 consecutive chat spans with the same tool name, or same tool error repeated; metric `retries`.
6. `ungrounded_claim` — final answer contains a number/entity absent from every tool output and the user prompt; cites answer span and the nearest tool spans.
7. `truncated_context` — tool output ends with a truncation marker or exceeds a configured cap while the model's next input omits the tail; cites tool + chat.

- [ ] For each detector: write a failing test with a hand-built fixture graph, implement, pass. (7 cycles.)
- [ ] Test: ranking is stable for equal scores (detector id tiebreak).
- [ ] Implement `rankFindings`; aggregate `RunScore { total, bySeverity, tokenWasteShare }`.
- [ ] Commit `feat(detect): seven trace pathology detectors`.

### Task 4: Sentry telemetry

**Files:** `src/telemetry/sentry.ts`, `src/telemetry/spans.ts`, `src/telemetry/spool.ts`, `tests/telemetry/*.test.ts`

**Interfaces:**
- Produces: `initTelemetry({ dsn?, spoolDir, runId, agentName }): TelemetryHandle { enabled, flush, captured }`; `withAgentSpan(name, input, fn)`, `withChatSpan({model, provider, messages, tools, fn})`, `withToolSpan({name, description, args, fn})`; `ConversationId` set via `Sentry.setConversationId`.

- [ ] Test: with `SENTRY_DSN` unset, init succeeds, spans are produced and written as envelope JSON to the spool dir.
- [ ] Implement transport interception: custom `transport` when no real DSN; capture `beforeSendSpan` payloads plus envelope items to `spoolDir/<runId>.json`.
- [ ] Test: chat span carries required `gen_ai.*` attributes and token totals after the callback sets usage.
- [ ] Implement the span helpers per Sentry manual instrumentation docs.
- [ ] Commit `feat(telemetry): Sentry gen_ai instrumentation with local spool`.

### Task 5: Patient agent Shelfmate + planted bugs + fixes

**Files:** `src/patient/catalog.ts`, `src/patient/tools.ts`, `src/patient/shelfmate.ts`, `src/patient/config.ts`, `src/patient/run.ts`, `tests/patient/*.test.ts`

**Interfaces:**
- Produces: `runShelfmate({ task, config, model }): Promise<RunResult>`; `DEFAULT_CONFIG` (buggy) and `FIXED_CONFIG`; `RunResult { graph, transcript, taskSuccess }`.

Planted bugs (deterministic, tool-level):
1. `lookup_order` schema mismatch: tool expects `orderId: string`, model/replay passes a number → tool throws `TypeError`, agent retries with the same value.
2. `search_books` has no idempotency cache and returns full descriptions → duplicate call + context bloat.
3. `check_policy` returns `{ matches: [] }` with status OK when corpus key missing → silent empty, ungrounded answer.
4. `get_order_history` truncates at 400 chars without a marker → model never sees the order status.

Fixes: typed argument coercion + explicit `invalid_argument` error; per-run memo cache keyed by normalized args; `not_found` typed result; explicit `[truncated: N chars omitted]` marker + paging tool.

- [ ] Test each bug fires its detector in the buggy run and its detector is clean in the fixed run.
- [ ] Test `taskSuccess` is false before and true after for the return-policy task.
- [ ] Commit `feat(patient): Shelfmate demo agent with four planted tool bugs`.

### Task 6: Investigator agent

**Files:** `src/agent/model.ts`, `src/agent/adapters/recorded.ts`, `src/agent/adapters/openaiCompatible.ts`, `src/agent/tools.ts`, `src/agent/investigator.ts`, `fixtures/recorded/*.json`, `tests/agent/*.test.ts`

**Interfaces:**
- Produces: `ModelAdapter { name, chat(req: ChatRequest): Promise<ChatResponse> }`; `ChatResponse { text, toolCalls: ToolCall[], usage: { inputTokens, outputTokens }, model }`; `investigate({ graph, model, maxSteps }): Promise<Investigation { findings, narrative, steps, usage }>`.

Tools: `list_spans`, `get_span`, `token_rollup`, `find_repeats`, `tool_health`, `claim_support`, `finish`.
Recorded adapter replays a fixture conversation keyed by the last tool observation hash; it is labelled `recorded` in every chat span.

- [ ] Test: investigator calls `tool_health`, then `finish`; findings come from the detector engine, never from model text.
- [ ] Test: step cap is enforced; a model that never calls `finish` ends with `status: "step_cap"`.
- [ ] Implement tool registry with Zod arg validation and per-tool Sentry spans.
- [ ] Implement loop with `gen_ai.invoke_agent` parent and chat/tool children.
- [ ] Commit `feat(agent): traced investigator loop`.

### Task 7: CLI + report

**Files:** `src/cli.ts`, `src/report/markdown.ts`, `tests/report/*.test.ts`

**Interfaces:** `spanhound analyze <trace.json> [--out report.md] [--json]`; `spanhound demo`; `spanhound replay --fix`.

- [ ] Test markdown report contains every finding, its evidence span IDs, and the before/after table.
- [ ] Implement CLI with `node:util parseArgs`.
- [ ] Commit `feat(cli): analyze, demo, replay`.

### Task 8: Web console, landing, docs

**Files:** `web/` (Vite React), `src/server.ts`, `docs/DESIGN.md`

**Interfaces:** API `GET /api/demo`, `POST /api/analyze`, `POST /api/replay`, `GET /api/health`; static serving of `web/dist`.

- [ ] Write `DESIGN.md` first: palette, type pairing, spacing scale, motion principles, signature element.
- [ ] Console: empty/loading/error states, keyboard navigation (j/k, enter, esc), 375px responsive.
- [ ] Landing: one-sentence value prop, animated trace above the fold, problem→solution, video, CTA.
- [ ] Docs: getting started, concepts, API reference, one worked tutorial.
- [ ] Lighthouse ≥95 perf/a11y/SEO on the built site.
- [ ] Commit `feat(web): console, landing and docs`.

### Task 9: Repo hygiene

**Files:** `README.md`, `LICENSE`, `CONTRIBUTING.md`, `CHANGELOG.md`, `SECURITY.md`, `.env.example`, `Dockerfile`, `docker-compose.yml`, `.github/workflows/ci.yml`, `.github/ISSUE_TEMPLATE/*`, `.github/PULL_REQUEST_TEMPLATE.md`, `docs/adr/*.md`

- [ ] Dockerfile multi-stage build; compose service on 3000 with healthcheck.
- [ ] CI: install → lint → typecheck → test → build.
- [ ] README with hero, problem, 60s quick start, architecture diagram, Sentry integration excerpt, screenshots, live link, video, stack reasons, roadmap, contributing.
- [ ] ADRs: 0001 trace-only input, 0002 pure detectors, 0003 pluggable model, 0004 local spool when no DSN.
- [ ] Commit `docs: repository documentation and delivery setup`.

### Task 10: Demo video, deploy, submission

- [ ] Script 60–90s: hook / problem / solution / Sentry wow / close.
- [ ] Record real console interactions; render 1920×1080 MP4 + 60s cut.
- [ ] Publish web build via `instabox-port`; verify URL.
- [ ] Write `docs/submission/devto-post.md`; stop before publish.
- [ ] Judge simulation scorecard; fix any axis <9.
