import { DonutChart, type PieChartProps } from "./pie-chart";

/**
 * Half donut (semicircle): a compact share-of-whole that fits a short card. Slices run left to
 * right over the top; the total sits in the open centre. Prefer a full donut when there are more
 * than four categories: a semicircle halves every angle.
 */
export function HalfDonutChart({ arc = "half", innerRadius = 0.62, aspectRatio = 2, ...props }: PieChartProps) {
  return <DonutChart arc={arc} innerRadius={innerRadius} aspectRatio={aspectRatio} {...props} />;
}
