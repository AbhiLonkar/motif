import { BarChart, type BarChartProps } from "./bar-chart";

export type TargetBarChartProps = Omit<BarChartProps, "targetKey" | "stack"> & {
  /** The measured series. Default: the first config key that isn't the target. */
  valueKey?: string;
  /** Row field holding each category's target (list it in `config` for its label and format). */
  targetKey: string;
};

/**
 * Actual against target (a bullet chart): one bar per category with a reference-coloured
 * marker across it at the target. The tooltip adds the difference against the target
 * ("−4.2% vs Target") with an arrow and a word, the keyboard's ↑/↓ moves between the bar and
 * its target, and the data table keeps the target column.
 */
export function TargetBarChart({ config, valueKey, targetKey, tooltip, ...props }: TargetBarChartProps) {
  const key = valueKey ?? Object.keys(config).find((k) => k !== targetKey) ?? "value";
  return (
    <BarChart
      {...props}
      config={config}
      seriesKeys={props.seriesKeys ?? [key, targetKey]}
      targetKey={targetKey}
      stack="none"
      tooltip={tooltip === false ? false : { comparison: { key, against: targetKey }, ...tooltip }}
    />
  );
}
