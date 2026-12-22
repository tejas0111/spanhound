/** WCAG 2.1 contrast utilities. Pure, so the palette can be tested like any other logic. */

export function hexToRgb(hex: string): [number, number, number] {
  const value = hex.replace("#", "").trim();
  const full =
    value.length === 3
      ? value
          .split("")
          .map((char) => char + char)
          .join("")
      : value;
  if (!/^[0-9a-f]{6}$/i.test(full)) throw new Error(`not a hex colour: ${hex}`);
  return [
    Number.parseInt(full.slice(0, 2), 16),
    Number.parseInt(full.slice(2, 4), 16),
    Number.parseInt(full.slice(4, 6), 16),
  ];
}

export function relativeLuminance(hex: string): number {
  const [r, g, b] = hexToRgb(hex).map((channel) => {
    const c = channel / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function contrastRatio(foreground: string, background: string): number {
  const a = relativeLuminance(foreground);
  const b = relativeLuminance(background);
  const [light, dark] = a > b ? [a, b] : [b, a];
  return (light + 0.05) / (dark + 0.05);
}

export interface ContrastPair {
  name: string;
  foreground: string;
  background: string;
  /** 4.5 for body text, 3 for large text and UI boundaries. */
  minimum: number;
}

export interface ContrastResult extends ContrastPair {
  ratio: number;
  pass: boolean;
}

export function checkPairs(pairs: ContrastPair[]): ContrastResult[] {
  return pairs.map((pair) => {
    const exact = contrastRatio(pair.foreground, pair.background);
    // Compare the exact ratio: rounding first lets 4.4954 pass a 4.5 minimum.
    return { ...pair, ratio: Number(exact.toFixed(2)), pass: exact >= pair.minimum };
  });
}

/** The palette combinations the UI actually uses. */
export const DESIGN_CONTRAST_PAIRS: ContrastPair[] = [
  { name: "body ink on paper", foreground: "#15140f", background: "#f1ede2", minimum: 4.5 },
  { name: "secondary ink on paper", foreground: "#555246", background: "#f1ede2", minimum: 4.5 },
  { name: "muted mono on paper", foreground: "#6e695b", background: "#f1ede2", minimum: 4.5 },
  { name: "signal on paper", foreground: "#bd3820", background: "#f1ede2", minimum: 4.5 },
  { name: "moss on paper", foreground: "#2e4a3b", background: "#f1ede2", minimum: 4.5 },
  { name: "ink on paper-2", foreground: "#15140f", background: "#e8e2d3", minimum: 4.5 },
  { name: "console ink on console", foreground: "#ede7d8", background: "#14140f", minimum: 4.5 },
  { name: "console secondary", foreground: "#a8a293", background: "#14140f", minimum: 4.5 },
  { name: "console ink on console-2", foreground: "#ede7d8", background: "#1d1c16", minimum: 4.5 },
  { name: "amber on console", foreground: "#d9a441", background: "#14140f", minimum: 4.5 },
  { name: "error text on console", foreground: "#f0a08c", background: "#14140f", minimum: 4.5 },
  { name: "success text on console", foreground: "#8fbfa3", background: "#14140f", minimum: 4.5 },
  { name: "paper text on ink button", foreground: "#f1ede2", background: "#15140f", minimum: 4.5 },
  { name: "signal border on paper", foreground: "#bd3820", background: "#f1ede2", minimum: 3 },
  { name: "secondary ink on paper-2", foreground: "#555246", background: "#e8e2d3", minimum: 4.5 },
  { name: "ink on paper-3", foreground: "#15140f", background: "#f7f4ec", minimum: 4.5 },
  { name: "signal on paper-3", foreground: "#bd3820", background: "#f7f4ec", minimum: 4.5 },
  { name: "console ink on console-3", foreground: "#ede7d8", background: "#26251d", minimum: 4.5 },
  { name: "console secondary on console-2", foreground: "#a8a293", background: "#1d1c16", minimum: 4.5 },
  { name: "amber on console-2", foreground: "#d9a441", background: "#1d1c16", minimum: 4.5 },
  { name: "error text on console-2", foreground: "#f0a08c", background: "#1d1c16", minimum: 4.5 },
  { name: "success text on console-2", foreground: "#8fbfa3", background: "#1d1c16", minimum: 4.5 },
];
