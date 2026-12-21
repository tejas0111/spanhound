# docs/assets

Screenshots live in `screens/` and are captured by `npx tsx scripts/screenshots.ts` against the
built app. They are real captures of the running product, not mock-ups:

- `screens/landing-desktop.png`, `screens/landing-mobile.png`
- `screens/console-broken.png` (finding open, span inspector visible)
- `screens/console-fixed.png` (replay with the fix applied)
- `screens/console-mobile.png`
- `screens/docs.png`

The demo video is in `video/out/` (`spanhound-demo.mp4`, `spanhound-demo-60s.mp4`, SRT and poster).

**Not here:** Sentry dashboard screenshots. The build environment had no Sentry account or DSN. To
capture them, set `SENTRY_DSN`, run `npm run demo` (and the investigator), then screenshot
Dashboards → AI Agents (Overview, Models, Tools), the AI Spans view of a trace, and Conversations.
