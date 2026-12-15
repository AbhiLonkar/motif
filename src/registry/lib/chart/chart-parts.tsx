import * as React from "react";
import {
  ReferenceArea,
  ReferenceLine,
  Tooltip,
  useActiveTooltipLabel,
  usePlotArea,
  useXAxisScale,
  useYAxisScale,
  type TooltipContentProps,
  type TooltipProps,
} from "recharts";
import { cn } from "@/lib/utils";
import { dataAttr, type SlotClassNames } from "@/lib/compose";
import {
  createTimeAxis,
  estimateTextWidth,
  normalizeTime,
  planCategoryLabels,
  tickCountForSize,
  truncateLabel,
  type CategoryLabelMode,
} from "@/lib/chart-format";
import { downsampleRows, rowTotal, toChartNumber, type ChartRow } from "@/lib/chart-data";
import {
  ChartPatternDef,
  ChartSwatch,
  ChartTooltipPanel,
  markerPath,
  useChart,
  type ChartAnchor,
  type ChartMarkerShape,
  type ChartSeries,
  type ChartTooltipOptions,
} from "@/lib/chart-core";

/**
 * Recharts adapters for the chart core: the pieces every Cartesian chart (bar, line, area, and
 * Day 18's scatter / combo) renders inside its recharts chart, all themed with tokens and wired
 * to the container's context (hidden series, highlight, keyboard point, animation, RTL).
 *
 * `recharts` is imported here and in chart families only, never by non-chart components.
 */

/* -------------------------------------------------------------------------------------------------
 * Tooltip
 * -----------------------------------------------------------------------------------------------*/

export type ChartTooltipContentProps = ChartTooltipOptions & {
  active?: boolean;
  payload?: TooltipContentProps["payload"];
  label?: unknown;
};

/**
 * Recharts tooltip content rendering the shared `ChartTooltipPanel`, so the pointer tooltip and
 * the keyboard tooltip look and read the same.
 */
export function ChartTooltipContent({ active, payload, ...options }: ChartTooltipContentProps) {
  const chart = useChart();
  if (!active || !payload || payload.length === 0) return null;
  const row = (payload[0] as { payload?: unknown }).payload as ChartRow | undefined;
  if (!row) return null;
  const index = chart.rows.indexOf(row);
  if (index === -1) return null;
  // Only a plain string key names a series (split forecast lines use accessor functions).
  const dataKey = payload.length === 1 ? payload[0]?.dataKey : undefined;
  const activeKey = typeof dataKey === "string" && chart.getSeries(dataKey) ? dataKey : null;
  return <ChartTooltipPanel {...options} index={index} row={row} activeKey={activeKey} />;
}

export type ChartTooltipProps = ChartTooltipOptions & {
  /** Cursor drawn under the pointer: a band (bars) or a line (lines / areas). */
  cursor?: "band" | "line" | false;
  /** Anything else for recharts' Tooltip. */
  tooltipProps?: Omit<TooltipProps, "content" | "cursor">;
};

/**
 * The pointer / touch tooltip: themed, never animated under reduced motion, never captures the
 * pointer (`pointer-events: none`), kept inside the chart (recharts flips it near edges) and
 * hidden while the keyboard drives its own tooltip or after a tap outside.
 */
export function ChartTooltip({ cursor = "band", tooltipProps, ...options }: ChartTooltipProps) {
  const chart = useChart();
  const cursorStyle =
    cursor === false
      ? false
      : cursor === "line"
        ? { stroke: "var(--chart-axis)", strokeWidth: 1, strokeDasharray: "4 4" }
        : { fill: "var(--color-foreground)", fillOpacity: 0.05 };
  return (
    <Tooltip
      active={chart.tooltipActive}
      cursor={cursorStyle}
      isAnimationActive={!chart.reducedMotion}
      animationDuration={150}
      allowEscapeViewBox={{ x: false, y: false }}
      wrapperStyle={{ pointerEvents: "none", outline: "none", zIndex: 1 }}
      {...tooltipProps}
      content={(props: TooltipContentProps) => (
        <ChartTooltipContent {...options} active={props.active} payload={props.payload} label={props.label} />
      )}
    />
  );
}

/* -------------------------------------------------------------------------------------------------
 * Legend
 * -----------------------------------------------------------------------------------------------*/

export type ChartLegendSlot = "item" | "swatch" | "label" | "value";

export type ChartLegendProps = Omit<React.ComponentProps<"div">, "children"> & {
  /** Toggle series by clicking (default true). Off: a static key. */
  interactive?: boolean;
  /** Show each series' latest value or total next to its name. */
  values?: "latest" | "total" | false;
  /** Restrict / order the items (default: every series). */
  keys?: readonly string[];
  classNames?: SlotClassNames<ChartLegendSlot>;
};

/**
 * The legend, outside the chart's application element so its buttons are ordinary Tab stops.
 *
 * Each item is a `<button aria-pressed>` (pressed = shown). Hover or focus highlights its series
 * and dims the others; the last visible series can't be hidden (announced, `aria-disabled`).
 * Wraps on narrow screens. Hidden state is the container's (`hiddenSeries`, controllable).
 */
