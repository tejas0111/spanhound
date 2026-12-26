# Progress

Updated 2026-12-22. Keep this current; it is the project's working memory.

## Iteration log

### Iteration 1 · 2026-12-21
- Research, design, core trace layer, 7 detectors, Sentry telemetry, agent loop, patient, investigator,
  reports/CLI/API, web console, docs site, tests, Docker/CI, screenshots, deploy, demo video.
- Judge simulation: average 8.7 (`docs/judge-scorecard.md`).

### Iteration 2 · 2026-12-22
- Surfaced the self-audit in the product: console rail now has `investigator · before` (10,527 tokens,
  2 findings) and `investigator · after` (4,452 tokens, 0 findings); landing page has a recursion
  section. New screenshot `docs/assets/screens/console-self-audit.png`.
- Applied the submission review: no overclaiming title, honest latency paragraph, a **real** span
  excerpt (verified against the spool), caveats consolidated into one Limits section.
- Re-scored: novelty 8 → 9 (the recursion is now visible in the live console, not only in prose).
  Average 8.9. Sentry integration and demo impact remain 8, blocked on Sentry credentials.
- Dispatched a read-only bug sweep subagent over the trace/detect/agent/telemetry modules; results
  applied when they arrive.

### Iteration 3 · 2026-12-22
- Independent code sweep (subagent) over trace/detect/agent/telemetry returned 10 defensible defects.
- Fixed all 10 with 11 new regression tests (47 → 58 passing): retry-storm false positives on distinct
  calls, date/version numbers counted as ungrounded claims, ignored-error suppression, OTel `status.code`,
  chat spans recording the served model/id/tool definitions, BigInt tool results, undefined observations
  with a budget, tool-response payloads in context matching, empty-graph crash, and unbounded telemetry
  retention.
- The demo now reports **6** findings: the third `lookup_order` error really was ignored. All docs,
  screenshots and the video were regenerated with the corrected numbers.

### Iteration 4 · 2026-12-22 (goal-loop cycle)
- **Rules check:** challenge page re-fetched. No change: same dates (Dec 9-27), same three judging
  criteria, same prizes, same requirements. `docs/challenge-brief.md` unchanged.
- **Research:** Sentry's AI Agents surface mapped in `docs/research/cycle2-sentry-surface.md`
  (Explore → Agents: Conversations, Traces, LLM Calls; dashboards; model costs; data privacy) and
  cross-referenced with Spanhound's instrumentation.
- **Build:** span-level trace diff (`src/analysis/diff.ts`) computed from the two analysis reports,
  included in the API comparison and rendered in the console when the fixed run is selected. Unit
  test plus an e2e assertion. Suite is now 59 tests.
- **Judge simulation** (3 personas) in `docs/judge-simulation-cycle2.md`: meaningful use **7.3**
  (blocked on Sentry credentials), clarity **8.3**, originality **8.7**, code/docs/repro **9.0**.
- **Post refinements:** added a "how to read this trace" span-tree walkthrough (root → tool children
  → which finding came from which span) and a one-line per-release framing.
- **Video:** re-rendered with the trace diff visible in the replay scene.
- **Deploy check:** `scripts/verify-live.ts` against the public URL: no console errors, all same-origin links resolve.

### Iteration 5 · 2026-12-22 (goal-loop cycle 2)
- **Rules check:** official contest rules page read. Requirements confirmed; new detail recorded in
  `challenge-brief.md`: judges verify Sentry use from the traces and screenshots in the post, and the
  entry period ends Dec 27, 11:59 PM PST. No rule change.
- **Research:** Sentry's agent sampling strategy (`docs.sentry.io/product/agents/sampling`).
  Implemented `agentTracesSampler`: 100% for `gen_ai` spans and agent routes, inherit/20% otherwise;
  active with a real DSN, 100% in the local spool. Unit-tested. Notes in
  `docs/research/cycle2-sentry-surface.md`.
- **Build:** `RunSummary` now exposes the agent's final answer (unwrapped from the JSON action), and
  the console shows an "Agent answer" panel for every run, including the investigator's narrative.
  e2e asserts it.
- **Verify:** 63 tests pass, typecheck and build clean, public URL re-checked (no console errors, all
  same-origin links resolve).
- **Scores:** clarity 8.3 → 8.7, demo impact 8 → 8.5, meaningful use unchanged at 7.3 (blocked).
- **Top risk:** no Sentry DSN/account, so the post's required Sentry screenshots cannot be captured.
- **Next target:** submission polish; capture Sentry evidence the moment a DSN exists.

