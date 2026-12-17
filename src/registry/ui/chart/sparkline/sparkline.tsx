import * as React from "react";
import { cn } from "@/lib/utils";
import { dataAttr, type SlotClassNames } from "@/lib/compose";
import { duration } from "@/lib/motion";
import { useMessages, useResolvedLocale } from "@/lib/locale";
import { createValueFormatter, getNumberFormat, type ChartValueFormat } from "@/lib/chart-format";
import { lttb, toChartNumber } from "@/lib/chart-data";
import { describeSeries } from "@/lib/chart-summary";

/**
 * A word-sized chart: line, area, bar or win-loss, with no axes. Pure SVG, no chart engine.
 *
 * **Sizing (why a viewBox, not a ResizeObserver).** The SVG has a fixed 100 × 100 viewBox with
 * `preserveAspectRatio="none"`, so it stretches to whatever box it is given (full width by
 * default, `--sparkline-height` tall) with **no measuring at all**: no ResizeObserver, no
 * listener and no re-render per instance, which is what keeps 1,000 sparklines in a virtualized
 * table smooth. Lines use `vector-effect="non-scaling-stroke"`, so the stretch never thickens
 * them. Markers are zero-length round-capped strokes with the same non-scaling stroke, which
 * the browser always draws as true circles (`--sparkline-dot-size`), however the box is
 * stretched. Paths are memoized on the data.
 *
 * **Accessibility.** `role="img"` named by an automatic summary ("Up 12% over 30 days, low 14 on
 * 3 Dec, high 31 on 12 Dec"), overridable with `summary` and written by `messages`. With
 * `interactive` it becomes one focusable `role="application"` element (`aria-roledescription
 * ="sparkline"`): ←/→ / Home / End move between points, the point is announced in a polite live
 * region (debounced) and shown in a tooltip, Escape clears. Without `interactive` it has no tab
 * stop and no listeners.
 *
 * **Data hygiene.** Values go through `toChartNumber`: `null`, `NaN`, `±Infinity` and
 * non-numeric strings are gaps (a line breaks; an isolated point is a dot). One point is a dot,
 * all-equal values a flat line through the middle (no division by zero), negatives are drawn
 * from the zero line with `baseline="zero"` (bars always start at zero), and empty data is a
 * labelled "No data" placeholder. No attribute ever receives NaN or Infinity. Very long series
 * are downsampled (LTTB, peaks and gaps kept) to `maxPoints`; the summary uses every point.
 *
 * Time runs left to right in every direction (sparklines are time series; RTL locales don't
 * mirror time axes), so ← / → follow the drawing.
 */

export type SparklineType = "line" | "area" | "bar" | "win-loss";

export interface SparklinePoint {
  value: number | null | undefined;
  /** A label for the point (a date): used in the summary, tooltip and announcements. */
  label?: string;
}

export type SparklineDatum = number | null | undefined | SparklinePoint;

export interface SparklineMessages {
  empty: string;
  noValue: string;
  /** "Up 12% over 30 days". */
  up: (p: { change: string; period: string }) => string;
  down: (p: { change: string; period: string }) => string;
  /** When the first value is 0 (no percentage): "Up from 0 to 31 over 30 days". */
  upFrom: (p: { from: string; to: string; period: string }) => string;
  downFrom: (p: { from: string; to: string; period: string }) => string;
  flat: (p: { around: string; period: string }) => string;
  single: (p: { value: string; label?: string }) => string;
  low: (p: { value: string; label?: string }) => string;
  high: (p: { value: string; label?: string }) => string;
  target: (p: { value: string }) => string;
  /** Period phrases. */
  overPeriod: (period: string) => string;
  rangePeriod: (p: { from: string; to: string }) => string;
  pointsPeriod: (count: number) => string;
  /** "8 wins, 4 losses, 1 tie". */
  winLoss: (p: { wins: number; losses: number; ties: number; format: (n: number) => string }) => string;
  join: (parts: string[]) => string;
  /** Prefixes the summary with the `label` prop: "Revenue: Up 12%…". */
  labelled: (p: { label: string; summary: string }) => string;
  point: (p: { label?: string; value: string }) => string;
  keyboardHelp: string;
  roleDescription: string;
}