export function ChartLegend({ interactive = true, values = false, keys, className, classNames, ...props }: ChartLegendProps) {
  const chart = useChart();
  const list = keys ? keys.map((k) => chart.getSeries(k)).filter((s): s is ChartSeries => !!s) : chart.series;
  const visibleCount = chart.visibleSeries.length;

  const valueOf = (series: ChartSeries) => {
    if (!values) return null;
    if (values === "total") {
      const total = chart.rows.reduce((sum, row) => sum + (toChartNumber(row[series.key]) ?? 0), 0);
      return series.format(total);
    }
    for (let i = chart.rows.length - 1; i >= 0; i--) {
      const v = toChartNumber(chart.rows[i]?.[series.key]);
      if (v !== null) return series.format(v);
    }
    return null;
  };

  return (
    <div
      role="group"
      aria-label={chart.messages.legend}
      data-slot="chart-legend"
      className={cn("flex min-w-0 flex-wrap items-center justify-center gap-x-1 gap-y-1 text-xs sm:flex-wrap", className)}
      {...props}
    >
      {list.map((series) => {
        const value = valueOf(series);
        const isLast = !series.hidden && visibleCount <= 1;
        const content = (
          <>
            <ChartSwatch series={series} kind={chart.kind} className={cn(series.hidden && "opacity-40", classNames?.swatch)} />
            {series.icon && <series.icon className="size-3.5 text-muted-foreground" />}
            <span data-slot="chart-legend-label" className={cn("truncate", series.hidden ? "text-muted-foreground line-through" : "text-foreground", classNames?.label)}>
              {series.label}
            </span>
            {value !== null && (
              <span data-slot="chart-legend-value" className={cn("font-mono text-muted-foreground tabular-nums", classNames?.value)}>
                {value}
              </span>
            )}
          </>
        );
        const itemClass = cn(
          "inline-flex min-h-8 max-w-full items-center gap-1.5 rounded-md px-2 py-1",
          classNames?.item,
        );
        if (!interactive) {
          return (
            <span key={series.key} data-slot="chart-legend-item" className={itemClass}>
              {content}
            </span>
          );
        }
        return (
          <button
            key={series.key}
            type="button"
            data-slot="chart-legend-item"
            data-hidden={dataAttr(series.hidden)}
            aria-pressed={!series.hidden}
            aria-disabled={isLast || undefined}
            onClick={() => chart.toggleSeries(series.key)}
            onPointerEnter={() => !series.hidden && chart.setHighlighted(series.key)}
            onPointerLeave={() => chart.setHighlighted(null)}
            onFocus={() => !series.hidden && chart.setHighlighted(series.key)}
            onBlur={() => chart.setHighlighted(null)}
            className={cn(
              itemClass,
              "transition-colors duration-motion-fast ease-motion-out hover:bg-accent",
              "focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background focus-visible:outline-none",
              "aria-disabled:cursor-not-allowed",
            )}
          >
            {content}
          </button>
        );
      })}
    </div>
  );
}

/* -------------------------------------------------------------------------------------------------
 * Emphasis
 * -----------------------------------------------------------------------------------------------*/

/** Opacity for a mark: dimmed when another series is highlighted or another category active. */
export function useMarkEmphasis() {
  const chart = useChart();
  const pointerLabel = useActiveTooltipLabel();
  const keyboardIndex = chart.active?.index ?? null;
  return React.useCallback(
    (seriesKey: string, index?: number, row?: ChartRow) => {
      if (chart.highlighted && chart.highlighted !== seriesKey) return 0.3;
      if (index === undefined) return 1;
      if (keyboardIndex !== null) return keyboardIndex === index ? 1 : 0.45;
      if (pointerLabel !== undefined && pointerLabel !== null && row) {
        return String(row[chart.categoryKey]) === String(pointerLabel) ? 1 : 0.45;
      }
      return 1;
    },
    [chart.highlighted, chart.categoryKey, keyboardIndex, pointerLabel],
  );
}

/* -------------------------------------------------------------------------------------------------
 * Keyboard cursor (bridge between the container's keyboard layer and recharts' scales)
 * -----------------------------------------------------------------------------------------------*/

/**
 * Draws the keyboard-active category (a band, or a line plus the active marker) and tells the
 * container where to put the keyboard tooltip. Render it inside every Cartesian chart.
 */
/**
 * `transformAnchor` maps the anchor from SVG coordinates to the plot box: a chart that scrolls
 * its SVG horizontally uses it to bring the active band into view and subtract the scroll offset.
 */
