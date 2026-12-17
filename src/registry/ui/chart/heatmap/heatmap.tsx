import * as React from "react";
import { cn } from "@/lib/utils";
import type { SlotClassNames } from "@/lib/compose";
import type { Direction } from "@/lib/locale";
import {
  CHART_SR_ONLY,
  type ChartContainerProps,
  type ChartContainerSlot,
  type ChartMessages,
} from "@/lib/chart-core";
import { sequentialColor } from "@/lib/chart-palette";

/**
 * Heatmap core: the pieces CalendarHeatmap and its variants are built from.
 *
 * **Rendering decision: an HTML `<table role="grid">`, not SVG.** A heatmap is a grid of values
 * a keyboard and screen-reader user must be able to walk cell by cell. HTML tables give real
 * `row` / `gridcell` / `rowheader` / `columnheader` semantics (SVG `<g>` / `<rect>` with ARIA
 * roles are unreliable across screen readers), real focusable cells with the token focus ring,
 * text that keeps its contrast, cell sizes from CSS variables, columns that flip in RTL with no
 * maths, and a horizontal scroll container. There is no SVG to export, so the export menu
 * offers CSV only.
 *
 * - **Bucket scales** (`createBucketScale`): zero is its own level; non-zero values fall into
 *   `count` levels by `quantize`, `quantile` or explicit `thresholds` (exact definitions on the
 *   function).
 * - The tooltip, legends, scroll container and grid keyboard intents.
 */

/* -------------------------------------------------------------------------------------------------
 * Messages
 * -----------------------------------------------------------------------------------------------*/

export interface HeatmapMessages {
  /** Start of the bucket legend ("Less ▢▢▢▢ More"). */
  legendLess: string;
  legendMore: string;
  /** Accessible name of the legend list. */
  legendLabel: string;
  /** A bucket's value range ("4–9", or "5" when it holds one value). */
  bucketRange: (p: { min: string; max: string }) => string;
  /** A bucket no value falls in. */
  bucketEmpty: string;
  /** A legend swatch / tooltip line for a bucket. */
  levelLabel: (p: { level: number; count: number; range: string }) => string;
  /** The "no data" state (legend, tooltip). */
  noData: string;
  /** Name of the horizontal scroll region (only while it overflows). */
  scrollRegion: string;
}

export const DEFAULT_HEATMAP_MESSAGES: HeatmapMessages = {
  legendLess: "Less",
  legendMore: "More",
  legendLabel: "Colour scale",
  bucketRange: ({ min, max }) => (min === max ? min : `${min}–${max}`),
  bucketEmpty: "no values",
  levelLabel: ({ level, count, range }) => `Level ${level} of ${count}: ${range}`,
  noData: "No data",
  scrollRegion: "Heatmap, scroll horizontally",
};

/* -------------------------------------------------------------------------------------------------
 * Container props shared by every heatmap
 * -----------------------------------------------------------------------------------------------*/

/**
 * The ChartContainer props a heatmap forwards (caption, states, table, exports…). The container's
 * own `messages` / `classNames` are renamed `chartMessages` / `chartClassNames`, so the heatmap's
 * `messages` / `classNames` can describe its own strings and parts.
 */
export type HeatmapChartProps = Omit<
  ChartContainerProps,
  | "config"
  | "data"
  | "children"
  | "categoryKey"
  | "formatCategory"
  | "seriesKeys"
  | "kind"
  | "chartType"
  | "interaction"
  | "navigation"
  | "describePoint"
  | "tableColumns"
  | "exportFormats"
  | "height"
  | "aspectRatio"
  | "initialSize"
  | "orientation"
  | "reverseInRTL"
  | "onPointClick"
  | "tooltip"
  | "legend"
  | "legendPosition"
  | "patterns"
  | "nullMode"
  | "animation"
  | "animationThreshold"
  | "hiddenSeries"
  | "defaultHiddenSeries"
  | "onHiddenSeriesChange"
  | "messages"
  | "classNames"
> & {
  /** Strings of the surrounding ChartContainer (states, table toggle, export menu). */
  chartMessages?: Partial<ChartMessages>;
  /** Slot classes of the surrounding ChartContainer. */
  chartClassNames?: SlotClassNames<ChartContainerSlot>;
};

/** Rendered before the first measurement: a heatmap is HTML and needs no size to draw. */
export const HEATMAP_INITIAL_SIZE = { width: 1, height: 1 };

/** Export formats: an HTML grid has no SVG to serialize. */
export const HEATMAP_EXPORT_FORMATS = ["csv"] as const;

