/**
 * Data hygiene and data-size helpers for charts. Pure: no React, no DOM.
 *
 * - `cleanChartData` turns every series value into a finite number or `null`, so a chart never
 *   draws NaN: numeric strings are read, other strings are dropped with one development warning,
 *   and `nullMode` decides what a missing value means (`gap` default, `connect`, `zero`).
 * - `seriesExtent` never returns a zero-width domain (all-zero data → 0…1).
 * - `lttb` (Largest-Triangle-Three-Buckets, Steinarsson 2013) keeps a line's visual shape with
 *   a fraction of the points; `downsampleRows` applies it to multi-series rows.
 * - `topN` folds a long tail into "Other" (the palette never cycles past eight colours).
 * - `appendPoints` is the sliding window behind streaming charts.
 */

export type ChartRow = Record<string, unknown>;

/** What a null / missing value means. `gap` breaks the line (honest default). */
export type ChartNullMode = "gap" | "connect" | "zero";

function isProduction() {
  const env = (globalThis as unknown as { process?: { env?: { NODE_ENV?: string } } }).process?.env;
  return env?.NODE_ENV === "production";
}

const warned = new Set<string>();

/** One console warning per message per page, never in production. */
export function chartDevWarning(message: string) {
  if (isProduction() || warned.has(message)) return;
  warned.add(message);
  console.warn(`[motif chart] ${message}`);
}

/**
 * A series value as a finite number or `null`.
 * - finite numbers pass; `NaN` / `±Infinity` / `null` / `undefined` / `""` are `null`;
 * - a string that is entirely a number ("12.5", " -3 ") is read; any other string is `null`
 *   and `onInvalid` is called (cleanChartData uses it for the dev warning).
 */
export function toChartNumber(value: unknown, onInvalid?: (value: unknown) => void): number | null {
  if (typeof value === "number") return Number.isFinite(value) ? value : null;
  if (value === null || value === undefined) return null;
  if (typeof value === "string") {
    const text = value.trim();
    if (text === "") return null;
    const n = Number(text);
    if (Number.isFinite(n)) return n;
  }
  onInvalid?.(value);
  return null;
}

export interface CleanChartDataResult<Row extends ChartRow> {
  rows: Row[];
  /** Count of values that were not numbers (non-numeric strings, objects…). */
  invalid: number;
  /** Count of missing values (null, undefined, NaN, empty string). */
  missing: number;
}

/**
 * Normalizes the series `keys` of every row. Other fields (the category, ids) are untouched.
 * Rows are copied, never mutated.
 */
export function cleanChartData<Row extends ChartRow>(
  data: readonly Row[] | null | undefined,
  keys: readonly string[],
  { nullMode = "gap" }: { nullMode?: ChartNullMode } = {},
): CleanChartDataResult<Row> {
  let invalid = 0;
  let missing = 0;
  const badKeys = new Set<string>();
  const rows = (data ?? []).map((row) => {
    const next: ChartRow = { ...row };
    for (const key of keys) {
      const n = toChartNumber(row[key], () => {
        invalid++;
        badKeys.add(key);
      });
      if (n === null) {
        if (row[key] === null || row[key] === undefined || row[key] === "" || Number.isNaN(row[key]))
          missing++;
        next[key] = nullMode === "zero" ? 0 : null;
      } else {
        next[key] = n;
      }
    }
    return next as Row;
  });
  if (badKeys.size > 0) {
    chartDevWarning(
      `ignored ${invalid} non-numeric value(s) in ${[...badKeys].map((k) => `"${k}"`).join(", ")}; they are drawn as missing.`,
    );
  }
  return { rows, invalid, missing };
}

/** Total number of plotted values (rows × series). Drives the animation threshold. */
export function countPoints(rows: readonly ChartRow[], keys: readonly string[]): number {
  return rows.length * Math.max(1, keys.length);
}

/**
 * [min, max] of the series values. `stacked` sums positives and negatives separately per row
 * (what a stacked chart's axis must cover); `includeZero` (default true) keeps the baseline in
 * view. A zero-width result is widened: all-zero data gives [0, 1].
 */
