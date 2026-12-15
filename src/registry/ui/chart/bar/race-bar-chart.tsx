import * as React from "react";
import { topN } from "@/lib/chart-data";
import { BarChart, type BarChartProps } from "./bar-chart";

export type RaceBarChartProps = Omit<BarChartProps, "stack" | "animation" | "animateBy"> & {
  /** The series to rank by (default: the first config key). */
  valueKey?: string;
  /** How many bars to show. Default 10. */
  limit?: number;
};

/**
 * A ranking that updates over time (a "bar chart race"): feed it new `data` (each frame of the
 * timeline) and bars re-sort, travelling to their new rank instead of jumping, because they are
 * matched by category rather than by position. Under reduced motion, and above the animation
 * threshold, updates are instant. Pair it with a visible Play / Pause control (WCAG 2.2.2) when
 * it advances on its own; the summary (aria-describedby) always describes the current frame.
 */
export function RaceBarChart({
  config,
  data,
  valueKey,
  limit = 10,
  categoryKey = "name",
  valueLabels = "auto",
  grid = false,
  layout = "horizontal",
  ...props
}: RaceBarChartProps) {
  const key = valueKey ?? Object.keys(config)[0] ?? "value";
  const ranked = React.useMemo(
    () => (data ? topN(data, { n: Number.MAX_SAFE_INTEGER, keys: [key], categoryKey, rankBy: key }).slice(0, Math.max(1, limit)) : data),
    [data, key, categoryKey, limit],
  );
  return (
    <BarChart
      {...props}
      config={config}
      data={ranked}
      seriesKeys={props.seriesKeys ?? [key]}
      categoryKey={categoryKey}
      layout={layout}
      valueLabels={valueLabels}
      grid={grid}
      animation="always"
      animateBy="category"
    />
  );
}
