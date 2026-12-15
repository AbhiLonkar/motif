import * as React from "react";
import { useMergedRefs } from "@/lib/use-merged-refs";
import { useChartStream } from "@/lib/chart-core";
import type { ChartRow } from "@/lib/chart-data";
import { LineChart, type LineChartProps } from "./line-chart";

export type RealtimeLineChartProps = Omit<LineChartProps, "data" | "animation" | "brush"> & {
  /**
   * Connects the chart to a source: call `push` with new rows, return a cleanup. Called once per
   * `subscribe` identity (memoise it). `isActive()` tells a polling source to skip work while the
   * chart is hidden or offscreen.
   */
  subscribe: (push: (rows: ChartRow | readonly ChartRow[]) => void, isActive: () => boolean) => () => void;
  /** Rows kept (the sliding window). Default 120. */
  maxPoints?: number;
  /** Rows to start with. */
  initialData?: readonly ChartRow[];
};

/**
 * A live series in a sliding window. New rows are buffered and committed **at most once per
 * frame** on the shared frame loop, and only while the chart is on screen; the shared loop stops
 * while the tab is hidden, so a hidden chart does no rendering work and catches up on return.
 * Points shift in without animation, and the live region is not used for every tick: the
 * summary (aria-describedby) is current whenever the chart is focused, and the keyboard can
 * still explore the window.
 */
export function RealtimeLineChart({ subscribe, maxPoints = 120, initialData, ref, dots = "none", xType = "time", ...props }: RealtimeLineChartProps) {
  const stream = useChartStream<ChartRow>({ max: maxPoints, initial: initialData });
  const { append, isActive } = stream;
  React.useEffect(() => subscribe((rows) => append(rows), isActive), [subscribe, append, isActive]);
  const mergedRef = useMergedRefs<HTMLElement>(stream.ref, ref);
  return <LineChart {...props} ref={mergedRef} data={stream.data} animation="none" dots={dots} xType={xType} downsample={false} />;
}
