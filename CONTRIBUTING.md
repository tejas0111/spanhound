# Contributing to Spanhound

Thanks for helping. Spanhound is a trace-forensics tool, so the bar for a change is the same as the bar for a finding: **show the evidence**.

## Setup

Requirements: Node.js 22+ and npm.

```bash
git clone https://github.com/tejas0111/spanhound.git spanhound
cd spanhound
npm ci
cp .env.example .env   # optional; the demo works without it
```

`npm ci` installs from the committed `package-lock.json`. `.env` is gitignored - never commit it.

## Commands

| Command | What it does |
| --- | --- |
| `npm run demo` | Analyze the bundled Shelfmate runs and print the Markdown report. |
| `npm run analyze -- <trace.json>` | Analyze an arbitrary trace file. |
| `npm run replay` | Print the buggy-vs-fixed verdict. |
| `npm run dev` | Hono API + built console on <http://localhost:3000>. |
| `npm run dev:web` | Vite dev server for the console. |
| `npm test` | Vitest, one shot. |
| `npm run test:watch` | Vitest in watch mode while you work. |
| `npm run typecheck` | `tsc --noEmit`. |
| `npm run lint` | oxlint over `src`, `tests` and `web/src`. |
| `npm run build` | TypeScript build plus the web bundle. |
| `npm start` | Run the built server. |

Before opening a pull request, `npm test`, `npm run typecheck` and `npm run lint` must all pass locally.

## TDD expectation

This project is developed test-first:

1. **Red** - write a failing test that describes the behavior (a detector test with a small `RunGraph`, a parser test with a span shape, an API test with a request).
2. **Green** - write the smallest implementation that makes it pass.
3. **Refactor** - clean up while the test stays green.

A PR that changes behavior without a test is not ready. Detectors are pure functions, so there is no excuse for untested detector logic. Bug fixes should include a regression test that fails on the old code.

## Code style

- TypeScript strict mode; ESM with explicit `.js` extensions on relative imports (NodeNext resolution).
- Keep parsing defensive: trace data is untrusted JSON from other systems.
- Keep detectors pure: `RunGraph -> Finding[]`, no I/O, no network, no model calls, no mutation of the graph.
- Prefer small functions and explicit types over clever one-liners.
- Run `npm run lint` before pushing.

## Commit style: Conventional Commits

Format:

```
<type>(<scope>): <summary>

Body explaining why, not what.

Refs: #123
```

- Types: `feat`, `fix`, `test`, `docs`, `refactor`, `perf`, `build`, `ci`, `chore`.
- Common scopes: `detect`, `trace`, `agent`, `telemetry`, `server`, `web`, `cli`, `docs`, `deps`.
- Imperative mood, lower-case summary, no trailing period.
- One logical change per commit.

Examples:

```
feat(detect): flag tool results truncated by a size cap
fix(trace): accept OTel AnyValue timestamps in microseconds
test(agent): cover recorded replay exhaustion
docs(adr): record local spool decision
```

## How to add a detector

1. **Pick a real pathology** that is visible in span data and explainable with evidence. If it needs source code or logs, it does not belong here.
2. **Write the test first** in `tests/detect/<yourDetector>.test.ts`. Build a minimal `RunGraph` (or reuse a fixture trace) with the bad shape and assert the finding, its evidence span IDs and its quotes. Add a healthy case that must produce no finding.
3. **Implement it** in `src/detect/detectors/<yourDetector>.ts`:

   ```ts
   import type { Detector } from "../types.js";

   export const yourDetector: Detector = {
     id: "your_detector",
     title: "Short human title",
     run(graph) {
       const findings = [];
       // inspect graph.spans / modelCalls / toolCalls / turns / usage
       return findings;
     },
   };
   ```

4. **Cite real evidence.** Every `Evidence.spanId` must exist in `graph.spans`, and every `quote` must be an exact excerpt from that span's payload (use `clip` from `src/detect/util.ts`, never paraphrase).
5. **Set severity and score deliberately.** Severity is 1-5; score is 0-100. Explain the metric in `metrics` and, when you can, attach a `fix` with a `kind`, summary and detail.
6. **Register it** in `defaultDetectors` in `src/detect/engine.ts`.
7. **Check for noise.** Run `npm run demo`: the buggy run should still surface its real problems and the fixed run should stay at zero findings. A detector that fires on the healthy run needs a tighter condition.
8. **Update the docs**: the detector table in `README.md`, a `CHANGELOG.md` entry under `[Unreleased]`, and a fixture if the trace shape is new.
9. Run `npm test`, `npm run typecheck`, `npm run lint`.

Detectors must never throw on odd input - the engine isolates failures, but a detector that fails is a detector that is not doing its job.

## Demo fixtures

Do not hand-edit `fixtures/traces/*` or `spool/*`. Regenerate them:

```bash
npx tsx scripts/build-demo-fixtures.ts
```

The recorded conversations in `fixtures/recorded/` are authored replays (`source: "authored"`) unless re-recorded against a live model with `scripts/run-patient.ts`.

## What not to commit

- `.env` files or API keys.
- `spool/`, `dist/`, `web/dist/`, `coverage/`, `node_modules/`.
- Customer traces or prompts containing personal data. Redact before sharing a trace in an issue or test.

## Pull requests

Use the PR template. Keep the change focused, link the issue it closes, list the commands you ran, and include a screenshot for console changes (put images in `docs/assets/` only if they are final, non-fake assets). Maintainers may ask for a smaller PR - that is normal.

By contributing you agree your work is licensed under the MIT license in [`LICENSE`](LICENSE).
