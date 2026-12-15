import { LineChart, type LineChartProps, type LineThreshold } from "./line-chart";

export type ThresholdLineChartProps = Omit<LineChartProps, "threshold"> & {
  threshold: LineThreshold;
  /** Highlight the region past the threshold. Default true. */
  shadeAbove?: boolean;
};

/**
 * A metric against a limit (latency SLO, budget, temperature): the line takes the "above" colour
 * where it crosses the threshold, the threshold itself is a labelled dashed line, and the region
 * beyond it is lightly shaded, so "over the limit" reads from position and label, not only from
 * colour. Markers stay on (`dots="always"` by default) so each point's side is visible.
 */
export function ThresholdLineChart({ threshold, shadeAbove = true, referenceAreas, dots = "always", ...props }: ThresholdLineChartProps) {
  const areas = shadeAbove
    ? [{ from: threshold.value, tone: "negative" as const }, ...(referenceAreas ?? [])]
    : referenceAreas;
  return <LineChart {...props} dots={dots} threshold={threshold} referenceAreas={areas} />;
}
