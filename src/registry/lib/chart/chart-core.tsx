import * as React from "react";
import { useReducedMotionConfig } from "motion/react";
import { ChartColumn, Download, RotateCw, Table2, TrendingDown, TrendingUp, TriangleAlert } from "lucide-react";
import { cn } from "@/lib/utils";
import { dataAttr, type SlotClassNames } from "@/lib/compose";
import { duration } from "@/lib/motion";
import { useControllableState } from "@/lib/use-controllable-state";
import { useResizeObserver } from "@/lib/use-resize-observer";
import { useInView } from "@/lib/use-in-view";
import { subscribeAnimationFrame } from "@/lib/use-animation-frame";
import { useLocaleDir, useMessages, useResolvedLocale, type Direction } from "@/lib/locale";
import { MenuContent, MenuItem, MenuRoot, MenuTrigger } from "@/lib/menu";
import { cssIdent, resolveChartColor, seriesColor, seriesVarName } from "@/lib/chart-palette";
import { createAxisFormatter, createValueFormatter, type ChartValueFormat } from "@/lib/chart-format";
import {
  appendPoints,
  chartDevWarning,
  cleanChartData,
  countPoints,
  rowTotal,
  safeShare,
  toChartNumber,
  type ChartNullMode,
  type ChartRow,
} from "@/lib/chart-data";
import { summarizeChart, type ChartSummaryMessages } from "@/lib/chart-summary";
import { downloadChartCSV, downloadChartPng, downloadChartSvg, serializeChartSvg } from "@/lib/chart-export";

/**
 * Chart core: everything every chart shares, independent of the chart type and of the drawing
 * engine (recharts adapters live in `@/lib/chart-parts`).
 *
 * - **ChartConfig** maps series keys to a label, colour (token or CSS colour), format, marker
 *   shape, fill pattern, dash and icon. Colour follows the series' position **in the config**,
 *   never the visible list, so hiding a series never repaints the others.
 * - **ChartContainer** is a `<figure>`: caption, toolbar (table toggle + actions menu), the
 *   measured plot, legend slot, text summary, live region and the data-table fallback. It
 *   declares `--color-<key>` per series in a cascade layer (`@layer base`), so a consumer's
 *   `className="[--color-revenue:…]"` or `style` overrides it without `!important`.
 * - **States**: `loading` (skeleton shaped like the chart), `empty`, `error` (Retry; a banner
 *   over kept data), `refetching` (data kept, thin progress bar, `aria-busy`).
 * - **Accessibility layer**: the SVG is `aria-hidden`; one focusable element (`role=
 *   "application"`, named by the caption, described by the summary and the key help) handles
 *   ←/→ (↑/↓ when horizontal) between categories, ↑/↓ (←/→) between series, Home/End, Esc and
 *   Enter. The active point shows a tooltip and is announced in a polite live region
 *   (debounced). The data is always one button away as a real table.
 */

/* -------------------------------------------------------------------------------------------------
 * Config
 * -----------------------------------------------------------------------------------------------*/

export type ChartMarkerShape = "circle" | "square" | "triangle" | "diamond" | "cross" | "star";
export type ChartFillPattern = "solid" | "stripes" | "dots" | "crosshatch";

/** Default marker order: line series get distinct shapes, so identity never rests on colour. */
export const CHART_MARKER_SHAPES: readonly ChartMarkerShape[] = [
  "circle",
  "square",
  "triangle",
  "diamond",
  "cross",
  "star",
];
/** Pattern order used when `patterns` is on. Slot 1 stays solid. */
export const CHART_FILL_PATTERNS: readonly ChartFillPattern[] = ["solid", "stripes", "dots", "crosshatch"];

export interface ChartSeriesConfig {
  label: string;
  /**
   * `"chart-3"` / `"primary"` (a token name), `"--brand"`, or any CSS colour. Default: the
   * series' slot token `--chart-N` by its position in the config.
   */
  color?: string;
  icon?: React.ComponentType<{ className?: string }>;
  /** `Intl.NumberFormat` options or a function. Used by tooltips, tables, summaries, labels. */
  format?: ChartValueFormat;
  /** Marker for lines / points. Default: by position (circle, square, triangle…). */
  shape?: ChartMarkerShape;
  /** Fill pattern for bars / areas (non-colour cue). Default solid (or by position with `patterns`). */
  pattern?: ChartFillPattern;
  /** Dashed line: `true` (`"6 4"`) or a dash array. */
  dash?: boolean | string;
  /**
   * The mark this series is drawn with, when it differs from the chart's kind (combo charts:
   * bars + a line). Legends, tooltips and swatches follow it. Default: the chart's kind.
   */
  mark?: ChartKind;
}

export type ChartConfig = Record<string, ChartSeriesConfig>;

export interface ChartSeries {
  key: string;
  label: string;
  index: number;
  /** `var(--color-key)`: what marks paint with. */
  color: string;
  /** The default the container declares for `--color-key`. */
  colorValue: string;
  shape: ChartMarkerShape;
  pattern: ChartFillPattern;
  dash?: string;
  /** The series' own mark (combo charts); undefined = the chart's kind. */
  mark?: ChartKind;
  icon?: React.ComponentType<{ className?: string }>;
  format: (value: number) => string;
  axisFormat: (value: number) => string;
  hidden: boolean;
}

/**
 * What the chart draws. Drives the default summary wording, the loading skeleton's shape and
 * the swatch drawn in legends / tooltips. `pie` and `heatmap` were added on Day 18.
 */
export type ChartKind = "bar" | "line" | "area" | "point" | "pie" | "heatmap";

/** Resolves a config to series (exported for charts that need series before a container). */
export function resolveSeries(
  config: ChartConfig,
  { keys, locale, hidden = [], patterns = false }: { keys?: readonly string[]; locale?: string; hidden?: readonly string[]; patterns?: boolean } = {},
): ChartSeries[] {
  const order = Object.keys(config);
  const list = keys ?? order;
  return list.flatMap((key) => {
    const entry = config[key];
    if (!entry) return [];
    const index = order.indexOf(key);
    const dash = entry.dash === true ? "6 4" : typeof entry.dash === "string" ? entry.dash : undefined;
    return [
      {
        key,
        label: entry.label,
        index,
        color: seriesColor(key),
        colorValue: resolveChartColor(entry.color, index),
        shape: entry.shape ?? (CHART_MARKER_SHAPES[index % CHART_MARKER_SHAPES.length] as ChartMarkerShape),
        pattern: entry.pattern ?? (patterns ? (CHART_FILL_PATTERNS[index % CHART_FILL_PATTERNS.length] as ChartFillPattern) : "solid"),
        dash,
        mark: entry.mark,
        icon: entry.icon,
        format: createValueFormatter(entry.format, locale),
        axisFormat: createAxisFormatter(entry.format, locale),
        hidden: hidden.includes(key),
      },
    ];
  });
}

/* -------------------------------------------------------------------------------------------------
 * Messages
 * -----------------------------------------------------------------------------------------------*/

export interface ChartMessages {
  loading: string;
  empty: string;
  error: string;
  retry: string;
  refetching: string;
  viewTable: string;
  hideTable: string;
  actions: string;
  downloadSvg: string;
  downloadPng: string;
  downloadCsv: string;
  legend: string;
  categoryHeader: string;
  total: string;
  noValue: string;
  /** "vs Previous": the delta row in the tooltip. */
  versus: (label: string) => string;
  keyboardHelp: (p: { horizontal: boolean; multiSeries: boolean; clickable: boolean }) => string;
  /** Live-region text for the active point. Items are in announce order (active series first). */
  announcePoint: (p: { category: string; items: { label: string; value: string }[] }) => string;
  seriesHidden: (label: string) => string;
  seriesShown: (label: string) => string;
  lastSeries: string;
  summary: Partial<ChartSummaryMessages>;
}

export const DEFAULT_CHART_MESSAGES: ChartMessages = {
  loading: "Loading chart",
  empty: "No data for this period",
  error: "The chart couldn't be loaded.",
  retry: "Retry",
  refetching: "Updating chart",
  viewTable: "View data as table",
  hideTable: "Hide data table",
  actions: "Chart actions",
  downloadSvg: "Download SVG",
  downloadPng: "Download PNG",
  downloadCsv: "Download CSV",
  legend: "Series",
  categoryHeader: "Category",
  total: "Total",
  noValue: "no data",
  versus: (label) => `vs ${label}`,
  keyboardHelp: ({ horizontal, multiSeries, clickable }) =>
    [
      horizontal
        ? "Use Up and Down arrows to move between categories"
        : "Use Left and Right arrows to move between categories",
      multiSeries ? (horizontal ? ", Left and Right to switch series" : ", Up and Down to switch series") : "",
      ", Home and End for the first and last, and Escape to clear.",
      clickable ? " Press Enter to open the selected point." : "",
    ].join(""),
  announcePoint: ({ category, items }) => `${category}: ${items.map((i) => `${i.label} ${i.value}`).join("; ")}`,
  seriesHidden: (label) => `${label} hidden`,
  seriesShown: (label) => `${label} shown`,
  lastSeries: "At least one series must stay visible.",
  summary: {},
};