export function ChartKeyboardCursor({
  variant = "band",
  yAxisId,
  transformAnchor,
  valueAt,
}: {
  variant?: "band" | "line";
  yAxisId?: string | number;
  transformAnchor?: (anchor: ChartAnchor) => ChartAnchor;
  /** Where the active value is drawn, when that isn't the raw value (stacks: the running total). */
  valueAt?: (row: ChartRow, seriesKey: string) => number | null;
}) {
  const chart = useChart();
  const xScale = useXAxisScale();
  const yScale = useYAxisScale(yAxisId);
  const plot = usePlotArea();
  const active = chart.active;
  const row = active ? chart.rows[active.index] : undefined;
  const vertical = chart.orientation === "vertical";
  const categoryScale = vertical ? xScale : yScale;
  const valueScale = vertical ? yScale : xScale;
  const category = row?.[chart.categoryKey];
  const mid = row && categoryScale ? categoryScale(category, { position: "middle" }) : undefined;
  const start = row && categoryScale ? categoryScale(category, { position: "start" }) : undefined;
  const end = row && categoryScale ? categoryScale(category, { position: "end" }) : undefined;
  const raw = row && active ? (valueAt ? valueAt(row, active.seriesKey) : toChartNumber(row[active.seriesKey])) : null;
  const valuePos = raw !== null && valueScale ? valueScale(raw) : undefined;
  const series = active ? chart.getSeries(active.seriesKey) : undefined;

  const ax = mid === undefined || !plot ? undefined : vertical ? mid : (valuePos ?? plot.x + plot.width / 2);
  const ay = mid === undefined || !plot ? undefined : vertical ? (valuePos ?? plot.y + plot.height / 3) : mid;
  const setAnchor = chart.setAnchor;
  React.useLayoutEffect(() => {
    if (ax === undefined || ay === undefined) setAnchor(null);
    else setAnchor(transformAnchor ? transformAnchor({ x: ax, y: ay }) : { x: ax, y: ay });
  }, [ax, ay, setAnchor, transformAnchor]);

  if (!plot || mid === undefined) return null;
  const band = start !== undefined && end !== undefined ? Math.abs(end - start) : 0;
  return (
    <g data-slot="chart-keyboard-cursor" pointerEvents="none">
      {variant === "band" && band > 1 ? (
        vertical ? (
          <rect x={Math.min(start ?? mid, end ?? mid)} y={plot.y} width={band} height={plot.height} fill="var(--color-foreground)" fillOpacity={0.07} />
        ) : (
          <rect x={plot.x} y={Math.min(start ?? mid, end ?? mid)} width={plot.width} height={band} fill="var(--color-foreground)" fillOpacity={0.07} />
        )
      ) : vertical ? (
        <line x1={mid} x2={mid} y1={plot.y} y2={plot.y + plot.height} stroke="var(--color-foreground)" strokeOpacity={0.45} strokeWidth={1} strokeDasharray="4 4" />
      ) : (
        <line x1={plot.x} x2={plot.x + plot.width} y1={mid} y2={mid} stroke="var(--color-foreground)" strokeOpacity={0.45} strokeWidth={1} strokeDasharray="4 4" />
      )}
      {variant === "line" && series && valuePos !== undefined && (
        <path
          d={markerPath(series.shape, vertical ? mid : valuePos, vertical ? valuePos : mid, 5.5)}
          fill={series.color}
          stroke="var(--color-background)"
          strokeWidth={2}
        />
      )}
    </g>
  );
}

/* -------------------------------------------------------------------------------------------------
 * Defs: patterns and gradients
 * -----------------------------------------------------------------------------------------------*/

/**
 * `<defs>` with one fill pattern per patterned series and (with `gradients`) one vertical
 * gradient per series for area fills: `url(#…)` via `chart.patternId(key)` / `gradientId(key)`.
 */
export function ChartDefs({ gradients = false, gradientOpacity = [0.45, 0.04] }: { gradients?: boolean; gradientOpacity?: [number, number] }) {
  const chart = useChart();
  return (
    <defs>
      {chart.series.map((s) => (
        <React.Fragment key={s.key}>
          <ChartPatternDef id={chart.patternId(s.key)} pattern={s.pattern} color={s.color} />
          {gradients && (
            <linearGradient id={chart.gradientId(s.key)} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={s.color} stopOpacity={gradientOpacity[0]} />
              <stop offset="100%" stopColor={s.color} stopOpacity={gradientOpacity[1]} />
            </linearGradient>
          )}
        </React.Fragment>
      ))}
    </defs>
  );
}

/** The paint for a series' fill: its pattern when it has one, else its colour. */
export function seriesFill(chart: { patternId: (key: string) => string }, series: Pick<ChartSeries, "key" | "pattern" | "color">) {
  return series.pattern === "solid" ? series.color : `url(#${chart.patternId(series.key)})`;
}

/* -------------------------------------------------------------------------------------------------
 * Bars
 * -----------------------------------------------------------------------------------------------*/

export interface ChartBarShapeProps {
  /* Injected by recharts. */
  x?: number;
  y?: number;
  width?: number;
  height?: number;
  index?: number;
  payload?: unknown;
  /* Ours. */
  seriesKey: string;
  /** Recharts layout: `horizontal` = columns (default), `vertical` = horizontal bars. */
  layout?: "horizontal" | "vertical";
  /** Round this bar's outer end (false for inner stack segments). Default true. */
  rounded?: boolean | ((index: number, value: number) => boolean);
  /** Colour by sign (positive / negative tokens) instead of the series colour. */
  diverging?: boolean;
  /** Row field with a target value: draws a bullet-chart marker across the bar. */
  targetKey?: string;
  /** Value-axis id (for target markers with several axes). */
  axisId?: string | number;
  /** Mirrored value axis (horizontal bars in RTL). */
  reversed?: boolean;
  onBarClick?: (index: number, seriesKey: string) => void;
}