export const DEFAULT_SPARKLINE_MESSAGES: SparklineMessages = {
  empty: "No data",
  noValue: "no data",
  up: ({ change, period }) => `Up ${change} ${period}`,
  down: ({ change, period }) => `Down ${change} ${period}`,
  upFrom: ({ from, to, period }) => `Up from ${from} to ${to} ${period}`,
  downFrom: ({ from, to, period }) => `Down from ${from} to ${to} ${period}`,
  flat: ({ around, period }) => `Flat around ${around} ${period}`,
  single: ({ value, label }) => (label ? `${value} on ${label}` : value),
  low: ({ value, label }) => (label ? `low ${value} on ${label}` : `low ${value}`),
  high: ({ value, label }) => (label ? `high ${value} on ${label}` : `high ${value}`),
  target: ({ value }) => `target ${value}`,
  overPeriod: (period) => `over ${period}`,
  rangePeriod: ({ from, to }) => `from ${from} to ${to}`,
  pointsPeriod: (count) => `over ${count} points`,
  winLoss: ({ wins, losses, ties, format }) =>
    [
      `${format(wins)} ${wins === 1 ? "win" : "wins"}`,
      `${format(losses)} ${losses === 1 ? "loss" : "losses"}`,
      ...(ties > 0 ? [`${format(ties)} ${ties === 1 ? "tie" : "ties"}`] : []),
    ].join(", "),
  join: (parts) => parts.join(", "),
  labelled: ({ label, summary }) => `${label}: ${summary}`,
  point: ({ label, value }) => (label ? `${label}: ${value}` : value),
  keyboardHelp: "Use Left and Right arrows to read each point, Home and End for the first and last.",
  roleDescription: "sparkline",
};

export interface NormalizedSparklinePoint {
  value: number | null;
  label?: string;
}

/** Reads numbers / point objects into `{ value, label }`; anything non-finite is `null`. */
export function normalizeSparklineData(
  data: readonly SparklineDatum[] | null | undefined,
  labels?: readonly (string | undefined)[],
): NormalizedSparklinePoint[] {
  if (!data) return [];
  return data.map((datum, index) => {
    const isPoint = typeof datum === "object" && datum !== null;
    const value = toChartNumber(isPoint ? datum.value : datum);
    const label = (isPoint ? datum.label : undefined) ?? labels?.[index];
    return label === undefined ? { value } : { value, label };
  });
}

/* -------------------------------------------------------------------------------------------------
 * Geometry (pure)
 * -----------------------------------------------------------------------------------------------*/

const TOP = 8;
const BOTTOM = 92;
const MID = 50;

const r2 = (n: number) => (Number.isFinite(n) ? Math.round(n * 100) / 100 : 0);

export interface SparklineGeometry {
  /** Line path per contiguous run (2+ points). */
  lines: string[];
  /** Area path per contiguous run (2+ points). */
  areas: string[];
  bars: { x: number; y: number; width: number; height: number; sign: -1 | 0 | 1; index: number }[];
  /** Isolated points (a run of one) drawn as dots. */
  dots: { x: number; y: number; index: number }[];
  /** Per displayed point: where markers / tooltips anchor (null for a gap). */
  anchors: ({ x: number; y: number } | null)[];
  /** The x of every displayed point (also for gaps). */
  xs: number[];
  zeroY: number | null;
  referenceY: number | null;
  minIndex: number;
  maxIndex: number;
  lastIndex: number;
}

/**
 * Lays out the points in a 100 × 100 box. Pure and total: every number it returns is finite.
 * - `baseline: "auto"` scales to the data's own min…max; `"zero"` keeps 0 in range and returns
 *   `zeroY` for the zero line. Bars always include zero (a bar must start at zero).
 * - A degenerate range (one value, all equal) places every point on the middle line.
 */
