import { DonutChart, type PieChartProps } from "./pie-chart";

/**
 * Donut beside a legend table (category, value, share), so exact numbers are always visible
 * without hovering. The table sits at the end on wide screens and below the chart on narrow
 * ones.
 */
export function LegendTableDonutChart({ legend = "table", legendPosition = "end", labels = "none", ...props }: PieChartProps) {
  return <DonutChart legend={legend} legendPosition={legendPosition} labels={labels} {...props} />;
}