/**
 * A bar with only its **outer** end rounded (away from the baseline, so stacks and negative
 * bars round the right end), filled with the series colour or pattern, dimmed when another
 * category / series has focus, and an optional target marker.
 *
 * The radius is CSS (`rx: min(var(--chart-bar-radius), …)`), so it follows the `--radius`
 * token and a theme without re-rendering; a square overlay squares the inner end.
 */
export function ChartBarShape({
  x = 0,
  y = 0,
  width = 0,
  height = 0,
  index = -1,
  payload,
  seriesKey,
  layout = "horizontal",
  rounded = true,
  diverging = false,
  targetKey,
  axisId,
  reversed = false,
  onBarClick,
}: ChartBarShapeProps) {
  const chart = useChart();
  const emphasis = useMarkEmphasis();
  const xScale = useXAxisScale(layout === "vertical" ? axisId : undefined);
  const yScale = useYAxisScale(layout === "horizontal" ? axisId : undefined);
  const series = chart.getSeries(seriesKey);
  const row = (payload ?? undefined) as ChartRow | undefined;
  const value = row ? (toChartNumber(row[seriesKey]) ?? 0) : 0;
  if (!series) return null;

  // Normalise negative extents (recharts draws negative bars with a negative height / width).
  let bx = x;
  let by = y;
  let bw = width;
  let bh = height;
  if (bw < 0) {
    bx += bw;
    bw = -bw;
  }
  if (bh < 0) {
    by += bh;
    bh = -bh;
  }
  const fill = diverging ? (value < 0 ? "var(--chart-negative)" : "var(--chart-positive)") : `var(--chart-bar-fill, ${seriesFillFor(chart, series)})`;
  const round = typeof rounded === "function" ? rounded(index, value) : rounded;
  const vertical = layout === "horizontal";
  const thickness = vertical ? bw : bh;
  const length = vertical ? bh : bw;
  const radius = `min(var(--chart-bar-radius), ${Math.max(0, thickness / 2).toFixed(2)}px, ${Math.max(0, length).toFixed(2)}px)`;

  // The inner half is drawn square, covering the rounded corners at the baseline.
  let inner: { x: number; y: number; w: number; h: number } | null = null;
  if (round && length > 0) {
    if (vertical) {
      const outerTop = value >= 0;
      inner = outerTop ? { x: bx, y: by + bh / 2, w: bw, h: bh / 2 } : { x: bx, y: by, w: bw, h: bh / 2 };
    } else {
      const outerEnd = value >= 0 !== reversed;
      inner = outerEnd ? { x: bx, y: by, w: bw / 2, h: bh } : { x: bx + bw / 2, y: by, w: bw / 2, h: bh };
    }
  }

  let target: React.ReactNode = null;
  if (targetKey && row) {
    const t = toChartNumber(row[targetKey]);
    const scale = vertical ? yScale : xScale;
    const pos = t !== null && scale ? scale(t) : undefined;
    if (pos !== undefined) {
      const overhang = Math.max(3, thickness * 0.18);
      target = vertical ? (
        <line x1={bx - overhang} x2={bx + bw + overhang} y1={pos} y2={pos} stroke="var(--chart-reference)" strokeWidth={3} strokeLinecap="round" />
      ) : (
        <line x1={pos} x2={pos} y1={by - overhang} y2={by + bh + overhang} stroke="var(--chart-reference)" strokeWidth={3} strokeLinecap="round" />
      );
    }
  }

  return (
    <g
      data-slot="chart-bar"
      data-series={seriesKey}
      data-index={index}
      opacity={emphasis(seriesKey, index, row)}
      style={{ transition: chart.reducedMotion ? undefined : "opacity var(--motion-duration-fast) var(--motion-ease-out)", cursor: onBarClick ? "pointer" : undefined }}
      onClick={onBarClick ? () => onBarClick(index, seriesKey) : undefined}
    >
      {length > 0 && (
        <>
          <rect x={bx} y={by} width={bw} height={bh} fill={fill} style={round ? { rx: radius, ry: radius } as React.CSSProperties : undefined} />
          {inner && <rect x={inner.x} y={inner.y} width={inner.w} height={inner.h} fill={fill} />}
        </>
      )}
      {target}
    </g>
  );
}

function seriesFillFor(chart: { patternId: (key: string) => string }, series: ChartSeries) {
  return seriesFill(chart, series);
}

export type ChartValueLabelPosition = "auto" | "inside" | "outside";

/**
 * Value label for bars (recharts `LabelList` content). `auto` puts it inside when it fits,
 * outside when there is room, and hides it otherwise; it never overlaps a neighbour. The text
 * uses the foreground colour with a background halo, readable on any fill.
 */
