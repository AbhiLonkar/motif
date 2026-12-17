import { chartDevWarning, toChartNumber, type ChartRow } from "@/lib/chart-data";

/**
 * Pure data helpers for pie and donut charts. No React, no DOM: exported for tests and for apps
 * that need the same numbers elsewhere (a summary line, a CSV).
 */

/** Marks rows produced by grouping (`__other: true`) and lists what they hold. */
export const PIE_OTHER_KEY = "__other";
export const PIE_OTHER_ITEMS_KEY = "__otherItems";
/** The row's position in the input after exclusions: what slice colours follow. */
export const PIE_COLOR_INDEX_KEY = "__colorIndex";

export interface PieOtherItem {
  name: string;
  /** One value per ring (series key → value). */
  values: Record<string, number>;
}

/**
 * Percentages that always add up to exactly `total` (100) after rounding, by the
 * **largest-remainder method** (Hamilton): floor every share at the requested precision, then
 * hand the leftover units to the shares with the largest remainders (ties: the larger value,
 * then the earlier index, so the result is deterministic). Rounding each share on its own can
 * give 99% or 101%.
 *
 * Values that are not finite or are ≤ 0 get 0. All-zero input gives all zeros (never NaN).
 * Returns numbers in percent units (31 = 31%), with `decimals` fraction digits.
 */
export function largestRemainderPercents(
  values: readonly number[],
  { decimals = 0, total = 100 }: { decimals?: number; total?: number } = {},
): number[] {
  const digits = Number.isFinite(decimals) ? Math.min(4, Math.max(0, Math.floor(decimals))) : 0;
  const scale = 10 ** digits;
  const clean = values.map((v) => (Number.isFinite(v) && v > 0 ? v : 0));
  const sum = clean.reduce((s, v) => s + v, 0);
  if (sum === 0 || !Number.isFinite(total) || total <= 0) return clean.map(() => 0);
  const units = Math.round(total * scale);
  const exact = clean.map((v) => (v / sum) * units);
  const floors = exact.map(Math.floor);
  let leftover = units - floors.reduce((s, v) => s + v, 0);
  const order = exact
    .map((e, i) => ({ i, remainder: e - Math.floor(e), value: clean[i] ?? 0 }))
    .filter((entry) => entry.value > 0)
    .sort((a, b) => b.remainder - a.remainder || b.value - a.value || a.i - b.i);
  for (let k = 0; leftover > 0 && order.length > 0; k = (k + 1) % order.length) {
    const entry = order[k] as (typeof order)[number];
    floors[entry.i] = (floors[entry.i] ?? 0) + 1;
    leftover--;
  }
  return floors.map((f) => f / scale);
}

export interface PieGroupOptions {
  /** Fold slices smaller than this share of the total (0.03 = 3%) into "Other". */
  threshold?: number;
  /** Keep at most this many slices (the largest); the rest become "Other". */
  maxSlices?: number;
  /** Label of the grouped slice. Default "Other". */
  label?: string;
}

export interface PreparePieOptions {
  nameKey: string;
  /** One key per ring; the first ring decides ordering and grouping. */
  valueKeys: readonly string[];
  /** `desc` (default): largest first, clockwise from the start angle. `none`: input order. */
  sort?: "desc" | "none";
  group?: PieGroupOptions | false;
}

export interface PreparedPie {
  rows: ChartRow[];
  /** Rows dropped because every value was zero, negative or not a number. */
  excluded: { name: string; reason: "zero" | "negative" | "invalid" }[];
  /** One total per ring (series key → sum of the shown values). */
  totals: Record<string, number>;
  /** True when nothing positive is left to draw (empty or all zero). */
  empty: boolean;
}

/**
 * Cleans pie rows:
 * - a value that is zero, negative or not a number is **excluded** from its ring (a share of a
 *   whole can't be negative), with one development warning naming the rows; a category is
 *   dropped when it has nothing positive in any ring;
 * - every kept row gets `__colorIndex`, its position in the input, so colour follows the entity
 *   even when sorting or grouping reorders the slices;
 * - small slices are folded into one "Other" row (`__other: true`, `__otherItems` lists what it
 *   holds for its tooltip): below `threshold` of the first ring's total, and / or past
 *   `maxSlices`. A group of one is left alone (an "Other" that hides a single named slice
 *   only removes information).
 */
