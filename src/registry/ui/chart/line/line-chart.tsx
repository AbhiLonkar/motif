import * as React from "react";
import {
  Area,
  CartesianGrid,
  ComposedChart,
  Line,
  LineChart as RechartsLineChart,
  XAxis,
  YAxis,
  usePlotArea,
  useYAxisScale,
} from "recharts";
import { useControllableState } from "@/lib/use-controllable-state";
import { useResizeObserver } from "@/lib/use-resize-observer";
import { createValueFormatter, normalizeTime, type CategoryLabelMode, type ChartValueFormat } from "@/lib/chart-format";
import { downsampleRows, toChartNumber, type ChartRow } from "@/lib/chart-data";
import { ChartContainer, useChart, type ChartContainerProps, type ChartRenderSize, type ChartTooltipOptions } from "@/lib/chart-core";
import {
  CHART_INDEX_KEY,
  CHART_TICK_STYLE,
  ChartDefs,
  ChartDot,
  ChartKeyboardCursor,
  ChartLegend,
  ChartReferences,
  ChartTooltip,
  chartGridProps,
  prepareCartesianRows,
  useCategoryAxisProps,
  useTimeAxisProps,
  useValueAxisProps,
  type ChartReferenceAreaSpec,
  type ChartReferenceLineSpec,
  type ChartXType,
} from "@/lib/chart-parts";
import { ChartBrush, type ChartBrushMessages, type ChartBrushRange } from "@/lib/chart-brush";

/**
 * LineChart: trends over an ordered x (categories or time) on the chart core.
 *
 * - **x axis:** categories, or **time** (auto-detected: PlainDate, ISO strings, RFC 9557
 *   ZonedDateTime strings and objects; epoch numbers with `xType="time"`). Time ticks sit on real
 *   calendar boundaries in the data's zone and their density follows the width; plain dates are
 *   never shifted by a zone. A time axis is **not** mirrored in RTL (time runs left to right in
 *   every locale's charts); a category axis is.
 * - **Marks:** `curve` linear / monotone / step, `dots` none / hover / always / auto (always for
 *   ≤ 40 points), one marker **shape** per series and dashes (`config.dash`): identity never rests
 *   on colour.
 * - **Missing values** draw as gaps (default), connected (`nullMode="connect"`) or as zero.
 * - **Comparison** series (`comparisonKeys`: last year, the previous period) are dashed and muted.
 * - **Forecast:** from `forecastFrom` on, lines are dashed; `bands` shade a range (confidence
 *   interval) between two fields.
 * - **Threshold:** a line changes colour above / below a value (gradient stops) and the threshold
 *   is drawn and labelled, so the change never rests on colour.
 * - **Dual axis** (`rightAxisKeys`) is supported but discouraged: two scales invite false
 *   comparisons. Prefer two charts with a shared `syncId`, or index both series to 100.
 * - **10,000+ points** are thinned with LTTB (`downsample`, default 1,000), keeping peaks and gaps.
 * - **Brush** (`brush`): a range slider under the chart (two `role="slider"` handles) selects the
 *   window shown; `range` / `defaultRange` / `onRangeChange`.
 */

export type LineCurve = "linear" | "monotone" | "step";
export type LineDots = "none" | "hover" | "always" | "auto";

export interface LineBand {
  /** Row fields holding the band's lower and upper bounds. */
  lower: string;
  upper: string;
  /** Series whose colour tints the band. Default: the first line. */
  seriesKey?: string;
}

export interface LineThreshold {
  value: number;
  /** Line coloured by the threshold. Default: the first line. */
  seriesKey?: string;
  /** Colour above the threshold. Default the negative token. */
  above?: string;
  /** Colour below. Default the series colour. */
  below?: string;
  /** Label for the threshold line. */
  label?: string;
}

export interface LineAnnotation {
  /** Category or time value (same form as the data's category field). */
  at: unknown;
  label: string;
}

export type LineYDomain = "auto" | "zero" | [number | "auto" | "dataMin" | "dataMax", number | "auto" | "dataMin" | "dataMax"];

