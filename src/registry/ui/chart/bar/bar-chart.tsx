import * as React from "react";
import {
  Bar,
  CartesianGrid,
  LabelList,
  BarChart as RechartsBarChart,
  ReferenceLine,
  XAxis,
  YAxis,
  matchByDataKey,
  type BarShapeProps,
} from "recharts";
import { createValueFormatter, type CategoryLabelMode, type ChartValueFormat } from "@/lib/chart-format";
import { rowTotal, safeShare, toChartNumber, type ChartRow } from "@/lib/chart-data";
import {
  ChartContainer,
  ChartSwatch,
  useChart,
  type ChartAnchor,
  type ChartConfig,
  type ChartContainerProps,
  type ChartOrientation,
  type ChartPoint,
  type ChartRenderSize,
  type ChartTooltipOptions,
} from "@/lib/chart-core";
import {
  CHART_AXIS_LINE,
  ChartBarLabel,
  ChartBarShape,
  ChartDefs,
  ChartKeyboardCursor,
  ChartLegend,
  ChartReferences,
  ChartTooltip,
  chartGridProps,
  stackedValueAt,
  useCategoryAxisProps,
  useValueAxisProps,
  type ChartReferenceAreaSpec,
  type ChartReferenceLineSpec,
  type ChartValueLabelPosition,
} from "@/lib/chart-parts";

/**
 * BarChart: columns or horizontal bars over the chart core.
 *
 * - **Layout:** `vertical` (columns, default), `horizontal` (bars; the right choice for long
 *   labels and rankings), or `auto`, which switches to horizontal bars below `horizontalBelow`
 *   px of plot width, so a 12-month column chart becomes readable bars on a phone.
 * - **Stacking:** `none` (single or grouped side by side), `stacked`, or `percent` (100%; the
 *   tooltip shows each share). Only a bar's **outer** end is rounded (`--chart-bar-radius`), and
 *   in a stack only the outermost segment of each sign.
 * - **Negatives** draw from a zero baseline (always shown); `diverging` colours by sign with the
 *   positive / negative tokens.
 * - **Many categories:** `overflow="scroll"` keeps bars at least `minBandSize` wide and scrolls
 *   the plot sideways (the keyboard brings the active bar into view); or use `layout="auto"`, or
 *   `topN()` from `@/lib/chart-data` to fold the tail into "Other".
 * - **Drill-down:** `onBarClick(point)` runs on click **and** on Enter / Space for the keyboard's
 *   active bar. Render a Back button above the chart for the way out (see the playground).
 */

export type BarChartLayout = ChartOrientation | "auto";
export type BarChartStack = "none" | "stacked" | "percent";

export interface BarChartAxisOptions {
  hide?: boolean;
}