export function preparePieData(
  data: readonly ChartRow[] | null | undefined,
  { nameKey, valueKeys, sort = "desc", group }: PreparePieOptions,
): PreparedPie {
  const excluded: PreparedPie["excluded"] = [];
  const kept: ChartRow[] = [];
  (data ?? []).forEach((row) => {
    const name = String(row[nameKey] ?? "");
    let anyPositive = false;
    let reason: "zero" | "negative" | "invalid" = "zero";
    const next: ChartRow = { ...row, [PIE_COLOR_INDEX_KEY]: kept.length + excluded.length };
    for (const key of valueKeys) {
      const raw = row[key];
      const n = toChartNumber(raw);
      if (n === null) {
        if (raw !== null && raw !== undefined && raw !== "") reason = "invalid";
        next[key] = null;
      } else if (n <= 0) {
        if (n < 0) reason = "negative";
        next[key] = null;
      } else {
        anyPositive = true;
        next[key] = n;
      }
    }
    if (anyPositive) kept.push(next);
    else excluded.push({ name, reason });
  });
  // Colour indexes follow the input order of the kept rows only.
  kept.forEach((row, i) => (row[PIE_COLOR_INDEX_KEY] = i));

  const nonZero = excluded.filter((e) => e.reason !== "zero");
  if (nonZero.length > 0) {
    chartDevWarning(
      `pie: excluded ${nonZero.length} slice(s) with negative or non-numeric values (${nonZero
        .map((e) => `"${e.name}"`)
        .slice(0, 5)
        .join(", ")}). A share of a whole can't be negative; use a bar chart for signed values.`,
    );
  }

  const first = valueKeys[0] ?? "";
  const valueOf = (row: ChartRow) => (row[first] as number | null) ?? 0;
  let rows = sort === "desc" ? kept.slice().sort((a, b) => valueOf(b) - valueOf(a)) : kept;

  if (group) {
    const firstTotal = rows.reduce((s, row) => s + valueOf(row), 0);
    const threshold = Number.isFinite(group.threshold) ? Math.max(0, group.threshold as number) : 0;
    const max = group.maxSlices !== undefined && Number.isFinite(group.maxSlices) ? Math.max(1, Math.floor(group.maxSlices)) : Infinity;
    // Ranked by size whatever the display order, so maxSlices keeps the largest.
    const ranked = rows.slice().sort((a, b) => valueOf(b) - valueOf(a));
    const fold = new Set<ChartRow>();
    ranked.forEach((row, rank) => {
      const share = firstTotal === 0 ? 0 : valueOf(row) / firstTotal;
      if (rank >= max - (ranked.length > max ? 1 : 0) || share < threshold) fold.add(row);
    });
    if (fold.size >= 2) {
      const items: PieOtherItem[] = [];
      const other: ChartRow = { [nameKey]: group.label ?? "Other", [PIE_OTHER_KEY]: true, [PIE_COLOR_INDEX_KEY]: -1 };
      for (const key of valueKeys) other[key] = 0;
      for (const row of ranked) {
        if (!fold.has(row)) continue;
        const values: Record<string, number> = {};
        for (const key of valueKeys) {
          const v = (row[key] as number | null) ?? 0;
          values[key] = v;
          other[key] = (other[key] as number) + v;
        }
        items.push({ name: String(row[nameKey] ?? ""), values });
      }
      for (const key of valueKeys) if (other[key] === 0) other[key] = null;
      other[PIE_OTHER_ITEMS_KEY] = items;
      // "Other" always goes last: it is a remainder, not a ranked category.
      rows = [...rows.filter((row) => !fold.has(row)), other];
    }
  }

  const totals: Record<string, number> = {};
  for (const key of valueKeys) totals[key] = rows.reduce((s, row) => s + ((row[key] as number | null) ?? 0), 0);
  return { rows, excluded, totals, empty: rows.length === 0 || (totals[first] ?? 0) === 0 };
}