/* -------------------------------------------------------------------------------------------------
 * Context
 * -----------------------------------------------------------------------------------------------*/

export interface ChartActivePoint {
  index: number;
  seriesKey: string;
}

export interface ChartPoint {
  index: number;
  /** Formatted category ("Mar", "8 Dec 2026"). */
  category: string;
  /** The raw category value from the row. */
  categoryValue: unknown;
  seriesKey: string;
  value: number | null;
  row: ChartRow;
}

export interface ChartAnchor {
  x: number;
  y: number;
}

export interface ChartAnimationState {
  isAnimationActive: boolean;
  /** ms (recharts' unit). */
  animationDuration: number;
  animationEasing: "ease-out";
}

export interface ChartContextValue {
  id: string;
  config: ChartConfig;
  kind: ChartKind;
  /** Every series in config order (hidden ones included, flagged). */
  series: ChartSeries[];
  visibleSeries: ChartSeries[];
  getSeries: (key: string) => ChartSeries | undefined;
  /** Cleaned rows (series values are numbers or null). */
  rows: ChartRow[];
  categoryKey: string;
  formatCategory: (index: number) => string;
  locale?: string;
  dir: Direction;
  /** `vertical`: categories along x (columns, lines). `horizontal`: categories along y. */
  orientation: ChartOrientation;
  /** Whether a category x-axis is drawn mirrored in RTL (see `reverseInRTL`). */
  mirrored: boolean;
  hiddenSeries: string[];
  toggleSeries: (key: string) => void;
  highlighted: string | null;
  setHighlighted: (key: string | null) => void;
  active: ChartActivePoint | null;
  setActive: (point: ChartActivePoint | null) => void;
  setAnchor: (anchor: ChartAnchor | null) => void;
  /** `false` hides the pointer tooltip (keyboard in use, or tapped outside on touch). */
  tooltipActive: false | undefined;
  animation: ChartAnimationState;
  reducedMotion: boolean;
  nullMode: ChartNullMode;
  patternId: (key: string) => string;
  gradientId: (key: string) => string;
  messages: ChartMessages;
  announce: (message: string) => void;
  size: { width: number; height: number };
  /**
   * Element ids, for charts with `interaction="custom"` that render their own accessible
   * widget (a heatmap grid): label it with `title`, describe it with `summary` + `help`.
   */
  ids: { title: string; summary: string; help: string };
}

const ChartContext = React.createContext<ChartContextValue | null>(null);

/** The surrounding chart. Throws outside a ChartContainer (a missing container is a bug). */
export function useChart(): ChartContextValue {
  const context = React.useContext(ChartContext);
  if (!context) throw new Error("useChart must be used inside <ChartContainer>.");
  return context;
}

/** The surrounding chart, or null (for parts that also work standalone). */
export function useOptionalChart(): ChartContextValue | null {
  return React.useContext(ChartContext);
}

/* -------------------------------------------------------------------------------------------------
 * Animation
 * -----------------------------------------------------------------------------------------------*/

export type ChartAnimationMode = "enter" | "always" | "none";

/** Enter animation length (a named token-derived constant). */
export const CHART_ENTER_DURATION = duration.slow * 2;
/** Above this many plotted values, animation is skipped. */
export const DEFAULT_ANIMATION_THRESHOLD = 600;

/**
 * Whether marks should animate right now:
 * - `enter` (default): only the first render after the chart is measured; later data updates
 *   render instantly;
 * - `always`: every data change transitions (race charts);
 * - `none`.
 * Never under reduced motion, and never above `threshold` plotted values.
 */
export function useChartAnimation({
  mode = "enter",
  pointCount,
  threshold = DEFAULT_ANIMATION_THRESHOLD,
  ready,
}: {
  mode?: ChartAnimationMode;
  pointCount: number;
  threshold?: number;
  ready: boolean;
}): ChartAnimationState & { reducedMotion: boolean } {
  const reducedMotion = Boolean(useReducedMotionConfig());
  const [entered, setEntered] = React.useState(false);
  React.useEffect(() => {
    if (!ready || entered || mode !== "enter") return;
    const timer = setTimeout(() => setEntered(true), CHART_ENTER_DURATION * 1000 + 50);
    return () => clearTimeout(timer);
  }, [ready, entered, mode]);
  const limit = Number.isFinite(threshold) ? threshold : DEFAULT_ANIMATION_THRESHOLD;
  const allowed = !reducedMotion && mode !== "none" && pointCount <= limit;
  return {
    isAnimationActive: allowed && (mode === "always" || !entered),
    animationDuration: Math.round((mode === "always" ? duration.slow : CHART_ENTER_DURATION) * 1000),
    animationEasing: "ease-out",
    reducedMotion,
  };
}

/* -------------------------------------------------------------------------------------------------
 * Streaming
 * -----------------------------------------------------------------------------------------------*/

/**
 * A sliding window of points for real-time charts. `append` is cheap and never renders by
 * itself: points go into a buffer, and the visible data is committed **at most once per frame**
 * on the shared loop, only while the chart is on screen. The shared loop stops while the tab is
 * hidden, so a hidden or offscreen chart does no work; it catches up on return. Charts fed by
 * this should use `animation="none"`, so new points shift in without re-animating everything.
 *
 * Attach `ref` to the chart (or any element around it). `isActive()` lets a producer skip work
 * (polling) while nothing would be shown.
 */
export function useChartStream<T>({ max, initial = [] }: { max: number; initial?: readonly T[] }) {
  const [data, setData] = React.useState<T[]>(() => appendPoints([], initial, max));
  const buffer = React.useRef<T[]>(data);
  const scheduled = React.useRef<(() => void) | null>(null);
  const { ref, inView } = useInView<HTMLElement>();
  const inViewRef = React.useRef(inView);

  const flush = React.useCallback(() => {
    if (scheduled.current) return;
    const unsubscribe = subscribeAnimationFrame(() => {
      unsubscribe();
      scheduled.current = null;
      setData(buffer.current);
    });
    scheduled.current = unsubscribe;
  }, []);

  React.useEffect(() => {
    inViewRef.current = inView;
    if (inView && buffer.current !== data) flush();
  }, [inView, data, flush]);

  React.useEffect(
    () => () => {
      scheduled.current?.();
      scheduled.current = null;
    },
    [],
  );

  const append = React.useCallback(
    (points: T | readonly T[]) => {
      buffer.current = appendPoints(buffer.current, points as T[] | T, max);
      if (inViewRef.current) flush();
    },
    [flush, max],
  );

  const clear = React.useCallback(() => {
    buffer.current = [];
    flush();
  }, [flush]);

  const isActive = React.useCallback(
    () => inViewRef.current && (typeof document === "undefined" || !document.hidden),
    [],
  );

  return { data, append, clear, ref, inView, isActive } as const;
}

/* -------------------------------------------------------------------------------------------------
 * Marker shapes and fill patterns (shared by marks, legend and tooltip swatches)
 * -----------------------------------------------------------------------------------------------*/

/** SVG path for a marker centred on (cx, cy) with "radius" r. */
export function markerPath(shape: ChartMarkerShape, cx: number, cy: number, r: number): string {
  const f = (n: number) => Math.round(n * 100) / 100;
  switch (shape) {
    case "square":
      return `M${f(cx - r)},${f(cy - r)}h${f(2 * r)}v${f(2 * r)}h${f(-2 * r)}Z`;
    case "triangle": {
      const h = r * 1.15;
      return `M${f(cx)},${f(cy - h)}L${f(cx + h)},${f(cy + h * 0.75)}L${f(cx - h)},${f(cy + h * 0.75)}Z`;
    }
    case "diamond": {
      const d = r * 1.3;
      return `M${f(cx)},${f(cy - d)}L${f(cx + d)},${f(cy)}L${f(cx)},${f(cy + d)}L${f(cx - d)},${f(cy)}Z`;
    }
    case "cross": {
      const a = r * 1.1;
      const t = r * 0.4;
      return `M${f(cx - t)},${f(cy - a)}h${f(2 * t)}v${f(a - t)}h${f(a - t)}v${f(2 * t)}h${f(t - a)}v${f(a - t)}h${f(-2 * t)}v${f(t - a)}h${f(t - a)}v${f(-2 * t)}h${f(a - t)}Z`;
    }
    case "star": {
      const points: string[] = [];
      for (let i = 0; i < 10; i++) {
        const radius = i % 2 === 0 ? r * 1.3 : r * 0.55;
        const angle = (Math.PI / 5) * i - Math.PI / 2;
        points.push(`${f(cx + radius * Math.cos(angle))},${f(cy + radius * Math.sin(angle))}`);
      }
      return `M${points.join("L")}Z`;
    }
    default:
      return `M${f(cx - r)},${f(cy)}a${f(r)},${f(r)} 0 1,0 ${f(2 * r)},0a${f(r)},${f(r)} 0 1,0 ${f(-2 * r)},0`;
  }
}

/**
 * An SVG `<pattern>` filling with `color` and overlaying stripes / dots / crosshatch in the
 * background colour, so patterned series stay distinguishable in greyscale and print.
 */