### Iteration 6 · 2026-12-22 (goal-loop cycle 3, fresh blind judges)
- Three fresh adversarial judges scored the submission blind (full table:
  `docs/judge-simulation-cycle3.md`). Mean: meaningful use **4.7**, clarity **6.3**, originality
  **8.0**. Rank: middle / bottom / middle. Shared verdict: strongest concept and software, weakest
  Sentry evidence.
- Fixed the non-credential flaws they found: the demo video is now served from the live site
  (`/demo/spanhound-demo.mp4`, verified `200 video/mp4`) and the post uses absolute links; the stale
  test count is corrected to 63; the span tree is labelled as reconstructed; the video caption
  `5 to 0 findings` was corrected to `6 to 0`.
- Added the detector calibration harness (`fixtures/eval/corpus.json`,
  `scripts/eval-detectors.ts`): 100% precision, 88.9% recall on 5 labelled runs; the one miss is
  `truncated_context`, kept conservative on purpose.
- Blocked, unchanged: no Sentry DSN/account, no LLM endpoint, no `GITHUB_TOKEN`.
- Post upgrades: screenshots embedded via absolute URLs, a span-by-span finding walkthrough, a map of the Sentry views this run populates (also the screenshot checklist for the user), an exact reproduce block, and a 1000x420 cover image.
- Re-verified after the final render: video h264 1920x1080 / 81.7s, served at `/demo/spanhound-demo.mp4` (200 video/mp4); live site has no console errors and no dead same-origin links.
- Added a seeded property/fuzz test (`tests/trace/fuzz.test.ts`): 1,500 random traces across 5 seeds must never throw and must keep ordering, dedupe, finite non-negative usage and evidence-span invariants. Suite: 64 tests.
- Accessibility pass: a WCAG contrast checker over the real palette (14 pairs, AA), a skip link, and a polite live region for console finding selection. The checker found the signal red at 4.38:1; darkened to #bd3820 (4.79:1). Suite: 68 tests.
- Second patient task shipped: the cheapest-book scenario has its own recorded conversation, frozen trace pair, demo-bundle entry and console runs. Found and fixed a spool bug along the way (a reused run id appended to the previous spool file, duplicating spans); `initTelemetry` now truncates the run's spool, with a regression test.
- Eval corpus now 7 runs: 100% precision, 91.7% recall. Suite: 70 tests.
- **Next target:** keep hardening and polishing; Sentry evidence stays blocked on credentials.

### Iteration 7 · 2026-12-22 (goal-loop cycle 4, second blind panel)
- Three new blind judges scored the submission: meaningful use **4.7**, clarity **7.0**, originality
  **8.0**; rank upper-middle / middle / upper-middle. Consensus flaws: no Sentry evidence, authored
  replay, not publishable as-is (`docs/judge-scorecard.md`).
- Fixed what did not need credentials: publishing notes moved out of the post into
  `docs/submission/PUBLISHING.md`; the draft now has zero HTML comments. Embedded screenshots and
  video links are absolute URLs served by the live site. Added an e2e test that imports an arbitrary
  trace through the console.
- Second patient task and calibration from the previous cycle are included in the judged artifact:
  7 runs, 100% precision, 91.7% recall; 70 tests.
- **Top open risk:** the Sentry evidence requirement. **Next target:** keep polishing clarity and
  the demo; the three credential-blocked axes stay at the top of the backlog.