export type BarChartProps = Omit<ChartContainerProps, "children" | "kind" | "orientation" | "legend"> & {
  /** `vertical` = columns (default), `horizontal` = bars, `auto` = bars below `horizontalBelow`. */
  layout?: BarChartLayout;
  /** Plot width (px) below which `layout="auto"` draws horizontal bars. Default 480. */
  horizontalBelow?: number;
  stack?: BarChartStack;
  /** Colour each bar by its sign (positive / negative tokens). Use with one series. */
  diverging?: boolean;
  /** Value labels on the bars. `auto` puts them inside when they fit, outside when there is room. */
  valueLabels?: ChartValueLabelPosition | false;
  /** Fixed bar thickness (px). Default: from the band. */
  barSize?: number;
  /** Largest bar thickness (px). Default 56. */
  maxBarSize?: number;
  /** Gap between bars of one category. Default 4. */
  barGap?: number | string;
  /** Gap between categories. Default "20%". */
  barCategoryGap?: number | string;
  /** `scroll`: columns keep `minBandSize` and the plot scrolls sideways. Default `fit`. */
  overflow?: "fit" | "scroll";
  /** Smallest category band (px) with `overflow="scroll"`. Default 36. */
  minBandSize?: number;
  /** Height per category for horizontal bars when no height is given. Default 36. */
  rowSize?: number;
  referenceLines?: readonly ChartReferenceLineSpec[];
  referenceAreas?: readonly ChartReferenceAreaSpec[];
  /** Row field with a target: a marker across each bar (bullet chart). Kept in the table. */
  targetKey?: string;
  /** Click and keyboard (Enter / Space) handler for a bar: drill-down. */
  onBarClick?: (point: ChartPoint) => void;
  /** Legend: `true`, `false`, or your own node. Default: shown for two or more series. */
  legend?: boolean | React.ReactNode;
  legendValues?: "latest" | "total" | false;
  /** Category axis formatter (ticks only; tooltips and the table use `formatCategory`). */
  formatTick?: (value: unknown) => string;
  categoryLabels?: CategoryLabelMode;
  valueAxis?: BarChartAxisOptions & {
    domain?: [number | string, number | string];
    format?: ChartValueFormat;
  };
  categoryAxis?: BarChartAxisOptions;
  /** Grid lines along the value axis. Default true. */
  grid?: boolean;
  /**
   * How bars are matched when data changes: `index` (default) or `category`, so re-ordered
   * bars travel to their new place (race charts, with `animation="always"`).
   */
  animateBy?: "index" | "category";
  /** Extra props for recharts' BarChart (margins, …). */
  chartProps?: Omit<React.ComponentProps<typeof RechartsBarChart>, "data" | "width" | "height" | "layout" | "children">;
  /** Extra marks drawn inside the chart (Day 18 combo lines, custom annotations). */
  extra?: React.ReactNode;
};

const DEFAULT_HORIZONTAL_BELOW = 480;
const DEFAULT_ROW_SIZE = 36;
const DEFAULT_MIN_BAND = 36;

function finite(value: number | undefined, fallback: number, min = 0) {
  return value !== undefined && Number.isFinite(value) && value >= min ? value : fallback;
}

