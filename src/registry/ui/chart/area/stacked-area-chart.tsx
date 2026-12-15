import { AreaChart, type AreaChartProps } from "./area-chart";

export type StackedAreaChartProps = Omit<AreaChartProps, "stack">;

/**
 * Parts of a growing whole over time: series stack in config order (bottom first, as in the
 * legend), the tooltip adds a Total, and only the bottom series sits on a flat baseline, so read
 * the others as bands. Turn on `patterns` for a non-colour cue between neighbouring bands.
 */
export function StackedAreaChart(props: StackedAreaChartProps) {
  return <AreaChart {...props} stack="stacked" />;
}