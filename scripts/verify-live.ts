/**
 * Checks the deployed site for console errors and broken same-origin links.
 *
 *   LIVE_URL=https://... npx tsx scripts/verify-live.ts
 */
import { chromium } from "playwright-core";

const base = process.env.LIVE_URL ?? "http://localhost:3000";
const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH ?? "/usr/bin/chromium",
  args: ["--no-sandbox", "--disable-gpu"],
});
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
const problems: string[] = [];
page.on("console", (message) => {
  if (message.type() === "error") problems.push(`console error: ${message.text()}`);
});
page.on("pageerror", (error) => problems.push(`page error: ${error.message}`));

const links = new Set<string>();
for (const path of ["/", "/docs", "/app"]) {
  await page.goto(`${base}${path}`, { waitUntil: "networkidle" });
  console.log(`loaded ${path}: ${await page.title()}`);
  const hrefs = await page.$$eval("a[href]", (anchors) =>
    anchors.map((anchor) => (anchor as HTMLAnchorElement).href),
  );
  for (const href of hrefs) {
    if (href.startsWith(base) && !href.includes("#")) links.add(href);
  }
}

for (const href of [...links].sort()) {
  const path = new URL(href).pathname;
  const response = await fetch(`${base}${path}`);
  if (!response.ok) problems.push(`broken link ${path}: ${response.status}`);
  else console.log(`link ok ${path}`);
}

await browser.close();
if (problems.length > 0) {
  console.error(`\n${problems.length} problem(s):`);
  for (const problem of problems) console.error(`- ${problem}`);
  process.exit(1);
}
console.log("\nno console errors, all same-origin links resolve");
