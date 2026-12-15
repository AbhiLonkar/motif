import { BarChart, type BarChartProps } from "./bar-chart";

export type StackedBarChartProps = Omit<BarChartProps, "stack">;

/**
 * Parts of a whole per category, where the total matters too: the tooltip adds a Total row,
 * only the outermost segment is rounded, and negatives stack below the zero line (recharts'
 * `sign` offset), so a stack of gains and losses still reads from the baseline.
 */
export function StackedBarChart(props: StackedBarChartProps) {
  return <BarChart {...props} stack="stacked" />;
}