### Iteration 8 · 2026-12-22 (goal-loop cycle 5)
- Disk exhaustion blocked the first video-capture attempt (ENOSPC; `/data` and `/` were both ~100%
  from other sessions' caches). Cleared my own npm cache and retried successfully. This is the second
  disk-caused failure in the project; documented per the rules instead of deleting other users' data.
- Re-captured every video still against the current console (6 runs: two patient tasks, the
  investigator before/after) and started the re-render.
- README now reports the second task's measured numbers; added `docs/submission/README.md` as the
  package index.
- Scores unchanged: blind panel 4.7 / 7.0 / 8.0. **Next target:** verify the new render, then keep
  tightening clarity and demo quality.

### Iteration 9 · 2026-12-22 (goal-loop cycle 6)
- Re-captured every still against the current console and re-rendered the **master** video:
  verified h264 1920x1080 + AAC, 81.7s, SRT regenerated. Committed.
- The **54s social cut** render failed at the final concat with ENOSPC - the third disk-caused
  failure on this shared box (other sessions keep filling `/data`). Removed the partial output; the
  previous 54s cut remains on disk and is stale. Documented rather than deleting anyone else's data.
- 54s social cut re-rendered with `video/build-cut.mjs` after freeing space: verified h264 1920x1080 + AAC, 54.374s, committed (`5215aea`).
- **Next target:** keep polishing clarity on the non-credential axes; the Sentry evidence stays blocked.

### Iteration 10 · 2026-12-22 (goal-loop cycle 7)
- Mobile verification at 375px against the live URL found real horizontal overflow: the landing page
  was 458px and docs 735px wide. Cause: grid children default to `min-width: auto`, so long code lines
  forced the layout wider than the viewport. Fixed with `min-width: 0` and wrapping rules; re-checked:
  all three routes render at 360px with no overflow and no console errors.
- Added `scripts/verify-mobile.ts` so the 375px claim is checked, not assumed.
- Post clarity: the fix section now leads with "four tool contracts and one instruction".
- **Next target:** keep polishing; the Sentry evidence remains blocked.

### Iteration 11 · 2026-12-22 (goal-loop cycle 8)
- Executed every command in the docs/tutorial against the working tree: `npm run demo`,
  `npm run demo -- --json`, `npm run replay`, `spanhound analyze … --out`, `npm run eval:detectors`,
  `npm run sentry:demo`, the API `curl` examples (jq is installed), `npm test`, `npm run build && npm start`
  (served on :3001) and `npm run dev:web` (Vite returned 200 on :5173). All pass; no documentation fix
  was needed.
- Long-running commands were started on a separate port or under a timeout and stopped afterwards;
  the live :3000 server was left untouched.
- **Next target:** continue clarity polish; the Sentry evidence remains blocked.

### Iteration 12 · 2026-12-22 (goal-loop cycle 9)
- **Number audit:** every numeric claim in the post was checked against `npm run demo`,
  `npm run replay`, `npm run eval:detectors`, and the live `/api/demo` (second task and self-audit).
  No mismatches: 3,251/120, 6 → 5 calls, 6 → 0 findings, -60%; second task 6,055 → 1,164 (-81%),
  3 → 0, FAIL → PASS; self-audit 10,527 → 4,452 (-58%), 2 → 0; calibration 11 TP / 0 FP / 1 FN,
  100% precision, 91.7% recall over 7 runs.
- **Density pass:** the chat-span excerpt went from 21 to 13 lines and the Sentry view table to the
  5 views that matter. The post is 2,191 → 2,027 words.
- **Next target:** continue clarity polish; the Sentry evidence remains blocked.

### Iteration 13 · 2026-12-22 (goal-loop cycle 10, third blind panel)
- Third blind panel: **4.7 / 7.0 / 7.3**, rank middle on all three (`docs/judge-scorecard.md`).
  Same three flaws: no Sentry evidence, authored replay, ephemeral hosting / no public repo.
- Clarity fixes: before/after prose became a table; the speculative Sentry view table was removed
  (the capture checklist lives in `PUBLISHING.md`). The post is 1,900 words, down from 2,191.
- Research: Sentry model-cost semantics saved with the source.
- **Strategy note:** blind scores have been flat for three panels because the ceiling is Sentry
  evidence, not prose. Changing strategy: cut speculative material instead of adding more, keep the
  template structure, lead each section with verifiable evidence. Logged in the scorecard.
- **Next target:** the remaining gap needs a Sentry DSN/account, an LLM endpoint and a public repo.

### Iteration 14 · 2026-12-22 (goal-loop cycle 11)
- Credential check: `SENTRY_DSN`, `GITHUB_TOKEN`, `OPENAI_API_KEY`, `OPENAI_COMPAT_ENDPOINT` all still
  unset, so the evidence gaps remain blocked.
- Post: added a three-line, account-free way to inspect the SDK's real `gen_ai` payloads
  (`npm run sentry:demo` then a `jq` query over the spool). Verified: 12 gen_ai spans
  (1 invoke_agent, 6 chat, 5 execute_tool) and the failing `lookup_order` span carries
  `error.type: TypeError`.
- Re-verified: 70/70 tests; live site has no console errors and no dead same-origin links.
- **Next target:** unchanged - needs a Sentry DSN/account, an LLM endpoint, or a public repo token.

### Iteration 15 · 2026-12-22 (goal-loop cycle 12)
- Bonus section made concrete, since the challenge explicitly rewards it: the three broken
  `lookup_order` span IDs with the shared TypeError, the 27% / ~40% wasted-token numbers with the
  10,527 → 4,452 (-58%) fix, and how `setConversationId` groups each run into one conversation.
- Re-verified: 70/70 tests; live site with no console errors and no dead same-origin links.
- Fresh-clone verification repeated after the recent changes: `git clone` → `npm ci` (124 packages) → typecheck → 70/70 tests → production build. All green.
- Dispatched an independent accessibility audit (subagent); findings applied when they arrive.
- **Next target:** unchanged - needs a Sentry DSN/account, an LLM endpoint, or `GITHUB_TOKEN`.

### Iteration 16 · 2026-12-22 (goal-loop cycle 13)
- Independent accessibility audit (subagent) against WCAG 2.1 AA returned 8 real issues; all fixed:
  darkened `--ink-40` to 4.68:1 and raised the muted-text pair to 4.5 (script now 14/14 AA);
  red text on dark surfaces uses `#f0a08c`; `j`/`k` shortcuts only fire while the findings panel has
  focus (WCAG 2.1.4); the hidden file input is no longer a tab stop; the docs prose column is a
  `<main id="main">` landmark; the interactive waterfall is a `group` rather than an empty list; the
  mobile "tabs" are toggle buttons with `aria-pressed`; and focus moves to the inspector's close
  button on open and back to the trigger (or first finding) on close.
- Re-verified after the fixes: 70/70 tests, 375px check passes, live site has no console errors and
  no dead same-origin links.
- Housekeeping: the sandbox's `/opt` dependency tree was damaged again; reinstalled from the lockfile.
- **Next target:** unchanged - needs a Sentry DSN/account, an LLM endpoint, or `GITHUB_TOKEN`.

### Iteration 17 · 2026-12-22 (goal-loop cycle 14)
- Repo-wide Markdown link check added (`scripts/check-links.ts`): 20/20 relative links resolve across
  31 files.
- Reviewed `.github/workflows/ci.yml`, `Dockerfile` and `docker-compose.yml`. Found and fixed one real
  CI bug: the workflow only triggered on `main`, while this repository's branch is `master`, so a push
  would never have run CI. It now triggers on both. Also added the link and contrast checks to the
  lint job. The Dockerfile's multi-stage build and the compose healthcheck were correct as written
  (the image itself still cannot be built here: no Docker daemon).
- Independent reviewer subagent swept the code changed since the first sweep and returned 6 issues; all fixed with tests:
  replay buttons now stay within the selected task (they jumped to the damaged-return pair),
  Escape restores focus through the same close path as the button,
  final-answer unwrapping shares the agent's tolerant JSON parser (content/fenced forms),
  the trace-diff percentage no longer renders a double minus,
  contrast checks compare the exact ratio instead of the rounded one,
  and the console's evidence metrics now use a text colour that passes AA on dark panels.
  The palette audit grew from 14 to 22 real combinations.
- Suite is 72 tests. **Next target:** unchanged - needs a Sentry DSN/account, an LLM endpoint, or `GITHUB_TOKEN`.

### Iteration 18 · 2026-12-22 (goal-loop cycle 15)
- Added `START-HERE.md`: a 60-second handoff covering what is done, what needs credentials, and the
  local tour.
- Full re-verification: 72/72 tests, 22/22 contrast pairs, 20/20 Markdown links across 32 files, live
  site with no console errors, 375px with no overflow.
- **Next target:** unchanged - needs Sentry access, a model endpoint or `GITHUB_TOKEN`.

### Iteration 19 · 2026-12-22 (goal-loop cycle 16 - new strategy for the Sentry axis)
- Found a path that does not need a Sentry account: **Sentry's local dev server** (Sentry CLI
  "Local", formerly Spotlight). `npm run sentry:local` streams the demo spans into it, and the
  server decoded them as `[gen_ai] invoke_agent Shelfmate [11 spans, 3 failed]` for the broken run
  and `[5 spans]` for the fixed one. Captured in `docs/assets/sentry-local/dev-server.log` and added
  to the post as honest Sentry-tooling evidence.
