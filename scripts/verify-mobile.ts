/**
 * Verifies the live site at a 375px viewport: no horizontal overflow, no
 * console errors, and every route renders. Screenshots go to the OS temp directory.
 *
 *   LIVE_URL=https://... npx tsx scripts/verify-mobile.ts
 */
import { mkdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium } from "playwright-core";

const base = process.env.LIVE_URL ?? "http://localhost:3000";
const outDir = process.env.SCREENSHOT_DIR ?? join(tmpdir(), "spanhound-screens");
mkdirSync(outDir, { recursive: true });

const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH ?? "/usr/bin/chromium",
  args: ["--no-sandbox", "--disable-gpu", "--disable-dev-shm-usage"],
});
const page = await browser.newPage({ viewport: { width: 375, height: 812 }, deviceScaleFactor: 2 });
const problems: string[] = [];
page.on("console", (message) => {
  if (message.type() === "error") problems.push(`console error: ${message.text()}`);
});
page.on("pageerror", (error) => problems.push(`page error: ${error.message}`));

const routes: Array<[string, string]> = [
  ["/", "landing-mobile"],
  ["/docs", "docs-mobile"],
  ["/app", "console-mobile"],
];

for (const [path, name] of routes) {
  await page.goto(`${base}${path}`, { waitUntil: "networkidle" });
  const overflow = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    innerWidth: window.innerWidth,
  }));
  if (overflow.scrollWidth > overflow.innerWidth + 1) {
    problems.push(`${path}: horizontal overflow ${overflow.scrollWidth}px > ${overflow.innerWidth}px`);
  } else {
    console.log(`${path}: no horizontal overflow at 375px (${overflow.scrollWidth}px)`);
  }
  await page.screenshot({ path: join(outDir, `${name}.png`), fullPage: false });
  console.log(`screenshot ${name}.png`);
}

await browser.close();
if (problems.length > 0) {
  console.error(`\n${problems.length} problem(s):`);
  for (const problem of problems) console.error(`- ${problem}`);
  process.exit(1);
}
console.log("\n375px check passed: no overflow, no console errors");
