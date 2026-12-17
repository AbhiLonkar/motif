import { DonutChart, type PieChartProps } from "./pie-chart";

/**
 * Donut with the total in the centre (the default centre content). Hovering or focusing a slice
 * swaps the centre to that slice's label, value and share. Labels are off: the legend carries
 * value and percent, which keeps the ring readable at any size.
 */
export function TotalDonutChart({ labels = "none", ...props }: PieChartProps) {
  return <DonutChart labels={labels} {...props} />;
}
