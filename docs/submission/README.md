# Submission package

Everything the entry needs, and what is still pending.

| Artifact | Path | Status |
| --- | --- | --- |
| dev.to post draft | `docs/submission/devto-post.md` | ready for review, not published |
| Publishing checklist | `docs/submission/PUBLISHING.md` | 6 steps, 3 need credentials |
| Cover image | `docs/assets/cover.png` | ready (upload in the dev.to editor) |
| Demo video (82s) | `video/out/spanhound-demo.mp4` | ready |
| Demo video (54s cut) | `video/out/spanhound-demo-60s.mp4` | ready |
| Captions | `video/out/spanhound-demo.srt` | ready |
| Product screenshots | `docs/assets/screens/` | ready |
| Detector calibration | `docs/detector-eval.md` | ready |
| Judge panels | `docs/judge-scorecard.md`, `docs/judge-simulation-cycle*.md` | ready |
| Sentry dashboard screenshots | - | **blocked**: no Sentry DSN/account |
| Public repository URL | - | **blocked**: `GITHUB_TOKEN` unset |

## Before publishing

1. Add `SENTRY_DSN`, run `npm run sentry:demo`, capture the AI Agents views, and insert them.
2. Publish the repo and fill the Code section.
3. Upload the video or keep the sandbox URL (it only lives while the sandbox runs).
4. Upload the cover image.
5. Re-check every number against `npm run demo` and `npm run eval:detectors`.
6. Publish. (The final click is left to the user by design.)