export function ChartPatternDef({ id, pattern, color }: { id: string; pattern: ChartFillPattern; color: string }) {
  if (pattern === "solid") return null;
  const ink = "var(--color-background)";
  return (
    <pattern id={id} patternUnits="userSpaceOnUse" width="8" height="8" patternTransform={pattern === "dots" ? undefined : "rotate(45)"}>
      <rect width="8" height="8" fill={color} />
      {pattern === "stripes" && <rect width="2.5" height="8" fill={ink} fillOpacity={0.55} />}
      {pattern === "crosshatch" && (
        <>
          <rect width="1.75" height="8" fill={ink} fillOpacity={0.55} />
          <rect width="8" height="1.75" fill={ink} fillOpacity={0.55} />
        </>
      )}
      {pattern === "dots" && <circle cx="4" cy="4" r="1.5" fill={ink} fillOpacity={0.6} />}
    </pattern>
  );
}

/**
 * The small series key drawn in legends, tooltips and tables: a filled square (with its
 * pattern) for bars / areas, a line segment (with its dash) and marker for lines.
 */
export function ChartSwatch({
  series,
  kind = "bar",
  className,
}: {
  series: Pick<ChartSeries, "key" | "color" | "shape" | "pattern" | "dash"> & { mark?: ChartKind };
  kind?: ChartKind;
  className?: string;
}) {
  const id = cssIdent(`${React.useId()}-swatch`);
  // A series' own mark wins (a line series in a combo chart keeps its line swatch).
  const mark = series.mark ?? kind;
  if (mark === "line" || mark === "point") {
    return (
      <svg data-chart-swatch="" aria-hidden width="18" height="12" viewBox="0 0 18 12" className={cn("shrink-0 overflow-visible", className)}>
        {mark === "line" && (
          <line x1="1" y1="6" x2="17" y2="6" stroke={series.color} strokeWidth="2" strokeDasharray={series.dash} strokeLinecap="round" />
        )}
        <path d={markerPath(series.shape, 9, 6, 3.2)} fill={series.color} stroke="var(--color-background)" strokeWidth="1" />
      </svg>
    );
  }
  return (
    <svg data-chart-swatch="" aria-hidden width="12" height="12" viewBox="0 0 12 12" className={cn("shrink-0", className)}>
      <defs>
        <ChartPatternDef id={id} pattern={series.pattern} color={series.color} />
      </defs>
      <rect x="0.5" y="0.5" width="11" height="11" rx="2.5" fill={series.pattern === "solid" ? series.color : `url(#${id})`} />
    </svg>
  );
}

/* -------------------------------------------------------------------------------------------------
 * Tooltip panel (pointer tooltip content and the keyboard tooltip share it)
 * -----------------------------------------------------------------------------------------------*/

export type ChartTooltipSlot = "heading" | "item" | "label" | "value" | "total" | "delta";

export interface ChartTooltipOptions {
  /** Hide the heading (category / date). */
  hideLabel?: boolean;
  /** Replace the heading. */
  labelFormatter?: (category: string, row: ChartRow) => React.ReactNode;
  /** Show the sum of the shown values. */
  showTotal?: boolean;
  /** Show each value's share of the total (stacked 100%). */
  showPercent?: boolean;
  /** Delta of `key` against `against` ("+12.4% vs Last year"). */
  comparison?: { key: string; against: string };
  /** Restrict / order the rows (default: visible series). */
  keys?: readonly string[];
  /** Custom value cell. */
  valueFormatter?: (value: number, series: ChartSeries, row: ChartRow) => React.ReactNode;
  /** Replace the whole panel. */
  render?: (props: ChartTooltipRenderProps) => React.ReactNode;
  className?: string;
  classNames?: SlotClassNames<ChartTooltipSlot>;
}

export interface ChartTooltipRenderProps {
  index: number;
  row: ChartRow;
  category: string;
  items: { series: ChartSeries; value: number | null }[];
  activeKey: string | null;
}

export type ChartTooltipPanelProps = ChartTooltipOptions & {
  index: number;
  row: ChartRow;
  activeKey?: string | null;
};

/** The tooltip box. Decorative for assistive tech (the live region announces the point). */
export function ChartTooltipPanel({
  index,
  row,
  activeKey = null,
  hideLabel,
  labelFormatter,
  showTotal,
  showPercent,
  comparison,
  keys,
  valueFormatter,
  render,
  className,
  classNames,
}: ChartTooltipPanelProps) {
  const chart = useChart();
  const list = keys ? keys.map((k) => chart.getSeries(k)).filter((s): s is ChartSeries => !!s && !s.hidden) : chart.visibleSeries;
  const items = list.map((series) => ({ series, value: toChartNumber(row[series.key]) }));
  const category = chart.formatCategory(index);
  if (render) return <>{render({ index, row, category, items, activeKey })}</>;
  const total = rowTotal(row, list.map((s) => s.key));
  const first = list[0];

  let delta: { value: number; label: string } | null = null;
  if (comparison) {
    const current = toChartNumber(row[comparison.key]);
    const previous = toChartNumber(row[comparison.against]);
    if (current !== null && previous !== null && previous !== 0) {
      delta = {
        value: (current - previous) / Math.abs(previous),
        label: chart.getSeries(comparison.against)?.label ?? comparison.against,
      };
    }
  }

  return (
    <div
      aria-hidden
      data-slot="chart-tooltip"
      className={cn(
        "grid min-w-36 max-w-[min(18rem,calc(100vw-2rem))] gap-1.5 rounded-lg border border-border bg-popover px-3 py-2 text-xs text-popover-foreground shadow-lg",
        className,
      )}
    >
      {!hideLabel && (
        <div data-slot="chart-tooltip-heading" className={cn("font-medium text-foreground", classNames?.heading)}>
          {labelFormatter ? labelFormatter(category, row) : category}
        </div>
      )}
      <div className="grid gap-1">
        {items.map(({ series, value }) => (
          <div
            key={series.key}
            data-slot="chart-tooltip-item"
            data-active={dataAttr(activeKey === series.key)}
            className={cn(
              "flex items-center gap-2 rounded-sm data-active:font-semibold",
              activeKey !== null && activeKey !== series.key && "opacity-70",
              classNames?.item,
            )}
          >
            <ChartSwatch series={series} kind={chart.kind} />
            <span data-slot="chart-tooltip-label" className={cn("min-w-0 flex-1 truncate text-muted-foreground", classNames?.label)}>
              {series.label}
            </span>
            <span data-slot="chart-tooltip-value" className={cn("font-mono font-medium text-foreground tabular-nums", classNames?.value)}>
              {value === null
                ? chart.messages.noValue
                : valueFormatter
                  ? valueFormatter(value, series, row)
                  : series.format(value)}
              {showPercent && value !== null && (
                <span className="ms-1 font-normal text-muted-foreground">
                  ({createValueFormatter({ style: "percent", maximumFractionDigits: 1 }, chart.locale)(safeShare(value, total))})
                </span>
              )}
            </span>
          </div>
        ))}
      </div>
      {showTotal && first && (
        <div data-slot="chart-tooltip-total" className={cn("flex items-center justify-between gap-3 border-t border-border pt-1.5", classNames?.total)}>
          <span className="text-muted-foreground">{chart.messages.total}</span>
          <span className="font-mono font-medium tabular-nums">{first.format(total)}</span>
        </div>
      )}
      {delta && (
        <div
          data-slot="chart-tooltip-delta"
          data-trend={delta.value > 0 ? "up" : delta.value < 0 ? "down" : "flat"}
          className={cn(
            "flex items-center gap-1 border-t border-border pt-1.5 font-medium",
            delta.value > 0 && "text-chart-positive",
            delta.value < 0 && "text-chart-negative",
            classNames?.delta,
          )}
        >
          {delta.value > 0 ? <TrendingUp className="size-3.5" aria-hidden /> : delta.value < 0 ? <TrendingDown className="size-3.5" aria-hidden /> : null}
          <span className="tabular-nums">
            {createValueFormatter({ style: "percent", maximumFractionDigits: 1, signDisplay: "exceptZero" }, chart.locale)(delta.value)}
          </span>
          <span className="font-normal text-muted-foreground">{chart.messages.versus(delta.label)}</span>
        </div>
      )}
    </div>
  );
}

/**
 * The keyboard tooltip: positioned beside the active point inside the plot, flipped to the
 * other side near an edge and clamped inside the plot. Position is written to the DOM in a
 * layout effect (no state, no flicker).
 */
