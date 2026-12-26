# Changelog

All notable changes to this project are documented here.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Added

- Static GitHub Pages deployment (`npm run build:static`, `.github/workflows/pages.yml`) with the demo bundle baked in and subpath routing.
- `gen_ai` conformance: final output messages and aggregate usage on the root agent span, linked tool-call responses by shared id, optional provider-reported USD cost.
- Live runner reads `OPENAI_COMPAT_ENDPOINT`, `OPENAI_API_KEY` and `OPENAI_MODEL`.

### Changed

- Rebuilt the demo film with corrected narration and cover, and a 76s / 51s duration.
- Self-audit numbers in docs and screenshots are generated from the current fixtures (9,459 -> 4,404 input tokens, -53%).
- Removed the unused `zod` dependency.

## [0.1.0] - 2026-12-21

First public build. The project is an early demo: usable end to end, not production-hardened.

### Added

- **Trace ingestion** (`src/trace`): parsing for Sentry envelope spools, Sentry span/transaction JSON, OTel `resourceSpans` and bare span arrays; attribute normalization (plain values, OTel `AnyValue`, arrays), timestamp normalization (seconds, ms, micros, nanos, ISO strings), status normalization and span deduplication.
- **Run reconstruction**: `buildRunGraph` groups model and tool spans into turns and extracts model calls, tool calls, input/output messages, tool requests and results, token usage, final answer and run status. Missing token counts are estimated with `gpt-tokenizer` and reported in `usage.estimatedSpans`.
- **Seven pure detectors** (`src/detect`): `duplicate_tool_call`, `ignored_tool_error`, `silent_empty_result`, `context_bloat`, `retry_storm`, `ungrounded_claim`, `truncated_context`. Each returns findings with severity, a 0-100 score, metrics, and evidence entries that cite exact span IDs and quoted payloads.
- **Ranking and scoring**: stable finding order plus token-waste share attributable to re-sent tool payloads.
- **Fix recommendations**: findings can carry a concrete `Fix` (`tool_schema`, `cache`, `error_contract`, `truncation`, `grounding`, `prompt`, `circuit_breaker`) with a summary, detail and optional diff.
- **Shelfmate demo patient**: a bookstore support agent with two tasks, buggy and fixed tool contracts, and frozen recorded conversations.
- **Measured before/after demo**: buggy run 6 model calls, 5 tool calls (3 errors), 3,251 input / 120 output tokens, 6 findings, task FAILED; fixed run 3 model calls, 2 tool calls (0 errors), 1,292 input / 82 output tokens, 0 findings, task PASSED; input tokens down 60%.
- **Investigator agent** (`src/agent`): a traced agent loop with investigation tools (`list_spans`, `get_span`, `token_rollup`, `find_repeats`, `tool_health`, `claim_support`, `run_detectors`) and a deterministic template narrative fallback.
- **Pluggable model adapters**: `RecordedModel` for authored/live replays (exact token recount for authored conversations) and `OpenAICompatibleModel` for any OpenAI-compatible chat-completions endpoint, plus a `RecordingModel` wrapper.
- **Sentry instrumentation** (`src/telemetry`): real `@sentry/node` spans using `gen_ai.invoke_agent`, `gen_ai.chat` and `gen_ai.execute_tool` operations, a custom `spanhound.forensics` span, and run-scoped tags/context. Without a DSN, captured spans are written to a local spool (`spool/<runId>.json`) through a file transport.
- **Hono API** (`src/server.ts`): `/api/health`, `/api/demo`, `/api/demo/:which`, `/api/analyze`, `/api/replay`, `/api/runs`, and static serving of the built console.
- **React + Vite console** (`web`): demo run browser, findings with evidence, and before/after comparison.
- **CLI**: `npm run demo`, `npm run analyze -- <trace.json>` and `npm run replay`, with `--json` and `--out <file>`; Markdown post-mortem rendering.
- **Repository hygiene and docs**: README, CONTRIBUTING, SECURITY, this changelog, architecture notes, ADRs, `.env.example`, Dockerfile, docker-compose, `.dockerignore`, GitHub Actions CI, issue forms and a PR template.

### Known limitations

- The demo model conversation is an explicitly-labelled authored replay (`fixtures/recorded/*.json`, `source: "authored"`); the agent loop, tool execution and Sentry spans are real, and token counts are recounted from the exact strings. A live OpenAI-compatible model can be configured instead.
- The demo runs without a Sentry account: spans are written to the local spool. Setting `SENTRY_DSN` sends the same spans to Sentry.
- Sentry dashboard screenshots are not included yet.
- Cost is reported only when spans carry Sentry's `gen_ai.cost.total_tokens` attribute; there is no local pricing table.
