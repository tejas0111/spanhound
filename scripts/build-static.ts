/**
 * Builds the static site for GitHub Pages:
 *   - bakes the /api/demo bundle to demo.json so the console works without a server
 *   - builds the web app under /spanhound/ (override with STATIC_BASE)
 *   - adds 404.html (SPA fallback) and .nojekyll
 *   - copies the demo video, social cut and poster into the site
 *
 *   npm run build:static
 */
import { execFileSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { buildDemoBundle } from "../src/analysis/demo.js";

const root = process.cwd();
const dist = join(root, "web", "dist");
const base = process.env.STATIC_BASE ?? "/spanhound/";

execFileSync("npx", ["vite", "build", "--config", "web/vite.config.ts"], {
  cwd: root,
  stdio: "inherit",
  env: { ...process.env, VITE_BASE: base },
});

// Written after the Vite build because Vite empties dist/.
const bundle = buildDemoBundle();
writeFileSync(join(dist, "demo.json"), `${JSON.stringify(bundle)}\n`);
console.log(`wrote demo.json (${bundle.buggy.findings.length} buggy / ${bundle.fixed.findings.length} fixed findings)`);

copyFileSync(join(dist, "index.html"), join(dist, "404.html"));
// Trailing-slash routes served as real directories, so direct links return 200
// on GitHub Pages instead of relying on the 404 fallback.
for (const route of ["app", "docs"]) {
  mkdirSync(join(dist, route), { recursive: true });
  copyFileSync(join(dist, "index.html"), join(dist, route, "index.html"));
}
writeFileSync(join(dist, ".nojekyll"), "");

mkdirSync(join(dist, "demo"), { recursive: true });
const media = [
  ["video/out/spanhound-demo.mp4", "spanhound-demo.mp4"],
  ["video/out/spanhound-demo-60s.mp4", "spanhound-demo-60s.mp4"],
  ["video/out/poster.jpg", "poster.jpg"],
];
for (const [from, to] of media) {
  const source = join(root, from);
  if (!existsSync(source)) {
    console.warn(`skip ${from} (missing)`);
    continue;
  }
  copyFileSync(source, join(dist, "demo", to));
  console.log(`copied ${from} -> demo/${to}`);
}

console.log(`static site ready in ${dist} (base ${base})`);