export type LineChartProps = Omit<ChartContainerProps, "children" | "kind" | "legend" | "footer"> & {
  xType?: ChartXType;
  /** Zone for instants without one (epoch ms, "…Z") and for time ticks. */
  timeZone?: string;
  curve?: LineCurve;
  dots?: LineDots;
  strokeWidth?: number;
  /** Thin to this many points with LTTB above it (`false`: never). Default 1000. */
  downsample?: number | false;
  comparisonKeys?: readonly string[];
  /** First forecast category / time: from here on lines are dashed. */
  forecastFrom?: unknown;
  bands?: readonly LineBand[];
  threshold?: LineThreshold;
  referenceLines?: readonly ChartReferenceLineSpec[];
  referenceAreas?: readonly ChartReferenceAreaSpec[];
  annotations?: readonly LineAnnotation[];
  yDomain?: LineYDomain;
  /** Series drawn against a second axis on the other side. Use sparingly (see above). */
  rightAxisKeys?: readonly string[];
  /** Charts with the same id share the pointer tooltip and cursor. */
  syncId?: string;
  legend?: boolean | React.ReactNode;
  legendValues?: "latest" | "total" | false;
  grid?: boolean;
  formatTick?: (value: unknown) => string;
  categoryLabels?: CategoryLabelMode;
  valueAxis?: { hide?: boolean; format?: ChartValueFormat; rightFormat?: ChartValueFormat };
  categoryAxis?: { hide?: boolean };
  /** A range slider under the chart. */
  brush?: boolean;
  range?: ChartBrushRange;
  defaultRange?: ChartBrushRange;
  onRangeChange?: (range: ChartBrushRange) => void;
  brushMessages?: Partial<ChartBrushMessages>;
  chartProps?: Omit<React.ComponentProps<typeof ComposedChart>, "data" | "width" | "height" | "children">;
  extra?: React.ReactNode;
};

const AUTO_DOTS_MAX = 40;
const OVERVIEW_POINTS = 240;