export function ChartBarLabel({
  x = 0,
  y = 0,
  width = 0,
  height = 0,
  value,
  index = -1,
  seriesKey,
  viewBox,
  layout = "horizontal",
  placement = "auto",
  format,
  reversed = false,
  fontSize = 11,
}: {
  x?: number | string;
  y?: number | string;
  width?: number | string;
  height?: number | string;
  value?: unknown;
  index?: number;
  seriesKey: string;
  /** The bar's rectangle, as recharts' LabelList passes it (wins over x / y / width / height). */
  viewBox?: unknown;
  layout?: "horizontal" | "vertical";
  /** Named `placement` because recharts merges its own `position` into a LabelList element. */
  placement?: ChartValueLabelPosition;
  /** Label text (default: the series' formatter). Gets the row index too (shares in a 100% stack). */
  format?: (value: number, index: number) => string;
  reversed?: boolean;
  fontSize?: number;
}) {
  const chart = useChart();
  const series = chart.getSeries(seriesKey);
  const n = toChartNumber(Array.isArray(value) ? value[1] : value);
  if (n === null || !series || series.hidden) return null;
  const text = format ? format(n, index) : series.format(n);
  const box = isRect(viewBox) ? viewBox : { x: Number(x), y: Number(y), width: Number(width), height: Number(height) };
  let bx = box.x;
  let by = box.y;
  let bw = box.width;
  let bh = box.height;
  if (![bx, by, bw, bh].every(Number.isFinite)) return null;
  if (bw < 0) {
    bx += bw;
    bw = -bw;
  }
  if (bh < 0) {
    by += bh;
    bh = -bh;
  }
  const textW = estimateTextWidth(text, fontSize) + 8;
  const textH = fontSize + 4;
  const vertical = layout === "horizontal";
  const plotW = chart.size.width;
  const length = vertical ? bh : bw;
  const thickness = vertical ? bw : bh;
  const fitsInside = vertical ? textH <= length && textW - 8 <= thickness : textW <= length && textH <= thickness + 2;
  const positive = n >= 0;
  let mode: "inside" | "outside" | null = placement === "inside" ? (fitsInside ? "inside" : null) : placement === "outside" ? "outside" : fitsInside ? "inside" : "outside";
  if (mode === "outside") {
    // Outside needs room beyond the bar's end, inside the plot, and the bar must be thick enough.
    const room = vertical ? (positive ? by : chart.size.height - (by + bh)) : positive !== reversed ? plotW - (bx + bw) : bx;
    if (room < (vertical ? textH : textW) || (vertical && textW - 8 > thickness + 12)) mode = fitsInside ? "inside" : null;
  }
  if (!mode) return null;

  let tx: number;
  let ty: number;
  let anchor: "start" | "middle" | "end" = "middle";
  if (vertical) {
    tx = bx + bw / 2;
    const top = positive ? by : by + bh;
    ty = mode === "inside" ? (positive ? top + textH / 2 + 2 : top - textH / 2 - 2) : positive ? top - textH / 2 - 2 : top + textH / 2 + 2;
  } else {
    ty = by + bh / 2;
    const atEnd = positive !== reversed;
    const edge = atEnd ? bx + bw : bx;
    if (mode === "inside") {
      tx = atEnd ? edge - 6 : edge + 6;
      anchor = atEnd ? "end" : "start";
    } else {
      tx = atEnd ? edge + 6 : edge - 6;
      anchor = atEnd ? "start" : "end";
    }
  }
  return (
    <text
      data-slot="chart-value-label"
      data-index={index}
      x={tx}
      y={ty}
      textAnchor={anchor}
      dominantBaseline="central"
      fontSize={fontSize}
      fill="var(--color-foreground)"
      stroke="var(--color-background)"
      strokeWidth={3}
      strokeLinejoin="round"
      paintOrder="stroke"
      className="pointer-events-none tabular-nums"
    >
      {text}
    </text>
  );
}

function isRect(value: unknown): value is { x: number; y: number; width: number; height: number } {
  if (!value || typeof value !== "object") return false;
  const v = value as Record<string, unknown>;
  return typeof v.x === "number" && typeof v.y === "number" && typeof v.width === "number" && typeof v.height === "number";
}

/* -------------------------------------------------------------------------------------------------
 * Line markers
 * -----------------------------------------------------------------------------------------------*/

/**
 * A line marker in the series' shape (recharts `dot` / `activeDot` element). Distinct shapes per
 * series are the non-colour cue for lines.
 */
export function ChartDot({
  cx,
  cy,
  index,
  payload,
  seriesKey,
  shape,
  size = 3.5,
  active = false,
}: {
  cx?: number;
  cy?: number;
  index?: number;
  payload?: unknown;
  seriesKey: string;
  shape?: ChartMarkerShape;
  size?: number;
  active?: boolean;
}) {
  const chart = useChart();
  const emphasis = useMarkEmphasis();
  const series = chart.getSeries(seriesKey);
  if (cx === undefined || cy === undefined || !Number.isFinite(cx) || !Number.isFinite(cy) || !series) return null;
  const row = payload as ChartRow | undefined;
  if (row && toChartNumber(row[seriesKey]) === null) return null;
  return (
    <path
      data-slot="chart-dot"
      data-index={index}
      d={markerPath(shape ?? series.shape, cx, cy, active ? size + 1.5 : size)}
      fill={series.color}
      stroke="var(--color-background)"
      strokeWidth={active ? 2 : 1.5}
      opacity={active ? 1 : emphasis(seriesKey)}
    />
  );
}

/* -------------------------------------------------------------------------------------------------
 * Axes
 * -----------------------------------------------------------------------------------------------*/

export const CHART_TICK_STYLE = { fill: "var(--color-muted-foreground)", fontSize: 12 } as const;
export const CHART_AXIS_LINE = { stroke: "var(--chart-axis)" } as const;

