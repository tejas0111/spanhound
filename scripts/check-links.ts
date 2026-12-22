/**
 * Checks relative links and image paths in Markdown files.
 *
 *   npx tsx scripts/check-links.ts
 */
import { existsSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { execFileSync } from "node:child_process";

const root = process.cwd();
const files = execFileSync("git", ["ls-files", "*.md"], { cwd: root })
  .toString()
  .trim()
  .split("\n")
  .filter(Boolean);

const linkPattern = /!?\[[^\]]*\]\(([^)\s]+)(?:\s+"[^"]*")?\)/g;
let broken = 0;
let checked = 0;

for (const file of files) {
  if (file.startsWith("node_modules/")) continue;
  const text = readFileSync(join(root, file), "utf8");
  for (const match of text.matchAll(linkPattern)) {
    const target = match[1]!;
    if (/^(https?:|mailto:|#|data:)/.test(target)) continue;
    const clean = target.split("#")[0]!;
    if (!clean) continue;
    checked++;
    const resolved = resolve(dirname(join(root, file)), clean);
    if (!existsSync(resolved)) {
      broken++;
      console.log(`BROKEN ${file} -> ${target}`);
    }
  }
}

console.log(`\n${checked - broken}/${checked} relative links resolve across ${files.length} markdown files.`);
if (broken > 0) process.exit(1);
