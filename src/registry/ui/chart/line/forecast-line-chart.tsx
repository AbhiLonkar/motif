import { LineChart, type LineChartProps } from "./line-chart";

export type ForecastLineChartProps = Omit<LineChartProps, "bands"> & {
  /** First forecast category / time value: the line turns dotted from here. */
  forecastFrom: unknown;
  /** Row fields for the confidence interval. Listed in `config`, they also appear in the table. */
  lower?: string;
  upper?: string;
  /** The forecast series (tints the band). Default: the first line. */
  valueKey?: string;
};

/**
 * Actuals followed by a forecast with a confidence band. The forecast is told apart by **line
 * style** (solid → dotted from `forecastFrom`), not by colour; the band is a light tint of the
 * series, and its bounds are real columns in the data table and real values in announcements
 * (list `lower` / `upper` in `config` to name them).
 */
export function ForecastLineChart({ lower, upper, valueKey, ...props }: ForecastLineChartProps) {
  return <LineChart {...props} bands={lower && upper ? [{ lower, upper, seriesKey: valueKey }] : undefined} />;
}