function KeyboardTooltip({ anchor, children }: { anchor: ChartAnchor; children: React.ReactNode }) {
  const ref = React.useRef<HTMLDivElement>(null);
  React.useLayoutEffect(() => {
    const el = ref.current;
    const parent = el?.parentElement;
    if (!el || !parent) return;
    const gap = 12;
    const w = el.offsetWidth;
    const h = el.offsetHeight;
    const pw = parent.clientWidth;
    const ph = parent.clientHeight;
    let x = anchor.x + gap;
    if (x + w > pw) x = anchor.x - gap - w;
    x = Math.min(Math.max(0, x), Math.max(0, pw - w));
    const y = Math.min(Math.max(0, anchor.y - h / 2), Math.max(0, ph - h));
    el.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px)`;
    el.style.visibility = "visible";
  });
  return (
    <div
      ref={ref}
      data-slot="chart-keyboard-tooltip"
      className="pointer-events-none absolute top-0 z-1"
      style={{ left: 0, visibility: "hidden" }}
    >
      {children}
    </div>
  );
}

/* -------------------------------------------------------------------------------------------------
 * Data table fallback
 * -----------------------------------------------------------------------------------------------*/

export type ChartTableAlign = "start" | "center" | "end" | "numeric";

/** The table primitives the fallback renders with (pass the `table` family's for its styling). */
export interface ChartTableComponents {
  Table: React.ComponentType<Omit<React.ComponentProps<"table">, "children"> & { children?: React.ReactNode; scrollAreaLabel?: string }>;
  TableHeader: React.ComponentType<React.ComponentProps<"thead">>;
  TableBody: React.ComponentType<React.ComponentProps<"tbody">>;
  TableRow: React.ComponentType<React.ComponentProps<"tr">>;
  TableHead: React.ComponentType<Omit<React.ComponentProps<"th">, "align"> & { align?: ChartTableAlign }>;
  TableCell: React.ComponentType<Omit<React.ComponentProps<"td">, "align"> & { align?: ChartTableAlign }>;
  TableCaption: React.ComponentType<React.ComponentProps<"caption"> & { visuallyHidden?: boolean }>;
}

const ALIGN: Record<ChartTableAlign, string> = {
  start: "text-start",
  center: "text-center",
  end: "text-end",
  numeric: "text-end tabular-nums",
};

const SR_ONLY = "absolute h-px w-px overflow-hidden border-0 p-0 whitespace-nowrap [clip-path:inset(50%)]";
/** Visually hidden, still read: for charts that render their own accessible parts. */
export const CHART_SR_ONLY = SR_ONLY;

/** Plain semantic defaults, so the fallback works without the `table` family. */
export const defaultChartTableComponents: ChartTableComponents = {
  Table: ({ className, scrollAreaLabel, children, ...props }) => (
    <div className="relative w-full overflow-x-auto" {...(scrollAreaLabel ? { role: "region", "aria-label": scrollAreaLabel, tabIndex: 0 } : {})}>
      <table className={cn("w-full caption-bottom border-collapse text-sm", className)} {...props}>
        {children}
      </table>
    </div>
  ),
  TableHeader: (props) => <thead {...props} />,
  TableBody: (props) => <tbody {...props} />,
  TableRow: ({ className, ...props }) => <tr className={cn("border-b border-border", className)} {...props} />,
  TableHead: ({ align = "start", scope = "col", className, ...props }) => (
    <th scope={scope} className={cn("px-3 py-2 font-medium text-muted-foreground", ALIGN[align], className)} {...props} />
  ),
  TableCell: ({ align = "start", className, ...props }) => (
    <td className={cn("px-3 py-2 align-middle", ALIGN[align], className)} {...props} />
  ),
  TableCaption: ({ visuallyHidden, className, ...props }) => (
    <caption className={cn(visuallyHidden ? SR_ONLY : "mt-2 text-xs text-muted-foreground", className)} {...props} />
  ),
};

/**
 * A column of the data-table fallback, for charts whose rows aren't "one value per series"
 * (a pie's share, a scatter point's x / y / size). Replaces the per-series columns.
 */
export interface ChartTableColumn {
  key: string;
  header: React.ReactNode;
  align?: ChartTableAlign;
  /** The cell's content. Return `null` for "no data" (read as the `noValue` message). */
  cell: (row: ChartRow, index: number) => React.ReactNode;
}

/** The chart's data as a real table, formatted with the chart's own formatters. */
export function ChartDataTable({
  caption,
  components,
  visuallyHidden,
  className,
  id,
  columns,
}: {
  caption: React.ReactNode;
  components?: Partial<ChartTableComponents>;
  visuallyHidden?: boolean;
  className?: string;
  id?: string;
  /** Custom value columns (default: one per series). */
  columns?: readonly ChartTableColumn[];
}) {
  const chart = useChart();
  const c = { ...defaultChartTableComponents, ...components };
  if (columns) {
    return (
      <div id={id} data-slot="chart-table" className={cn(visuallyHidden ? SR_ONLY : "w-full min-w-0", className)}>
        <c.Table scrollAreaLabel={typeof caption === "string" ? caption : undefined}>
          <c.TableCaption visuallyHidden>{caption}</c.TableCaption>
          <c.TableHeader>
            <c.TableRow>
              <c.TableHead scope="col">{chart.messages.categoryHeader}</c.TableHead>
              {columns.map((column) => (
                <c.TableHead key={column.key} scope="col" align={column.align ?? "numeric"}>
                  {column.header}
                </c.TableHead>
              ))}
            </c.TableRow>
          </c.TableHeader>
          <c.TableBody>
            {chart.rows.map((row, index) => (
              <c.TableRow key={index}>
                <c.TableHead scope="row" className="font-normal text-foreground">
                  {chart.formatCategory(index)}
                </c.TableHead>
                {columns.map((column) => {
                  const content = column.cell(row, index);
                  return (
                    <c.TableCell key={column.key} align={column.align ?? "numeric"}>
                      {content === null || content === undefined || content === "" ? (
                        <span className="text-muted-foreground">{chart.messages.noValue}</span>
                      ) : (
                        content
                      )}
                    </c.TableCell>
                  );
                })}
              </c.TableRow>
            ))}
          </c.TableBody>
        </c.Table>
      </div>
    );
  }
  return (
    <div id={id} data-slot="chart-table" className={cn(visuallyHidden ? SR_ONLY : "w-full min-w-0", className)}>
      <c.Table scrollAreaLabel={typeof caption === "string" ? caption : undefined}>
        <c.TableCaption visuallyHidden>{caption}</c.TableCaption>
        <c.TableHeader>
          <c.TableRow>
            <c.TableHead scope="col">{chart.messages.categoryHeader}</c.TableHead>
            {chart.series.map((s) => (
              <c.TableHead key={s.key} scope="col" align="numeric">
                {s.label}
              </c.TableHead>
            ))}
          </c.TableRow>
        </c.TableHeader>
        <c.TableBody>
          {chart.rows.map((row, index) => (
            <c.TableRow key={index}>
              <c.TableHead scope="row" className="font-normal text-foreground">
                {chart.formatCategory(index)}
              </c.TableHead>
              {chart.series.map((s) => {
                const value = toChartNumber(row[s.key]);
                return (
                  <c.TableCell key={s.key} align="numeric">
                    {value === null ? <span className="text-muted-foreground">{chart.messages.noValue}</span> : s.format(value)}
                  </c.TableCell>
                );
              })}
            </c.TableRow>
          ))}
        </c.TableBody>
      </c.Table>
    </div>
  );
}

/* -------------------------------------------------------------------------------------------------
 * Skeleton
 * -----------------------------------------------------------------------------------------------*/

const SKELETON_KEYFRAMES = [
  "@keyframes motif-chart-pulse{50%{opacity:.45}}",
  "[data-chart-skeleton]{animation:motif-chart-pulse calc(var(--motion-duration-slow,400ms)*4) var(--motion-ease-in-out,ease-in-out) infinite}",
  "[data-chart-skeleton][data-reduced-motion]{animation:none}",
  "@media (prefers-reduced-motion:reduce){[data-chart-skeleton]{animation:none!important}}",
].join("");

/** Heights (%) of the bar skeleton: a fixed, natural-looking rhythm (no Math.random). */
const SKELETON_BARS = [42, 64, 55, 78, 48, 70, 88, 60, 74, 52, 66, 82];
/** Scatter skeleton points (x, y in a 100 × 40 box): fixed, loosely correlated. */
const SKELETON_POINTS: [number, number][] = [
  [8, 32], [14, 28], [19, 30], [25, 24], [31, 26], [36, 20], [42, 22], [47, 17], [53, 19],
  [58, 14], [64, 16], [70, 11], [75, 13], [81, 9], [87, 10], [92, 6], [22, 34], [56, 25], [73, 20],
];

export function ChartSkeleton({ shape = "bar", className }: { shape?: ChartKind; className?: string }) {
  const reduced = Boolean(useReducedMotionConfig());
  const tone = "var(--skeleton-base,color-mix(in oklab,var(--color-foreground) 8%,var(--color-muted)))";
  return (
    <div aria-hidden data-slot="chart-skeleton" className={cn("absolute inset-0 flex flex-col gap-2 p-2", className)}>
      <style href="motif-chart-keyframes" precedence="motif">
        {SKELETON_KEYFRAMES}
      </style>
      <div data-chart-skeleton="" data-reduced-motion={dataAttr(reduced)} className="relative min-h-0 flex-1">
        {shape === "pie" ? (
          <svg viewBox="0 0 100 100" preserveAspectRatio="xMidYMid meet" className="size-full">
            <circle cx="50" cy="50" r="36" fill="none" stroke={tone} strokeWidth="18" />
          </svg>
        ) : shape === "heatmap" ? (
          <div className="grid h-full grid-cols-12 grid-rows-7 gap-1">
            {Array.from({ length: 84 }, (_, i) => (
              <div key={i} className="rounded-xs" style={{ background: tone, opacity: 0.35 + ((i * 7) % 5) * 0.15 }} />
            ))}
          </div>
        ) : shape === "point" ? (
          <svg viewBox="0 0 100 40" preserveAspectRatio="none" className="size-full overflow-visible">
            {SKELETON_POINTS.map(([x, y], i) => (
              <circle key={i} cx={x} cy={y} r="1.6" fill={tone} vectorEffect="non-scaling-stroke" />
            ))}
          </svg>
        ) : shape === "bar" ? (
          <div className="flex h-full items-end gap-[3%] border-b border-border ps-6">
            {SKELETON_BARS.map((h, i) => (
              <div key={i} className="flex-1 rounded-t-sm" style={{ height: `${h}%`, background: tone }} />
            ))}
          </div>
        ) : (
          <svg viewBox="0 0 100 40" preserveAspectRatio="none" className="size-full overflow-visible">
            {shape === "area" && <path d="M0,30 L12,24 L25,27 L37,17 L50,20 L62,11 L75,15 L87,7 L100,10 L100,40 L0,40Z" fill={tone} />}
            <path
              d="M0,30 L12,24 L25,27 L37,17 L50,20 L62,11 L75,15 L87,7 L100,10"
              fill="none"
              stroke={tone}
              strokeWidth="3"
              vectorEffect="non-scaling-stroke"
              strokeLinejoin="round"
              strokeLinecap="round"
            />
          </svg>
        )}
      </div>
      {shape !== "pie" && shape !== "heatmap" && <div className="flex justify-between gap-2 ps-6" data-chart-skeleton="" data-reduced-motion={dataAttr(reduced)}>
        {[0, 1, 2, 3, 4].map((i) => (
          <div key={i} className="h-2 w-8 rounded-sm" style={{ background: tone }} />
        ))}
      </div>}
    </div>
  );
}

/* -------------------------------------------------------------------------------------------------
 * Actions
 * -----------------------------------------------------------------------------------------------*/

export interface ChartHandle {
  /** The chart's SVG element (null while loading / empty). */
  getSvg: () => SVGSVGElement | null;
  /** Standalone SVG text with every CSS variable resolved. */
  toSvgString: () => string | null;
  downloadSvg: (filename?: string) => void;
  downloadPng: (filename?: string) => Promise<void>;
  downloadCsv: (filename?: string) => void;
}

export type ChartExportFormat = "svg" | "png" | "csv";
const ALL_EXPORT_FORMATS: readonly ChartExportFormat[] = ["svg", "png", "csv"];

/**
 * The export menu (menu engine): SVG, PNG and CSV. Rendered by the container's `actions`.
 * `formats` limits the items (an HTML heatmap has no SVG to export, only CSV).
 */
export function ChartActions({
  handle,
  className,
  formats = ALL_EXPORT_FORMATS,
}: {
  handle: ChartHandle;
  className?: string;
  formats?: readonly ChartExportFormat[];
}) {
  const chart = useChart();
  const hasSvg = chart.rows.length > 0;
  return (
    <MenuRoot>
      <MenuTrigger
        aria-label={chart.messages.actions}
        data-slot="chart-actions"
        className={cn(
          "inline-flex size-8 items-center justify-center rounded-md text-muted-foreground transition-colors duration-motion-fast ease-motion-out",
          "hover:bg-accent hover:text-accent-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background focus-visible:outline-none",
          className,
        )}
      >
        <Download className="size-4" aria-hidden />
      </MenuTrigger>
      <MenuContent align="end" data-slot="chart-actions-menu">
        {formats.includes("svg") && (
          <MenuItem disabled={!hasSvg} onSelect={() => handle.downloadSvg()}>
            {chart.messages.downloadSvg}
          </MenuItem>
        )}
        {formats.includes("png") && (
          <MenuItem disabled={!hasSvg} onSelect={() => void handle.downloadPng()}>
            {chart.messages.downloadPng}
          </MenuItem>
        )}
        {formats.includes("csv") && (
          <MenuItem disabled={!hasSvg} onSelect={() => handle.downloadCsv()}>
            {chart.messages.downloadCsv}
          </MenuItem>
        )}
      </MenuContent>
    </MenuRoot>
  );
}

/* -------------------------------------------------------------------------------------------------
 * ChartContainer
 * -----------------------------------------------------------------------------------------------*/

export type ChartStatus = "ready" | "loading" | "refetching" | "error";
export type ChartTableMode = "toggle" | "hidden" | "visible" | "none";
export type ChartLegendPosition = "top" | "bottom" | "start" | "end";

export type ChartContainerSlot =
  | "header"
  | "caption"
  | "title"
  | "description"
  | "toolbar"
  | "body"
  | "plot"
  | "surface"
  | "summary"
  | "state"
  | "table"
  | "footer";

export type ChartRenderSize = { width: number; height: number };

/** What a navigation key asks for, after orientation and RTL mirroring are applied. */
export type ChartNavigationIntent = "next" | "previous" | "nextSeries" | "previousSeries" | "first" | "last";

/**
 * Custom keyboard order (a pie cycles around the ring; a scatter moves within one series in
 * x order). Return the next active point, `null` to stay put, or `undefined` for the default.
 */
export type ChartNavigator = (
  current: ChartActivePoint | null,
  intent: ChartNavigationIntent,
  context: { rows: readonly ChartRow[]; visibleSeries: readonly ChartSeries[] },
) => ChartActivePoint | null | undefined;
export type ChartOrientation = "vertical" | "horizontal";
/** A value, or a function of the plot's measured width (0 before the first measurement). */
export type ChartSizeDependent<T> = T | ((width: number) => T);

export type ChartContainerProps = Omit<React.ComponentProps<"figure">, "children" | "title"> & {
  config: ChartConfig;
  /** Visible title: the chart's accessible name (required: every chart is named). */
  title: React.ReactNode;
  description?: React.ReactNode;
  /** Keep the title / description for assistive tech but hide them visually. */
  hideCaption?: boolean;
  data?: readonly ChartRow[];
  /** Row field holding the category / x value. Default `"name"`. */
  categoryKey?: string;
  /** Formats a category for tooltips, the table, announcements and the summary. */
  formatCategory?: (value: unknown, row: ChartRow, index: number) => string;
  /** Series to plot, in order (default: every config key). */
  seriesKeys?: readonly string[];
  kind?: ChartKind;
  /** "Bar chart", "Line chart": the start of the summary. Default from `kind`. */
  chartType?: string;
  /** Replace the generated summary (string) or adjust it (function). */
  summary?: string | ((generated: string) => string);
  /** Show the summary under the chart (it is always available to assistive tech). */
  showSummary?: boolean;
  /**
   * Fixed plot height (px number or CSS length), or a function of the measured width (a
   * horizontal bar chart grows with its category count). Default: aspect ratio.
   */
  height?: ChartSizeDependent<number | string | undefined>;
  /** Plot aspect ratio (width / height). Default 4/3 on small screens, 2/1 from `sm`. */
  aspectRatio?: number;
  /** Size to render with before the first measurement (SSR / tests). */
  initialSize?: ChartRenderSize;
  status?: ChartStatus;
  /** Error content (or `true` for the default message). */
  error?: React.ReactNode;
  onRetry?: () => void;
  /** Force the empty state (default: no rows). */
  empty?: boolean;
  emptyMessage?: React.ReactNode;
  /** An action in the empty state ("Change period"). */
  emptyAction?: React.ReactNode;
  /** Missing values: `gap` (default), `connect` or `zero`. */
  nullMode?: ChartNullMode;
  animation?: ChartAnimationMode;
  /** Skip animation above this many plotted values. Default 600. */
  animationThreshold?: number;
  hiddenSeries?: string[];
  defaultHiddenSeries?: string[];
  onHiddenSeriesChange?: (hidden: string[]) => void;
  /**
   * Which axis carries the categories (keyboard direction). Default `vertical` (x). A function
   * of the measured width lets a chart switch layout on narrow screens.
   */
  orientation?: ChartSizeDependent<ChartOrientation>;
  /** Mirror a categorical x axis in RTL. The chart decides the default; time axes pass false. */
  reverseInRTL?: boolean;
  dir?: Direction;
  locale?: string;
  /** Called on Enter / Space on the active point, and by charts on a mark click. */
  onPointClick?: (point: ChartPoint) => void;
  /**
   * `application` (default): the drawing is `aria-hidden` inside one focusable
   * `role="application"` surface driven by the arrow keys. `custom`: the children render their
   * own accessible widget (a heatmap's `role="grid"`) and own the keyboard; the surface is a
   * plain wrapper in normal flow (its content sets the height when `height="auto"`). The
   * caption, summary, states, table and exports stay the container's.
   */
  interaction?: "application" | "custom";
  /** Custom keyboard order (see `ChartNavigator`). */
  navigation?: ChartNavigator;
  /** Replace the live-region text for the active point ("Marketing: $12,400, 31% of total"). */
  describePoint?: (point: ChartPoint) => string;
  /** Custom data-table columns (default: one per series). */
  tableColumns?: readonly ChartTableColumn[];
  /** Export menu items. Default all three. */
  exportFormats?: readonly ChartExportFormat[];
  /** Data-table fallback: a toggle button (default), sr-only, always visible, or none. */
  table?: ChartTableMode;
  tableComponents?: Partial<ChartTableComponents>;
  /** Export menu: `true` (default), `false`, or your own node. */
  actions?: boolean | React.ReactNode;
  /** Base filename for exports. Default "chart". */
  exportFilename?: string;
  /** Programmatic export (SVG / PNG / CSV). */
  chartRef?: React.Ref<ChartHandle>;
  /** Legend element (usually `<ChartLegend />`) and where it goes. */
  legend?: React.ReactNode;
  /** Content under the plot, inside the figure (a brush, a note on the source). */
  footer?: React.ReactNode;
  legendPosition?: ChartLegendPosition;
  /** Fill patterns by series position (non-colour cue for bars and areas). */
  patterns?: boolean;
  /** Options for the keyboard tooltip (pass the same object to ChartTooltipContent). */
  tooltip?: ChartTooltipOptions | false;
  messages?: Partial<ChartMessages>;
  classNames?: SlotClassNames<ChartContainerSlot>;
  children: React.ReactNode | ((size: ChartRenderSize) => React.ReactNode);
};

const ANNOUNCE_DELAY = duration.fast * 1000;

function toLength(value: number | string | undefined) {
  if (typeof value === "number") return Number.isFinite(value) && value > 0 ? `${value}px` : undefined;
  return value || undefined;
}

const KIND_LABEL: Record<ChartKind, string> = {
  bar: "Bar chart",
  line: "Line chart",
  area: "Area chart",
  point: "Chart",
  pie: "Pie chart",
  heatmap: "Heatmap",
};

/**
 * The figure every chart renders in. See the file header for the full contract.
 *
 * CSS variables: `--chart-min-height` (default 12rem), `--chart-bar-radius` (bar ends; default
 * `--radius` - 6px, so 4px at the default radius and square under a radius-0 theme),
 * `--color-<seriesKey>` (each series'
 * colour; declared in `@layer base` so className / style override it).
 */
export function ChartContainer({
  config,
  title,
  description,
  hideCaption = false,
  data,
  categoryKey = "name",
  formatCategory,
  seriesKeys,
  kind = "bar",
  chartType,
  summary,
  showSummary = false,
  height,
  aspectRatio,
  initialSize,
  status = "ready",
  error,
  onRetry,
  empty,
  emptyMessage,
  emptyAction,
  nullMode = "gap",
  animation: animationMode = "enter",
  animationThreshold,
  hiddenSeries: hiddenProp,
  defaultHiddenSeries,
  onHiddenSeriesChange,
  orientation: orientationProp = "vertical",
  reverseInRTL = true,
  dir: dirProp,
  locale: localeProp,
  onPointClick,
  interaction = "application",
  navigation,
  describePoint: describePointProp,
  tableColumns,
  exportFormats,
  table = "toggle",
  tableComponents,
  actions = true,
  exportFilename = "chart",
  chartRef,
  legend,
  footer,
  legendPosition = "bottom",
  patterns = false,
  tooltip,
  messages: messageOverrides,
  classNames,
  className,
  style,
  ref,
  children,
  ...props
}: ChartContainerProps) {
  const messages = useMessages(DEFAULT_CHART_MESSAGES, messageOverrides);
  const locale = useResolvedLocale(localeProp);
  const dir = useLocaleDir(dirProp);
  const id = cssIdent(`chart${React.useId()}`);
  const titleId = `${id}-title`;
  const descriptionId = `${id}-description`;
  const summaryId = `${id}-summary`;
  const helpId = `${id}-help`;
  const tableId = `${id}-table`;

  /* --- series + data --------------------------------------------------------------------- */
  const [hidden, setHidden] = useControllableState<string[]>({
    value: hiddenProp,
    defaultValue: defaultHiddenSeries ?? [],
    onChange: onHiddenSeriesChange,
  });
  const keys = React.useMemo(() => seriesKeys ?? Object.keys(config), [seriesKeys, config]);
  const series = React.useMemo(
    () => resolveSeries(config, { keys, locale, hidden, patterns }),
    [config, keys, locale, hidden, patterns],
  );
  if (series.length > 8 && series.some((s) => !config[s.key]?.color)) {
    chartDevWarning(`${series.length} series: the palette has 8 colours and never cycles. Fold the rest into "Other" (topN) or give them explicit colours.`);
  }
  const visibleSeries = React.useMemo(() => series.filter((s) => !s.hidden), [series]);
  const { rows } = React.useMemo(() => cleanChartData(data, keys, { nullMode }), [data, keys, nullMode]);

  const formatCategoryAt = React.useCallback(
    (index: number) => {
      const row = rows[index];
      if (!row) return "";
      const value = row[categoryKey];
      return formatCategory ? formatCategory(value, row, index) : value === null || value === undefined ? "" : String(value);
    },
    [rows, categoryKey, formatCategory],
  );

  /* --- size -------------------------------------------------------------------------------- */
  const { ref: measureRef, size: measured } = useResizeObserver<HTMLDivElement>();
  const size = measured.width > 0 && measured.height > 0 ? measured : (initialSize ?? measured);
  const ready = size.width > 0 && size.height > 0;
  const orientation = typeof orientationProp === "function" ? orientationProp(size.width) : orientationProp;
  const heightValue = typeof height === "function" ? height(size.width) : height;

  /* --- state ------------------------------------------------------------------------------- */
  // Without `data` the container cannot know (a raw recharts child): never claim it is empty.
  const isEmpty = empty ?? (data !== undefined && rows.length === 0);
  const hasError = status === "error" || (error !== undefined && error !== null && error !== false);
  const state =
    status === "loading"
      ? "loading"
      : hasError && rows.length === 0
        ? "error"
        : isEmpty
          ? "empty"
          : status === "refetching"
            ? "refetching"
            : "ready";
  const showChart = state === "ready" || state === "refetching";

  const animation = useChartAnimation({
    mode: animationMode,
    pointCount: countPoints(rows, visibleSeries.map((s) => s.key)),
    threshold: animationThreshold,
    ready: ready && showChart,
  });

  /* --- interaction state ------------------------------------------------------------------- */
  const [highlighted, setHighlighted] = React.useState<string | null>(null);
  const [active, setActiveState] = React.useState<ChartActivePoint | null>(null);
  const [anchor, setAnchorState] = React.useState<ChartAnchor | null>(null);
  const [tapDismissed, setTapDismissed] = React.useState(false);
  const [tableOpen, setTableOpen] = React.useState(table === "visible");
  const [liveText, setLiveText] = React.useState("");
  const announceTimer = React.useRef<ReturnType<typeof setTimeout> | null>(null);
  const surfaceRef = React.useRef<HTMLDivElement>(null);
  const outsideCleanup = React.useRef<(() => void) | null>(null);

  const announce = React.useCallback((message: string) => {
    if (announceTimer.current) clearTimeout(announceTimer.current);
    // Debounced: holding an arrow key announces where it stops, not every step.
    announceTimer.current = setTimeout(() => {
      announceTimer.current = null;
      // A trailing no-break space toggles so the same text is announced again.
      setLiveText((prev) => (prev === message ? `${message} ` : message));
    }, ANNOUNCE_DELAY);
  }, []);

  React.useEffect(
    () => () => {
      if (announceTimer.current) clearTimeout(announceTimer.current);
      outsideCleanup.current?.();
    },
    [],
  );

  const setAnchor = React.useCallback((next: ChartAnchor | null) => {
    setAnchorState((prev) =>
      prev === next || (prev && next && Math.round(prev.x) === Math.round(next.x) && Math.round(prev.y) === Math.round(next.y)) ? prev : next,
    );
  }, []);

  const pointFor = React.useCallback(
    (point: ChartActivePoint): ChartPoint | null => {
      const row = rows[point.index];
      if (!row) return null;
      return {
        index: point.index,
        category: formatCategoryAt(point.index),
        categoryValue: row[categoryKey],
        seriesKey: point.seriesKey,
        value: toChartNumber(row[point.seriesKey]),
        row,
      };
    },
    [rows, formatCategoryAt, categoryKey],
  );

  const describePoint = React.useCallback(
    (point: ChartActivePoint) => {
      const row = rows[point.index];
      if (!row) return "";
      if (describePointProp) {
        const full = pointFor(point);
        if (full) return describePointProp(full);
      }
      const ordered = [
        ...visibleSeries.filter((s) => s.key === point.seriesKey),
        ...visibleSeries.filter((s) => s.key !== point.seriesKey),
      ];
      return messages.announcePoint({
        category: formatCategoryAt(point.index),
        items: ordered.map((s) => {
          const v = toChartNumber(row[s.key]);
          return { label: s.label, value: v === null ? messages.noValue : s.format(v) };
        }),
      });
    },
    [rows, visibleSeries, messages, formatCategoryAt, describePointProp, pointFor],
  );

  const setActive = React.useCallback(
    (point: ChartActivePoint | null) => {
      setActiveState(point);
      if (point) announce(describePoint(point));
      else setAnchorState(null);
    },
    [announce, describePoint],
  );

  // A hidden active series moves to the first visible one; out-of-range indexes are dropped.
  // Derived during render, so a stale point can never survive a data change.
  const effectiveActive: ChartActivePoint | null =
    active && active.index < rows.length && visibleSeries.length > 0
      ? visibleSeries.some((s) => s.key === active.seriesKey)
        ? active
        : { index: active.index, seriesKey: (visibleSeries[0] as ChartSeries).key }
      : null;

  const toggleSeries = React.useCallback(
    (key: string) => {
      const entry = series.find((s) => s.key === key);
      if (!entry) return;
      if (!entry.hidden && visibleSeries.length <= 1) {
        announce(messages.lastSeries);
        return;
      }
      setHidden((prev) => (prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]));
      announce(entry.hidden ? messages.seriesShown(entry.label) : messages.seriesHidden(entry.label));
    },
    [series, visibleSeries.length, setHidden, announce, messages],
  );

  /* --- keyboard ---------------------------------------------------------------------------- */
  const horizontal = orientation === "horizontal";
  const mirrored = dir === "rtl" && reverseInRTL;

  const handleKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    const count = rows.length;
    if (count === 0 || visibleSeries.length === 0) return;
    const current = effectiveActive;
    const seriesIndex = current ? visibleSeries.findIndex((s) => s.key === current.seriesKey) : 0;
    const firstKey = (visibleSeries[0] as ChartSeries).key;
    const moveCategory = (delta: number) => {
      const next = current ? Math.min(count - 1, Math.max(0, current.index + delta)) : delta > 0 ? 0 : count - 1;
      setActive({ index: next, seriesKey: current?.seriesKey ?? firstKey });
    };
    const moveSeries = (delta: number) => {
      const nextIndex = Math.min(visibleSeries.length - 1, Math.max(0, seriesIndex + delta));
      setActive({ index: current?.index ?? 0, seriesKey: (visibleSeries[nextIndex] as ChartSeries).key });
    };
    // In RTL a mirrored category x axis runs right-to-left, so → moves to the previous category.
    const xSign = mirrored ? -1 : 1;
    if (navigation) {
      let intent: ChartNavigationIntent | null = null;
      const step = (sign: number, axis: "category" | "series"): ChartNavigationIntent =>
        axis === "category" ? (sign > 0 ? "next" : "previous") : sign > 0 ? "nextSeries" : "previousSeries";
      switch (event.key) {
        case "ArrowRight":
        case "ArrowLeft": {
          const sign = event.key === "ArrowRight" ? 1 : -1;
          intent = horizontal ? step(sign * (dir === "rtl" ? -1 : 1), "series") : step(sign * xSign, "category");
          break;
        }
        case "ArrowDown":
        case "ArrowUp": {
          const sign = event.key === "ArrowDown" ? 1 : -1;
          intent = horizontal ? step(sign, "category") : step(sign, "series");
          break;
        }
        case "Home":
          intent = "first";
          break;
        case "End":
          intent = "last";
          break;
      }
      if (intent) {
        const next = navigation(current, intent, { rows, visibleSeries });
        if (next !== undefined) {
          if (next && next.index >= 0 && next.index < count) setActive(next);
          event.preventDefault();
          return;
        }
      }
    }
    switch (event.key) {
      case "ArrowRight":
      case "ArrowLeft": {
        const sign = event.key === "ArrowRight" ? 1 : -1;
        if (horizontal) moveSeries(sign * (dir === "rtl" ? -1 : 1));
        else moveCategory(sign * xSign);
        break;
      }
      case "ArrowDown":
      case "ArrowUp": {
        const sign = event.key === "ArrowDown" ? 1 : -1;
        if (horizontal) moveCategory(sign);
        else moveSeries(sign);
        break;
      }
      case "Home":
        setActive({ index: 0, seriesKey: current?.seriesKey ?? firstKey });
        break;
      case "End":
        setActive({ index: count - 1, seriesKey: current?.seriesKey ?? firstKey });
        break;
      case "Escape":
        // Only consumed when there is something to clear, so a chart in a dialog still lets
        // Escape close the dialog (the layer stack honours defaultPrevented).
        if (!current) return;
        setActive(null);
        break;
      case "Enter":
      case " ": {
        if (!current || !onPointClick) return;
        const point = pointFor(current);
        if (point) onPointClick(point);
        break;
      }
      default:
        return;
    }
    event.preventDefault();
  };

  /* --- touch: tap outside hides the tooltip ------------------------------------------------ */
  const handlePointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
    if (event.pointerType === "mouse") return;
    setTapDismissed(false);
    if (outsideCleanup.current) return;
    const onDocumentPointerDown = (e: PointerEvent) => {
      if (surfaceRef.current?.contains(e.target as Node)) return;
      setTapDismissed(true);
      outsideCleanup.current?.();
    };
    document.addEventListener("pointerdown", onDocumentPointerDown, true);
    outsideCleanup.current = () => {
      document.removeEventListener("pointerdown", onDocumentPointerDown, true);
      outsideCleanup.current = null;
    };
  };

  const handlePointerMove = (event: React.PointerEvent<HTMLDivElement>) => {
    // The pointer takes over from the keyboard; only a state change when one was active.
    if (event.pointerType === "mouse" && active) setActive(null);
  };

  /* --- exports ----------------------------------------------------------------------------- */
  const getSvg = React.useCallback(
    () => surfaceRef.current?.querySelector<SVGSVGElement>("svg:not([data-chart-swatch])") ?? null,
    [],
  );
  const titleText = typeof title === "string" ? title : undefined;
  const handle = React.useMemo<ChartHandle>(
    () => ({
      getSvg,
      toSvgString: () => {
        const svg = getSvg();
        return svg ? serializeChartSvg(svg, { title: titleText }) : null;
      },
      downloadSvg: (filename = exportFilename) => {
        const svg = getSvg();
        if (svg) downloadChartSvg(svg, filename, { title: titleText });
      },
      downloadPng: async (filename = exportFilename) => {
        const svg = getSvg();
        if (svg) await downloadChartPng(svg, filename, { title: titleText });
      },
      downloadCsv: (filename = exportFilename) => {
        downloadChartCSV(rows, filename, {
          categoryKey,
          categoryLabel: messages.categoryHeader,
          formatCategory: (_value, row) => formatCategoryAt(rows.indexOf(row)),
          series: series.map((s) => ({ key: s.key, label: s.label })),
        });
      },
    }),
    [getSvg, titleText, exportFilename, rows, categoryKey, messages.categoryHeader, formatCategoryAt, series],
  );
  React.useImperativeHandle(chartRef, () => handle, [handle]);

  /* --- context ----------------------------------------------------------------------------- */
  const context = React.useMemo<ChartContextValue>(
    () => ({
      id,
      config,
      kind,
      series,
      visibleSeries,
      getSeries: (key) => series.find((s) => s.key === key),
      rows,
      categoryKey,
      formatCategory: formatCategoryAt,
      locale,
      dir,
      orientation,
      mirrored,
      hiddenSeries: hidden,
      toggleSeries,
      highlighted,
      setHighlighted,
      active: effectiveActive,
      setActive,
      setAnchor,
      tooltipActive: effectiveActive || tapDismissed ? false : undefined,
      animation: {
        isAnimationActive: animation.isAnimationActive,
        animationDuration: animation.animationDuration,
        animationEasing: animation.animationEasing,
      },
      reducedMotion: animation.reducedMotion,
      nullMode,
      patternId: (key) => `${id}-pattern-${cssIdent(key)}`,
      gradientId: (key) => `${id}-gradient-${cssIdent(key)}`,
      messages,
      announce,
      size,
      ids: { title: titleId, summary: summaryId, help: helpId },
    }),
    [
      id, config, kind, series, visibleSeries, rows, categoryKey, formatCategoryAt, locale, dir, orientation, mirrored,
      hidden, toggleSeries, highlighted, effectiveActive, setActive, setAnchor, tapDismissed, animation.isAnimationActive,
      animation.animationDuration, animation.animationEasing, animation.reducedMotion, nullMode, messages, announce, size,
      titleId, summaryId, helpId,
    ],
  );

  /* --- render ------------------------------------------------------------------------------ */
  const varsCss = `@layer base{[data-chart="${id}"]{${series.map((s) => `${seriesVarName(s.key)}:${s.colorValue};`).join("")}}}`;
  const generated = React.useMemo(
    () =>
      summarizeChart({
        chartType: chartType ?? KIND_LABEL[kind],
        series: visibleSeries.map((s) => ({
          label: s.label,
          format: s.format,
          points: rows.map((row, i) => ({ label: formatCategoryAt(i), value: toChartNumber(row[s.key]) })),
        })),
        messages: messages.summary,
      }),
    [chartType, kind, visibleSeries, rows, formatCategoryAt, messages.summary],
  );
  const summaryText = typeof summary === "string" ? summary : summary ? summary(generated) : generated;
  const help = messages.keyboardHelp({ horizontal, multiSeries: visibleSeries.length > 1, clickable: Boolean(onPointClick) });

  const content = typeof children === "function" ? children(size) : children;
  const rendered =
    typeof children !== "function" && React.isValidElement<Partial<ChartRenderSize>>(content)
      ? React.cloneElement(content, { width: size.width, height: size.height })
      : content;

  const activePoint = effectiveActive ? rows[effectiveActive.index] : undefined;
  const plotStyle: React.CSSProperties = {};
  const fixedHeight = toLength(heightValue);
  if (fixedHeight) plotStyle.height = fixedHeight;
  else if (aspectRatio && Number.isFinite(aspectRatio) && aspectRatio > 0) plotStyle.aspectRatio = String(aspectRatio);

  const legendNode = legend && showChart ? legend : null;
  const sideLegend = legendPosition === "start" || legendPosition === "end";

  const actionsNode =
    actions === true ? <ChartActions handle={handle} formats={exportFormats} /> : actions === false ? null : actions;

  return (
    <ChartContext value={context}>
      <figure
        ref={ref}
        data-slot="chart"
        data-chart={id}
        data-state={state}
        data-kind={kind}
        data-loading={dataAttr(state === "loading")}
        aria-labelledby={titleId}
        aria-busy={state === "loading" || state === "refetching" || undefined}
        dir={dirProp}
        className={cn("[--chart-min-height:12rem]", "[--chart-bar-radius:max(0px,calc(var(--radius)_-_6px))]", "relative m-0 flex w-full min-w-0 flex-col gap-3", className)}
        style={style}
        {...props}
      >
        <style>{varsCss}</style>
        <div data-slot="chart-header" className={cn("flex min-w-0 items-start justify-between gap-3", classNames?.header)}>
          <figcaption
            data-slot="chart-caption"
            className={cn(hideCaption ? SR_ONLY : "min-w-0", classNames?.caption)}
          >
            <span id={titleId} data-slot="chart-title" className={cn("block text-sm font-semibold text-foreground", classNames?.title)}>
              {title}
            </span>
            {description && (
              <span id={descriptionId} data-slot="chart-description" className={cn("mt-0.5 block text-xs text-muted-foreground", classNames?.description)}>
                {description}
              </span>
            )}
          </figcaption>
          {(table === "toggle" || actionsNode) && (
            <div data-slot="chart-toolbar" className={cn("ms-auto flex shrink-0 items-center gap-1", classNames?.toolbar)}>
              {table === "toggle" && (
                <button
                  type="button"
                  data-slot="chart-table-toggle"
                  aria-expanded={tableOpen}
                  aria-controls={tableOpen ? tableId : undefined}
                  disabled={rows.length === 0}
                  onClick={() => setTableOpen((open) => !open)}
                  className={cn(
                    "inline-flex h-8 items-center gap-1.5 rounded-md px-2 text-xs font-medium text-muted-foreground transition-colors duration-motion-fast ease-motion-out",
                    "hover:bg-accent hover:text-accent-foreground disabled:pointer-events-none disabled:opacity-50",
                    "focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background focus-visible:outline-none",
                  )}
                >
                  <Table2 className="size-4" aria-hidden />
                  <span className="max-sm:sr-only">{tableOpen ? messages.hideTable : messages.viewTable}</span>
                </button>
              )}
              {actionsNode}
            </div>
          )}
        </div>

        {hasError && rows.length > 0 && (
          <div data-slot="chart-error-banner" className="flex flex-wrap items-center gap-2 rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-foreground">
            <TriangleAlert className="size-4 shrink-0 text-destructive" aria-hidden />
            <span className="min-w-0 flex-1">{error === true || !error ? messages.error : error}</span>
            {onRetry && <RetryButton onClick={onRetry} label={messages.retry} />}
          </div>
        )}

        <div
          data-slot="chart-body"
          data-legend-position={legendNode ? legendPosition : undefined}
          className={cn(
            "flex min-w-0 gap-3",
            sideLegend ? "flex-col sm:flex-row sm:items-center" : "flex-col",
            classNames?.body,
          )}
        >
          {legendNode && (legendPosition === "top" || legendPosition === "start") && legendNode}
          <div
            ref={measureRef}
            data-slot="chart-plot"
            className={cn(
              "relative w-full min-w-0 min-h-(--chart-min-height)",
              !fixedHeight && !plotStyle.aspectRatio && "aspect-4/3 sm:aspect-2/1",
              sideLegend && "sm:flex-1",
              classNames?.plot,
            )}
            style={plotStyle}
          >
            {state === "loading" && <ChartSkeleton shape={kind} />}
            {state === "empty" && (
              <ChartStatePanel className={classNames?.state} icon={<ChartColumn className="size-6" aria-hidden />}>
                <p className="text-sm text-muted-foreground">{emptyMessage ?? messages.empty}</p>
                {emptyAction}
              </ChartStatePanel>
            )}
            {state === "error" && (
              <ChartStatePanel className={classNames?.state} icon={<TriangleAlert className="size-6 text-destructive" aria-hidden />}>
                <p className="text-sm text-foreground">{error === true || !error ? messages.error : error}</p>
                {onRetry && <RetryButton onClick={onRetry} label={messages.retry} />}
              </ChartStatePanel>
            )}
            {showChart && interaction === "custom" && (
              <div ref={surfaceRef} data-slot="chart-surface" data-interaction="custom" className={cn("relative w-full min-w-0", classNames?.surface)}>
                {ready && rendered}
                {state === "refetching" && (
                  <div aria-hidden data-slot="chart-refetching" className="pointer-events-none absolute inset-x-0 top-0 h-0.5 overflow-hidden rounded-full bg-primary/15">
                    <div className={cn("h-full w-1/3 bg-primary", !animation.reducedMotion && "animate-pulse")} />
                  </div>
                )}
              </div>
            )}
            {showChart && interaction === "application" && (
              <div
                ref={surfaceRef}
                role="application"
                tabIndex={0}
                aria-labelledby={titleId}
                aria-describedby={`${summaryId} ${helpId}`}
                aria-roledescription="chart"
                data-slot="chart-surface"
                data-active-index={effectiveActive?.index}
                onKeyDown={handleKeyDown}
                onBlur={(event) => {
                  if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setActive(null);
                }}
                onPointerDown={handlePointerDown}
                onPointerMove={handlePointerMove}
                className={cn(
                  "absolute inset-0 rounded-md touch-pan-y outline-none select-none",
                  "focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
                  classNames?.surface,
                )}
              >
                {/* Everything drawn is presentation; the live region and the table carry it. */}
                <div aria-hidden className="absolute inset-0">
                  {ready && rendered}
                  {effectiveActive && activePoint && anchor && tooltip !== false && (
                    <KeyboardTooltip anchor={anchor}>
                      <ChartTooltipPanel {...tooltip} index={effectiveActive.index} row={activePoint} activeKey={effectiveActive.seriesKey} />
                    </KeyboardTooltip>
                  )}
                </div>
                {state === "refetching" && (
                  <div aria-hidden data-slot="chart-refetching" className="pointer-events-none absolute inset-x-0 top-0 h-0.5 overflow-hidden rounded-full bg-primary/15">
                    <div className={cn("h-full w-1/3 bg-primary", !animation.reducedMotion && "animate-pulse")} />
                  </div>
                )}
              </div>
            )}
          </div>
          {legendNode && (legendPosition === "bottom" || legendPosition === "end") && legendNode}
        </div>
        {footer && showChart && <div data-slot="chart-footer" className={cn("min-w-0", classNames?.footer)}>{footer}</div>}

        <p id={summaryId} data-slot="chart-summary" className={cn(showSummary ? "text-xs text-muted-foreground" : SR_ONLY, classNames?.summary)}>
          {summaryText}
        </p>
        <span id={helpId} className={SR_ONLY}>
          {help}
        </span>
        <span role="status" aria-live="polite" className={SR_ONLY} data-slot="chart-live">
          {state === "loading" ? messages.loading : state === "refetching" ? messages.refetching : liveText}
        </span>

        {table !== "none" && rows.length > 0 && (table === "hidden" || table === "visible" || tableOpen) && (
          <ChartDataTable
            id={tableId}
            caption={title}
            components={tableComponents}
            visuallyHidden={table === "hidden"}
            className={classNames?.table}
            columns={tableColumns}
          />
        )}
      </figure>
    </ChartContext>
  );
}

function ChartStatePanel({ icon, children, className }: { icon: React.ReactNode; children: React.ReactNode; className?: string }) {
  return (
    <div
      data-slot="chart-state"
      className={cn(
        "absolute inset-0 flex flex-col items-center justify-center gap-2 rounded-md border border-dashed border-border p-4 text-center",
        className,
      )}
    >
      <span className="text-muted-foreground">{icon}</span>
      {children}
    </div>
  );
}

function RetryButton({ onClick, label }: { onClick: () => void; label: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "inline-flex h-8 items-center gap-1.5 rounded-md border border-border bg-background px-3 text-xs font-medium",
        "transition-colors duration-motion-fast ease-motion-out hover:bg-accent hover:text-accent-foreground",
        "focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background focus-visible:outline-none",
      )}
    >
      <RotateCw className="size-3.5" aria-hidden />
      {label}
    </button>
  );
}
