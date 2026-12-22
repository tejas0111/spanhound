# Credential handoff plan

What each credential unlocks, and exactly what runs when it appears. Nothing here is required for
the local demo.

## Sentry

| Variable / access | Unlocks | Commands |
| --- | --- | --- |
| `SENTRY_DSN` | Sending real spans, errors and conversations to a Sentry project | `npm run sentry:demo`, `npm run demo` |
| Sentry login/session or auth token | Dashboard screenshots (AI Agents Overview, Models, Tools, AI Spans, Conversations) | Drive `sentry.io` with Playwright and capture the views listed in `docs/submission/PUBLISHING.md` |

A DSN alone cannot produce screenshots: the dashboard needs authenticated access. The spans are
already Sentry-shaped, so no code change is needed - `initTelemetry` switches transport when
`SENTRY_DSN` is set.

## GitHub

| Variable | Unlocks | Commands |
| --- | --- | --- |
| `GITHUB_TOKEN` | A public repository URL and the Code section of the submission | `gh repo create spanhound --public --source . --push` |

Never print the token. The repository is already a clean git history.

Recommended repository settings once published:

- **Topics:** `sentry`, `agent-tracing`, `ai-agents`, `llm-observability`, `opentelemetry`,
  `typescript`, `hono`, `react`, `vite`, `observability`, `developer-tools`, `tracing`.
- **Description:** "Trace forensics for AI agents: rank what went wrong in an agent run, with span-level evidence, and prove the fix by replay."
- **Website:** the live console URL (while it runs).
- Enable Issues; the issue and PR templates are already in `.github/`.
- The default branch is `master`; CI triggers on both `main` and `master`.

## Live model

| Variable | Unlocks | Commands |
| --- | --- | --- |
| `OPENAI_COMPAT_ENDPOINT`, `OPENAI_API_KEY`, `OPENAI_MODEL` | A live agent run (replaces the authored replay), real latency and cost | `npx tsx scripts/run-patient.ts --task damaged-return` |

The adapter is `src/agent/adapters/openaiCompatible.ts`; no code change is needed.

## Order of operations when credentials arrive

1. Set `SENTRY_DSN`, run `npm run sentry:demo`, confirm spans arrive in the Sentry project.
2. Capture the dashboard views and insert them in the post (`docs/submission/devto-post.md`).
3. If a model endpoint exists, re-record the patient conversations live and rebuild the fixtures.
4. If `GITHUB_TOKEN` exists, create and push the repository, then fill the Code section.
5. Re-run `npm test`, `scripts/verify-live.ts` and `scripts/check-links.ts`.
6. Leave the final publish click to the user.
