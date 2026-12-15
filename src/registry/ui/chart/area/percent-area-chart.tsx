import { AreaChart, type AreaChartProps } from "./area-chart";

export type PercentAreaChartProps = Omit<AreaChartProps, "stack" | "baseline">;

/**
 * Shares of the whole over time (100% stacked): the value axis is 0–100% and the tooltip shows
 * each value with its share. Totals are hidden by design; pair it with a chart of the total when
 * it matters.
 */
export function PercentAreaChart(props: PercentAreaChartProps) {
  return <AreaChart {...props} stack="percent" />;
}