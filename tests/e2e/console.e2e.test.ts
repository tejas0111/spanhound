/**
 * End-to-end test of the core console flow in a real browser:
 * load the demo -> open a finding -> jump to its evidence span -> switch to the fixed run.
 *
 * Requires a Chromium binary. On this machine: /usr/bin/chromium.
 * Skipped automatically when none is installed.
 */
import { execSync } from "node:child_process";
import { existsSync } from "node:fs";
import { join } from "node:path";import { serve } from "@hono/node-server";
import { chromium, type Browser, type Locator } from "playwright-core";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createApp } from "../../src/server.js";

const CHROME_CANDIDATES = [
  process.env.CHROME_PATH,
  "/usr/bin/chromium",
  "/usr/bin/chromium-browser",
  "/usr/bin/google-chrome",
].filter((candidate): candidate is string => Boolean(candidate && existsSync(candidate)));

const distIndex = join(process.cwd(), "web", "dist", "index.html");

async function visible(locator: Locator, timeout = 20_000): Promise<Locator> {
  await locator.first().waitFor({ state: "visible", timeout });
  return locator.first();
}

describe.skipIf(CHROME_CANDIDATES.length === 0)("console e2e", () => {
  let server: ReturnType<typeof serve> | undefined;
  let browser: Browser | undefined;
  let url = "";

  beforeAll(async () => {
    if (!existsSync(distIndex)) {
      execSync("npx vite build --config web/vite.config.ts", { stdio: "ignore" });
    }
    await new Promise<void>((resolve) => {
      server = serve({ fetch: createApp().fetch, port: 0 }, (info) => {
        url = `http://127.0.0.1:${info.port}`;
        resolve();
      });
    });
    browser = await chromium.launch({
      executablePath: CHROME_CANDIDATES[0],
      args: ["--no-sandbox", "--disable-gpu", "--disable-dev-shm-usage"],
    });
  }, 120_000);

  afterAll(async () => {
    await browser?.close();
    server?.close();
  });

  it("loads a run, opens a finding, inspects evidence, and replays the fix", async () => {
    const page = await browser!.newPage({ viewport: { width: 1440, height: 1000 } });
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(String(error)));
    page.on("console", (message) => {
      if (message.type() === "error") errors.push(message.text());
    });

    await page.goto(`${url}/app`, { waitUntil: "domcontentloaded" });

    // Keyboard users can skip straight to the content.
    await page.keyboard.press("Tab");
    await visible(page.getByRole("link", { name: "Skip to content" }));

    // The demo bundle loads and the broken run is selected.
    await visible(page.locator(".side-finding-head"));
    const metrics = await page.locator(".metric-value").allTextContents();
    expect(metrics.join(" ")).toContain("3,251");
    const demo = (await (await fetch(`${url}/api/demo`)).json()) as {
      buggy: { findings: unknown[] };
    };
    expect(await page.locator(".side-finding").count()).toBe(demo.buggy.findings.length);
    expect(demo.buggy.findings.length).toBeGreaterThanOrEqual(3);

    // Open the top finding.
    await page.locator(".side-finding-head").first().click();
    await visible(page.locator(".side-finding-body"));
    expect(await page.locator(".side-finding-body .fix-label").first().textContent()).toContain("Fix");

    // Clicking evidence opens the span inspector with the same span id.
    const spanId = (await page.locator(".ev-span").first().textContent())?.trim();
    expect(spanId).toBeTruthy();
    await page.locator(".ev-row").first().click();
    const inspector = await visible(page.locator(".console-side .panel-head").first());
    expect(await inspector.textContent()).toContain(spanId!);

    // Escape closes the inspector and returns focus somewhere usable.
    await page.keyboard.press("Escape");
    await page.waitForTimeout(200);
    expect(await page.evaluate(() => document.activeElement?.tagName)).not.toBe("BODY");

    // Replay the fixed configuration.
    await page.getByRole("button", { name: /Replay with fix/i }).click();
    await visible(page.getByText(/Replay with fix applied/i));
    await visible(page.getByText("No findings"));
    expect(await page.locator(".side-finding").count()).toBe(0);

    // The span-level diff explains what the fix changed.
    await visible(page.getByText("Trace diff"));
    await visible(page.locator(".compare-row", { hasText: "retry_storm" }));
    await visible(page.locator(".compare-row", { hasText: "input tokens" }));

    // Replay navigation stays inside the selected task.
    await page.locator("#run-select").selectOption("cheapest-book-fixed");
    await visible(page.getByText(/Replay with fix applied/i));
    await page.getByRole("button", { name: /Back to the broken run/i }).click();
    expect(await page.locator("#run-select").inputValue()).toBe("cheapest-book-buggy");

    // The investigator run shows the agent's own narrative.
    await page.getByRole("button", { name: /investigator · before/i }).click();
    await visible(page.getByText(/The headline is a retry loop/));

    // Any trace can be imported, not only the bundled demo pair.
    await page
      .locator('input[type="file"]')
      .setInputFiles(join(process.cwd(), "fixtures", "traces", "shelfmate-cheapest-book-buggy.json"));
    await visible(page.getByText(/Imported trace · analyzed in this session/));
    const taskLine = await page
      .locator(".console-main p")
      .filter({ hasText: "Task:" })
      .first()
      .textContent();
    expect(taskLine).toMatch(/cheapest/i);

    expect(errors).toEqual([]);
    await page.close();
  }, 90_000);
});
