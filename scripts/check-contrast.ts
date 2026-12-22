/**
 * Prints the WCAG contrast audit for the design tokens.
 *
 *   npx tsx scripts/check-contrast.ts
 */
import { checkPairs, DESIGN_CONTRAST_PAIRS } from "../src/a11y/contrast.js";

const results = checkPairs(DESIGN_CONTRAST_PAIRS);
for (const result of results) {
  console.log(
    `${result.pass ? "PASS" : "FAIL"}  ${result.ratio.toFixed(2).padStart(5)} (min ${result.minimum})  ${result.name}`,
  );
}
const failures = results.filter((result) => !result.pass);
console.log(`\n${results.length - failures.length}/${results.length} pairs meet WCAG AA.`);
if (failures.length > 0) process.exit(1);
