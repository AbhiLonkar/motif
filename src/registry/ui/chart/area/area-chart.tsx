import * as React from "react";
import { Area, AreaChart as RechartsAreaChart, CartesianGrid, XAxis, YAxis } from "recharts";
import { createValueFormatter, type CategoryLabelMode, type ChartValueFormat } from "@/lib/chart-format";
import type { ChartRow } from "@/lib/chart-data";
import { ChartContainer, useChart, type ChartContainerProps, type ChartRenderSize, type ChartTooltipOptions } from "@/lib/chart-core";
import {
  ChartDefs,
  ChartDot,
  ChartKeyboardCursor,
  ChartLegend,
  ChartReferences,
  ChartTooltip,
  chartGridProps,
  prepareCartesianRows,
  stackedValueAt,
  useCategoryAxisProps,
  useTimeAxisProps,
  useValueAxisProps,
  type ChartReferenceAreaSpec,
  type ChartReferenceLineSpec,
  type ChartXType,
} from "@/lib/chart-parts";

/**
 * AreaChart: volume over an ordered x (categories or time) on the chart core.
 *
 * - `stack`: `none` (overlapping, translucent; best for one or two series), `stacked` (parts of a
 *   growing whole) or `percent` (shares over time; the tooltip shows each share).
 * - `fill`: `solid` (a light tint), `gradient` (fading to the baseline) or the series' fill
 *   `pattern` (`patterns` on the container) for a non-colour cue in stacks.
 * - `baseline`: `zero` (default; an area's height must start at zero to be honest) or `min` for a
 *   metric that never nears zero (it then reads as a line with emphasis, not as a quantity).
 * - Time axes, LTTB downsampling, gaps, references and RTL behave as in LineChart.
 */

export type AreaChartStack = "none" | "stacked" | "percent";
export type AreaFill = "solid" | "gradient";

export type AreaChartProps = Omit<ChartContainerProps, "children" | "kind" | "legend"> & {
  xType?: ChartXType;
  timeZone?: string;
  stack?: AreaChartStack;
  fill?: AreaFill;
  /** Fill opacity at the top of a gradient / of a solid fill. Default 0.4 (stacked 0.7). */
  fillOpacity?: number;
  baseline?: "zero" | "min";
  curve?: "linear" | "monotone" | "step";
  downsample?: number | false;
  referenceLines?: readonly ChartReferenceLineSpec[];
  referenceAreas?: readonly ChartReferenceAreaSpec[];
  syncId?: string;
  legend?: boolean | React.ReactNode;
  legendValues?: "latest" | "total" | false;
  grid?: boolean;
  formatTick?: (value: unknown) => string;
  categoryLabels?: CategoryLabelMode;
  valueAxis?: { hide?: boolean; format?: ChartValueFormat };
  categoryAxis?: { hide?: boolean };
  chartProps?: Omit<React.ComponentProps<typeof RechartsAreaChart>, "data" | "width" | "height" | "children">;
  extra?: React.ReactNode;
};

const CURVE = { linear: "linear", monotone: "monotone", step: "stepAfter" } as const;

