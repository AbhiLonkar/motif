import { BarChart, type BarChartProps } from "./bar-chart";

export type GroupedBarChartProps = Omit<BarChartProps, "stack">;

/**
 * Two to four series side by side per category, for comparing series within each category.
 * Series keep config order inside every group (the same order as the legend), which is the
 * non-colour cue; pass `patterns` to add fills as well. Above four series, prefer small
 * multiples or a stacked chart.
 */
export function GroupedBarChart({ barGap = 3, barCategoryGap = "24%", ...props }: GroupedBarChartProps) {
  return <BarChart {...props} stack="none" barGap={barGap} barCategoryGap={barCategoryGap} />;
}