/** Grid props: recessive horizontal hairlines from the grid token. */
export function chartGridProps({ horizontal = true, vertical = false }: { horizontal?: boolean; vertical?: boolean } = {}) {
  return { stroke: "var(--chart-grid)", strokeDasharray: "0", horizontal, vertical };
}

/**
 * A category tick: truncated to fit its band with the full text in an SVG `<title>` (hover),
 * or angled. Long labels never overlap: `planCategoryLabels` also yields an `interval`.
 */
export function ChartCategoryTick({
  x = 0,
  y = 0,
  payload,
  maxWidth = 80,
  angled = false,
  axis = "x",
  textAnchor,
  fontSize = 12,
  index = 0,
  tickFormatter,
}: {
  x?: number | string;
  y?: number | string;
  payload?: { value?: unknown };
  maxWidth?: number;
  angled?: boolean;
  axis?: "x" | "y";
  textAnchor?: string;
  fontSize?: number;
  index?: number;
  /** Passed by recharts: the axis' own formatter. */
  tickFormatter?: (value: unknown, index: number) => string;
}) {
  const full = tickFormatter ? tickFormatter(payload?.value, index) : String(payload?.value ?? "");
  const text = truncateLabel(full, maxWidth, fontSize);
  const px = Number(x);
  const py = Number(y);
  if (axis === "y") {
    return (
      <text x={px} y={py} dy="0.35em" textAnchor={textAnchor ?? "end"} fontSize={fontSize} fill={CHART_TICK_STYLE.fill}>
        {text !== full && <title>{full}</title>}
        {text}
      </text>
    );
  }
  return (
    <g transform={`translate(${px},${py})`}>
      <text
        dy={angled ? "0.35em" : "0.9em"}
        textAnchor={angled ? "end" : "middle"}
        transform={angled ? "rotate(-35)" : undefined}
        fontSize={fontSize}
        fill={CHART_TICK_STYLE.fill}
      >
        {text !== full && <title>{full}</title>}
        {text}
      </text>
    </g>
  );
}

/**
 * Props for a categorical axis (spread onto recharts' XAxis / YAxis). Labels are formatted with
 * `format`, laid out by `planCategoryLabels` from the available band (no overlap: truncated,
 * angled or thinned with `interval`), and the axis mirrors in RTL when `mirrored`.
 */
export function useCategoryAxisProps({
  axis,
  format,
  labelMode = "auto",
  lengthPx,
}: {
  axis: "x" | "y";
  format?: (value: unknown) => string;
  labelMode?: CategoryLabelMode;
  lengthPx: number;
}) {
  const chart = useChart();
  const labels = chart.rows.map((row) => (format ? format(row[chart.categoryKey]) : String(row[chart.categoryKey] ?? "")));
  const band = lengthPx / Math.max(1, chart.rows.length);
  if (axis === "y") {
    const maxWidth = Math.min(160, Math.max(56, chart.size.width * 0.3));
    const tooTight = band < 16;
    return {
      dataKey: chart.categoryKey,
      type: "category" as const,
      width: Math.min(maxWidth, Math.max(...labels.map((l) => Math.min(maxWidth, 12 + truncateWidth(l, maxWidth)))), maxWidth),
      tickLine: false,
      axisLine: false,
      interval: tooTight ? Math.ceil(16 / Math.max(1, band)) - 1 : 0,
      orientation: chart.mirrored ? ("right" as const) : ("left" as const),
      tickFormatter: format,
      tick: <ChartCategoryTick axis="y" maxWidth={maxWidth - 12} textAnchor={chart.mirrored ? "start" : "end"} />,
    };
  }
  const plan = planCategoryLabels(labels, band, { mode: labelMode });
  return {
    dataKey: chart.categoryKey,
    type: "category" as const,
    reversed: chart.mirrored,
    tickLine: false,
    axisLine: CHART_AXIS_LINE,
    interval: plan.interval,
    height: plan.layout === "angled" ? 64 : 28,
    tickFormatter: format,
    tick: <ChartCategoryTick axis="x" maxWidth={plan.maxWidth} angled={plan.layout === "angled"} />,
  };
}

function truncateWidth(label: string, max: number) {
  return Math.min(max, estimateTextWidth(label, 12));
}

/** Props for a numeric value axis: nice compact ticks whose count follows the axis length. */
export function useValueAxisProps({
  axis,
  lengthPx,
  format,
  domain,
  reversed,
}: {
  axis: "x" | "y";
  lengthPx: number;
  format?: (value: number) => string;
  domain?: [number | string | ((v: number) => number), number | string | ((v: number) => number)];
  reversed?: boolean;
}) {
  const chart = useChart();
  const first = chart.visibleSeries[0];
  const tickFormatter = format ?? first?.axisFormat ?? ((v: number) => String(v));
  // The domain must keep its identity between renders: recharts treats a new array as a changed
  // axis and re-measures a `width: "auto"` axis from its default width, which moves the plot,
  // which moves the keyboard anchor, which renders again (an endless loop). Keyed by contents, so
  // an inline `[0, "auto"]` is stable too; pass functions as module-level constants.
  const [lo, hi] = domain ?? [];
  const stableDomain = React.useMemo(
    () => (lo === undefined && hi === undefined ? undefined : ([lo, hi] as NonNullable<typeof domain>)),
    [lo, hi],
  );
  const common = {
    type: "number" as const,
    tickLine: false,
    axisLine: false,
    tick: CHART_TICK_STYLE,
    tickFormatter,
    tickCount: tickCountForSize(lengthPx, axis === "y" ? 40 : 72),
    allowDecimals: true,
    ...(stableDomain ? { domain: stableDomain } : {}),
  };
  if (axis === "y") {
    return { ...common, width: "auto" as const, orientation: chart.mirrored ? ("right" as const) : ("left" as const) };
  }
  return { ...common, reversed: reversed ?? chart.mirrored, height: 28 };
}

