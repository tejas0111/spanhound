/**
 * Captures the visual assets for the demo video at 2x resolution.
 * Requires the app server on localhost:3000.
 *   npx tsx video/capture.ts
 */
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { chromium } from "playwright-core";

const base = process.env.APP_URL ?? "http://localhost:3000";
const out = join(process.cwd(), "video", "shots");
mkdirSync(out, { recursive: true });

const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH ?? "/usr/bin/chromium",
  args: ["--no-sandbox", "--disable-gpu"],
});
const page = await browser.newPage({
  viewport: { width: 1920, height: 1080 },
  deviceScaleFactor: 2,
});

async function open(path: string): Promise<void> {
  await page.goto(`${base}${path}`, { waitUntil: "networkidle" });
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(400);
}

async function shot(name: string): Promise<void> {
  await page.screenshot({ path: join(out, `${name}.png`) });
  console.log("wrote", name);
}

async function card(name: string): Promise<void> {
  await page.goto(pathToFileURL(join(process.cwd(), "video", "cards", `${name}.html`)).href);
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(200);
  await shot(name);
}

await card("title");

await open("/app");
await shot("console-broken");
await page.locator(".side-finding-head").first().click();
await page.locator(".side-finding-body .ev-row").first().click();
await page.waitForTimeout(300);
await shot("console-evidence");

await open("/");
await shot("landing");
await page.getByText("Built on the gen_ai schema").first().scrollIntoViewIfNeeded();
await page.waitForTimeout(400);
await shot("landing-sentry");
await page.getByText("The trace said fine").first().scrollIntoViewIfNeeded();
await page.waitForTimeout(400);
await shot("landing-finding");

await open("/app");
await page.getByRole("button", { name: /Replay with fix/i }).click();
await page.waitForTimeout(400);
await shot("console-fixed");

await open("/docs");
await shot("docs");

await card("end");

await browser.close();
