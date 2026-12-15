import { AreaChart, type AreaChartProps } from "./area-chart";

export type GradientAreaChartProps = Omit<AreaChartProps, "fill">;

/**
 * One or two series with a fill that fades towards the baseline: the line leads and the fill adds
 * weight without hiding the grid. The gradient is drawn from the series token, so it recolours
 * with the theme and exports with the computed colours.
 */
export function GradientAreaChart({ fillOpacity = 0.45, ...props }: GradientAreaChartProps) {
  return <AreaChart {...props} fill="gradient" fillOpacity={fillOpacity} />;
}