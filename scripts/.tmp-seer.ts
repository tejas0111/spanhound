import { chromium } from "playwright-core";
const browser = await chromium.connectOverCDP("http://127.0.0.1:9222");
const ctx = browser.contexts()[0];
const page = await ctx.newPage();
await page.setViewportSize({ width: 1700, height: 1050 });
await page.goto("https://na-ers.sentry.io/explore/traces/trace/13154e2e1ff64b278e81ba99305801b1/?project=4512668169797712&statsPeriod=24h", { waitUntil: "domcontentloaded", timeout: 60000 });
await page.waitForFunction(() => document.body.innerText.includes("invoke_agent Shelfmate"), null, { timeout: 45000 }).catch(()=>{});
await page.waitForTimeout(2500);
await page.locator('[aria-label="Ask Seer"]').first().click().catch(e=>console.log("ask click", String(e).slice(0,80)));
await page.waitForTimeout(5000);
let text = (await page.locator("body").innerText()).replace(/\s+/g," ");
console.log("panel open:", text.includes("Seer Agent"), "| has prompt:", /Ask Seer a question/i.test(text));
const fields = await page.evaluate(() => Array.from(document.querySelectorAll('textarea, [contenteditable="true"], [role="textbox"], input')).map(e => ({tag:e.tagName, ph:e.getAttribute('placeholder'), role:e.getAttribute('role'), ce:e.getAttribute('contenteditable')})));
console.log("fields:", JSON.stringify(fields));
// click near the chat input at bottom right and type
await page.mouse.click(1470, 990);
await page.waitForTimeout(500);
const q = "Which tool calls failed in this trace, and after the error did the model repeat the same call?";
await page.keyboard.type(q, { delay: 8 });
await page.waitForTimeout(500);
text = (await page.locator("body").innerText()).replace(/\s+/g," ");
console.log("typed present:", text.includes("Which tool calls failed"));
await page.keyboard.press("Enter");
for (let i = 0; i < 14; i++) {
  await page.waitForTimeout(5000);
  text = (await page.locator("body").innerText()).replace(/\s+/g," ");
  const idx = text.lastIndexOf("Ask Seer anything");
  console.log(`t=${(i+1)*5}s len=${text.length} idx=${idx} tail=${text.slice(Math.max(0,text.length-260))}`);
  if (idx >= 0 && text.length > text.indexOf("Ask Seer anything") + 500 && i >= 1) { /* maybe answered */ }
}
await page.screenshot({ path: "/data/tmp/seer-answer.png" });
console.log("shot saved");
await page.close(); process.exit(0);