export function LineChart({
  config,
  data,
  seriesKeys,
  categoryKey = "name",
  formatCategory,
  xType = "auto",
  timeZone,
  curve = "monotone",
  dots = "auto",
  strokeWidth = 2,
  downsample = 1000,
  comparisonKeys,
  forecastFrom,
  bands,
  threshold,
  referenceLines,
  referenceAreas,
  annotations,
  yDomain = "auto",
  rightAxisKeys,
  syncId,
  legend,
  legendValues = false,
  grid = true,
  formatTick,
  categoryLabels = "auto",
  valueAxis,
  categoryAxis,
  brush = false,
  range,
  defaultRange,
  onRangeChange,
  brushMessages,
  chartProps,
  extra,
  reverseInRTL,
  locale,
  tooltip,
  ...props
}: LineChartProps) {
  const keys = React.useMemo(() => seriesKeys ?? Object.keys(config), [seriesKeys, config]);
  const bandKeys = React.useMemo(() => new Set((bands ?? []).flatMap((b) => [b.lower, b.upper])), [bands]);
  const lineKeys = React.useMemo(() => keys.filter((k) => !bandKeys.has(k)), [keys, bandKeys]);

  // 1. Time values and sorting over the whole series (no thinning yet: the brush zooms into raw data).
  const prepared = React.useMemo(
    () => prepareCartesianRows(data, { categoryKey, seriesKeys: keys, xType, timeZone, locale, downsample: false }),
    [data, categoryKey, keys, xType, timeZone, locale],
  );
  const total = prepared.rows.length;
  const last = Math.max(0, total - 1);

  // 2. The brush window (indices into the prepared rows).
  const [windowRange, setWindowRange] = useControllableState<ChartBrushRange>({
    value: range,
    defaultValue: defaultRange ?? [0, last],
    onChange: onRangeChange,
  });
  const start = brush ? Math.min(Math.max(0, Math.round(windowRange[0])), last) : 0;
  const end = brush ? Math.min(Math.max(start, Math.round(windowRange[1])), last) : last;

  // 3. Thin the visible window, then number its rows.
  const rows = React.useMemo(() => {
    const windowed = brush ? prepared.rows.slice(start, end + 1) : prepared.rows;
    const threshold = downsample === false ? Infinity : Number.isFinite(downsample) && downsample > 2 ? downsample : 1000;
    const thinned =
      windowed.length > threshold
        ? downsampleRows(windowed, { keys, threshold, xKey: prepared.time ? prepared.categoryKey : undefined })
        : windowed;
    return thinned.map((row, i) => ({ ...row, [CHART_INDEX_KEY]: i }));
  }, [prepared, brush, start, end, downsample, keys]);

  const labelAt = (row: ChartRow | undefined, index: number) => {
    if (!row) return "";
    if (formatCategory) return formatCategory(row[categoryKey], row, index);
    if (prepared.formatCategory) return prepared.formatCategory(row[prepared.categoryKey]);
    const value = row[categoryKey];
    return value === null || value === undefined ? "" : String(value);
  };

  const legendNode =
    legend === false ? null : legend === true || legend === undefined ? (legend === true || lineKeys.length > 1 ? <ChartLegend keys={lineKeys} values={legendValues} /> : null) : legend;

  const tooltipOptions: ChartTooltipOptions | false =
    tooltip === false
      ? false
      : {
          ...(comparisonKeys?.length === 1 && lineKeys.length - comparisonKeys.length === 1
            ? { comparison: { key: lineKeys.find((k) => !comparisonKeys.includes(k)) ?? "", against: comparisonKeys[0] ?? "" } }
            : {}),
          ...tooltip,
        };

  const footer = brush && total > 1 && (
    <ChartBrush
      count={total}
      value={[start, end]}
      onValueChange={setWindowRange}
      formatValue={(i) => labelAt(prepared.rows[i], i)}
      minSpan={Math.min(2, last)}
      messages={brushMessages}
    >
      <BrushOverview rows={prepared.rows} xKey={prepared.time ? prepared.categoryKey : undefined} keys={lineKeys.slice(0, 1)} />
    </ChartBrush>
  );

  return (
    <ChartContainer
      {...props}
      config={config}
      data={rows}
      seriesKeys={keys}
      categoryKey={prepared.categoryKey}
      formatCategory={(_value, row, index) => labelAt(row, index)}
      kind="line"
      locale={locale}
      reverseInRTL={reverseInRTL ?? !prepared.time}
      legend={legendNode}
      footer={footer || undefined}
      tooltip={tooltipOptions}
    >
      {(size) => (
        <LinePlot
          size={size}
          lineKeys={lineKeys}
          time={prepared.time}
          timeZone={timeZone}
          curve={curve}
          dots={dots}
          strokeWidth={strokeWidth}
          comparisonKeys={comparisonKeys}
          forecastFrom={forecastFrom}
          originalCategoryKey={categoryKey}
          bands={bands}
          threshold={threshold}
          referenceLines={referenceLines}
          referenceAreas={referenceAreas}
          annotations={annotations}
          yDomain={yDomain}
          rightAxisKeys={rightAxisKeys}
          syncId={syncId}
          grid={grid}
          formatTick={formatTick}
          categoryLabels={categoryLabels}
          valueAxis={valueAxis}
          categoryAxis={categoryAxis}
          chartProps={chartProps}
          tooltip={tooltipOptions}
          extra={extra}
        />
      )}
    </ChartContainer>
  );
}

