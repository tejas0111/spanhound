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
2. **Code link.** Confirm the Code section links to https://github.com/tejas0111/spanhound.
3. **Video.** Confirm the linked 76-second walkthrough and 51-second cut play correctly
   (the Pages deployment also serves them under `/spanhound/demo/`).
4. **Live site.** Confirm https://tejas0111.github.io/spanhound/ and its `/app/` and `/docs/`
   routes load.
5. **Cover image.** Upload `docs/assets/cover.png` as the post cover.
6. **Final read.** Re-check the Limits section and every number against the current
   `npm run demo` output.
