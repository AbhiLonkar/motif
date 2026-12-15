/**
 * Chart colour helpers: series colours from the `--chart-*` tokens, per-series CSS variables,
 * and sequential / diverging scales interpolated in OKLCH.
 *
 * **Everything returns CSS, not resolved colours**, so a theme (dark mode, the playground's
 * Theme override, a brand theme) recolours a chart with no code change. Scales are written as
 * `color-mix(in oklch, …)` over the tokens, so they follow the theme too. For the rare case that
 * needs numbers (canvas, an exported legend), `readChartToken` + `mixOklch` interpolate in JS.
 *
 * Palette rules (enforced by `scripts/check-chart-palette.ts`):
 * - assign `--chart-1…8` **in order** by series position, never by value or rank, and never
 *   cycle: a ninth series folds into "Other" (`topN` in `@/lib/chart-data`) or gets an explicit
 *   colour;
 * - colour follows the entity: hiding a series must not repaint the others (the container
 *   assigns colours from the config's order, not from the visible list).
 */

export const CHART_SERIES_COUNT = 8;

/** Token names usable as a series `color` shorthand ("chart-3", "primary"). */
const TOKEN_NAMES = new Set([
  "primary",
  "secondary",
  "accent",
  "muted",
  "muted-foreground",
  "foreground",
  "destructive",
  "success",
  "warning",
  "info",
  "border",
]);

/** `var(--chart-N)` for the series at `index` (0-based), or the neutral token past the eighth. */
export function chartSeriesToken(index: number): string {
  if (!Number.isInteger(index) || index < 0 || index >= CHART_SERIES_COUNT) {
    return "var(--chart-neutral)";
  }
  return `var(--chart-${index + 1})`;
}

/**
 * Resolves a config `color` to CSS:
 * - `undefined` → the series' slot token (`var(--chart-N)`);
 * - `"chart-3"`, `"chart-positive"`, `"primary"` … (a Motif token name) → `var(--chart-3)`;
 * - `"--brand"` → `var(--brand)`;
 * - anything else is used as written (`"oklch(…)"`, `"var(--x)"`, `"currentColor"`).
 */
export function resolveChartColor(color: string | undefined, index: number): string {
  if (!color) return chartSeriesToken(index);
  const trimmed = color.trim();
  if (trimmed.startsWith("--")) return `var(${trimmed})`;
  if (/^chart-[a-z0-9-]+$/.test(trimmed) || TOKEN_NAMES.has(trimmed)) return `var(--${trimmed})`;
  return trimmed;
}

/** A series key made safe for a CSS custom-property name ("Net profit" → "Net-profit"). */
export function cssIdent(key: string): string {
  const cleaned = key.replace(/[^a-zA-Z0-9_-]/g, "-");
  return /^[0-9-]/.test(cleaned) ? `s${cleaned}` : cleaned || "series";
}

/** The per-series variable ChartContainer declares: `--color-revenue`. */
export function seriesVarName(key: string): string {
  return `--color-${cssIdent(key)}`;
}

/** `var(--color-revenue)`: what every mark, swatch and tooltip indicator paints with. */
export function seriesColor(key: string): string {
  return `var(${seriesVarName(key)})`;
}

/* -------------------------------------------------------------------------------------------------
 * Scales (CSS, theme-following)
 * -----------------------------------------------------------------------------------------------*/

function clamp01(t: number) {
  return Number.isFinite(t) ? Math.min(1, Math.max(0, t)) : 0;
}

function pct(t: number) {
  return `${Math.round(clamp01(t) * 1000) / 10}%`;
}

export interface SequentialScaleOptions {
  /** Colour for 0. Default `var(--chart-sequential-start)` (near the background). */
  start?: string;
  /** Colour for 1. Default `var(--chart-sequential-end)`. */
  end?: string;
}

/** Colour at `t` (0–1) on a one-hue sequential scale, mixed in OKLCH. */
export function sequentialColor(t: number, options: SequentialScaleOptions = {}): string {
  const start = options.start ?? "var(--chart-sequential-start)";
  const end = options.end ?? "var(--chart-sequential-end)";
  const k = clamp01(t);
  if (k === 0) return start;
  if (k === 1) return end;
  return `color-mix(in oklch, ${end} ${pct(k)}, ${start})`;
}

export interface DivergingScaleOptions {
  /** Colour for -1. Default `var(--chart-negative)`. */
  negative?: string;
  /** Colour for 0: a neutral, never a hue. Default `var(--chart-diverging-mid)`. */
  mid?: string;
  /** Colour for +1. Default `var(--chart-positive)`. */
  positive?: string;
}

/** Colour at `t` (-1…1) on a diverging scale: equal arms around a neutral midpoint. */
export function divergingColor(t: number, options: DivergingScaleOptions = {}): string {
  const negative = options.negative ?? "var(--chart-negative)";
  const mid = options.mid ?? "var(--chart-diverging-mid)";
  const positive = options.positive ?? "var(--chart-positive)";
  const k = Number.isFinite(t) ? Math.min(1, Math.max(-1, t)) : 0;
  if (k === 0) return mid;
  const pole = k < 0 ? negative : positive;
  if (Math.abs(k) === 1) return pole;
  return `color-mix(in oklch, ${pole} ${pct(Math.abs(k))}, ${mid})`;
}