/** The brush's overview: the first series of the whole data, thinned, decorative. */
function BrushOverview({ rows, xKey, keys }: { rows: readonly ChartRow[]; xKey?: string; keys: readonly string[] }) {
  const { ref, size } = useResizeObserver<HTMLDivElement>();
  const key = keys[0];
  const thin = React.useMemo(
    () => (key ? downsampleRows(rows, { keys: [key], threshold: OVERVIEW_POINTS, xKey }) : []),
    [rows, key, xKey],
  );
  return (
    <div ref={ref} className="absolute inset-0">
      {key && size.width > 0 && size.height > 0 && (
        <RechartsLineChart width={size.width} height={size.height} data={thin} margin={{ top: 4, right: 0, bottom: 4, left: 0 }} accessibilityLayer={false}>
          <YAxis hide domain={["auto", "auto"]} />
          <XAxis hide dataKey={xKey ?? CHART_INDEX_KEY} type={xKey ? "number" : "category"} domain={["dataMin", "dataMax"]} />
          <Line dataKey={key} stroke="var(--color-muted-foreground)" strokeOpacity={0.6} strokeWidth={1} dot={false} isAnimationActive={false} />
        </RechartsLineChart>
      )}
    </div>
  );
}

type LinePlotProps = Pick<
  LineChartProps,
  | "comparisonKeys"
  | "forecastFrom"
  | "bands"
  | "threshold"
  | "referenceLines"
  | "referenceAreas"
  | "annotations"
  | "rightAxisKeys"
  | "syncId"
  | "formatTick"
  | "valueAxis"
  | "categoryAxis"
  | "chartProps"
  | "extra"
  | "timeZone"
> &
  Required<Pick<LineChartProps, "curve" | "dots" | "strokeWidth" | "yDomain" | "grid" | "categoryLabels">> & {
    size: ChartRenderSize;
    lineKeys: readonly string[];
    time: boolean;
    originalCategoryKey: string;
    tooltip: ChartTooltipOptions | false;
  };

const CURVE: Record<LineCurve, "linear" | "monotone" | "stepAfter"> = {
  linear: "linear",
  monotone: "monotone",
  step: "stepAfter",
};

// Module-level so the axis domain keeps its identity between renders (see useValueAxisProps).
const AUTO_DOMAIN: [string, string] = ["auto", "auto"];
const ZERO_DOMAIN: [(v: number) => number, (v: number) => number] = [(min) => Math.min(0, min), (max) => Math.max(0, max)];

function yDomainFor(domain: LineYDomain) {
  if (domain === "auto") return AUTO_DOMAIN;
  if (domain === "zero") return ZERO_DOMAIN;
  return domain;
}