export function BarChart({
  config,
  data,
  seriesKeys,
  layout = "vertical",
  horizontalBelow,
  stack = "none",
  diverging = false,
  valueLabels = false,
  barSize,
  maxBarSize = 56,
  barGap = 4,
  barCategoryGap = "20%",
  overflow = "fit",
  minBandSize,
  rowSize,
  referenceLines,
  referenceAreas,
  targetKey,
  onBarClick,
  onPointClick,
  legend,
  legendValues = false,
  formatTick,
  categoryLabels = "auto",
  valueAxis,
  categoryAxis,
  grid = true,
  animateBy = "index",
  chartProps,
  extra,
  height,
  aspectRatio,
  tooltip,
  ...props
}: BarChartProps) {
  const keys = React.useMemo(() => seriesKeys ?? Object.keys(config), [seriesKeys, config]);
  const barKeys = React.useMemo(() => keys.filter((k) => k !== targetKey), [keys, targetKey]);
  // A target paints with the reference token (it is a marker, not a series colour).
  const resolvedConfig = React.useMemo<ChartConfig>(() => {
    if (!targetKey || !config[targetKey]) return config;
    return { ...config, [targetKey]: { color: "chart-reference", ...config[targetKey] } };
  }, [config, targetKey]);

  const below = finite(horizontalBelow, DEFAULT_HORIZONTAL_BELOW);
  const orientation = React.useCallback(
    (width: number): ChartOrientation =>
      layout === "auto" ? (width > 0 && width < below ? "horizontal" : "vertical") : layout,
    [layout, below],
  );
  const perRow = finite(rowSize, DEFAULT_ROW_SIZE, 8);
  const rowCount = data?.length ?? 0;
  // Horizontal bars grow with the category count unless a size was given.
  const resolvedHeight =
    height ??
    (aspectRatio
      ? undefined
      : (width: number) => (orientation(width) === "horizontal" && rowCount > 0 ? rowCount * perRow + 40 : undefined));

  const tooltipOptions: ChartTooltipOptions | false =
    tooltip === false
      ? false
      : {
          showPercent: stack === "percent",
          showTotal: stack === "stacked" && barKeys.length > 1,
          ...tooltip,
        };

  const legendNode =
    legend === false
      ? null
      : legend === true || legend === undefined
        ? legend === true || barKeys.length > 1 || targetKey
          ? <BarLegend keys={barKeys} targetKey={targetKey} values={legendValues} />
          : null
        : legend;

  const handleClick = onBarClick ?? onPointClick;

  return (
    <ChartContainer
      {...props}
      config={resolvedConfig}
      data={data}
      seriesKeys={keys}
      kind="bar"
      chartType={props.chartType ?? (stack === "percent" ? "100% stacked bar chart" : stack === "stacked" ? "Stacked bar chart" : undefined)}
      orientation={orientation}
      height={resolvedHeight}
      aspectRatio={aspectRatio}
      tooltip={tooltipOptions}
      legend={legendNode}
      onPointClick={handleClick}
    >
      {(size) => (
        <BarPlot
          size={size}
          barKeys={barKeys}
          stack={stack}
          diverging={diverging}
          valueLabels={valueLabels}
          barSize={barSize}
          maxBarSize={maxBarSize}
          barGap={barGap}
          barCategoryGap={barCategoryGap}
          overflow={overflow}
          minBandSize={finite(minBandSize, DEFAULT_MIN_BAND, 8)}
          referenceLines={referenceLines}
          referenceAreas={referenceAreas}
          targetKey={targetKey}
          onBarClick={handleClick}
          formatTick={formatTick}
          categoryLabels={categoryLabels}
          valueAxis={valueAxis}
          categoryAxis={categoryAxis}
          grid={grid}
          animateBy={animateBy}
          chartProps={chartProps}
          tooltip={tooltipOptions}
          extra={extra}
        />
      )}
    </ChartContainer>
  );
}

/** The legend plus a static key for the target marker. */
function BarLegend({ keys, targetKey, values }: { keys: readonly string[]; targetKey?: string; values: "latest" | "total" | false }) {
  const chart = useChart();
  const target = targetKey ? chart.getSeries(targetKey) : undefined;
  return (
    <div data-slot="bar-chart-legend" className="flex min-w-0 flex-wrap items-center justify-center gap-x-2 gap-y-1">
      {keys.length > 1 && <ChartLegend keys={keys} values={values} />}
      {keys.length === 1 && !target && <ChartLegend keys={keys} values={values} interactive={false} />}
      {target && (
        <>
          {keys.length === 1 && <ChartLegend keys={keys} values={values} interactive={false} />}
          <span data-slot="bar-chart-target-key" className="inline-flex min-h-8 items-center gap-1.5 px-2 text-xs text-foreground">
            <ChartSwatch series={{ ...target, color: "var(--chart-reference)" }} kind="line" />
            {target.label}
          </span>
        </>
      )}
    </div>
  );
}

type BarPlotProps = Required<
  Pick<
    BarChartProps,
    | "stack"
    | "diverging"
    | "valueLabels"
    | "maxBarSize"
    | "barGap"
    | "barCategoryGap"
    | "overflow"
    | "categoryLabels"
    | "grid"
    | "animateBy"
  >
> &
  Pick<
    BarChartProps,
    "barSize" | "referenceLines" | "referenceAreas" | "targetKey" | "formatTick" | "valueAxis" | "categoryAxis" | "chartProps" | "extra"
  > & {
    size: ChartRenderSize;
    barKeys: readonly string[];
    minBandSize: number;
    onBarClick?: (point: ChartPoint) => void;
    tooltip: ChartTooltipOptions | false;
  };

// Module-level so the axis domain keeps its identity between renders (see useValueAxisProps).
const PERCENT_DOMAIN: [number, number] = [0, 1];

