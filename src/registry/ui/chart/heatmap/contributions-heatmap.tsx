import { useMessages } from "@/lib/locale";
import type { ChartValueFormat } from "@/lib/chart-format";
import {
  CalendarHeatmap,
  DEFAULT_CALENDAR_HEATMAP_MESSAGES,
  type CalendarHeatmapMessages,
  type CalendarHeatmapProps,
} from "./calendar-heatmap";

/**
 * ContributionsHeatmap: the familiar "contributions in the last year" calendar. A thin wrapper
 * over CalendarHeatmap with count-friendly defaults: whole numbers, quantile buckets (four levels
 * with about the same number of active days each, so one huge day doesn't wash the rest out),
 * alternate weekday labels and "12 contributions on …" wording.
 */

export type ContributionsHeatmapMessages = CalendarHeatmapMessages;

const plural = (n: number, one: string, other: string) => (n === 1 ? one : other);

export const DEFAULT_CONTRIBUTIONS_HEATMAP_MESSAGES: ContributionsHeatmapMessages = {
  ...DEFAULT_CALENDAR_HEATMAP_MESSAGES,
  valueLabel: "Contributions",
  valueText: ({ value, formattedValue }) => `${formattedValue} ${plural(value, "contribution", "contributions")}`,
  noDataLabel: ({ date }) => `No data on ${date}`,
  summary: ({ start, end, total, activeDays, activeDaysText, busiest, longestStreak, longestStreakText }) =>
    `${total} contributions from ${start} to ${end}, on ${activeDaysText} ${plural(activeDays, "day", "days")}.` +
    (busiest ? ` Busiest day: ${busiest.date}, ${busiest.valueText}.` : "") +
    ` Longest streak: ${longestStreakText} ${plural(longestStreak, "day", "days")}.`,
};

const COUNT_FORMAT: ChartValueFormat = { maximumFractionDigits: 0 };

export type ContributionsHeatmapProps = CalendarHeatmapProps;

export function ContributionsHeatmap({
  messages,
  bucket = "quantile",
  format = COUNT_FORMAT,
  weekdayLabels = "alternate",
  ...props
}: ContributionsHeatmapProps) {
  const merged = useMessages(DEFAULT_CONTRIBUTIONS_HEATMAP_MESSAGES, messages);
  return <CalendarHeatmap bucket={bucket} format={format} weekdayLabels={weekdayLabels} messages={merged} {...props} />;
}