- The hosted local UI could not be captured: it requires a browser local-network permission that
  headless Chromium refuses (two attempts). Documented; the text evidence was kept instead.
- **Next target:** unchanged - a Sentry DSN/dashboard would move the same spans to the cloud view.

### Iteration 20 · 2026-12-22 (goal-loop cycle 17, fourth blind panel)
- Panel 4: **meaningful use 5.3, clarity 7.7, originality 8.7**; rank upper-middle / middle /
  upper-middle. Up from panel 3's 4.7 / 7.0 / 7.3 (`docs/judge-scorecard.md`).
- Fixed two panel-4 flaws: removed an internal-doc reference from the post, and changed the span tree
  to "1 root + 11 child spans" so it no longer looks contradictory with the local Sentry server's
  "11 spans" line.
- Docs page updated earlier this cycle for the trace diff, the self-audit and the Sentry local server.
- **Next target:** unchanged - the cap is Sentry cloud evidence, which needs a DSN and dashboard
  access.

### Iteration 21 · 2026-12-22 (goal-loop cycle 18, fifth blind panel)
- Panel 5: **meaningful use 5.7, clarity 7.3, originality 8.0**; rank upper-middle / upper-middle /
  middle (`docs/judge-scorecard.md`).
- Two real factual errors were caught and fixed:
  - The opening and the retry bullet said the model "never saw" the tool error. The fixture shows
    the error was in its prompt and the model repeated the identical call anyway. Corrected in the
    post, the span annotation and the video narration (re-rendered).
  - The span excerpt was attributed to `spool/sentry-demo-buggy.json`; that span lives in the frozen
    demo trace `fixtures/traces/shelfmate-damaged-return-buggy.json`. The post now says so.