function BarPlot({
  size,
  barKeys,
  stack,
  diverging,
  valueLabels,
  barSize,
  maxBarSize,
  barGap,
  barCategoryGap,
  overflow,
  minBandSize,
  referenceLines,
  referenceAreas,
  targetKey,
  onBarClick,
  formatTick,
  categoryLabels,
  valueAxis,
  categoryAxis,
  grid,
  animateBy,
  chartProps,
  tooltip,
  extra,
}: BarPlotProps) {
  const chart = useChart();
  const vertical = chart.orientation === "vertical";
  const rechartsLayout = vertical ? "horizontal" : "vertical";
  const stacked = stack !== "none";
  const scrollerRef = React.useRef<HTMLDivElement>(null);

  // Columns that can't keep `minBandSize` in the available width scroll sideways instead.
  const needed = vertical && overflow === "scroll" ? chart.rows.length * minBandSize + 64 : 0;
  const width = Math.max(size.width, needed);
  const scrolls = width > size.width + 1;

  const percentFormat = React.useMemo(
    () => createValueFormatter({ style: "percent", maximumFractionDigits: 0 }, chart.locale),
    [chart.locale],
  );
  const valueFormat = valueAxis?.format ? createValueFormatter(valueAxis.format, chart.locale) : undefined;

  const categoryProps = useCategoryAxisProps({
    axis: vertical ? "x" : "y",
    format: formatTick,
    labelMode: categoryLabels,
    lengthPx: vertical ? width - 64 : size.height - 32,
  });
  const valueProps = useValueAxisProps({
    axis: vertical ? "y" : "x",
    lengthPx: vertical ? size.height - 40 : size.width - 120,
    format: stack === "percent" ? percentFormat : valueFormat,
    domain: stack === "percent" ? PERCENT_DOMAIN : valueAxis?.domain,
    reversed: vertical ? undefined : chart.mirrored,
  });

  const visibleKeys = barKeys.filter((k) => !chart.getSeries(k)?.hidden);
  // In a stack only the outermost non-zero segment of each sign gets the rounded end.
  const roundedFor = (key: string) => (index: number, value: number) => {
    if (!stacked) return true;
    const row = chart.rows[index];
    if (!row) return true;
    const positive = value >= 0;
    let outer: string | null = null;
    for (const k of visibleKeys) {
      const v = toChartNumber(row[k]);
      if (v !== null && v !== 0 && v >= 0 === positive) outer = k;
    }
    return outer === key;
  };

  const click = onBarClick
    ? (index: number, seriesKey: string) => {
        const row = chart.rows[index];
        if (!row) return;
        chart.setActive({ index, seriesKey });
        onBarClick({
          index,
          category: chart.formatCategory(index),
          categoryValue: row[chart.categoryKey],
          seriesKey,
          value: toChartNumber(row[seriesKey]),
          row,
        });
      }
    : undefined;

  const shareFormat = (key: string) => (value: number, index: number) => {
    const row = chart.rows[index];
    return row ? percentFormat(safeShare(value, rowTotal(row, visibleKeys))) : chart.getSeries(key)?.format(value) ?? "";
  };

  // Scrolling plots: bring the keyboard's bar into view and place the tooltip in the viewport.
  const transformAnchor = React.useCallback(
    (anchor: ChartAnchor): ChartAnchor => {
      const el = scrollerRef.current;
      if (!el || el.scrollWidth <= el.clientWidth) return anchor;
      const rtl = getComputedStyle(el).direction === "rtl";
      const max = el.scrollWidth - el.clientWidth;
      // Logical offset of the visible window from the content's left edge (RTL scrollLeft ≤ 0).
      let offset = rtl ? max + el.scrollLeft : el.scrollLeft;
      const pad = Math.min(48, el.clientWidth / 4);
      if (anchor.x < offset + pad) offset = Math.max(0, anchor.x - pad);
      else if (anchor.x > offset + el.clientWidth - pad) offset = Math.min(max, anchor.x - el.clientWidth + pad);
      el.scrollLeft = rtl ? offset - max : offset;
      return { x: anchor.x - offset, y: anchor.y };
    },
    [],
  );

  const plot = (
    <RechartsBarChart
      width={width}
      height={size.height}
      data={chart.rows}
      layout={rechartsLayout}
      stackOffset={stack === "percent" ? "expand" : stacked ? "sign" : "none"}
      barGap={barGap}
      barCategoryGap={barCategoryGap}
      accessibilityLayer={false}
      margin={{ top: 12, right: 12, bottom: 4, left: 4 }}
      {...chartProps}
    >
      <ChartDefs />
      {grid && <CartesianGrid {...chartGridProps({ horizontal: vertical, vertical: !vertical })} />}
      {vertical ? (
        <>
          <XAxis {...categoryProps} hide={categoryAxis?.hide} />
          <YAxis {...valueProps} hide={valueAxis?.hide} />
        </>
      ) : (
        <>
          <XAxis {...valueProps} hide={valueAxis?.hide} />
          <YAxis {...categoryProps} hide={categoryAxis?.hide} />
        </>
      )}
      <ChartReferences lines={referenceLines} areas={referenceAreas} />
      {/* The zero baseline: always drawn, so negative bars read against it. */}
      <ReferenceLine
        {...(vertical ? { y: 0 } : { x: 0 })}
        stroke={CHART_AXIS_LINE.stroke}
        strokeWidth={1}
        ifOverflow="hidden"
      />
      <ChartTooltip cursor="band" {...(tooltip === false ? {} : tooltip)} tooltipProps={tooltip === false ? { active: false } : undefined} />
      <ChartKeyboardCursor
        variant="band"
        transformAnchor={scrolls ? transformAnchor : undefined}
        valueAt={stacked ? stackedValueAt(visibleKeys, { percent: stack === "percent" }) : undefined}
      />
      {barKeys.map((key) => {
        const series = chart.getSeries(key);
        if (!series) return null;
        const rounded = roundedFor(key);
        return (
          <Bar
            key={key}
            dataKey={key}
            name={series.label}
            hide={series.hidden}
            stackId={stacked ? "stack" : undefined}
            fill={series.color}
            barSize={barSize}
            maxBarSize={maxBarSize}
            isAnimationActive={chart.animation.isAnimationActive}
            animationDuration={chart.animation.animationDuration}
            animationEasing={chart.animation.animationEasing}
            animationMatchBy={animateBy === "category" ? matchByDataKey(chart.categoryKey) : undefined}
            shape={(shape: BarShapeProps) => (
              <ChartBarShape
                x={shape.x}
                y={shape.y}
                width={shape.width}
                height={shape.height}
                index={shape.originalDataIndex}
                payload={shape.payload}
                seriesKey={key}
                layout={rechartsLayout}
                rounded={rounded}
                diverging={diverging}
                targetKey={targetKey}
                reversed={!vertical && chart.mirrored}
                onBarClick={click}
              />
            )}
          >
            {valueLabels && !series.hidden && (
              <LabelList
                dataKey={key}
                content={
                  <ChartBarLabel
                    seriesKey={key}
                    layout={rechartsLayout}
                    placement={stacked ? "inside" : valueLabels}
                    format={stack === "percent" ? shareFormat(key) : undefined}
                    reversed={!vertical && chart.mirrored}
                  />
                }
              />
            )}
          </Bar>
        );
      })}
      {extra}
    </RechartsBarChart>
  );

  if (!scrolls) return plot;
  return (
    <div ref={scrollerRef} tabIndex={-1} data-slot="bar-chart-scroller" className="h-full w-full overflow-x-auto overflow-y-hidden overscroll-x-contain">
      {plot}
    </div>
  );
}

export type { ChartConfig, ChartPoint, ChartRow };
