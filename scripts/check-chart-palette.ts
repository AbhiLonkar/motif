/**
 * npm run check:chart-palette
 *
 * Validates the chart series tokens in src/styles/globals.css, in every theme scope that sets
 * them (light, dark, and the playground's Theme override in both modes):
 *  - every --chart-1…8 has >= 3:1 contrast against that scope's --background (WCAG 1.4.11),
 *    and sits inside the sRGB gamut (so every browser shows the colour that was checked);
 *  - every ADJACENT pair (1-2 … 7-8: neighbours in stacks, groups and legends) is >= 8 OKLab
 *    dE x100 apart under simulated protanopia AND deuteranopia (Machado 2009, severity 1.0),
 *    with 6-8 reported as a warning (legal only with secondary encoding), and >= 15 apart under
 *    normal vision;
 *  - --chart-positive / --chart-negative are told apart under the same simulations.
 * The colour maths lives in src/playground/lib/color-science.ts (also used by the Color lab and
 * src/test/chart-palette.test.ts).
 */
import { readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import {
  checkPalette,
  deltaE,
  parseOklch,
  PALETTE_THRESHOLDS,
  readTokenBlock,
  type Oklch,
} from "../src/playground/lib/color-science.ts";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const css = readFileSync(join(root, "src", "styles", "globals.css"), "utf8");

interface Scope {
  name: string;
  mode: "light" | "dark";
  /** Token blocks, base first: later blocks override earlier ones. */
  selectors: string[];
}

const SCOPES: Scope[] = [
  { name: "light", mode: "light", selectors: [":root"] },
  { name: "dark", mode: "dark", selectors: [":root", ".dark"] },
  { name: "theme override (light)", mode: "light", selectors: [":root", ".theme-test"] },
  {
    name: "theme override (dark)",
    mode: "dark",
    selectors: [":root", ".dark", ".theme-test", ".theme-test:where(.dark)"],
  },
];

const problems: string[] = [];
const notes: string[] = [];

function color(tokens: Record<string, string>, name: string, scope: string): Oklch | null {
  const raw = tokens[name];
  const parsed = raw ? parseOklch(raw) : null;
  if (!parsed) problems.push(`${scope}: ${name} is missing or not a literal oklch() (${raw ?? "unset"})`);
  return parsed;
}

for (const scope of SCOPES) {
  const tokens = Object.assign({}, ...scope.selectors.map((s) => readTokenBlock(css, s))) as Record<
    string,
    string
  >;
  const background = color(tokens, "--background", scope.name);
  const series = Array.from({ length: 8 }, (_, i) => color(tokens, `--chart-${i + 1}`, scope.name));
  if (!background || series.some((c) => !c)) continue;

  const report = checkPalette(series as Oklch[], background, { mode: scope.mode });
  problems.push(...report.failures.map((f) => `${scope.name}: ${f}`));
  notes.push(...report.warnings.map((w) => `${scope.name}: ${w}`));
  console.log(
    `${report.pass ? "✓" : "✗"} ${scope.name.padEnd(24)} contrast >= ${report.worstContrast.toFixed(2)}:1` +
      ` · worst adjacent CVD dE ${report.worstCvd.cvd.toFixed(1)} (--chart-${report.worstCvd.i + 1}/${report.worstCvd.j + 1})` +
      ` · worst normal dE ${report.worstNormal.normal.toFixed(1)}`,
  );

  const positive = color(tokens, "--chart-positive", scope.name);
  const negative = color(tokens, "--chart-negative", scope.name);
  if (positive && negative) {
    const cvd = Math.min(deltaE(positive, negative, "protan"), deltaE(positive, negative, "deutan"));
    if (cvd < PALETTE_THRESHOLDS.cvdTarget)
      problems.push(`${scope.name}: --chart-positive / --chart-negative CVD dE ${cvd.toFixed(1)} < 8`);
    const reportPN = checkPalette([positive, negative], background, { mode: scope.mode });
    problems.push(...reportPN.failures.map((f) => `${scope.name} (positive/negative): ${f}`));
  }
}

for (const note of notes) console.warn(`  ! ${note}`);
if (problems.length > 0) {
  console.error(`\ncheck:chart-palette failed:\n${problems.map((p) => `  ✗ ${p}`).join("\n")}\n`);
  process.exit(1);
}
console.log("✓ check:chart-palette passed.");