/* -------------------------------------------------------------------------------------------------
 * Bucket scale
 * -----------------------------------------------------------------------------------------------*/

export type HeatmapBucketMode = "quantize" | "quantile" | "thresholds";

export interface HeatmapBucket {
  /** 1…count (0 is the zero level, kept separately). */
  level: number;
  /** Nominal lower bound (inclusive). NaN when there are no non-zero values. */
  lower: number;
  /** Nominal upper bound (exclusive, except the last bucket, which includes the maximum). */
  upper: number;
  /** Smallest / largest value that actually falls in the bucket (null: empty bucket). */
  min: number | null;
  max: number | null;
  /** How many values fall in it. */
  count: number;
  color: string;
}

export interface HeatmapBucketScale {
  mode: HeatmapBucketMode;
  /** The non-zero levels, lowest first. */
  buckets: HeatmapBucket[];
  zero: { color: string; count: number };
  /** The breakpoints between levels (bisect-right: a value equal to one goes up). */
  thresholds: number[];
  /** `null` for a missing value, 0 for zero (and negatives), 1…count otherwise. */
  levelOf: (value: number | null | undefined) => number | null;
  /** The fill for a level (null → undefined: the caller styles "no data"). */
  colorOf: (level: number | null) => string | undefined;
}

export interface HeatmapBucketOptions {
  mode?: HeatmapBucketMode;
  /** Non-zero levels for `quantize` / `quantile` (1–9, default 4). Ignored by `thresholds`. */
  count?: number;
  /** Ascending breakpoints for `thresholds`: n breakpoints make n + 1 levels. */
  thresholds?: readonly number[];
  /** Fill of the zero level. Default `var(--heatmap-zero-color)`. */
  zeroColor?: string;
  /** Scale endpoints. Default `var(--heatmap-scale-start)` / `var(--heatmap-scale-end)`. */
  start?: string;
  end?: string;
}

export const DEFAULT_BUCKET_COUNT = 4;
const MAX_BUCKETS = 9;
const MAX_THRESHOLDS = 15;

