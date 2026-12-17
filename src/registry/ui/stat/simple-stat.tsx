import { Stat, type StatProps } from "./stat";

export type SimpleStatProps = Omit<StatProps, "sparkline" | "progress" | "layout">;

/**
 * The plain KPI card: label, value and (with `previous`) a delta. No trend or progress slots,
 * so it is the one to reach for in a dense dashboard row. Every state, the info tooltip and the
 * stretched link come from `Stat`.
 */
export function SimpleStat(props: SimpleStatProps) {
  return <Stat {...props} />;
}
