import { LineChart, type LineChartProps } from "./line-chart";

export type BrushLineChartProps = Omit<LineChartProps, "brush">;

/**
 * A long series with a range brush under it: drag the window or its handles, or use the two
 * sliders from the keyboard (←/→ one point, PageUp / PageDown a tenth, Home / End). The main
 * chart, its summary, table and announcements all follow the selected window, and the window is
 * thinned with LTTB only after zooming, so zooming in reveals real detail. Controlled with
 * `range` / `onRangeChange` (indices into the sorted data), e.g. to sync the range to the URL.
 */
export function BrushLineChart({ dots = "hover", ...props }: BrushLineChartProps) {
  return <LineChart {...props} dots={dots} brush />;
}
