import { PieChart, type PieChartProps } from "./pie-chart";

/**
 * Pie with outside labels: leader lines from each slice to a "Name 31%" label, collision-avoided
 * per side. Below ~400px of width there is no room beside the pie, so `labels="auto"` would drop
 * them; this variant keeps them and relies on truncation (the full text is in the label's title,
 * the legend and the table).
 */
export function LabeledPieChart({ labels = "outside", legend = false, ...props }: PieChartProps) {
  return <PieChart labels={labels} legend={legend} {...props} />;
}