export function AreaChart({
  config,
  data,
  seriesKeys,
  categoryKey = "name",
  formatCategory,
  xType = "auto",
  timeZone,
  stack = "none",
  fill = "solid",
  fillOpacity,
  baseline = "zero",
  curve = "monotone",
  downsample = 1000,
  referenceLines,
  referenceAreas,
  syncId,
  legend,
  legendValues = false,
  grid = true,
  formatTick,
  categoryLabels = "auto",
  valueAxis,
  categoryAxis,
  chartProps,
  extra,
  reverseInRTL,
  locale,
  tooltip,
  ...props
}: AreaChartProps) {
  const keys = React.useMemo(() => seriesKeys ?? Object.keys(config), [seriesKeys, config]);
  const prepared = React.useMemo(
    () => prepareCartesianRows(data, { categoryKey, seriesKeys: keys, xType, timeZone, locale, downsample }),
    [data, categoryKey, keys, xType, timeZone, locale, downsample],
  );

  const legendNode =
    legend === false ? null : legend === true || legend === undefined ? (legend === true || keys.length > 1 ? <ChartLegend keys={keys} values={legendValues} /> : null) : legend;

  const tooltipOptions: ChartTooltipOptions | false =
    tooltip === false
      ? false
      : { showPercent: stack === "percent", showTotal: stack === "stacked" && keys.length > 1, ...tooltip };

  return (
    <ChartContainer
      {...props}
      config={config}
      data={prepared.rows}
      seriesKeys={keys}
      categoryKey={prepared.categoryKey}
      formatCategory={(_value: unknown, row: ChartRow, index: number) =>
        formatCategory
          ? formatCategory(row[categoryKey], row, index)
          : prepared.formatCategory
            ? prepared.formatCategory(row[prepared.categoryKey])
            : String(row[categoryKey] ?? "")
      }
      kind="area"
      chartType={props.chartType ?? (stack === "percent" ? "100% stacked area chart" : stack === "stacked" ? "Stacked area chart" : undefined)}
      locale={locale}
      reverseInRTL={reverseInRTL ?? !prepared.time}
      legend={legendNode}
      tooltip={tooltipOptions}
    >
      {(size) => (
        <AreaPlot
          size={size}
          keys={keys}
          time={prepared.time}
          timeZone={timeZone}
          stack={stack}
          fill={fill}
          fillOpacity={fillOpacity}
          baseline={baseline}
          curve={curve}
          referenceLines={referenceLines}
          referenceAreas={referenceAreas}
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

type AreaPlotProps = Pick<
  AreaChartProps,
  "timeZone" | "fillOpacity" | "referenceLines" | "referenceAreas" | "syncId" | "formatTick" | "valueAxis" | "categoryAxis" | "chartProps" | "extra"
> &
  Required<Pick<AreaChartProps, "stack" | "fill" | "baseline" | "curve" | "grid" | "categoryLabels">> & {
    size: ChartRenderSize;
    keys: readonly string[];
    time: boolean;
    tooltip: ChartTooltipOptions | false;
  };

// Module-level so the axis domain keeps its identity between renders (see useValueAxisProps).
const PERCENT_DOMAIN: [number, number] = [0, 1];
const MIN_DOMAIN: [string, string] = ["dataMin", "auto"];
const ZERO_DOMAIN: [(min: number) => number, string] = [(min) => Math.min(0, min), "auto"];

function AreaPlot({
  size,
  keys,
  time,
  timeZone,
  stack,
  fill,
  fillOpacity,
  baseline,
  curve,
  referenceLines,
  referenceAreas,
  syncId,
  grid,
  formatTick,
  categoryLabels,
  valueAxis,
  categoryAxis,
  chartProps,
  tooltip,
  extra,
}: AreaPlotProps) {
  const chart = useChart();
  const stacked = stack !== "none";
  const plotWidth = size.width - 64;
  const timeProps = useTimeAxisProps({ lengthPx: plotWidth, timeZone });
  const categoryProps = useCategoryAxisProps({ axis: "x", format: formatTick, labelMode: categoryLabels, lengthPx: plotWidth });
  const percentFormat = React.useMemo(() => createValueFormatter({ style: "percent", maximumFractionDigits: 0 }, chart.locale), [chart.locale]);
  const valueFormat = valueAxis?.format ? createValueFormatter(valueAxis.format, chart.locale) : undefined;
  const valueProps = useValueAxisProps({
    axis: "y",
    lengthPx: size.height - 40,
    format: stack === "percent" ? percentFormat : valueFormat,
    domain: stack === "percent" ? PERCENT_DOMAIN : baseline === "min" ? MIN_DOMAIN : ZERO_DOMAIN,
  });
  const top = fillOpacity !== undefined && Number.isFinite(fillOpacity) ? Math.min(1, Math.max(0, fillOpacity)) : stacked ? 0.7 : 0.4;

  return (
    <RechartsAreaChart
      width={size.width}
      height={size.height}
      data={chart.rows}
      syncId={syncId}
      stackOffset={stack === "percent" ? "expand" : "none"}
      accessibilityLayer={false}
      margin={{ top: 12, right: 16, bottom: 4, left: 4 }}
      {...chartProps}
    >
      <ChartDefs gradients={fill === "gradient"} gradientOpacity={[top, stacked ? top * 0.6 : 0.02]} />
      {grid && <CartesianGrid {...chartGridProps()} />}
      {time ? <XAxis {...timeProps} hide={categoryAxis?.hide} /> : <XAxis {...categoryProps} hide={categoryAxis?.hide} />}
      <YAxis {...valueProps} hide={valueAxis?.hide} />
      <ChartReferences lines={referenceLines} areas={referenceAreas} />
      <ChartTooltip cursor="line" {...(tooltip === false ? {} : tooltip)} tooltipProps={tooltip === false ? { active: false } : undefined} />
      {keys.map((key) => {
        const series = chart.getSeries(key);
        if (!series) return null;
        const dimmed = chart.highlighted !== null && chart.highlighted !== key;
        const paint =
          series.pattern !== "solid"
            ? `url(#${chart.patternId(key)})`
            : fill === "gradient"
              ? `url(#${chart.gradientId(key)})`
              : series.color;
        return (
          <Area
            key={key}
            dataKey={key}
            name={series.label}
            hide={series.hidden}
            type={CURVE[curve]}
            stackId={stacked ? "stack" : undefined}
            baseValue={baseline === "min" && !stacked ? "dataMin" : undefined}
            stroke={series.color}
            strokeWidth={2}
            strokeOpacity={dimmed ? 0.3 : 1}
            strokeDasharray={series.dash}
            fill={paint}
            fillOpacity={(series.pattern !== "solid" || fill === "gradient" ? 1 : top) * (dimmed ? 0.35 : 1)}
            connectNulls={chart.nullMode === "connect"}
            dot={false}
            activeDot={<ChartDot seriesKey={key} active />}
            isAnimationActive={chart.animation.isAnimationActive}
            animationDuration={chart.animation.animationDuration}
            animationEasing={chart.animation.animationEasing}
          />
        );
      })}
      <ChartKeyboardCursor
        variant="line"
        valueAt={stacked ? stackedValueAt(chart.visibleSeries.map((s) => s.key), { percent: stack === "percent" }) : undefined}
      />
      {extra}
    </RechartsAreaChart>
  );
}