function LinePlot({
  size,
  lineKeys,
  time,
  timeZone,
  curve,
  dots,
  strokeWidth,
  comparisonKeys = [],
  forecastFrom,
  originalCategoryKey,
  bands = [],
  threshold,
  referenceLines = [],
  referenceAreas,
  annotations = [],
  yDomain,
  rightAxisKeys = [],
  syncId,
  grid,
  formatTick,
  categoryLabels,
  valueAxis,
  categoryAxis,
  chartProps,
  tooltip,
  extra,
}: LinePlotProps) {
  const chart = useChart();
  const id = chart.id;
  const dual = rightAxisKeys.length > 0;
  const leftId = dual ? "left" : 0;
  const plotWidth = size.width - 64;

  const timeProps = useTimeAxisProps({ lengthPx: plotWidth, timeZone });
  const categoryProps = useCategoryAxisProps({ axis: "x", format: formatTick, labelMode: categoryLabels, lengthPx: plotWidth });
  const leftFormat = valueAxis?.format ? createValueFormatter(valueAxis.format, chart.locale) : undefined;
  const rightSeries = chart.getSeries(rightAxisKeys[0] ?? "");
  const rightFormat = valueAxis?.rightFormat ? createValueFormatter(valueAxis.rightFormat, chart.locale) : rightSeries?.axisFormat;
  const domain = yDomainFor(yDomain);
  const leftProps = useValueAxisProps({ axis: "y", lengthPx: size.height - 40, format: leftFormat, domain });
  const rightProps = useValueAxisProps({ axis: "y", lengthPx: size.height - 40, format: rightFormat, domain });

  // Forecast: the last actual row is shared by both segments, so the dashed part joins on.
  const forecastStart = React.useMemo(() => {
    if (forecastFrom === undefined) return -1;
    if (time) {
      const at = normalizeTime(forecastFrom, timeZone)?.ms;
      return at === undefined ? -1 : chart.rows.findIndex((row) => (row[chart.categoryKey] as number) >= at);
    }
    return chart.rows.findIndex((row) => String(row[originalCategoryKey]) === String(forecastFrom));
  }, [forecastFrom, time, timeZone, chart.rows, chart.categoryKey, originalCategoryKey]);
  const lastActual = forecastStart > 0 ? forecastStart - 1 : forecastStart === 0 ? 0 : -1;

  const pointCount = chart.rows.length;
  const showDots = dots === "always" || (dots === "auto" && pointCount <= AUTO_DOTS_MAX);
  const showActiveDots = dots !== "none";

  const thresholdKey = threshold ? (threshold.seriesKey ?? lineKeys.find((k) => !comparisonKeys.includes(k))) : undefined;
  const thresholdId = `${id}-threshold`;

  const toX = (at: unknown) => (time ? normalizeTime(at, timeZone)?.ms : at);
  const annotationLines: ChartReferenceLineSpec[] = annotations.flatMap((a) => {
    const x = toX(a.at);
    return typeof x === "number" || typeof x === "string" ? [{ value: x, axis: "category" as const, label: a.label, tone: "neutral" as const }] : [];
  });
  const thresholdLine: ChartReferenceLineSpec[] = threshold
    ? [{ value: threshold.value, label: threshold.label, tone: "reference", axisId: thresholdKey && rightAxisKeys.includes(thresholdKey) ? "right" : leftId }]
    : [];

  const activeOnRight = chart.active ? rightAxisKeys.includes(chart.active.seriesKey) : false;

  return (
    <ComposedChart
      width={size.width}
      height={size.height}
      data={chart.rows}
      syncId={syncId}
      accessibilityLayer={false}
      margin={{ top: 12, right: 16, bottom: 4, left: 4 }}
      {...chartProps}
    >
      <ChartDefs />
      {threshold && thresholdKey && (
        <ThresholdGradient
          id={thresholdId}
          value={threshold.value}
          above={threshold.above ?? "var(--chart-negative)"}
          below={threshold.below ?? chart.getSeries(thresholdKey)?.color ?? "currentColor"}
          yAxisId={rightAxisKeys.includes(thresholdKey) ? "right" : leftId}
        />
      )}
      {grid && <CartesianGrid {...chartGridProps()} yAxisId={leftId} />}
      {time ? <XAxis {...timeProps} hide={categoryAxis?.hide} /> : <XAxis {...categoryProps} hide={categoryAxis?.hide} />}
      <YAxis
        {...leftProps}
        yAxisId={leftId}
        hide={valueAxis?.hide}
        label={dual ? axisLabel(lineKeys.filter((k) => !rightAxisKeys.includes(k)), chart, "left") : undefined}
      />
      {dual && (
        <YAxis
          {...rightProps}
          yAxisId="right"
          orientation={chart.mirrored ? "left" : "right"}
          hide={valueAxis?.hide}
          label={axisLabel(rightAxisKeys, chart, "right")}
        />
      )}
      <ChartReferences
        lines={[...referenceLines.map((l) => ({ axisId: leftId, ...l })), ...thresholdLine, ...annotationLines]}
        areas={referenceAreas?.map((a) => ({ axisId: leftId, ...a }))}
      />
      {bands.map((band) => {
        const tint = chart.getSeries(band.seriesKey ?? lineKeys[0] ?? "")?.color ?? "var(--chart-neutral)";
        return (
          <Area
            key={`${band.lower}-${band.upper}`}
            yAxisId={leftId}
            dataKey={(row: ChartRow) => {
              const lo = toChartNumber(row[band.lower]);
              const hi = toChartNumber(row[band.upper]);
              return lo === null || hi === null ? null : [lo, hi];
            }}
            stroke="none"
            fill={tint}
            fillOpacity={0.14}
            type={CURVE[curve]}
            activeDot={false}
            isAnimationActive={chart.animation.isAnimationActive}
            animationDuration={chart.animation.animationDuration}
            tooltipType="none"
          />
        );
      })}
      <ChartTooltip cursor="line" {...(tooltip === false ? {} : tooltip)} tooltipProps={tooltip === false ? { active: false } : undefined} />
      {lineKeys.map((key) => {
        const series = chart.getSeries(key);
        if (!series) return null;
        const comparison = comparisonKeys.includes(key);
        const axisId = rightAxisKeys.includes(key) ? "right" : leftId;
        const stroke = key === thresholdKey ? `url(#${thresholdId})` : series.color;
        const common = {
          yAxisId: axisId,
          type: CURVE[curve],
          stroke,
          strokeWidth: comparison ? Math.max(1, strokeWidth - 0.5) : strokeWidth,
          strokeOpacity: comparison ? 0.6 : chart.highlighted && chart.highlighted !== key ? 0.3 : 1,
          hide: series.hidden,
          connectNulls: chart.nullMode === "connect",
          isAnimationActive: chart.animation.isAnimationActive,
          animationDuration: chart.animation.animationDuration,
          animationEasing: chart.animation.animationEasing,
          name: series.label,
          strokeLinecap: "round" as const,
          strokeLinejoin: "round" as const,
        };
        const dot = showDots && !comparison ? <ChartDot seriesKey={key} /> : false;
        const activeDot = showActiveDots ? <ChartDot seriesKey={key} active /> : false;
        const dash = series.dash ?? (comparison ? "5 4" : undefined);
        if (lastActual < 0) {
          return <Line key={key} {...common} dataKey={key} strokeDasharray={dash} dot={dot} activeDot={activeDot} />;
        }
        return (
          <React.Fragment key={key}>
            <Line
              {...common}
              dataKey={(row: ChartRow) => ((row[CHART_INDEX_KEY] as number) <= lastActual ? row[key] : null)}
              strokeDasharray={dash}
              dot={dot}
              activeDot={activeDot}
            />
            <Line
              {...common}
              dataKey={(row: ChartRow) => ((row[CHART_INDEX_KEY] as number) >= lastActual ? row[key] : null)}
              strokeDasharray="2 5"
              dot={false}
              activeDot={false}
              tooltipType="none"
            />
          </React.Fragment>
        );
      })}
      <ChartKeyboardCursor variant="line" yAxisId={activeOnRight ? "right" : leftId} />
      {extra}
    </ComposedChart>
  );
}