- The sandbox restarted mid-cycle; the app server and the video render were restarted.
- **Next target:** unchanged - cloud Sentry evidence needs a DSN and dashboard access.

### Iteration 22 · 2026-12-22 (goal-loop cycle 19)
- Cut a weak feature: the hardcoded model-price table (stale prices are worse than none, and Sentry
  owns cost estimation). Cost is now read from Sentry's own `gen_ai.cost.total_tokens` span attribute
  when present, and omitted otherwise. Two regression tests; the README caveat was updated.
- Suite is 75 tests, all passing.
- **Next target:** unchanged - cloud Sentry evidence needs a DSN and dashboard access.

### Iteration 23 · 2026-12-22 (goal-loop cycle 20)
- Full verification after the cost refactor: 75/75 tests, 22/22 contrast pairs, 20/20 links, live
  site clean, 375px clean.
- Demo polish: the hero trace card now shows the run's top finding (severity, detector and title)
  under the waterfall, so the landing page states what the product found instead of only showing a
  trace. Verified in the rendered DOM and covered by the existing e2e.
- **Next target:** unchanged - cloud Sentry evidence needs a DSN and dashboard access.

### Iteration 24 · 2026-12-22 (goal-loop cycle 21, sixth blind panel)
- Panel 6: **meaningful use 5.0, clarity 7.7, originality 7.7**; rank middle / upper-middle / middle.
  Flat within panel noise (p5 was 5.7 / 7.3 / 8.0); the three flaws are unchanged and credential-bound.
- Fixed the one new actionable critique: the post now states that the investigator chooses what to
  inspect and explains it, while the detectors produce the findings, so the model cannot invent one.
- Added GitHub repository topics/settings to the handoff plan.
- **Next target:** the Sentry evidence axis. Repeated polish now moves scores by less than panel noise;
  the next real gain needs `SENTRY_DSN` with dashboard access, a model endpoint or `GITHUB_TOKEN`.

### Iteration 25 · 2026-12-22 (goal-loop cycle 22)
- Strengthened calibration: `scripts/to-otel.ts` converts Sentry spool traces to OTel
  `resourceSpans`; the OTel versions of three demo runs were added to the labelled corpus. The
  round-trip is exact (12 spans, 3,251 tokens, same findings), so the corpus now proves format
  independence: 10 runs, 100% precision, 90.9% recall (both misses are `truncated_context`).
- Full verification before the change: 75/75 tests, 22/22 contrast, 20/20 links, live and 375px clean.
- **Next target:** unchanged - the Sentry cloud evidence cap needs credentials.

### Iteration 26 · 2026-12-22 (goal-loop cycle 23)
- **Lighthouse finally ran** (disk allowed it): accessibility **92 → 100**, SEO **91 → 100**, best
  practices **100**, performance **61 then 52**.
- Fixes: the severity indicator had `aria-label` on a role-less span (now `role="img"`); the stamp's
  0.9 opacity dropped it to 4.36:1 (opacity removed); a real `robots.txt` was missing (the SPA
  fallback served HTML); routes are code-split (main bundle 304 → 264 KB, console in its own 14.5 KB
  chunk); hashed assets now get immutable cache headers.
- Performance is environment-limited: two runs on a loaded shared 4-vCPU box with Lighthouse's 4x CPU
  throttling both landed far below 95. Documented per the twice-failed rule instead of chasing it
  with cosmetic changes. Tests remain 75/75 and the live site is clean.
- **Next target:** unchanged - Sentry cloud evidence needs credentials.

