import { LineChart, type LineChartProps } from "./line-chart";

export type ComparisonLineChartProps = Omit<LineChartProps, "comparisonKeys"> & {
  /** The current series (default: the first config key). */
  valueKey?: string;
  /** The comparison series: the previous period, last year, a benchmark. */
  comparisonKey: string;
};

/**
 * This period against a comparison (previous period, last year): the comparison is dashed and
 * muted so the current line leads, and the tooltip shows the change with an arrow and a word
 * ("▲ +12.4% vs Last year"). Both lines stay in the legend, table and announcements.
 *
 * For a previous period, align the rows on the position in the period (day 1, day 2…), not on
 * the calendar date, so the two lines overlay.
 */
export function ComparisonLineChart({ config, valueKey, comparisonKey, tooltip, ...props }: ComparisonLineChartProps) {
  const key = valueKey ?? Object.keys(config).find((k) => k !== comparisonKey) ?? "value";
  return (
    <LineChart
      {...props}
      config={config}
      seriesKeys={props.seriesKeys ?? [key, comparisonKey]}
      comparisonKeys={[comparisonKey]}
      tooltip={tooltip === false ? false : { comparison: { key, against: comparisonKey }, ...tooltip }}
    />
  );
}