export function buildSparklineGeometry(
  points: readonly NormalizedSparklinePoint[],
  { type = "line", baseline = "auto", reference }: { type?: SparklineType; baseline?: "auto" | "zero"; reference?: number | null } = {},
): SparklineGeometry {
  const n = points.length;
  const empty: SparklineGeometry = {
    lines: [],
    areas: [],
    bars: [],
    dots: [],
    anchors: [],
    xs: [],
    zeroY: null,
    referenceY: null,
    minIndex: -1,
    maxIndex: -1,
    lastIndex: -1,
  };
  if (n === 0) return empty;

  const values = points.map((p) => p.value);
  let lo = Infinity;
  let hi = -Infinity;
  let minIndex = -1;
  let maxIndex = -1;
  let lastIndex = -1;
  values.forEach((v, i) => {
    if (v === null) return;
    if (v < lo) {
      lo = v;
      minIndex = i;
    }
    if (v > hi) {
      hi = v;
      maxIndex = i;
    }
    lastIndex = i;
  });
  const ref = typeof reference === "number" && Number.isFinite(reference) ? reference : null;
  const barLike = type === "bar" || type === "win-loss";
  const slot = 100 / n;
  const xs = values.map((_, i) => r2(barLike ? (i + 0.5) * slot : n === 1 ? 50 : (i / (n - 1)) * 100));
  if (lastIndex === -1) return { ...empty, xs, anchors: values.map(() => null) };

  if (type === "win-loss") {
    const bars = values.flatMap((v, i) => {
      if (v === null) return [];
      const sign: -1 | 0 | 1 = v > 0 ? 1 : v < 0 ? -1 : 0;
      const width = r2(slot * 0.7);
      const x = r2(i * slot + slot * 0.15);
      if (sign === 0) return [{ x, y: MID - 1, width, height: 2, sign, index: i }];
      return [{ x, y: sign > 0 ? TOP : MID + 2, width, height: MID - 2 - TOP, sign, index: i }];
    });
    const anchors = values.map((v, i) => (v === null ? null : { x: xs[i] ?? 0, y: v > 0 ? TOP : v < 0 ? BOTTOM : MID }));
    return { ...empty, bars, anchors, xs, zeroY: MID, minIndex, maxIndex, lastIndex };
  }

  if (ref !== null) {
    lo = Math.min(lo, ref);
    hi = Math.max(hi, ref);
  }
  if (baseline === "zero" || barLike) {
    lo = Math.min(lo, 0);
    hi = Math.max(hi, 0);
  }
  const span = hi - lo;
  const flat = !(span > 0) || !Number.isFinite(span);
  const y = (v: number) => (flat ? MID : r2(BOTTOM - ((v - lo) / span) * (BOTTOM - TOP)));
  const zeroY = baseline === "zero" || barLike ? y(0) : null;
  const referenceY = ref === null ? null : y(ref);
  const anchors = values.map((v, i) => (v === null ? null : { x: xs[i] ?? 0, y: y(v) }));

  if (type === "bar") {
    const base = zeroY ?? BOTTOM;
    const bars = values.flatMap((v, i) => {
      if (v === null) return [];
      const top = y(v);
      const height = Math.abs(base - top);
      return [
        {
          x: r2(i * slot + slot * 0.15),
          y: r2(Math.min(top, base)),
          width: r2(slot * 0.7),
          // A zero value still shows a hairline, so "0" differs from "no data".
          height: r2(Math.max(height, 0.75)),
          sign: (v > 0 ? 1 : v < 0 ? -1 : 0) as -1 | 0 | 1,
          index: i,
        },
      ];
    });
    return { ...empty, bars, anchors, xs, zeroY, referenceY, minIndex, maxIndex, lastIndex };
  }

  const lines: string[] = [];
  const areas: string[] = [];
  const dots: SparklineGeometry["dots"] = [];
  const areaBase = zeroY ?? BOTTOM;
  let run: { x: number; y: number; index: number }[] = [];
  const flush = () => {
    if (run.length === 1) {
      const only = run[0];
      if (only) dots.push(only);
    } else if (run.length > 1) {
      const d = run.map((p, i) => `${i === 0 ? "M" : "L"}${p.x},${p.y}`).join("");
      lines.push(d);
      const first = run[0];
      const last = run[run.length - 1];
      if (first && last) areas.push(`M${first.x},${areaBase}${run.map((p) => `L${p.x},${p.y}`).join("")}L${last.x},${areaBase}Z`);
    }
    run = [];
  };
  anchors.forEach((a, i) => {
    if (a) run.push({ ...a, index: i });
    else flush();
  });
  flush();
  return { lines, areas, bars: [], dots, anchors, xs, zeroY, referenceY, minIndex, maxIndex, lastIndex };
}