/** Label for reference lines / areas: token-coloured text with a halo. */
export function chartReferenceLabel(value: string, position: "insideTopLeft" | "insideTopRight" | "insideBottomRight" | "insideTop" | "right" | "top" = "insideTopRight") {
  return {
    value,
    position,
    fill: "var(--color-foreground)",
    fontSize: 11,
    stroke: "var(--color-background)",
    strokeWidth: 3,
    paintOrder: "stroke",
  };
}

/* -------------------------------------------------------------------------------------------------
 * Reference lines and areas
 * -----------------------------------------------------------------------------------------------*/

export type ChartReferenceTone = "reference" | "positive" | "negative" | "neutral";

export interface ChartReferenceLineSpec {
  /** A value on the value axis (a target, an average), or a category / time on the category axis. */
  value: number | string;
  axis?: "value" | "category";
  label?: string;
  /** Default true for value lines (targets, thresholds), false for category markers. */
  dashed?: boolean;
  tone?: ChartReferenceTone;
  /** Value-axis id when the chart has two. */
  axisId?: string | number;
}

export interface ChartReferenceAreaSpec {
  /** Start; omitted = from the axis' start. */
  from?: number | string;
  /** End; omitted = to the axis' end ("everything above the threshold"). */
  to?: number | string;
  axis?: "value" | "category";
  label?: string;
  tone?: ChartReferenceTone;
  axisId?: string | number;
}

const TONE: Record<ChartReferenceTone, string> = {
  reference: "var(--chart-reference)",
  positive: "var(--chart-positive)",
  negative: "var(--chart-negative)",
  neutral: "var(--chart-neutral)",
};

/**
 * Reference lines (targets, averages, "today") and shaded areas (a goal band, a holiday period),
 * placed on the right axis for the chart's orientation, token-coloured, with haloed labels.
 * Areas are drawn first so lines stay on top.
 */
export function ChartReferences({
  lines = [],
  areas = [],
}: {
  lines?: readonly ChartReferenceLineSpec[];
  areas?: readonly ChartReferenceAreaSpec[];
}) {
  const chart = useChart();
  const vertical = chart.orientation === "vertical";
  // `axisId` names a value axis; category lines always use the one category axis.
  const valueAxisId = (spec: { axis?: "value" | "category"; axisId?: string | number }) =>
    (spec.axis ?? "value") === "value" ? spec.axisId : undefined;
  // Value on y for columns / lines; on x for horizontal bars. Categories the other way round.
  const onY = (axis: "value" | "category" = "value") => (axis === "value") === vertical;
  return (
    <>
      {areas.map((area, i) => {
        const y = onY(area.axis);
        const color = TONE[area.tone ?? "reference"];
        return (
          <ReferenceArea
            key={`area-${i}`}
            {...(y ? { y1: area.from, y2: area.to, yAxisId: valueAxisId(area) } : { x1: area.from, x2: area.to, xAxisId: valueAxisId(area) })}
            fill={color}
            fillOpacity={0.08}
            stroke="none"
            ifOverflow="hidden"
            label={area.label ? chartReferenceLabel(area.label, "insideTopLeft") : undefined}
          />
        );
      })}
      {lines.map((line, i) => {
        const y = onY(line.axis);
        const dashed = line.dashed ?? (line.axis ?? "value") === "value";
        return (
          <ReferenceLine
            key={`line-${i}`}
            {...(y ? { y: line.value, yAxisId: valueAxisId(line) } : { x: line.value, xAxisId: valueAxisId(line) })}
            stroke={TONE[line.tone ?? "reference"]}
            strokeWidth={1.5}
            strokeDasharray={dashed ? "6 4" : undefined}
            ifOverflow="extendDomain"
            label={line.label ? chartReferenceLabel(line.label, y ? (chart.mirrored ? "insideTopLeft" : "insideTopRight") : "insideTop") : undefined}
          />
        );
      })}
    </>
  );
}

/* -------------------------------------------------------------------------------------------------
 * Cartesian rows: time x values, downsampling, a stable index
 * -----------------------------------------------------------------------------------------------*/

/** Numeric x (epoch ms) added to rows of a time axis. */
export const CHART_X_KEY = "__x";
/** Row position added to prepared rows (forecast splits, annotations). */
export const CHART_INDEX_KEY = "__i";

export type ChartXType = "category" | "time" | "auto";

export interface PreparedCartesianRows {
  rows: ChartRow[];
  /** The key the chart plots on x: `__x` for time axes, else the original category key. */
  categoryKey: string;
  time: boolean;
  /** Full labels for tooltips, the table and announcements (time axes). */
  formatCategory?: (value: unknown) => string;
  /** How many rows came in, and whether LTTB thinned them. */
  sourceCount: number;
  sampled: boolean;
}

