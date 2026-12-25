/**
 * Captures product screenshots (not Sentry screenshots) into docs/assets/screens/.
 * Run the built web app first: npm run build, then npx tsx scripts/screenshots.ts
 */
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { serve } from "@hono/node-server";
import { chromium, type Page } from "playwright-core";
import { createApp } from "../src/server.js";

const outDir = join(process.cwd(), "docs", "assets", "screens");
mkdirSync(outDir, { recursive: true });

const chrome = process.env.CHROME_PATH ?? "/usr/bin/chromium";
const url = await new Promise<string>((resolve) => {
  serve({ fetch: createApp().fetch, port: 0 }, (info) => resolve(`http://127.0.0.1:${info.port}`));
});

const browser = await chromium.launch({
  executablePath: chrome,
  args: ["--no-sandbox", "--disable-gpu", "--disable-dev-shm-usage"],
});

async function shot(
  file: string,
  path: string,
  viewport: { width: number; height: number },
  action?: (page: Page) => Promise<void>,
): Promise<void> {
  const page = await browser.newPage({ viewport, deviceScaleFactor: 1 });
  await page.goto(`${url}${path}`, { waitUntil: "networkidle" });
  if (action) await action(page);
  await page.screenshot({ path: join(outDir, file) });
  await page.close();
  console.log("wrote", join(outDir, file));
}

await shot("landing-desktop.png", "/", { width: 1440, height: 1000 });
await shot("landing-mobile.png", "/", { width: 375, height: 812 });
await shot("docs.png", "/docs", { width: 1440, height: 1000 });
await shot("console-broken.png", "/app", { width: 1440, height: 1000 }, async (page) => {
  await page.locator(".side-finding-head").first().click();
  await page.locator(".ev-row").first().click();
  await page.waitForTimeout(300);
});
await shot("console-fixed.png", "/app", { width: 1440, height: 1000 }, async (page) => {
  await page.getByRole("button", { name: /Replay with fix/i }).click();
  await page.waitForTimeout(300);
});
await shot("console-self-audit.png", "/app", { width: 1440, height: 1000 }, async (page) => {
  await page.getByRole("button", { name: /investigator · before/i }).click();
  await page.locator(".side-finding-head").first().click();
  await page.waitForTimeout(300);
});
await shot("console-mobile.png", "/app", { width: 375, height: 812 });

await browser.close();
process.exit(0);