/** Number of entries in `sorted` that are ≤ `value` (bisect-right). */
function bisectRight(sorted: readonly number[], value: number): number {
  let lo = 0;
  let hi = sorted.length;
  while (lo < hi) {
    const mid = (lo + hi) >>> 1;
    if ((sorted[mid] as number) <= value) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}

/** Quantile with linear interpolation between closest ranks (R-7, the d3 / Excel default). */
export function quantileSorted(sorted: readonly number[], p: number): number {
  const n = sorted.length;
  if (n === 0) return Number.NaN;
  if (n === 1 || p <= 0) return sorted[0] as number;
  if (p >= 1) return sorted[n - 1] as number;
  const h = (n - 1) * p;
  const i = Math.floor(h);
  const a = sorted[i] as number;
  const b = sorted[i + 1] as number;
  return a + (h - i) * (b - a);
}

function clampCount(count: number | undefined): number {
  if (count === undefined || !Number.isFinite(count)) return DEFAULT_BUCKET_COUNT;
  return Math.min(MAX_BUCKETS, Math.max(1, Math.round(count)));
}

/**
 * Bins values into levels for a calendar-style heatmap.
 *
 * - **Zero is its own level** (level 0), never the bottom of a range: "nothing happened" must
 *   not look like "a little happened". Negative values also land on level 0 (counts can't be
 *   negative; signed data needs a diverging scale, not buckets). Missing values are `null`.
 * - The non-zero values P (finite, > 0) are split into levels 1…k, `level = 1 + bisectRight(t, v)`
 *   over breakpoints t, so a value equal to a breakpoint goes up (as in d3's quantize /
 *   quantile scales):
 *   - `quantize`: k equal-width bins over [min P, max P]: t_i = min + i × (max − min) / k.
 *   - `quantile`: t_i = the i/k quantile of P (R-7 interpolation), so levels hold about equal
 *     numbers of values.
 *   - `thresholds`: t = the given breakpoints (sorted, deduplicated, at most 15); k = |t| + 1.
 * - Edge cases: **all-equal values** (and a single value) are the maximum, so they take the top
 *   level in every mode (`quantize` widens its domain down to 0 to keep bins well defined).
 *   **Fewer distinct values than levels**: values spread to the extremes and the middle levels
 *   stay empty (their legend entry says so). **No non-zero values**: every bucket is empty and
 *   bounds are NaN.
 */
export function createBucketScale(values: readonly (number | null | undefined)[], options: HeatmapBucketOptions = {}): HeatmapBucketScale {
  const mode = options.mode ?? "quantize";
  const start = options.start ?? "var(--heatmap-scale-start)";
  const end = options.end ?? "var(--heatmap-scale-end)";
  const zeroColor = options.zeroColor ?? "var(--heatmap-zero-color)";

  const positive: number[] = [];
  let zeroCount = 0;
  for (const v of values) {
    if (v === null || v === undefined || !Number.isFinite(v)) continue;
    if (v > 0) positive.push(v);
    else zeroCount++;
  }
  positive.sort((a, b) => a - b);
  const lo = positive[0];
  const hi = positive[positive.length - 1];

  let thresholds: number[];
  let k: number;
  if (mode === "thresholds") {
    const given = [...new Set((options.thresholds ?? []).filter((t) => Number.isFinite(t)))].sort((a, b) => a - b);
    thresholds = given.slice(0, MAX_THRESHOLDS);
    k = thresholds.length + 1;
  } else {
    k = clampCount(options.count);
    thresholds = [];
    if (lo !== undefined && hi !== undefined) {
      if (mode === "quantile") {
        for (let i = 1; i < k; i++) thresholds.push(quantileSorted(positive, i / k));
      } else {
        // All-equal values: widen down to 0, so the single value is the top bin.
        const from = lo === hi ? 0 : lo;
        const width = (hi - from) / k;
        for (let i = 1; i < k; i++) thresholds.push(from + i * width);
      }
    }
  }

  const colorAtLevel = (level: number) => sequentialColor(level / k, { start, end });
  const buckets: HeatmapBucket[] = Array.from({ length: k }, (_, j) => ({
    level: j + 1,
    // No non-zero values → no breakpoints: bounds are NaN (never `undefined` typed as a number).
    lower: j === 0 ? (mode === "thresholds" ? 0 : (lo ?? Number.NaN)) : (thresholds[j - 1] ?? Number.NaN),
    upper: j === k - 1 ? (mode === "thresholds" ? Number.POSITIVE_INFINITY : (hi ?? Number.NaN)) : (thresholds[j] ?? Number.NaN),
    min: null,
    max: null,
    count: 0,
    color: colorAtLevel(j + 1),
  }));

  const levelOf = (value: number | null | undefined): number | null => {
    if (value === null || value === undefined || !Number.isFinite(value)) return null;
    if (value <= 0) return 0;
    return Math.min(k, 1 + bisectRight(thresholds, value));
  };

  for (const v of positive) {
    const bucket = buckets[(levelOf(v) as number) - 1];
    if (!bucket) continue;
    bucket.count++;
    if (bucket.min === null || v < bucket.min) bucket.min = v;
    if (bucket.max === null || v > bucket.max) bucket.max = v;
  }

  return {
    mode,
    buckets,
    zero: { color: zeroColor, count: zeroCount },
    thresholds,
    levelOf,
    colorOf: (level) => (level === null ? undefined : level === 0 ? zeroColor : colorAtLevel(Math.min(k, level))),
  };
}

/* -------------------------------------------------------------------------------------------------
 * Direction, keyboard
 * -----------------------------------------------------------------------------------------------*/

/** The declared direction, else the element's computed one (a parent `dir="rtl"` is real). */
export function resolveRtl(declared: Direction | undefined, element: Element | null): boolean {
  if (declared) return declared === "rtl";
  if (!element || typeof getComputedStyle === "undefined") return false;
  return getComputedStyle(element).direction === "rtl";
}

/**
 * What a key asks a heatmap grid for. `dx` is in **logical** columns (+1 = the next column in
 * reading order; ←/→ are flipped in RTL), `dy` in rows. Home / End are the start / end of the
 * current line (a calendar's week); with Ctrl (or ⌘) the first / last cell.
 */
export type HeatmapKeyIntent =
  | { type: "move"; dx: number; dy: number }
  | { type: "lineStart" }
  | { type: "lineEnd" }
  | { type: "first" }
  | { type: "last" }
  | { type: "page"; delta: number }
  | { type: "activate" };

export function readHeatmapKey(event: Pick<React.KeyboardEvent, "key" | "ctrlKey" | "metaKey" | "altKey">, rtl: boolean): HeatmapKeyIntent | null {
  if (event.altKey) return null;
  const mod = event.ctrlKey || event.metaKey;
  switch (event.key) {
    case "ArrowRight":
      return { type: "move", dx: rtl ? -1 : 1, dy: 0 };
    case "ArrowLeft":
      return { type: "move", dx: rtl ? 1 : -1, dy: 0 };
    case "ArrowDown":
      return { type: "move", dx: 0, dy: 1 };
    case "ArrowUp":
      return { type: "move", dx: 0, dy: -1 };
    case "Home":
      return mod ? { type: "first" } : { type: "lineStart" };
    case "End":
      return mod ? { type: "last" } : { type: "lineEnd" };
    case "PageUp":
      return { type: "page", delta: -1 };
    case "PageDown":
      return { type: "page", delta: 1 };
    case "Enter":
    case " ":
      return mod ? null : { type: "activate" };
    default:
      return null;
  }
}

/* -------------------------------------------------------------------------------------------------
 * Cell styles
 * -----------------------------------------------------------------------------------------------*/

/** Focus ring for grid cells (the token ring, offset into the gap between cells). */
export const HEATMAP_CELL_FOCUS =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1 focus-visible:ring-offset-background";

/** "No data": no fill and a dashed outline, so it never reads as zero (shape, not just colour). */
export const HEATMAP_NO_DATA = "bg-transparent outline-1 outline-dashed -outline-offset-1 outline-muted-foreground/60";

/** Selected cell: a solid outline (the focus ring stays a ring, so both can show at once). */
export const HEATMAP_SELECTED = "data-selected:outline-2 data-selected:outline-solid data-selected:outline-offset-1 data-selected:outline-foreground";

/* -------------------------------------------------------------------------------------------------
 * Tooltip
 * -----------------------------------------------------------------------------------------------*/

export interface HeatmapTooltipHandle {
  /** Shows `content` beside `cell` (positioned from the cell's offset in the heatmap). */
  show: (cell: HTMLElement, content: React.ReactNode) => void;
  hide: () => void;
}

/**
 * One tooltip per heatmap, absolutely positioned in the nearest positioned ancestor (the heatmap
 * root). Driven imperatively, so hovering cells re-renders only the tooltip, never the grid.
 * Decorative (`aria-hidden`): every cell's label already says what it shows. Centred above the
 * cell, below it when there's no room, and clamped inside the heatmap.
 */
export function HeatmapTooltip({ ref, className }: { ref?: React.Ref<HeatmapTooltipHandle>; className?: string }) {
  const [state, setState] = React.useState<{ cell: HTMLElement; content: React.ReactNode } | null>(null);
  const elementRef = React.useRef<HTMLDivElement>(null);

  React.useImperativeHandle(
    ref,
    () => ({
      show: (cell, content) => setState({ cell, content }),
      hide: () => setState(null),
    }),
    [],
  );

  React.useLayoutEffect(() => {
    const el = elementRef.current;
    if (!el || !state) return;
    const parent = (el.offsetParent as HTMLElement | null) ?? el.parentElement;
    if (!parent) return;
    const pr = parent.getBoundingClientRect();
    const cr = state.cell.getBoundingClientRect();
    const w = el.offsetWidth;
    const h = el.offsetHeight;
    const gap = 6;
    let x = cr.left - pr.left + cr.width / 2 - w / 2;
    x = Math.min(Math.max(0, x), Math.max(0, parent.clientWidth - w));
    let y = cr.top - pr.top - h - gap;
    if (y < 0) y = cr.bottom - pr.top + gap;
    el.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px)`;
    el.style.visibility = "visible";
  }, [state]);

  if (!state) return null;
  return (
    <div
      ref={elementRef}
      aria-hidden
      data-slot="heatmap-tooltip"
      className={cn(
        "pointer-events-none absolute top-0 z-1 grid max-w-[min(18rem,calc(100vw-2rem))] gap-0.5 rounded-lg border border-border bg-popover px-3 py-2 text-xs text-popover-foreground shadow-lg",
        className,
      )}
      style={{ left: 0, visibility: "hidden" }}
    >
      {state.content}
    </div>
  );
}

/* -------------------------------------------------------------------------------------------------
 * Legends
 * -----------------------------------------------------------------------------------------------*/

export interface HeatmapLegendSpecial {
  key: string;
  label: string;
  /** "no-data" draws the dashed outline. */
  kind: "no-data";
}

const SWATCH = "inline-block size-[var(--heatmap-cell-size,0.75rem)] shrink-0 rounded-[var(--heatmap-cell-radius,2px)]";

function SpecialSwatch({ special }: { special: HeatmapLegendSpecial }) {
  return (
    <li data-slot="heatmap-legend-special" title={special.label} className="flex items-center gap-1.5">
      <span
        aria-hidden
        className={cn(SWATCH, HEATMAP_NO_DATA)}
      />
      <span>{special.label}</span>
    </li>
  );
}

/**
 * "Less ▢▢▢▢▢ More": one swatch per level (zero first). Each swatch carries its range in a `title`
 * (hover) and in visually hidden text, so the legend reads as a list of levels. Special states
 * ("No data") follow with their own label: never colour alone.
 */
export function HeatmapBucketLegend({
  levels,
  specials = [],
  messages,
  className,
}: {
  levels: readonly { key: string; color: string; label: string }[];
  specials?: readonly HeatmapLegendSpecial[];
  messages: Pick<HeatmapMessages, "legendLess" | "legendMore" | "legendLabel">;
  className?: string;
}) {
  return (
    <div data-slot="heatmap-legend" className={cn("flex flex-wrap items-center justify-end gap-x-4 gap-y-1 text-xs text-muted-foreground", className)}>
      <div className="flex items-center gap-1.5">
        <span aria-hidden>{messages.legendLess}</span>
        <ul aria-label={messages.legendLabel} className="flex items-center gap-[var(--heatmap-cell-gap,3px)]">
          {levels.map((level) => (
            <li key={level.key} data-slot="heatmap-legend-level" title={level.label} className="flex">
              <span aria-hidden className={SWATCH} style={{ background: level.color }} />
              <span className={CHART_SR_ONLY}>{level.label}</span>
            </li>
          ))}
        </ul>
        <span aria-hidden>{messages.legendMore}</span>
      </div>
      {specials.length > 0 && (
        <ul className="flex flex-wrap items-center gap-3">
          {specials.map((special) => (
            <SpecialSwatch key={special.key} special={special} />
          ))}
        </ul>
      )}
    </div>
  );
}

/* -------------------------------------------------------------------------------------------------
 * Scroll container
 * -----------------------------------------------------------------------------------------------*/

/** Scrolls an element to its inline end: the right edge in LTR, `-(scrollWidth − clientWidth)` in RTL. */
export function scrollToInlineEnd(element: HTMLElement, rtl: boolean) {
  const max = element.scrollWidth - element.clientWidth;
  if (max <= 0) return;
  element.scrollLeft = rtl ? -max : max;
}

/**
 * The heatmap's horizontal scroller. Tracks whether it overflows (a labelled region only then,
 * like the table family; the grid inside is the tab stop, and moving focus scrolls it) and, when
 * `scrollToEnd` is set, keeps it scrolled to the inline end (the latest week) on mount, whenever
 * `scrollKey` changes and on resizes, until the user scrolls, presses or focuses inside it.
 */
export function useHeatmapScroller({ scrollKey, dir, scrollToEnd = false }: { scrollKey: string; dir?: Direction; scrollToEnd?: boolean }) {
  const [node, setNode] = React.useState<HTMLDivElement | null>(null);
  const [overflowing, setOverflowing] = React.useState(false);
  const interacted = React.useRef(false);

  React.useLayoutEffect(() => {
    interacted.current = false;
    if (node && scrollToEnd) scrollToInlineEnd(node, resolveRtl(dir, node));
  }, [node, scrollKey, dir, scrollToEnd]);

  React.useEffect(() => {
    if (!node) return;
    const measure = () => {
      const next = node.scrollWidth - node.clientWidth > 1;
      setOverflowing((prev) => (prev === next ? prev : next));
      if (scrollToEnd && !interacted.current) scrollToInlineEnd(node, resolveRtl(dir, node));
    };
    const mark = () => {
      interacted.current = true;
    };
    measure();
    node.addEventListener("pointerdown", mark);
    node.addEventListener("wheel", mark, { passive: true });
    node.addEventListener("focusin", mark);
    let observer: ResizeObserver | undefined;
    if (typeof ResizeObserver !== "undefined") {
      observer = new ResizeObserver(measure);
      observer.observe(node);
      const content = node.firstElementChild;
      if (content) observer.observe(content);
    }
    return () => {
      node.removeEventListener("pointerdown", mark);
      node.removeEventListener("wheel", mark);
      node.removeEventListener("focusin", mark);
      observer?.disconnect();
    };
  }, [node, dir, scrollToEnd]);

  return { ref: setNode, node, overflowing } as const;
}

/** Visually hidden text (re-exported for the heatmap files). */
export const HEATMAP_SR_ONLY = CHART_SR_ONLY;
