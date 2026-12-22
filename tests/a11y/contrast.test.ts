import { describe, expect, it } from "vitest";
import {
  DESIGN_CONTRAST_PAIRS,
  checkPairs,
  contrastRatio,
  hexToRgb,
  relativeLuminance,
} from "../../src/a11y/contrast.js";

describe("contrast", () => {
  it("computes known WCAG ratios", () => {
    expect(contrastRatio("#000000", "#ffffff")).toBeCloseTo(21, 0);
    expect(contrastRatio("#ffffff", "#ffffff")).toBeCloseTo(1, 5);
    expect(contrastRatio("#777777", "#ffffff")).toBeCloseTo(4.48, 1);
  });

  it("parses short and long hex and rejects junk", () => {
    expect(hexToRgb("#fff")).toEqual([255, 255, 255]);
    expect(hexToRgb("#15140f")).toEqual([21, 20, 15]);
    expect(() => hexToRgb("nope")).toThrow();
  });

  it("luminance is ordered and bounded", () => {
    expect(relativeLuminance("#000000")).toBe(0);
    expect(relativeLuminance("#ffffff")).toBeCloseTo(1, 5);
  });

  it("compares the exact ratio, not the rounded one", () => {
    const [result] = checkPairs([
      { name: "probe", foreground: "#607c7c", background: "#ffffff", minimum: 4.5 },
    ]);
    expect(result?.ratio).toBe(4.5);
    expect(result?.pass).toBe(false);
  });

  it("every palette pair the UI uses meets its WCAG minimum", () => {
    const results = checkPairs(DESIGN_CONTRAST_PAIRS);
    const failures = results.filter((result) => !result.pass);
    expect(
      failures.map((f) => `${f.name}: ${f.ratio} < ${f.minimum}`),
    ).toEqual([]);
  });
});
