import { BarChart, type BarChartProps } from "./bar-chart";

export type PercentBarChartProps = Omit<BarChartProps, "stack">;

/**
 * Stacked to 100%: shares within each category, when the totals differ too much to compare
 * the mix. The value axis is 0–100%, the tooltip shows each value **and** its share, and value
 * labels (`valueLabels`) show the share. Negative values have no share and are not supported.
 */
export function PercentBarChart(props: PercentBarChartProps) {
  return <BarChart {...props} stack="percent" />;
}