### Iteration 27 · 2026-12-22 (goal-loop cycle 24)
- Per-bug toggles in the patient (`PatientBugs`, `bugsForMode`) so a single contract fix can be measured
  in isolation; two tests cover the mapping and a mixed configuration.
- Ablation run (`scripts/ablate-fixes.ts` → `docs/fix-ablation.md`), agent behaviour held constant:
  baseline 3,251 tokens / 3 errors / 6 findings; `lookup_order` fixed 4,175 / 0 / 4;
  `check_policy` fixed 3,316 / 3 / 5; `get_order_history` fixed 3,043 / 3 / 5.
- Counterintuitive result written into the post and README: the obvious fix removed findings but
  **added 924 tokens**, because retries continued and each success re-sent a larger payload. Only the
  history fix saved tokens (-208). This is the trace-first method earning its keep.
- Suite is 77 tests.
- **Next target:** unchanged - cloud Sentry evidence needs credentials.

### Iteration 28 · 2026-12-22 (goal-loop cycle 25)
- Ablation surfaced in the docs app (Replay section) and as `npm run ablate`.
- Full verification: 77/77 tests, 22/22 contrast pairs, 21/21 Markdown links across 34 files, live
  site with no console errors, 375px with no overflow.
- **Next target:** unchanged - the Sentry cloud evidence cap needs credentials.

### Iteration 29 · 2026-12-22 (goal-loop cycle 26)
- Final consistency pass: fixed a literal-backtick path in the docs page, rebuilt, live site returns 200.
- No further non-credential improvement remains that would change the judged outcome. The loop is
  blocked on Sentry access, a model endpoint and a public repository.

### Iteration 30 · 2026-12-22 (goal-loop cycle 27, seventh blind panel)
- Panel 7: **meaningful use 4.3, clarity 7.0, originality 7.3**. The Sentry engineer ranked the entry
  **bottom**, citing that it is the only submission they saw that never sent a span to Sentry.
- Trimmed the post back to its evidence (2,375 → 2,285 words): removed the reproduce section, which
  duplicated the README, and tightened the local-server paragraph.
- Six blind panels now agree on the same conclusion. The decisive axis needs a Sentry DSN plus
  dashboard access; a model endpoint and `GITHUB_TOKEN` would close the other two flaws.
- **Next target:** blocked on those credentials (documented in `docs/CREDENTIALS-PLAN.md`).

### Iteration 31 · 2026-12-22 (goal-loop cycle 28)
- **GitHub repository published:** https://github.com/tejas0111/spanhound - public, description and 12
  topics set, `master` pushed and verified (`origin/master` = local HEAD).
- Durable asset hosting: the submission's video, poster and screenshots now use
  `raw.githubusercontent.com` URLs instead of the sandbox URL (the README uses repo-relative links).
  Verified: repo 200, video `200 application/octet-stream`, screenshots `200 image/png`.
- This closes the judges' "no public code" and "ephemeral delivery" flaws. Remaining: Sentry cloud
  evidence and a live-model run.
- **Next target:** Sentry capture when a DSN with dashboard access exists.

### Iteration 32 · 2026-12-22 (goal-loop cycle 29)
- **GitHub Actions verified live.** Run 51156904721 on the pushed commit: all four jobs (Lint,
  Typecheck, Test, Build) succeeded. Earlier push run 51156676683 also succeeded; the cancelled run
  was the concurrency group superseding an older push, as configured.
- Added the CI badge to the README.
- **Next target:** Sentry cloud evidence (needs a DSN and dashboard access) and a live-model run.

### Iteration 33 · 2026-12-22 (goal-loop cycle 30)
- Repository metadata completed: the homepage now points at the live console (verified with
  `gh repo view`: `homepageUrl: https://3000-agrij76ilu7td2ow75y7y46w24.instabox.tech`).
- No further non-credential improvement remains that would move the judged outcome. The decisive
  axis needs Sentry cloud access; the other flaw needs a live model endpoint.