/* -------------------------------------------------------------------------------------------------
 * Summary (pure)
 * -----------------------------------------------------------------------------------------------*/

export interface SparklineSummaryOptions {
  type?: SparklineType;
  format?: (value: number) => string;
  /** "30 days" → "over 30 days". Default: the first to last label, else the point count. */
  period?: string;
  locale?: string;
  reference?: number | null;
  messages?: SparklineMessages;
}

/** The sentence a sparkline is named by. Pure; every string comes from `messages`. */
export function summarizeSparkline(points: readonly NormalizedSparklinePoint[], options: SparklineSummaryOptions = {}): string {
  const messages = options.messages ?? DEFAULT_SPARKLINE_MESSAGES;
  const format = options.format ?? createValueFormatter(undefined, options.locale);
  const valid = points.filter((p): p is { value: number; label?: string } => p.value !== null);
  if (valid.length === 0) return messages.empty;

  if (options.type === "win-loss") {
    const count = getNumberFormat(options.locale, { maximumFractionDigits: 0 }).format;
    return messages.winLoss({
      wins: valid.filter((p) => p.value > 0).length,
      losses: valid.filter((p) => p.value < 0).length,
      ties: valid.filter((p) => p.value === 0).length,
      format: (n) => count(n),
    });
  }

  if (valid.length === 1) {
    const only = valid[0] as { value: number; label?: string };
    return messages.single({ value: format(only.value), label: only.label });
  }

  const facts = describeSeries({ label: "", points: points.map((p) => ({ label: p.label ?? "", value: p.value })) });
  const firstLabel = valid[0]?.label;
  const lastLabel = valid[valid.length - 1]?.label;
  const period = options.period
    ? messages.overPeriod(options.period)
    : firstLabel && lastLabel
      ? messages.rangePeriod({ from: firstLabel, to: lastLabel })
      : messages.pointsPeriod(points.length);
  const parts: string[] = [];
  const first = facts.first;
  const last = facts.last;
  if (facts.trend === "flat" || !first || !last) {
    const mean = valid.reduce((s, p) => s + p.value, 0) / valid.length;
    parts.push(messages.flat({ around: format(mean), period }));
  } else if (facts.change === null) {
    const p = { from: format(first.value), to: format(last.value), period };
    parts.push(facts.trend === "up" ? messages.upFrom(p) : messages.downFrom(p));
  } else {
    const change = getNumberFormat(options.locale, { style: "percent", maximumFractionDigits: 1 }).format(Math.abs(facts.change));
    parts.push(facts.trend === "up" ? messages.up({ change, period }) : messages.down({ change, period }));
  }
  if (facts.min && facts.max && facts.min.value !== facts.max.value) {
    parts.push(messages.low({ value: format(facts.min.value), label: facts.min.label || undefined }));
    parts.push(messages.high({ value: format(facts.max.value), label: facts.max.label || undefined }));
  }
  const ref = options.reference;
  if (typeof ref === "number" && Number.isFinite(ref)) parts.push(messages.target({ value: format(ref) }));
  return messages.join(parts);
}