export function seriesExtent(
  rows: readonly ChartRow[],
  keys: readonly string[],
  { stacked = false, includeZero = true }: { stacked?: boolean; includeZero?: boolean } = {},
): [number, number] {
  let min = Infinity;
  let max = -Infinity;
  for (const row of rows) {
    if (stacked) {
      let pos = 0;
      let neg = 0;
      for (const key of keys) {
        const v = toChartNumber(row[key]);
        if (v === null) continue;
        if (v >= 0) pos += v;
        else neg += v;
      }
      min = Math.min(min, neg);
      max = Math.max(max, pos);
    } else {
      for (const key of keys) {
        const v = toChartNumber(row[key]);
        if (v === null) continue;
        min = Math.min(min, v);
        max = Math.max(max, v);
      }
    }
  }
  if (min === Infinity) return [0, 1];
  if (includeZero) {
    min = Math.min(min, 0);
    max = Math.max(max, 0);
  }
  if (min === max) return min === 0 ? [0, 1] : min > 0 ? [0, max] : [min, 0];
  return [min, max];
}

/** True when there is no finite non-zero value at all (nothing to scale against). */
export function isAllZero(rows: readonly ChartRow[], keys: readonly string[]): boolean {
  return rows.every((row) => keys.every((key) => (toChartNumber(row[key]) ?? 0) === 0));
}

/** Sum of a row's finite values for `keys` (for "Total" and percent of total). */
export function rowTotal(row: ChartRow, keys: readonly string[]): number {
  return keys.reduce((sum, key) => sum + (toChartNumber(row[key]) ?? 0), 0);
}

/** `value / total` that never divides by zero (0 when the total is 0). */
export function safeShare(value: number, total: number): number {
  return total === 0 || !Number.isFinite(total) || !Number.isFinite(value) ? 0 : value / total;
}

/* -------------------------------------------------------------------------------------------------
 * LTTB downsampling
 * -----------------------------------------------------------------------------------------------*/

/**
 * Largest-Triangle-Three-Buckets: the indices (ascending) of at most `threshold` points that
 * best keep the shape of the line through `xs` / `ys`. Always keeps the first and last point;
 * peaks and troughs survive because each bucket keeps the point forming the largest triangle
 * with its neighbours. Runs of `null` are kept as gaps: each contiguous run is sampled on its
 * own (its share of the budget) and one null point per gap is retained, so a gap never
 * silently closes.
 */
export function lttbIndices(
  xs: ArrayLike<number>,
  ys: ArrayLike<number | null>,
  threshold: number,
): number[] {
  const n = Math.min(xs.length, ys.length);
  const budget = Number.isFinite(threshold) ? Math.max(3, Math.floor(threshold)) : n;
  if (n <= budget) return Array.from({ length: n }, (_, i) => i);

  // Split into runs of non-null values.
  const runs: [number, number][] = [];
  const gaps: number[] = [];
  let start = -1;
  for (let i = 0; i < n; i++) {
    const missing = ys[i] === null || !Number.isFinite(ys[i] as number);
    if (missing) {
      if (start !== -1) runs.push([start, i - 1]);
      start = -1;
      if (gaps.length === 0 || gaps[gaps.length - 1] !== i - 1) gaps.push(i);
    } else if (start === -1) start = i;
  }
  if (start !== -1) runs.push([start, n - 1]);

  const total = runs.reduce((s, [a, b]) => s + (b - a + 1), 0);
  const available = Math.max(runs.length * 2, budget - gaps.length);
  const out: number[] = [...gaps];
  for (const [a, b] of runs) {
    const size = b - a + 1;
    const share = Math.max(2, Math.round((size / Math.max(1, total)) * available));
    out.push(...lttbRun(xs, ys as ArrayLike<number>, a, b, share));
  }
  return out.sort((p, q) => p - q);
}

function lttbRun(xs: ArrayLike<number>, ys: ArrayLike<number>, from: number, to: number, threshold: number) {
  const size = to - from + 1;
  if (size <= threshold || threshold < 3) {
    if (threshold >= size) return Array.from({ length: size }, (_, i) => from + i);
    return size === 1 ? [from] : [from, to];
  }
  const picked: number[] = [from];
  const every = (size - 2) / (threshold - 2);
  let a = from;
  for (let i = 0; i < threshold - 2; i++) {
    // Average of the next bucket: the third point of the triangle.
    const nextStart = from + Math.floor((i + 1) * every) + 1;
    const nextEnd = Math.min(from + Math.floor((i + 2) * every) + 1, to + 1);
    let avgX = 0;
    let avgY = 0;
    const count = Math.max(1, nextEnd - nextStart);
    for (let j = nextStart; j < nextEnd; j++) {
      avgX += xs[j] as number;
      avgY += ys[j] as number;
    }
    avgX /= count;
    avgY /= count;
    if (nextEnd <= nextStart) {
      avgX = xs[to] as number;
      avgY = ys[to] as number;
    }

    const rangeStart = from + Math.floor(i * every) + 1;
    const rangeEnd = from + Math.floor((i + 1) * every) + 1;
    const ax = xs[a] as number;
    const ay = ys[a] as number;
    let maxArea = -1;
    let chosen = rangeStart;
    for (let j = rangeStart; j < rangeEnd && j <= to; j++) {
      const area = Math.abs((ax - avgX) * ((ys[j] as number) - ay) - (ax - (xs[j] as number)) * (avgY - ay));
      if (area > maxArea) {
        maxArea = area;
        chosen = j;
      }
    }
    picked.push(chosen);
    a = chosen;
  }
  picked.push(to);
  return picked;
}

