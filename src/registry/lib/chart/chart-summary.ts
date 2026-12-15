/**
 * Plain-language chart summaries: the text behind every chart's `aria-describedby` (and its
 * optional visible description).
 *
 * "Line chart of Revenue and Expenses, Jan to Dec. Revenue rose from $10.2K in Jan to $18.9K
 * in Dec, peaking at $19.4K in Nov. Expenses stayed level around $8.1K."
 *
 * The facts (first / last / min / max / trend) are computed here; the **sentences come from
 * `ChartSummaryMessages`**, functions a translator can reorder (the Messages convention), and
 * numbers / categories arrive pre-formatted from the chart's own formatters. Override the whole
 * text with a chart's `summary` prop.
 */

export interface SummaryPoint {
  /** Formatted category / date ("Jan", "8 Dec 2026"). */
  label: string;
  value: number | null;
}

export interface SummarySeries {
  label: string;
  points: readonly SummaryPoint[];
  /** Formats this series' values ("$10.2K"). */
  format: (value: number) => string;
}

export type SummaryTrend = "up" | "down" | "flat";

export interface SeriesFacts {
  label: string;
  count: number;
  first?: SummaryPoint & { value: number };
  last?: SummaryPoint & { value: number };
  min?: SummaryPoint & { value: number };
  max?: SummaryPoint & { value: number };
  trend: SummaryTrend;
  /** Relative change first → last (0.124 = +12.4%); `null` when the first value is 0. */
  change: number | null;
  allZero: boolean;
}

export interface ChartSummaryMessages {
  /** Opening sentence: "Bar chart of Revenue and Expenses, Jan to Dec." */
  overview: (p: { chartType: string; series: string; from?: string; to?: string; count: number }) => string;
  /** Joins series names: "Revenue, Expenses and Profit". */
  list: (items: string[]) => string;
  rose: (p: { series: string; from: string; fromLabel: string; to: string; toLabel: string }) => string;
  fell: (p: { series: string; from: string; fromLabel: string; to: string; toLabel: string }) => string;
  flat: (p: { series: string; around: string }) => string;
  /** Appended when the peak is neither end: ", peaking at $19.4K in Nov". */
  peak: (p: { value: string; label: string }) => string;
  /** Appended when the low is neither end: ", with a low of $4K in Mar". */
  low: (p: { value: string; label: string }) => string;
  single: (p: { series: string; value: string; label: string }) => string;
  zero: (p: { series: string }) => string;
  noValues: (p: { series: string }) => string;
  empty: string;
  /** More series than are described: "2 more series are in the data table." */
  more: (count: number) => string;
}

const listFormat = (items: string[]) => {
  if (items.length <= 1) return items.join("");
  try {
    return new Intl.ListFormat("en", { style: "long", type: "conjunction" }).format(items);
  } catch {
    return `${items.slice(0, -1).join(", ")} and ${items[items.length - 1] ?? ""}`;
  }
};

export const DEFAULT_CHART_SUMMARY_MESSAGES: ChartSummaryMessages = {
  overview: ({ chartType, series, from, to }) =>
    from && to && from !== to ? `${chartType} of ${series}, ${from} to ${to}.` : `${chartType} of ${series}.`,
  list: listFormat,
  rose: ({ series, from, fromLabel, to, toLabel }) =>
    `${series} rose from ${from} in ${fromLabel} to ${to} in ${toLabel}`,
  fell: ({ series, from, fromLabel, to, toLabel }) =>
    `${series} fell from ${from} in ${fromLabel} to ${to} in ${toLabel}`,
  flat: ({ series, around }) => `${series} stayed level around ${around}`,
  peak: ({ value, label }) => `, peaking at ${value} in ${label}`,
  low: ({ value, label }) => `, with a low of ${value} in ${label}`,
  single: ({ series, value, label }) => `${series} was ${value} in ${label}.`,
  zero: ({ series }) => `${series} was 0 throughout.`,
  noValues: ({ series }) => `${series} has no values.`,
  empty: "No data.",
  more: (count) => `${count} more series ${count === 1 ? "is" : "are"} in the data table.`,
};

/**
 * Relative change below which a series counts as level. 2% of the series' own range, so a
 * line wobbling around 100 is "level" while 100 → 140 is "rose".
 */
const FLAT_THRESHOLD = 0.02;