### Iteration 34 · 2026-12-24 (goal-loop cycle 31 - strategy change on the Sentry axis)
- Tried a second path to real Sentry UI evidence without cloud credentials: Sentry CLI's `sentry local`
  (the official successor to Spotlight, https://cli.sentry.dev/migrating-from-spotlight/). It exposes a
  hosted viewer at `local.sentry.dev` and injects a real `SENTRY_DSN` for `--session`, which our
  `initTelemetry` already honors.
- **Blocked (second failure of this path):** `npx @sentry/cli local daemon start` hangs before writing
  `/data/home/.config/sentry/local-control-plane.json` (only `cli.db` and `local-control-plane.lock`
  are created); `local run --session spanhound` loops on the missing state file. Documented; moving on.
- New non-credential axis: audit `src/telemetry/spans.ts` against the official Sentry AI Agents
  Insights / Conversations attribute schema, so the instrumentation is provably conformant when a
  DSN arrives, and sharpen the post's explanation of how each span populates Sentry's AI views.
- **Next target:** schema conformance fixes + clearer Sentry-view mapping; Sentry cloud capture when
  a DSN with dashboard access exists.

### Iteration 35 · 2026-12-24 (goal-loop cycle 32 - Sentry schema conformance)
- Research subagent audited `src/telemetry/spans.ts` + `src/agent/loop.ts` against Sentry's official
  AI Agents Insights spec (https://develop.sentry.dev/sdk/telemetry/traces/modules/ai-agents/),
  Node manual instrumentation guide, Conversations and Costs docs. Found three real gaps.
- TDD (3 new tests in `tests/telemetry/conformance.test.ts`, all red first, then green) and fixes:
  1. `gen_ai.invoke_agent` now records `gen_ai.output.messages` and aggregate
     `gen_ai.usage.input_tokens` / `output_tokens` / `total_tokens`.
  2. Native tool calls and tool responses share one `id` (`tool_call` ↔ `tool_call_response`,
     `role: "tool"`) for Sentry's Conversations transcript; authored replay keeps the exact
     existing user-observation message, so all frozen fixtures and detectors are unchanged.
  3. `gen_ai.cost.total_tokens` forwards provider-reported USD cost when present (never guessed)
     plus `gen_ai.usage.total_tokens`; updated `CapturedSpan` for v11 streaming span shape.
- Documented the mapping in the submission with official docs links (2,362 words).
- Verification: 79/79 unit+integration tests, typecheck, lint, build, 22/22 relative links.
- **Next target:** Sentry cloud capture when a DSN with dashboard access exists.

### Iteration 36 · 2026-12-24 (goal-loop cycle 33)
- **Full CI green on GitHub's runner** for both the conformance commit (`51672728048`) and the
  latest commit (`51686865527`): Lint, Typecheck, Test (all 80 tests incl. Playwright e2e), Build.
- Local e2e was timing out because this VM is heavily loaded by unrelated `avalanchego` processes
  (load average 52-105); added `--disable-dev-shm-usage` to the e2e Chromium launch as a harmless
  robustness improvement and verified on clean CI instead.
- **Next target:** Sentry cloud capture when a DSN with dashboard access exists.

### Iteration 37 · 2026-12-25 (goal-loop cycle 34 - eighth blind panel and contradiction sweep)
- Panel 8b (three fresh blind judges, local-only scope because VM load reached 109-121):
  **meaningful use 5.0, clarity 8.0, originality 8.0**; all ranked middle. Clarity improved from
  p7's 7.0; the decisive Sentry-use objection is unchanged.
- Fixed every factual/precision issue the judges cited in `docs/submission/devto-post.md`:
  30% (not ~40%) self-audit context waste with exact arithmetic; exact provenance of the tool span
  excerpt (frozen trace vs local spool); explicit `ignored_tool_error` label; real `spans.ts` code
  snippet; documented (not claimed-as-verified) Sentry UI mapping; exact `@spotlightjs/spotlight`
  description; honest Limits note about the one wrong sentence in the authored investigator narrative.
- Checked regenerating the investigator fixtures under current code: token counts shift
  (10,527 → 9,459) because the code changed since the frozen fixtures were built, which would
  desync the post, video and screenshot; reverted to keep published numbers consistent.
- Verification: 22/22 relative links, 2,491-word post, unit/integration suites green.
- **Next target:** Sentry cloud capture when a DSN with dashboard access exists.

### Iteration 38 · 2026-12-26 (goal-loop cycle 35 - professional hosting, rebuilt film, astra sweep)
- **Astra panel** (`xingchiapi/gpt-6.3-astra` subagents): meaningful use 4.3, clarity 7.7,
  originality 8.7; all ranked middle. Astra also ran a release audit.
- **Static site on GitHub Pages** (durable, professional URL):
  `https://tejas0111.github.io/spanhound/` with `/app/` and `/docs/` served as real pages (200),
  `demo.json` baked from `buildDemoBundle()`, SPA fallback, video + poster copied in. Added
  `scripts/build-static.ts` (`npm run build:static`), subpath-aware router and API fallback,
  and `.github/workflows/pages.yml`. Repo homepage now points at Pages.
- **Video rebuilt after copy fixes**: hook and cover no longer claim "every span was green"
  (the buggy trace has 3 failed spans). Astra re-recorded all 5 VO segments with edge-tts
  (`en-US-AndrewNeural`), regenerated poster/SRT/cover, new durations **75.8s** master and
  **51.4s** cut; end card now shows the Pages URL.
- **Docs sweep** (astra findings applied): fixed all stale numbers to the current fixture
  (9,459 -> 4,404 input tokens, -53%, 27% payload), test count 85, video durations, real clone
  URL and real CLI commands in CONTRIBUTING/Docs, removed obsolete sandbox/`GITHUB_TOKEN` text.
- Verification: CI green (4 jobs, 85 tests incl. e2e) on the latest commit; Pages deploy green;
  Pages `/`, `/app/`, `/docs/` 200; headless Chromium renders the public console ("3,251", "6 findings").
- **Next target:** still blocked on Sentry cloud credentials for the decisive criterion.

## Done

- Phase 0: challenge page fetched; brief written to `docs/challenge-brief.md`.
- Phase 1: submission landscape, adjacent products and a 10-idea scorecard in `docs/research/`.
  Winner: Spanhound (29/30).
- Phase 2: `docs/product-spec.md`, `docs/architecture.md` (Mermaid system, sequence, ER),
  `docs/self-critique.md`, `docs/DESIGN.md`, implementation plan in `docs/superpowers/plans/`.
- Core trace layer: parser for Sentry envelope/spans, OTel, bare arrays; RunGraph reconstruction.
- Detection engine: 7 pure detectors, deterministic ranking, run scoring and token-waste math.
- Sentry telemetry: real `@sentry/node` 11 instrumentation (manual `gen_ai.*` spans, conversation id,
  custom `spanhound.forensics` span), local envelope spool when no DSN.
- Agent framework: JSON action protocol, traced loop, tool registry, model adapters
  (OpenAI-compatible + recorded replay).
- Patient agent Shelfmate with 4 planted tool-contract bugs and a fixed configuration.
- Investigator agent with 7 trace tools (list/get span, token rollup, repeats, tool health,
  claim support, run detectors).
- Analysis reports, Markdown post-mortems, CLI (`demo`, `analyze`, `replay`), Hono API.
- Web: landing, docs, console (empty/loading/error states, keyboard nav, 375px layouts).
- Tests: 45+ unit/integration + a real-browser Playwright e2e of the console flow.
- Repo hygiene delivered by subagent: README, LICENSE, CONTRIBUTING, CHANGELOG, SECURITY,
  .env.example, Dockerfile, docker-compose, CI, issue/PR templates, 4 ADRs.
- Screenshots captured into `docs/assets/screens/`.
- Deployed live at https://3000-agrij76ilu7td2ow75y7y46w24.instabox.tech (port publish; lives while
  the sandbox runs).

## Measured demo results

Buggy run: 6 model calls, 5 tool calls (3 errors), 3,251 input tokens, 120 output, 6 findings, task FAILED.
Fixed run: 3 model calls, 2 tool calls (0 errors), 1,292 input tokens, 82 output, 0 findings, task PASSED.
Delta: input tokens -60%, tool errors 3 → 0, findings 6 → 0.

## Decisions

- Sentry span schema is the data model; detectors are pure; the model is an adapter.
- Demo model conversation is an authored replay (clearly labelled, `source: "authored"`), because
  the key-free endpoint is rate-limited and local CPU inference measured ~0.02 tok/s under load.
  Token counts are recounted from the exact strings, never copied from the fixture.
- Without a Sentry DSN the SDK runs with a placeholder DSN + file transport, so the envelope
  pipeline is identical to the real one.
- Web: hand-written CSS design system, no Tailwind, no template layouts.

## Blockers / open risks

1. **No Sentry DSN or account in this environment.** Required for real Sentry screenshots and for
   the "send traces to Sentry" half of the challenge. Code is ready; `.env` needs `SENTRY_DSN`.
2. **No live LLM key.** The OpenAI-compatible adapter exists; the demo replays an authored
   conversation. A live run needs an endpoint/key.
3. **Repo URL:** no GitHub remote is configured. Local git history only.
4. Demo video render is CPU-bound on a shared 4-vCPU box.

## Next

- Judge simulation scorecard and fixes (done: `docs/judge-scorecard.md`, average 8.7; the two
  sub-9 axes are both blocked on the missing Sentry credential).
- Submission draft written at `docs/submission/devto-post.md`; stops before publishing.
- Remaining for the user: add `SENTRY_DSN`, capture Sentry dashboard screenshots, add the public
  repo URL, publish the post.