/** Each axis of a dual-axis chart names its series in text (never colour-coded tick text). */
function axisLabel(keys: readonly string[], chart: ReturnType<typeof useChart>, side: "left" | "right") {
  const value = keys.map((k) => chart.getSeries(k)?.label ?? k).join(", ");
  return {
    value,
    angle: side === "left" ? -90 : 90,
    position: side === "left" ? ("insideLeft" as const) : ("insideRight" as const),
    style: { textAnchor: "middle" as const },
    fill: CHART_TICK_STYLE.fill,
    fontSize: 11,
  };
}

/**
 * A vertical gradient in user space whose two stops meet exactly at the threshold, so one line
 * changes colour where it crosses the value (no extra segments, follows resizes).
 */
function ThresholdGradient({ id, value, above, below, yAxisId }: { id: string; value: number; above: string; below: string; yAxisId: string | number }) {
  const scale = useYAxisScale(yAxisId);
  const plot = usePlotArea();
  if (!scale || !plot || plot.height <= 0) return null;
  const pos = scale(value);
  if (pos === undefined || !Number.isFinite(pos)) return null;
  const offset = Math.min(1, Math.max(0, (pos - plot.y) / plot.height));
  return (
    <defs>
      <linearGradient id={id} gradientUnits="userSpaceOnUse" x1="0" y1={plot.y} x2="0" y2={plot.y + plot.height}>
        <stop offset={offset} stopColor={above} />
        <stop offset={offset} stopColor={below} />
      </linearGradient>
    </defs>
  );
}

export type { ChartRow };