/** Computes the facts for one series. Pure; exported for tests and custom summaries. */
export function describeSeries(series: Pick<SummarySeries, "label" | "points">): SeriesFacts {
  const valid = series.points.filter(
    (p): p is SummaryPoint & { value: number } => p.value !== null && Number.isFinite(p.value),
  );
  const facts: SeriesFacts = {
    label: series.label,
    count: valid.length,
    trend: "flat",
    change: null,
    allZero: valid.length > 0 && valid.every((p) => p.value === 0),
  };
  if (valid.length === 0) return facts;
  const first = valid[0] as SummaryPoint & { value: number };
  const last = valid[valid.length - 1] as SummaryPoint & { value: number };
  let min = first;
  let max = first;
  for (const p of valid) {
    // Strict comparisons keep the earliest occurrence of a tie.
    if (p.value < min.value) min = p;
    if (p.value > max.value) max = p;
  }
  facts.first = first;
  facts.last = last;
  facts.min = min;
  facts.max = max;
  const range = max.value - min.value;
  const delta = last.value - first.value;
  const scale = Math.max(Math.abs(range), Math.abs(first.value), Math.abs(last.value));
  facts.change = first.value === 0 ? null : delta / Math.abs(first.value);
  facts.trend = scale === 0 || Math.abs(delta) / scale < FLAT_THRESHOLD ? "flat" : delta > 0 ? "up" : "down";
  return facts;
}

function mean(points: readonly (SummaryPoint & { value: number })[]) {
  return points.reduce((s, p) => s + p.value, 0) / Math.max(1, points.length);
}

/** One sentence for one series. */
export function summarizeSeries(
  series: SummarySeries,
  messages: ChartSummaryMessages = DEFAULT_CHART_SUMMARY_MESSAGES,
): string {
  const facts = describeSeries(series);
  const { first, last, min, max } = facts;
  if (!first || !last || !min || !max) return messages.noValues({ series: series.label });
  if (facts.allZero) return messages.zero({ series: series.label });
  if (facts.count === 1) {
    return messages.single({ series: series.label, value: series.format(first.value), label: first.label });
  }
  const valid = series.points.filter(
    (p): p is SummaryPoint & { value: number } => p.value !== null && Number.isFinite(p.value),
  );
  let sentence =
    facts.trend === "flat"
      ? messages.flat({ series: series.label, around: series.format(mean(valid)) })
      : messages[facts.trend === "up" ? "rose" : "fell"]({
          series: series.label,
          from: series.format(first.value),
          fromLabel: first.label,
          to: series.format(last.value),
          toLabel: last.label,
        });
  if (max !== first && max !== last) sentence += messages.peak({ value: series.format(max.value), label: max.label });
  if (min !== first && min !== last && facts.trend !== "flat")
    sentence += messages.low({ value: series.format(min.value), label: min.label });
  return `${sentence}.`;
}

export interface SummarizeChartOptions {
  /** "Bar chart", "Line chart", "Stacked area chart". */
  chartType: string;
  series: readonly SummarySeries[];
  /** Describe at most this many series individually (default 4); the rest are counted. */
  maxSeries?: number;
  messages?: Partial<ChartSummaryMessages>;
}

/**
 * The whole summary: an overview sentence (type, series, category range) then one sentence per
 * series. Empty data (no series, or no points) gives `messages.empty`.
 */
export function summarizeChart({ chartType, series, maxSeries = 4, messages: overrides }: SummarizeChartOptions): string {
  const messages = { ...DEFAULT_CHART_SUMMARY_MESSAGES, ...definedOnly(overrides) };
  const withPoints = series.filter((s) => s.points.length > 0);
  if (withPoints.length === 0) return messages.empty;
  const labels = withPoints[0]?.points.map((p) => p.label) ?? [];
  const overview = messages.overview({
    chartType,
    series: messages.list(withPoints.map((s) => s.label)),
    from: labels[0],
    to: labels[labels.length - 1],
    count: labels.length,
  });
  const limit = Math.max(1, Math.floor(maxSeries));
  const sentences = withPoints.slice(0, limit).map((s) => summarizeSeries(s, messages));
  if (withPoints.length > limit) sentences.push(messages.more(withPoints.length - limit));
  return [overview, ...sentences].join(" ");
}

function definedOnly<T extends object>(value: Partial<T> | undefined): Partial<T> {
  if (!value) return {};
  return Object.fromEntries(Object.entries(value).filter(([, v]) => v !== undefined)) as Partial<T>;
}