/** LTTB over objects: returns the kept items (references, not copies), in order. */
export function lttb<T>(
  data: readonly T[],
  threshold: number,
  getX: (item: T, index: number) => number,
  getY: (item: T, index: number) => number | null,
): T[] {
  const xs = data.map(getX);
  const ys = data.map(getY);
  return lttbIndices(xs, ys, threshold).map((i) => data[i] as T);
}

/**
 * Downsamples multi-series rows: LTTB runs per series and the **union** of kept indices is
 * returned, so every series keeps its own peaks. The result can therefore hold up to
 * `threshold × keys.length` rows; pass a smaller threshold for many series.
 * `xKey` may hold numbers (epoch ms) or anything else (the row index is used).
 */
export function downsampleRows<Row extends ChartRow>(
  rows: readonly Row[],
  { keys, threshold = 1000, xKey }: { keys: readonly string[]; threshold?: number; xKey?: string },
): Row[] {
  if (rows.length <= threshold) return rows.slice();
  const xs = rows.map((row, i) => {
    const v = xKey ? row[xKey] : undefined;
    return typeof v === "number" && Number.isFinite(v) ? v : i;
  });
  const kept = new Set<number>();
  for (const key of keys) {
    const ys = rows.map((row) => toChartNumber(row[key]));
    for (const i of lttbIndices(xs, ys, threshold)) kept.add(i);
  }
  return [...kept].sort((a, b) => a - b).map((i) => rows[i] as Row);
}

/* -------------------------------------------------------------------------------------------------
 * Top N + Other
 * -----------------------------------------------------------------------------------------------*/

/**
 * Keeps the `n` largest rows (by `rankBy`, default the sum of `keys`) in descending order and
 * folds the rest into one `otherLabel` row whose values are the per-key sums. With `n` ≥ the
 * row count nothing is folded. The "Other" row carries `__other: true` and `__otherCount`.
 */
export function topN<Row extends ChartRow>(
  rows: readonly Row[],
  {
    n,
    keys,
    categoryKey,
    rankBy,
    otherLabel = "Other",
  }: { n: number; keys: readonly string[]; categoryKey: string; rankBy?: string; otherLabel?: string },
): Row[] {
  const limit = Number.isFinite(n) ? Math.max(1, Math.floor(n)) : rows.length;
  const score = (row: Row) => (rankBy ? (toChartNumber(row[rankBy]) ?? -Infinity) : rowTotal(row, keys));
  const sorted = rows.slice().sort((a, b) => score(b) - score(a));
  if (sorted.length <= limit) return sorted;
  const kept = sorted.slice(0, limit);
  const rest = sorted.slice(limit);
  const other: ChartRow = { [categoryKey]: otherLabel, __other: true, __otherCount: rest.length };
  for (const key of keys) other[key] = rest.reduce((s, row) => s + (toChartNumber(row[key]) ?? 0), 0);
  return [...kept, other as Row];
}

/* -------------------------------------------------------------------------------------------------
 * Streaming
 * -----------------------------------------------------------------------------------------------*/

/**
 * Appends `points` and keeps the newest `max` (sliding window). Returns a new array; with
 * nothing to add the same array is returned, so React can skip the update.
 */
export function appendPoints<T>(previous: readonly T[], points: readonly T[] | T, max: number): T[] {
  const incoming = Array.isArray(points) ? (points as readonly T[]) : [points as T];
  if (incoming.length === 0) return previous as T[];
  const limit = Number.isFinite(max) ? Math.max(1, Math.floor(max)) : Infinity;
  const next = previous.concat(incoming);
  return next.length > limit ? next.slice(next.length - limit) : next;
}
