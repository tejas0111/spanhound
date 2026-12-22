# START HERE

Spanhound - trace forensics for AI agents. A submission for the
[Sentry Agent Tracing Challenge](https://dev.to/challenges/sentry-2026-12-02) (deadline Dec 27, 2026).

## Watch it

[![Spanhound demo](https://raw.githubusercontent.com/tejas0111/spanhound/master/video/out/poster.jpg)](https://raw.githubusercontent.com/tejas0111/spanhound/master/video/out/spanhound-demo.mp4)

84-second demo · 54-second cut in `video/out/`.

Repository: https://github.com/tejas0111/spanhound

## What is done

- Working product: trace parser (Sentry / OTel / JSON), 7 pure detectors with span-level evidence,
  a traced investigator agent, two patient tasks with before/after replay, a web console, docs, CLI
  and API.
- `72` tests pass, including a real-browser e2e. Typecheck, lint, build, a clean-clone run, the
  375px check, the link check and a 22-pair WCAG contrast audit all pass.
- Demo video (82s master, 54s cut), captions, screenshots, cover image.
- Submission post: `docs/submission/devto-post.md` (not published).
- Live demo: https://3000-agrij76ilu7td2ow75y7y46w24.instabox.tech (lives while the sandbox runs).

## What needs you

The challenge requires Sentry-delivered traces and Sentry dashboard screenshots in the post.
This build environment has no Sentry account, DSN, model endpoint or GitHub token, so those steps
could not be done here. Details and exact commands: `docs/CREDENTIALS-PLAN.md` and
`docs/submission/PUBLISHING.md`.

In short:

1. `SENTRY_DSN` -> sends the real spans to your Sentry project (`npm run sentry:demo`).
2. Sentry dashboard access -> capture the AI Agents views and insert them in the post.
3. An OpenAI-compatible model endpoint -> replaces the authored replay with a live run.
4. `GITHUB_TOKEN` -> publishes the repository and fills the post's Code section.

## The 60-second local tour

```bash
npm ci
npm run demo        # ranked findings for the broken demo run
npm run replay      # the same task after the fixes
npm run dev         # API + built console on http://localhost:3000
```

Nothing local needs a key or an account.