/* -------------------------------------------------------------------------------------------------
 * Component
 * -----------------------------------------------------------------------------------------------*/

export type SparklineSlot = "svg" | "line" | "area" | "bar" | "marker" | "reference" | "zero" | "tooltip";

export type SparklineProps = Omit<React.ComponentProps<"span">, "children" | "role"> & {
  data: readonly SparklineDatum[] | null | undefined;
  /** Labels for plain numbers (dates), by index. Point objects carry their own `label`. */
  labels?: readonly (string | undefined)[];
  /** Default `line`. */
  type?: SparklineType;
  /** `auto` (default): scale to the data. `zero`: keep 0 in range and draw the zero line. */
  baseline?: "auto" | "zero";
  /** A target / reference value, drawn as a dashed line (and kept in range). */
  reference?: number | null;
  /** Dot on the last point. Default true for line / area. */
  showLast?: boolean;
  /** Dots on the min and max points. */
  showMinMax?: boolean;
  /** Gradient fill under an area. Default true. */
  gradient?: boolean;
  /** Value format for the summary, tooltip and announcements. */
  format?: ChartValueFormat;
  /** What the sparkline is about ("Revenue"): prefixes the summary in the accessible name. */
  label?: string;
  /** Period phrase for the summary ("30 days" → "over 30 days"). */
  period?: string;
  /** Replace the summary (string) or adjust it (function). */
  summary?: string | ((generated: string) => string);
  /** Focusable, with ←/→ point reading, a tooltip and polite announcements. Default false. */
  interactive?: boolean;
  /** Downsample (LTTB) above this many points. Default 365. */
  maxPoints?: number;
  locale?: string;
  messages?: Partial<SparklineMessages>;
  classNames?: SlotClassNames<SparklineSlot>;
};

const ANNOUNCE_DELAY = duration.fast * 1000;
const SR_ONLY = "absolute h-px w-px overflow-hidden border-0 p-0 whitespace-nowrap [clip-path:inset(50%)]";

function sanitizeId(id: string) {
  return `spark-${id.replace(/[^a-zA-Z0-9_-]/g, "")}`;
}

/**
 * A sparkline. See the file header for sizing, accessibility and data rules.
 *
 * CSS variables: `--sparkline-height` (2rem), `--sparkline-color` (`--chart-1`),
 * `--sparkline-positive-color` / `--sparkline-negative-color` (win-loss and negative bars),
 * `--sparkline-reference-color` (`--chart-reference`), `--sparkline-stroke-width` (1.5px),
 * `--sparkline-dot-size` (5px).
 */
