import { DonutChart, type PieChartProps } from "./pie-chart";

/**
 * Two rings: this period outside, the previous period inside (the config's first key is the
 * outer ring). Each category keeps its colour in both rings, and the inner ring is slightly
 * lighter. ←/→ move around a ring, ↑/↓ switch rings, and the tooltip shows the category's value
 * and share in both periods. Comparing two rings is approximate by nature; the data table gives
 * the exact figures.
 */
export function ComparisonDonutChart({ innerRadius = 0.45, labels = "none", ringGap = 6, ...props }: PieChartProps) {
  return <DonutChart innerRadius={innerRadius} labels={labels} ringGap={ringGap} {...props} />;
}
