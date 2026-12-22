# Publishing checklist

The post draft is clean: these are the steps that still need a human or credentials.
Do not publish until every item is done or consciously waived.

1. **Sentry evidence (required by the rules).** With `SENTRY_DSN` set, run
   `npm run sentry:demo`. Then capture:
   - Explore → Agents → **Conversations** (the Shelfmate run)
   - Explore → Agents → **Traces** → the `invoke_agent Shelfmate` trace
   - **AI Spans** view of that trace
   - Dashboards → AI Agents → **Overview**, **Models**, **Tools**
   Insert them in "Traces and Screenshots" and replace the paragraph that says no Sentry
   screenshots are included. The table of Sentry views in the post can then describe what was seen.
2. **Code link.** Publish the repository and replace the Code section with its URL. No public
   remote exists in this environment (`GITHUB_TOKEN` is unset).
3. **Video.** The post links to
   `https://3000-agrij76ilu7td2ow75y7y46w24.instabox.tech/demo/spanhound-demo.mp4`. That URL only
   works while the sandbox runs; upload the MP4 to dev.to or a permanent host and replace both links.
4. **Live URL.** Same caveat. Keep it or replace it with a permanent deployment.
5. **Cover image.** Upload `docs/assets/cover.png` as the post cover.
6. **Final read.** Re-check the Limits section and every number against the current
   `npm run demo` output. Delete this file from the post's orbit if the repo is shared publicly.