export function Sparkline({
  data,
  labels,
  type = "line",
  baseline = "auto",
  reference,
  showLast,
  showMinMax = false,
  gradient = true,
  format,
  label,
  period,
  summary,
  interactive = false,
  maxPoints = 365,
  locale: localeProp,
  messages: messageOverrides,
  className,
  classNames,
  onKeyDown,
  onBlur,
  onPointerMove,
  onPointerLeave,
  ...props
}: SparklineProps) {
  const messages = useMessages(DEFAULT_SPARKLINE_MESSAGES, messageOverrides);
  const locale = useResolvedLocale(localeProp);
  const formatKey = typeof format === "function" ? format : JSON.stringify(format ?? null);
  const formatValue = React.useMemo(
    () => createValueFormatter(format, locale),
    // `formatKey` stands in for the options object (inline literals stay cheap).
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [formatKey, locale],
  );

  const all = React.useMemo(() => normalizeSparklineData(data, labels), [data, labels]);
  const limit = Number.isFinite(maxPoints) ? Math.max(3, Math.floor(maxPoints)) : 365;
  const points = React.useMemo(
    () => (all.length > limit ? lttb(all, limit, (_p, i) => i, (p) => p.value) : all),
    [all, limit],
  );
  const geometry = React.useMemo(() => buildSparklineGeometry(points, { type, baseline, reference }), [points, type, baseline, reference]);
  const generated = React.useMemo(
    () => summarizeSparkline(all, { type, format: formatValue, period, locale, reference, messages }),
    [all, type, formatValue, period, locale, reference, messages],
  );
  const summaryText = typeof summary === "function" ? summary(generated) : (summary ?? generated);
  const name = label ? messages.labelled({ label, summary: summaryText }) : summaryText;

  const id = sanitizeId(React.useId());
  const gradientId = `${id}-fill`;
  const helpId = `${id}-help`;
  const isEmpty = geometry.lastIndex === -1;
  const lineLike = type === "line" || type === "area";
  const last = showLast ?? lineLike;

  /* --- interaction: the active point lives in a ref and is drawn imperatively ------------- */
  const markerRef = React.useRef<SVGPathElement>(null);
  const tipRef = React.useRef<HTMLSpanElement>(null);
  const activeRef = React.useRef<number | null>(null);
  const announceTimer = React.useRef<ReturnType<typeof setTimeout> | null>(null);
  const [liveText, setLiveText] = React.useState("");

  React.useEffect(
    () => () => {
      if (announceTimer.current) clearTimeout(announceTimer.current);
    },
    [],
  );

  const describe = (index: number) => {
    const point = points[index];
    if (!point) return "";
    return messages.point({ label: point.label, value: point.value === null ? messages.noValue : formatValue(point.value) });
  };

  const show = (index: number | null) => {
    activeRef.current = index;
    const marker = markerRef.current;
    const tip = tipRef.current;
    if (!marker || !tip) return;
    const anchor = index === null ? null : geometry.anchors[index];
    const x = index === null ? null : geometry.xs[index];
    if (index === null || x === undefined || x === null) {
      marker.style.display = "none";
      tip.style.display = "none";
      return;
    }
    if (anchor) {
      marker.setAttribute("d", `M${anchor.x},${anchor.y}h0.01`);
      marker.style.display = "";
    } else marker.style.display = "none";
    tip.textContent = describe(index);
    tip.style.display = "";
    tip.style.left = `${x}%`;
    // Shift by the same share of its own width, so it never leaves the box at either end.
    tip.style.transform = `translateX(-${x}%)`;
  };

  const announce = (message: string) => {
    if (announceTimer.current) clearTimeout(announceTimer.current);
    announceTimer.current = setTimeout(() => {
      announceTimer.current = null;
      setLiveText((prev) => (prev === message ? `${message} ` : message));
    }, ANNOUNCE_DELAY);
  };

  const handleKeyDown = (event: React.KeyboardEvent<HTMLSpanElement>) => {
    onKeyDown?.(event);
    if (event.defaultPrevented || !interactive || points.length === 0) return;
    const current = activeRef.current;
    let next: number | null = null;
    switch (event.key) {
      case "ArrowRight":
      case "ArrowUp":
        next = current === null ? 0 : Math.min(points.length - 1, current + 1);
        break;
      case "ArrowLeft":
      case "ArrowDown":
        next = current === null ? points.length - 1 : Math.max(0, current - 1);
        break;
      case "Home":
        next = 0;
        break;
      case "End":
        next = points.length - 1;
        break;
      case "Escape":
        // Only consumed when something is shown, so Escape still closes a surrounding dialog.
        if (current === null) return;
        show(null);
        event.preventDefault();
        return;
      default:
        return;
    }
    event.preventDefault();
    show(next);
    announce(describe(next));
  };

  const indexAt = (event: React.PointerEvent<HTMLSpanElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    if (!(rect.width > 0) || points.length === 0) return null;
    const t = Math.min(1, Math.max(0, (event.clientX - rect.left) / rect.width));
    const n = points.length;
    return type === "bar" || type === "win-loss" ? Math.min(n - 1, Math.floor(t * n)) : Math.round(t * (n - 1));
  };

  const markerStroke = { strokeWidth: "var(--sparkline-dot-size)" } as React.CSSProperties;
  const ringStroke = { strokeWidth: "calc(var(--sparkline-dot-size) + 3px)" } as React.CSSProperties;
  const lineStroke = { strokeWidth: "var(--sparkline-stroke-width)" } as React.CSSProperties;
  const dot = (p: { x: number; y: number }, key: React.Key, color = "var(--sparkline-color)") => (
    <g key={key} data-slot="sparkline-marker" className={classNames?.marker}>
      <path d={`M${p.x},${p.y}h0.01`} stroke="var(--color-background)" strokeLinecap="round" vectorEffect="non-scaling-stroke" style={ringStroke} />
      <path d={`M${p.x},${p.y}h0.01`} stroke={color} strokeLinecap="round" vectorEffect="non-scaling-stroke" style={markerStroke} />
    </g>
  );
  const lastAnchor = geometry.lastIndex >= 0 ? geometry.anchors[geometry.lastIndex] : null;
  const minAnchor = geometry.minIndex >= 0 ? geometry.anchors[geometry.minIndex] : null;
  const maxAnchor = geometry.maxIndex >= 0 ? geometry.anchors[geometry.maxIndex] : null;

  return (
    <span
      role={interactive && !isEmpty ? "application" : "img"}
      aria-label={isEmpty ? (label ? messages.labelled({ label, summary: messages.empty }) : messages.empty) : name}
      aria-roledescription={interactive && !isEmpty ? messages.roleDescription : undefined}
      aria-describedby={interactive && !isEmpty ? helpId : undefined}
      tabIndex={interactive && !isEmpty ? 0 : undefined}
      data-slot="sparkline"
      data-type={type}
      data-state={isEmpty ? "empty" : "ready"}
      data-interactive={dataAttr(interactive)}
      className={cn(
        "[--sparkline-color:var(--chart-1)] [--sparkline-dot-size:5px] [--sparkline-height:2rem] [--sparkline-negative-color:var(--chart-negative)]",
        "[--sparkline-positive-color:var(--chart-positive)] [--sparkline-reference-color:var(--chart-reference)] [--sparkline-stroke-width:1.5px]",
        "relative block h-(--sparkline-height) w-full min-w-8 shrink-0",
        interactive && "rounded-sm outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
        className,
      )}
      onKeyDown={interactive ? handleKeyDown : onKeyDown}
      onBlur={(event) => {
        onBlur?.(event);
        if (interactive) show(null);
      }}
      onPointerMove={
        interactive
          ? (event) => {
              onPointerMove?.(event);
              if (event.pointerType === "touch" && event.buttons === 0) return;
              const index = indexAt(event);
              if (index !== activeRef.current) show(index);
            }
          : onPointerMove
      }
      onPointerLeave={
        interactive
          ? (event) => {
              onPointerLeave?.(event);
              if (document.activeElement !== event.currentTarget) show(null);
            }
          : onPointerLeave
      }
      {...props}
    >
      <svg
        aria-hidden
        data-slot="sparkline-svg"
        viewBox="0 0 100 100"
        preserveAspectRatio="none"
        fill="none"
        className={cn("absolute inset-0 size-full overflow-visible", classNames?.svg)}
      >
        {isEmpty ? (
          <line
            x1={0}
            y1={MID}
            x2={100}
            y2={MID}
            stroke="var(--color-muted-foreground)"
            strokeOpacity={0.5}
            strokeDasharray="3 3"
            vectorEffect="non-scaling-stroke"
            style={lineStroke}
          />
        ) : (
          <>
            {type === "area" && gradient && (
              <defs>
                <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0" stopColor="var(--sparkline-color)" stopOpacity={0.35} />
                  <stop offset="1" stopColor="var(--sparkline-color)" stopOpacity={0} />
                </linearGradient>
              </defs>
            )}
            {geometry.zeroY !== null && type !== "bar" && (
              <line
                data-slot="sparkline-zero"
                x1={0}
                y1={geometry.zeroY}
                x2={100}
                y2={geometry.zeroY}
                stroke="var(--chart-axis)"
                vectorEffect="non-scaling-stroke"
                strokeWidth={1}
                className={classNames?.zero}
              />
            )}
            {geometry.referenceY !== null && (
              <line
                data-slot="sparkline-reference"
                x1={0}
                y1={geometry.referenceY}
                x2={100}
                y2={geometry.referenceY}
                stroke="var(--sparkline-reference-color)"
                strokeDasharray="3 3"
                vectorEffect="non-scaling-stroke"
                strokeWidth={1}
                className={classNames?.reference}
              />
            )}
            {type === "area" &&
              geometry.areas.map((d, i) => (
                <path
                  key={`a${i}`}
                  data-slot="sparkline-area"
                  d={d}
                  fill={gradient ? `url(#${gradientId})` : "var(--sparkline-color)"}
                  fillOpacity={gradient ? 1 : 0.2}
                  className={classNames?.area}
                />
              ))}
            {lineLike &&
              geometry.lines.map((d, i) => (
                <path
                  key={`l${i}`}
                  data-slot="sparkline-line"
                  d={d}
                  stroke="var(--sparkline-color)"
                  strokeLinejoin="round"
                  strokeLinecap="round"
                  vectorEffect="non-scaling-stroke"
                  style={lineStroke}
                  className={classNames?.line}
                />
              ))}
            {lineLike && geometry.dots.map((p) => dot(p, `d${p.index}`))}
            {!lineLike &&
              geometry.bars.map((bar) => (
                <rect
                  key={bar.index}
                  data-slot="sparkline-bar"
                  data-sign={bar.sign}
                  x={bar.x}
                  y={bar.y}
                  width={bar.width}
                  height={bar.height}
                  fill={
                    type === "win-loss"
                      ? bar.sign > 0
                        ? "var(--sparkline-positive-color)"
                        : bar.sign < 0
                          ? "var(--sparkline-negative-color)"
                          : "var(--chart-neutral)"
                      : bar.sign < 0
                        ? "var(--sparkline-negative-color)"
                        : "var(--sparkline-color)"
                  }
                  className={classNames?.bar}
                />
              ))}
            {type === "bar" && geometry.zeroY !== null && (
              <line
                data-slot="sparkline-zero"
                x1={0}
                y1={geometry.zeroY}
                x2={100}
                y2={geometry.zeroY}
                stroke="var(--chart-axis)"
                vectorEffect="non-scaling-stroke"
                strokeWidth={1}
                className={classNames?.zero}
              />
            )}
            {showMinMax && lineLike && minAnchor && geometry.minIndex !== geometry.maxIndex && dot(minAnchor, "min", "var(--color-muted-foreground)")}
            {showMinMax && lineLike && maxAnchor && geometry.minIndex !== geometry.maxIndex && dot(maxAnchor, "max", "var(--color-muted-foreground)")}
            {last && lineLike && lastAnchor && dot(lastAnchor, "last")}
            {interactive && (
              <path
                ref={markerRef}
                data-slot="sparkline-active-marker"
                d="M0,0h0.01"
                stroke="var(--color-foreground)"
                strokeLinecap="round"
                vectorEffect="non-scaling-stroke"
                style={{ ...markerStroke, display: "none" }}
              />
            )}
          </>
        )}
      </svg>
      {interactive && !isEmpty && (
        <>
          <span
            ref={tipRef}
            aria-hidden
            data-slot="sparkline-tooltip"
            className={cn(
              "pointer-events-none absolute bottom-full z-1 mb-1 rounded-md bg-foreground px-1.5 py-0.5 text-xs font-medium whitespace-nowrap text-background tabular-nums shadow-sm",
              classNames?.tooltip,
            )}
            style={{ display: "none", left: 0 }}
          />
          <span id={helpId} className={SR_ONLY}>
            {messages.keyboardHelp}
          </span>
          <span role="status" aria-live="polite" className={SR_ONLY}>
            {liveText}
          </span>
        </>
      )}
    </span>
  );
}