/**
 * Prepares rows for a line / area chart:
 * - **time axes** (`xType="time"`, or `auto` when every category value is a date, ISO string,
 *   epoch or ZonedDateTime): each row gets `__x` (epoch ms), rows are sorted, and labels are
 *   formatted at the data's own precision in its zone (plain dates are never shifted);
 * - **downsampling**: above `downsample` rows (default 1,000) the rows are thinned with LTTB per
 *   series (peaks and gaps kept), so 10,000+ points render as fast as 1,000;
 * - every row gets `__i`, its position after preparation.
 */
export function prepareCartesianRows(
  data: readonly ChartRow[] | undefined,
  {
    categoryKey,
    seriesKeys,
    xType = "auto",
    timeZone,
    locale,
    downsample = 1000,
  }: {
    categoryKey: string;
    seriesKeys: readonly string[];
    xType?: ChartXType;
    timeZone?: string;
    locale?: string;
    downsample?: number | false;
  },
): PreparedCartesianRows {
  const source = data ?? [];
  const values = source.map((row) => row[categoryKey]);
  const isTime =
    xType === "time" ||
    (xType === "auto" &&
      values.length > 0 &&
      values.every((v) => typeof v !== "number" && normalizeTime(v, timeZone) !== null));
  let rows: ChartRow[];
  let formatCategory: ((value: unknown) => string) | undefined;
  if (isTime) {
    rows = source
      .map((row) => ({ ...row, [CHART_X_KEY]: normalizeTime(row[categoryKey], timeZone)?.ms ?? null }))
      .filter((row) => typeof row[CHART_X_KEY] === "number");
    if (rows.some((row, i) => i > 0 && (row[CHART_X_KEY] as number) < ((rows[i - 1] as ChartRow)[CHART_X_KEY] as number))) {
      rows.sort((a, b) => (a[CHART_X_KEY] as number) - (b[CHART_X_KEY] as number));
    }
    const axis = createTimeAxis(rows.map((row) => row[categoryKey]), { widthPx: 0, locale, timeZone });
    formatCategory = (value) => (typeof value === "number" ? axis.formatLabel(value) : "");
  } else {
    rows = source.slice();
  }
  const threshold = downsample === false ? Infinity : Number.isFinite(downsample) && downsample > 2 ? downsample : 1000;
  const sampled = rows.length > threshold;
  if (sampled) rows = downsampleRows(rows, { keys: seriesKeys, threshold, xKey: isTime ? CHART_X_KEY : undefined });
  rows = rows.map((row, i) => ({ ...row, [CHART_INDEX_KEY]: i }));
  return { rows, categoryKey: isTime ? CHART_X_KEY : categoryKey, time: isTime, formatCategory, sourceCount: source.length, sampled };
}

/**
 * Props for a time x axis (spread onto recharts' XAxis): numeric scale over `__x`, ticks on real
 * calendar boundaries in the data's zone, at a density that follows `lengthPx`.
 */
export function useTimeAxisProps({ lengthPx, timeZone, minLabelSpacingPx = 80 }: { lengthPx: number; timeZone?: string; minLabelSpacingPx?: number }) {
  const chart = useChart();
  const axis = React.useMemo(
    () =>
      createTimeAxis(
        chart.rows.map((row) => row[CHART_X_KEY]),
        { widthPx: lengthPx, locale: chart.locale, timeZone, minLabelSpacingPx },
      ),
    [chart.rows, lengthPx, chart.locale, timeZone, minLabelSpacingPx],
  );
  return {
    dataKey: CHART_X_KEY,
    type: "number" as const,
    scale: "linear" as const,
    // One point (or one instant) still needs a width: pad half a day either side.
    domain: axis.domain[0] === axis.domain[1] ? ([axis.domain[0] - 43_200_000, axis.domain[1] + 43_200_000] as [number, number]) : axis.domain,
    ticks: axis.ticks,
    tickFormatter: (value: number, index: number) => axis.formatTick(value, index),
    reversed: chart.mirrored,
    tickLine: false,
    axisLine: CHART_AXIS_LINE,
    tick: CHART_TICK_STYLE,
    interval: "preserveStartEnd" as const,
    minTickGap: 8,
    height: 28,
    allowDataOverflow: false,
  };
}

/**
 * The drawn position of a value in a stack: the running total of the visible series up to and
 * including `seriesKey` (as a share of the row total with `percent`). For `valueAt` above.
 */
export function stackedValueAt(keys: readonly string[], { percent = false }: { percent?: boolean } = {}) {
  return (row: ChartRow, seriesKey: string): number | null => {
    if (toChartNumber(row[seriesKey]) === null) return null;
    let sum = 0;
    for (const key of keys) {
      sum += toChartNumber(row[key]) ?? 0;
      if (key === seriesKey) break;
    }
    if (!percent) return sum;
    const total = rowTotal(row, keys);
    return total === 0 ? 0 : sum / total;
  };
}

/** Sum of the visible series in a row (for stacked totals / percent tooltips). */
export function useVisibleTotal() {
  const chart = useChart();
  return (row: ChartRow) => rowTotal(row, chart.visibleSeries.map((s) => s.key));
}
