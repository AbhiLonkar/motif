import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  checkPalette,
  contrastRatio,
  deltaE,
  parseOklch,
  readTokenBlock,
  type Oklch,
} from "@/playground/lib/color-science";

// The same checks as `npm run check:chart-palette`, so a token edit that breaks the palette fails
// the test run too (not only the separate script).
const css = readFileSync(join(process.cwd(), "src", "styles", "globals.css"), "utf8");

const SCOPES = [
  { name: "light", mode: "light", selectors: [":root"] },
  { name: "dark", mode: "dark", selectors: [":root", ".dark"] },
  { name: "override light", mode: "light", selectors: [":root", ".theme-test"] },
  {
    name: "override dark",
    mode: "dark",
    selectors: [":root", ".dark", ".theme-test", ".theme-test:where(.dark)"],
  },
] as const;

function tokensFor(selectors: readonly string[]): Record<string, string> {
  return Object.assign({}, ...selectors.map((s) => readTokenBlock(css, s))) as Record<string, string>;
}

function color(tokens: Record<string, string>, name: string): Oklch {
  const parsed = parseOklch(tokens[name] ?? "");
  if (!parsed) throw new Error(`${name} is not a literal oklch()`);
  return parsed;
}

describe("chart palette tokens", () => {
  it.each(SCOPES)("$name: series pass contrast and adjacent CVD separation", ({ mode, selectors }) => {
    const tokens = tokensFor(selectors);
    const background = color(tokens, "--background");
    const series = Array.from({ length: 8 }, (_, i) => color(tokens, `--chart-${i + 1}`));
    const report = checkPalette(series, background, { mode });
    expect(report.failures).toEqual([]);
    expect(report.worstContrast).toBeGreaterThanOrEqual(3);
    expect(report.worstCvd.cvd).toBeGreaterThanOrEqual(8);
    expect(report.worstNormal.normal).toBeGreaterThanOrEqual(15);
  });

  it.each(SCOPES)("$name: positive and negative are told apart without colour vision", ({ selectors }) => {
    const tokens = tokensFor(selectors);
    const positive = color(tokens, "--chart-positive");
    const negative = color(tokens, "--chart-negative");
    const background = color(tokens, "--background");
    expect(Math.min(deltaE(positive, negative, "protan"), deltaE(positive, negative, "deutan"))).toBeGreaterThanOrEqual(8);
    expect(contrastRatio(positive, background)).toBeGreaterThanOrEqual(3);
    expect(contrastRatio(negative, background)).toBeGreaterThanOrEqual(3);
  });

  it("defines every semantic chart token in light and dark", () => {
    for (const selectors of [[":root"], [":root", ".dark"]]) {
      const tokens = tokensFor(selectors);
      for (const name of ["positive", "negative", "neutral", "grid", "axis", "reference"]) {
        expect(tokens[`--chart-${name}`], `--chart-${name}`).toBeTruthy();
      }
    }
  });

  it("the checker rejects a palette that a colour-blind reader cannot split", () => {
    const white: Oklch = { l: 1, c: 0, h: 0 };
    // A red and a green at equal lightness: the classic protan/deutan confusion.
    const report = checkPalette(
      [
        { l: 0.6, c: 0.17, h: 25 },
        { l: 0.6, c: 0.17, h: 140 },
      ],
      white,
      { mode: "light" },
    );
    expect(report.pass).toBe(false);
    expect(report.worstCvd.cvd).toBeLessThan(8);
  });
});
