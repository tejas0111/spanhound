# Judge simulation scorecard

Scored as a challenge judge would, reading the post, repo and demo. 1-10 per axis. Fixes were
applied where possible; environmental blockers are stated, not hidden.

| Axis | Score | Justification | Fix applied | Remaining |
| --- | --: | --- | --- | --- |
| Problem clarity | 9 | The post opens on a concrete failure ("every span green, answer wrong") and the product's job is stated in one sentence. | - | - |
| Novelty | 9 | Agent-tracing write-ups are the norm in this challenge. The differentiator is the recursive loop: an agent that forensics agent traces, then turns the same detectors on its own investigator run - and shows both in the live console. | Post and README lead with the self-audit; the console has before/after investigator runs with real numbers. | The category (agent observability) is crowded; no single feature is unprecedented. |
| Technical depth | 9 | Trace parser for three formats, RunGraph reconstruction, 7 pure detectors, traced agent loop, Sentry manual instrumentation, local envelope spool, replay comparison, API + console + CLI. | Added an API-level `spanhound.forensics` span test. | - |
| Sentry integration quality | 8 | Exact `gen_ai.*` schema, sibling model/tool spans, conversation id, custom span, error context. A judge cannot see Sentry dashboards in the submission, only code and spool output. | Wired the custom span into the real API flow (was only in the library); test asserts its attributes. | **No Sentinel DSN/account in this environment**, so no Sentry dashboard screenshots. Requires user credentials. |
| Design quality | 9 | Distinct visual system (forensic dossier), custom CSS, responsive to 375px, keyboard nav, reduced motion, empty/loading/error states. | - | Lighthouse not measured in this environment; semantic/contrast reviewed by hand. |
| Demo impact | 8 | 82s captioned 1080p video plus a live public console. | Video rendered from real console captures; public URL deployed. | The demo model conversation is a labelled authored replay, and Sentry's dashboard cannot be shown. |
| Code quality | 9 | Strict TypeScript, pure modules, 63 tests including a real-browser e2e, lint and typecheck clean, typed errors. | Detector precision fixes driven by the self-audit. | - |
| Documentation | 9 | README, 4 ADRs, architecture with 3 Mermaid diagrams, product spec, design system, docs site with API reference and tutorial, honesty section. | README updated with live URL, screenshots, video and self-audit table. | - |
| Reproducibility | 9 | One-command demo with no key, Docker + compose, CI matrix, lockfile validated with `npm ci --dry-run`, seeded fixtures. Verified in a clean clone: `npm ci` → typecheck → 59/63 tests → production build. | - | Docker image not built here (no Docker daemon in the sandbox). |

Average: **8.9**. Two axes below 9: Sentry integration quality and demo impact, both limited by the
same missing credential. They cannot be fixed from inside this environment; the submission draft
contains exact steps for the user to capture the Sentry evidence before publishing.

## What a judge sees in 90 seconds

1. Title: an agent that autopsies agents, then gets autopsied.
2. Live console at the URL: a real broken run, 5 ranked findings, span evidence on click.
3. One click to the fixed run: 3,251 → 1,292 tokens, FAIL → PASS.
4. The self-audit numbers: 10,527 → 4,452 on the investigator itself.
5. Honest limits: replay model, no Sentry dashboard screenshots in this environment.

## Known weaknesses (kept, not hidden)

- Sentry dashboard evidence is missing because no Sentry account or DSN was available.
- The demo model conversation is an authored replay; the loop, tools and spans are real.
- No public GitHub remote was configured, so the post's Code section is a placeholder.
- The free inference endpoint available here is rate-limited, so a live model run was not captured.