/** `__otherItems` of a row, typed (empty for ordinary rows). */
export function otherItemsOf(row: ChartRow | undefined): PieOtherItem[] {
  const items = row?.[PIE_OTHER_ITEMS_KEY];
  return Array.isArray(items) ? (items as PieOtherItem[]) : [];
}

/* -------------------------------------------------------------------------------------------------
 * Geometry (angles in degrees, clockwise from 12 o'clock)
 * -----------------------------------------------------------------------------------------------*/

export interface PieArc {
  index: number;
  start: number;
  end: number;
  mid: number;
  /** Sweep in degrees. */
  angle: number;
  value: number;
}

/**
 * Slice angles for one ring, in the same proportions recharts draws (no padding angle, no
 * minimum angle), so labels and the keyboard anchor land on the drawn slices.
 */
export function pieArcs(values: readonly (number | null)[], startAngle = 0, sweep = 360): PieArc[] {
  const clean = values.map((v) => (v !== null && Number.isFinite(v) && v > 0 ? v : 0));
  const sum = clean.reduce((s, v) => s + v, 0);
  let cursor = startAngle;
  return clean.map((value, index) => {
    const angle = sum === 0 ? 0 : (sweep * value) / sum;
    const arc = { index, start: cursor, end: cursor + angle, mid: cursor + angle / 2, angle, value };
    cursor += angle;
    return arc;
  });
}

/** A point at `angle` (clockwise from 12 o'clock) and `radius` around (cx, cy). */
export function polarPoint(cx: number, cy: number, radius: number, angle: number) {
  const rad = (angle * Math.PI) / 180;
  return { x: cx + radius * Math.sin(rad), y: cy - radius * Math.cos(rad) };
}

export interface OutsideLabelInput {
  index: number;
  mid: number;
  height: number;
}

export interface OutsideLabelPlacement {
  index: number;
  side: "start" | "end";
  /** Where the leader leaves the slice, the elbow, and the label's anchor point. */
  from: { x: number; y: number };
  elbow: { x: number; y: number };
  x: number;
  y: number;
}

/**
 * Outside labels with leader lines and **collision avoidance**: labels go to the side of the
 * slice's mid angle, are sorted by height on each side, pushed apart to at least their own height
 * (a downward pass, then an upward pass if the column overflows the plot), and clamped inside
 * `[top, bottom]`. The leader runs from the slice edge to an elbow just outside it, then
 * horizontally to the label.
 */
export function layoutOutsideLabels(
  labels: readonly OutsideLabelInput[],
  { cx, cy, radius, top, bottom, gap = 2 }: { cx: number; cy: number; radius: number; top: number; bottom: number; gap?: number },
): OutsideLabelPlacement[] {
  const placed = labels.map((label) => {
    const from = polarPoint(cx, cy, radius, label.mid);
    const elbow = polarPoint(cx, cy, radius + 12, label.mid);
    const side: "start" | "end" = Math.sin((label.mid * Math.PI) / 180) >= 0 ? "end" : "start";
    return { ...label, from, elbow, side, x: cx + (side === "end" ? radius + 24 : -(radius + 24)), y: elbow.y };
  });
  for (const side of ["start", "end"] as const) {
    const column = placed.filter((p) => p.side === side).sort((a, b) => a.y - b.y);
    // Down: never closer than the previous label's height.
    let floor = top;
    for (const label of column) {
      label.y = Math.max(label.y, floor + label.height / 2);
      floor = label.y + label.height / 2 + gap;
    }
    // Up: if the column ran past the bottom, push it back from the bottom edge.
    let ceiling = bottom;
    for (let i = column.length - 1; i >= 0; i--) {
      const label = column[i] as (typeof column)[number];
      label.y = Math.min(label.y, ceiling - label.height / 2);
      ceiling = label.y - label.height / 2 - gap;
    }
  }
  return placed.map(({ index, side, from, elbow, x, y }) => ({ index, side, from, elbow, x, y }));
}
