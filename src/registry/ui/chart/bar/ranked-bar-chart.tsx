import * as React from "react";
import { topN } from "@/lib/chart-data";
import { useMessages } from "@/lib/locale";
import { BarChart, type BarChartProps } from "./bar-chart";

export interface RankedBarChartMessages {
  /** Label of the folded tail row. Gets how many categories it holds. */
  other: (count: number) => string;
}

export const DEFAULT_RANKED_BAR_CHART_MESSAGES: RankedBarChartMessages = {
  other: (count) => `Other (${count})`,
};

export type RankedBarChartProps = Omit<BarChartProps, "messages" | "stack"> & {
  /** The series to rank by (default: the first config key). */
  valueKey?: string;
  /** Keep the top `limit` categories and fold the rest into one "Other" bar. */
  limit?: number;
  /** `desc` (largest first, default) or `asc`. */
  order?: "desc" | "asc";
  messages?: BarChartProps["messages"] & Partial<RankedBarChartMessages>;
};

/**
 * Horizontal bars sorted by value: the form for "which is biggest", and for long category
 * labels, which read horizontally instead of being truncated or angled. `limit` keeps the top N
 * and folds the tail into "Other", so a 40-country list stays a readable chart (the full list is
 * still one click away in the data table of the unfolded data you pass to a table).
 */
export function RankedBarChart({
  config,
  data,
  valueKey,
  limit,
  order = "desc",
  categoryKey = "name",
  layout = "horizontal",
  valueLabels = "auto",
  grid = false,
  messages: messageOverrides,
  ...props
}: RankedBarChartProps) {
  // One object for both: the chart ignores `other`, and its identity keeps both memos stable.
  const messages = useMessages(DEFAULT_RANKED_BAR_CHART_MESSAGES, messageOverrides);
  const key = valueKey ?? Object.keys(config)[0] ?? "value";
  const ranked = React.useMemo(() => {
    if (!data) return data;
    const rows = topN(data, {
      n: limit ?? Infinity,
      keys: [key],
      categoryKey,
      rankBy: key,
      otherLabel: "",
    }).map((row) => (row.__other ? { ...row, [categoryKey]: messages.other(Number(row.__otherCount) || 0) } : row));
    if (order === "asc") {
      // "Other" stays last whatever the order: it is not a peer of the named categories.
      const named = rows.filter((r) => !r.__other).reverse();
      return [...named, ...rows.filter((r) => r.__other)];
    }
    return rows;
  }, [data, limit, key, categoryKey, order, messages]);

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
      messages={messageOverrides}
    />
  );
}