/** `steps` evenly spaced sequential colours (legend swatches, binned heatmaps). */
export function sequentialSteps(steps: number, options?: SequentialScaleOptions): string[] {
  const n = Number.isFinite(steps) ? Math.min(Math.max(Math.round(steps), 2), 32) : 5;
  return Array.from({ length: n }, (_, i) => sequentialColor(i / (n - 1), options));
}

/** `2 × stepsPerArm + 1` diverging colours, negative pole first. */
export function divergingSteps(stepsPerArm: number, options?: DivergingScaleOptions): string[] {
  const n = Number.isFinite(stepsPerArm) ? Math.min(Math.max(Math.round(stepsPerArm), 1), 16) : 3;
  return Array.from({ length: 2 * n + 1 }, (_, i) => divergingColor((i - n) / n, options));
}

/**
 * A value → colour function over a numeric domain. Non-finite values return `missing`
 * (default `var(--chart-neutral)`), and a zero-width domain maps everything to the middle
 * instead of dividing by zero.
 */
export function createSequentialScale(
  domain: readonly [number, number],
  options: SequentialScaleOptions & { missing?: string } = {},
) {
  const [lo, hi] = domain;
  const missing = options.missing ?? "var(--chart-neutral)";
  return (value: number | null | undefined) => {
    if (value === null || value === undefined || !Number.isFinite(value)) return missing;
    const span = hi - lo;
    return sequentialColor(span === 0 || !Number.isFinite(span) ? 0.5 : (value - lo) / span, options);
  };
}

/** Diverging value → colour: `center` (default 0) is the neutral midpoint; arms are symmetric. */
export function createDivergingScale(
  domain: readonly [number, number],
  options: DivergingScaleOptions & { center?: number; missing?: string } = {},
) {
  const center = options.center ?? 0;
  const missing = options.missing ?? "var(--chart-neutral)";
  const reach = Math.max(Math.abs(domain[0] - center), Math.abs(domain[1] - center));
  return (value: number | null | undefined) => {
    if (value === null || value === undefined || !Number.isFinite(value)) return missing;
    return divergingColor(reach === 0 ? 0 : (value - center) / reach, options);
  };
}

/* -------------------------------------------------------------------------------------------------
 * OKLCH in JS (for canvas / exports)
 * -----------------------------------------------------------------------------------------------*/

export interface OklchColor {
  l: number;
  c: number;
  h: number;
  alpha?: number;
}

/** Parses `oklch(L C H [/ A])`, L as 0–1 or a percentage. */
export function parseOklch(input: string): OklchColor | null {
  const match =
    /oklch\(\s*([\d.]+)(%?)\s+([\d.]+)\s+([\d.]+)(?:deg)?\s*(?:\/\s*([\d.]+)(%?))?\s*\)/i.exec(
      input.trim(),
    );
  if (!match) return null;
  const [, l = "0", lPct, c = "0", h = "0", a, aPct] = match;
  const color: OklchColor = { l: Number(l) / (lPct ? 100 : 1), c: Number(c), h: Number(h) };
  if (a !== undefined) color.alpha = Number(a) / (aPct ? 100 : 1);
  return color;
}

export function formatOklch({ l, c, h, alpha }: OklchColor): string {
  const r = (v: number, d: number) => Math.round(v * 10 ** d) / 10 ** d;
  const base = `${r(l, 4)} ${r(c, 4)} ${r(h, 2)}`;
  return alpha === undefined || alpha === 1 ? `oklch(${base})` : `oklch(${base} / ${r(alpha, 3)})`;
}

/** Interpolates two OKLCH colours along the shorter hue arc (what `color-mix(in oklch)` does). */
export function mixOklch(a: OklchColor, b: OklchColor, t: number): OklchColor {
  const k = clamp01(t);
  // An achromatic end has no meaningful hue: borrow the other's so the mix doesn't swing.
  const ha = a.c < 1e-4 ? b.h : a.h;
  const hb = b.c < 1e-4 ? a.h : b.h;
  let dh = hb - ha;
  if (dh > 180) dh -= 360;
  if (dh < -180) dh += 360;
  return {
    l: a.l + (b.l - a.l) * k,
    c: a.c + (b.c - a.c) * k,
    h: (((ha + dh * k) % 360) + 360) % 360,
    alpha: (a.alpha ?? 1) + ((b.alpha ?? 1) - (a.alpha ?? 1)) * k,
  };
}

/** Reads a token's literal value on an element (`readChartToken(el, "--chart-1")`). */
export function readChartToken(element: Element, name: string): OklchColor | null {
  if (typeof getComputedStyle === "undefined") return null;
  return parseOklch(getComputedStyle(element).getPropertyValue(name));
}
