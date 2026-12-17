import * as React from "react";
import { cn } from "@/lib/utils";
import { dataAttr, type SlotClassNames } from "@/lib/compose";
import { useControllableState } from "@/lib/use-controllable-state";
import { useLocale, useMessages, useResolvedLocale, useResolvedTimeZone, type Direction } from "@/lib/locale";
import {
  addDays,
  addMonths,
  clamp,
  compare,
  differenceInDays,
  fromEpochDay,
  isValid,
  parseISODate,
  startOfWeek,
  toEpochDay,
  toISODate,
  today as todayInZone,
  type DateRange,
  type PlainDate,
  type WeekDay,
} from "@/lib/date";
import {
  formatDateLabel,
  formatDayNumber,
  formatNumber,
  getMonthNames,
  getWeekdayName,
  getWeekdayNames,
  getWeekStartsOn,
} from "@/lib/date-locale";
import { ChartContainer, useChart, type ChartConfig, type ChartMessages } from "@/lib/chart-core";
import { createValueFormatter, type ChartValueFormat } from "@/lib/chart-format";
import { chartDevWarning, toChartNumber, type ChartRow } from "@/lib/chart-data";
import {
  DEFAULT_HEATMAP_MESSAGES,
  HEATMAP_CELL_FOCUS,
  HEATMAP_EXPORT_FORMATS,
  HEATMAP_INITIAL_SIZE,
  HEATMAP_NO_DATA,
  HEATMAP_SELECTED,
  HEATMAP_SR_ONLY,
  HeatmapBucketLegend,
  HeatmapTooltip,
  createBucketScale,
  readHeatmapKey,
  resolveRtl,
  useHeatmapScroller,
  type HeatmapBucketMode,
  type HeatmapBucketScale,
  type HeatmapChartProps,
  type HeatmapLegendSpecial,
  type HeatmapMessages,
  type HeatmapTooltipHandle,
} from "./heatmap";

/**
 * CalendarHeatmap: one cell per day, weeks as columns and weekdays as rows (the "contributions"
 * layout), on the date core.
 *
 * - **Dates are `PlainDate`s** (no `Date` in the maths, so no zone can shift a day). The range is
 *   the last 12 months ending at `today(timeZone)` by default, a calendar `year`, or `start` /
 *   `end`. The week start comes from the locale (`getWeekStartsOn`) unless `weekStartsOn` is set;
 *   month and weekday names come from `Intl`.
 * - **Data**: `{ date: PlainDate | "YYYY-MM-DD", value }[]`. Strings are parsed strictly
 *   (`"2026-02-30"` is dropped with a development warning); duplicate dates are summed; `null` is
 *   "no data". Days with no entry are zero (`missing="zero"`) or "no data" (`missing="no-data"`).
 * - **Colour**: a bucket scale (`quantize` / `quantile` / `thresholds`, see `createBucketScale`)
 *   over the sequential tokens, zero as its own level, "no data" as a dashed outline with its own
 *   label. The legend lists every level with its range.
 * - **Accessibility**: an APG data grid. One tab stop (the selected day, else the latest);
 *   ←/→ = previous / next week (flipped in RTL), ↑/↓ = previous / next day, Home / End = first /
 *   last day of the week, PageUp / PageDown = previous / next month (day clamped to the month,
 *   then to the range), Ctrl+Home / Ctrl+End = first / last day of the range, Enter / Space =
 *   `onCellClick`. Each day is labelled ("12 contributions on Tuesday, 8 December 2026"); days
 *   outside the range are padding, hidden from assistive tech and never focusable.
 *   Date-keyed navigation rather than `useRovingFocus`: ↑/↓ cross into the neighbouring week,
 *   Home / End / PageUp / PageDown are calendar operations, and padding cells must be skipped,
 *   none of which a list-order roving focus can express.
 * - **Mobile**: the grid scrolls horizontally inside the component, initially scrolled to the
 *   most recent week (to the visual left in RTL). Cell size and gap are CSS variables.
 */

/* -------------------------------------------------------------------------------------------------
 * Messages
 * -----------------------------------------------------------------------------------------------*/

export interface CalendarHeatmapSummaryParts {
  start: string;
  end: string;
  /** The formatted total ("1,204"). */
  total: string;
  /** Days in the range. */
  days: number;
  activeDays: number;
  activeDaysText: string;
  busiest: { date: string; valueText: string } | null;
  longestStreak: number;
  longestStreakText: string;
  /** Days with no data. */
  noDataDays: number;
}

export interface CalendarHeatmapMessages extends HeatmapMessages {
  /** The value column of the data table and CSV. */
  valueLabel: string;
  /** A value in words ("12 contributions"). Used by labels, tooltips and the legend. */
  valueText: (p: { value: number; formattedValue: string }) => string;
  /** A day's accessible name. */
  cellLabel: (p: { valueText: string; date: string; value: number }) => string;
  /** A day with no data. */
  noDataLabel: (p: { date: string }) => string;
  /** The (visually hidden) header of the weekday column. */
  weekdayHeader: string;
  /** A week column's (visually hidden) header. */
  weekHeader: (p: { month: string; day: string }) => string;
  keyboardHelp: (p: { clickable: boolean }) => string;
  summary: (p: CalendarHeatmapSummaryParts) => string;
}

const plural = (n: number, one: string, other: string) => (n === 1 ? one : other);

export const DEFAULT_CALENDAR_HEATMAP_MESSAGES: CalendarHeatmapMessages = {
  ...DEFAULT_HEATMAP_MESSAGES,
  valueLabel: "Value",
  valueText: ({ formattedValue }) => formattedValue,
  cellLabel: ({ valueText, date }) => `${valueText} on ${date}`,
  noDataLabel: ({ date }) => `No data on ${date}`,
  weekdayHeader: "Day of the week",
  weekHeader: ({ month, day }) => `Week of ${month} ${day}`,
  keyboardHelp: ({ clickable }) =>
    "Use Left and Right arrows to move by week, Up and Down by day, Home and End for the start and end of the week, Page Up and Page Down by month, and Control+Home and Control+End for the first and last day." +
    (clickable ? " Press Enter to open a day." : ""),
  summary: ({ start, end, total, activeDays, activeDaysText, busiest, longestStreak, longestStreakText }) =>
    `${start} to ${end}. Total ${total} over ${activeDaysText} active ${plural(activeDays, "day", "days")}.` +
    (busiest ? ` Busiest day: ${busiest.date}, ${busiest.valueText}.` : "") +
    ` Longest streak: ${longestStreakText} ${plural(longestStreak, "day", "days")}.`,
};

/* -------------------------------------------------------------------------------------------------
 * Types
 * -----------------------------------------------------------------------------------------------*/

export interface CalendarHeatmapDatum {
  date: PlainDate | string;
  value: number | null;
}

export type CalendarHeatmapMissing = "zero" | "no-data";
export type CalendarHeatmapWeekdayLabels = "all" | "alternate" | "none" | readonly WeekDay[];

export interface CalendarHeatmapCell {
  date: PlainDate;
  /** "YYYY-MM-DD". */
  iso: string;
  value: number | null;
  /** 0 = zero, 1…count = bucket, null = no data. */
  level: number | null;
  state: "value" | "no-data";
  /** The cell's accessible name. */
  label: string;
}

export type CalendarHeatmapSlot = "root" | "scroller" | "grid" | "monthLabel" | "weekdayLabel" | "cell" | "legend" | "tooltip";

export type CalendarHeatmapProps = HeatmapChartProps & {
  data?: readonly CalendarHeatmapDatum[];
  /** Custom range start (with `end`). */
  start?: PlainDate | string;
  /** Custom range end. Alone: the 12 months ending here. */
  end?: PlainDate | string;
  /** A calendar year (January to December; days after today are not part of the range). */
  year?: number;
  /** "Today" (default: `today(timeZone)`). */
  today?: PlainDate | string;
  /** The zone "today" is read in (prop, then LocaleProvider, then the host zone). */
  timeZone?: string;
  /** First row. Default: the locale's week start (prop, then LocaleProvider, then `Intl`). */
  weekStartsOn?: WeekDay;
  /** Days without an entry: zero (default) or "no data". */
  missing?: CalendarHeatmapMissing;
  bucket?: HeatmapBucketMode;
  /** Non-zero levels for `quantize` / `quantile`. Default 4. */
  buckets?: number;
  /** Breakpoints for `bucket="thresholds"` (hoist the array: it is a memo dependency). */
  thresholds?: readonly number[];
  /** Value format (`Intl.NumberFormatOptions` or a function). */
  format?: ChartValueFormat;
  weekdayLabels?: CalendarHeatmapWeekdayLabels;
  /** Month names above the week where each month starts. Default true. */
  monthLabels?: boolean;
  /** The selected day (controlled). Click / Enter selects. */
  selected?: PlainDate | null;
  defaultSelected?: PlainDate | null;
  onSelectedChange?: (date: PlainDate | null) => void;
  /** Click, Enter or Space on a day. */
  onCellClick?: (cell: CalendarHeatmapCell) => void;
  showLegend?: boolean;
  showTooltip?: boolean;
  /** Replace the tooltip's content. */
  renderTooltip?: (cell: CalendarHeatmapCell) => React.ReactNode;
  messages?: Partial<CalendarHeatmapMessages>;
  classNames?: SlotClassNames<CalendarHeatmapSlot>;
};

/* -------------------------------------------------------------------------------------------------
 * Model
 * -----------------------------------------------------------------------------------------------*/

/** Longest range drawn (10 years); longer ranges keep their most recent days. */
export const CALENDAR_HEATMAP_MAX_DAYS = 3660;

interface HeatmapDay extends CalendarHeatmapCell {
  dateLabel: string;
  valueText: string | null;
}

interface HeatmapWeek {
  key: string;
  monthLabel: string | null;
  header: string;
  /** Seven entries, one per row; null = padding (outside the range). */
  cells: (HeatmapDay | null)[];
}

function resolveDate(input: PlainDate | string | null | undefined): PlainDate | null {
  if (input === null || input === undefined) return null;
  if (typeof input === "string") return parseISODate(input);
  return isValid(input) ? input : null;
}

/**
 * The days drawn (`display`, whole weeks are added around it) and the days that are part of the
 * chart (`range`: focusable, labelled, summarised). They differ only for a `year` that includes
 * today: the grid shows the whole year, the range stops at today. `range` is null for a year
 * entirely in the future.
 */
export function resolveCalendarRange({
  start,
  end,
  year,
  today,
}: {
  start?: PlainDate | null;
  end?: PlainDate | null;
  year?: number;
  today: PlainDate;
}): { display: DateRange; range: DateRange | null } {
  if (year !== undefined) {
    if (Number.isInteger(year)) {
      const display = { start: { year, month: 1, day: 1 }, end: { year, month: 12, day: 31 } };
      if (compare(today, display.start) < 0) return { display, range: null };
      return { display, range: { start: display.start, end: clamp(today, display.start, display.end) } };
    }
    chartDevWarning(`CalendarHeatmap: year ${String(year)} is not an integer; showing the last 12 months.`);
  }
  let from = start ?? null;
  let to = end ?? null;
  if (from && to) {
    if (compare(from, to) > 0) [from, to] = [to, from];
  } else if (to) {
    from = addDays(addMonths(to, -12), 1);
  } else if (from) {
    to = compare(today, from) >= 0 ? today : addDays(addMonths(from, 12), -1);
  } else {
    to = today;
    from = addDays(addMonths(today, -12), 1);
  }
  if (differenceInDays(from, to) + 1 > CALENDAR_HEATMAP_MAX_DAYS) {
    chartDevWarning(`CalendarHeatmap: ranges are capped at ${CALENDAR_HEATMAP_MAX_DAYS} days; the earliest days are dropped.`);
    from = addDays(to, -(CALENDAR_HEATMAP_MAX_DAYS - 1));
  }
  const range = { start: from, end: to };
  return { display: range, range };
}

function weekdayVisible(labels: CalendarHeatmapWeekdayLabels, row: number, weekday: WeekDay) {
  if (labels === "all") return true;
  if (labels === "none") return false;
  if (labels === "alternate") return row % 2 === 1;
  return labels.includes(weekday);
}

/** Month labels need room: skip one whose next label starts fewer than this many weeks later. */
const MONTH_LABEL_MIN_WEEKS = 3;

interface CalendarModel {
  range: DateRange | null;
  days: HeatmapDay[];
  byIso: Map<string, HeatmapDay>;
  weeks: HeatmapWeek[];
  scale: HeatmapBucketScale;
  hasNoData: boolean;
  empty: boolean;
  tableRows: ChartRow[];
  summary: string;
  levelLabels: string[];
  zeroLabel: string;
}

function buildModel({
  data,
  display,
  range,
  weekStartsOn,
  locale,
  missing,
  bucket,
  buckets,
  thresholds,
  fmt,
  messages,
}: {
  data: readonly CalendarHeatmapDatum[] | undefined;
  display: DateRange;
  range: DateRange | null;
  weekStartsOn: WeekDay;
  locale: string | undefined;
  missing: CalendarHeatmapMissing;
  bucket: HeatmapBucketMode;
  buckets: number | undefined;
  thresholds: readonly number[] | undefined;
  fmt: (value: number) => string;
  messages: CalendarHeatmapMessages;
}): CalendarModel {
  // 1. Data by ISO date: strict parse, duplicates summed, explicit null kept as "no data".
  const values = new Map<string, number | null>();
  let invalid = 0;
  for (const entry of data ?? []) {
    const date = resolveDate(entry.date);
    if (!date) {
      invalid++;
      continue;
    }
    const iso = toISODate(date);
    const value = toChartNumber(entry.value);
    const prev = values.get(iso);
    if (value === null) {
      if (!values.has(iso)) values.set(iso, null);
    } else {
      values.set(iso, (prev ?? 0) + value);
    }
  }
  if (invalid > 0) chartDevWarning(`CalendarHeatmap: ignored ${invalid} entr${invalid === 1 ? "y" : "ies"} without a valid date.`);

  // 2. Days in the range.
  const days: HeatmapDay[] = [];
  let anyFinite = false;
  if (range) {
    const startEpoch = toEpochDay(range.start);
    const count = differenceInDays(range.start, range.end) + 1;
    for (let i = 0; i < count; i++) {
      const date = fromEpochDay(startEpoch + i);
      const iso = toISODate(date);
      const raw = values.get(iso);
      const value = raw === undefined ? (missing === "zero" ? 0 : null) : raw;
      if (raw !== undefined && raw !== null) anyFinite = true;
      days.push({ date, iso, value, level: null, state: value === null ? "no-data" : "value", label: "", dateLabel: "", valueText: null });
    }
  }

  // 3. Scale, labels.
  const scale = createBucketScale(
    days.map((d) => d.value),
    { mode: bucket, count: buckets, thresholds },
  );
  const byIso = new Map<string, HeatmapDay>();
  let total = 0;
  let activeDays = 0;
  let noDataDays = 0;
  let busiest: HeatmapDay | null = null;
  let streak = 0;
  let longestStreak = 0;
  for (const day of days) {
    day.level = scale.levelOf(day.value);
    day.dateLabel = formatDateLabel(day.date, locale);
    if (day.value === null) {
      day.label = messages.noDataLabel({ date: day.dateLabel });
      noDataDays++;
      streak = 0;
    } else {
      day.valueText = messages.valueText({ value: day.value, formattedValue: fmt(day.value) });
      day.label = messages.cellLabel({ valueText: day.valueText, date: day.dateLabel, value: day.value });
      total += day.value;
      if (day.value > 0) {
        activeDays++;
        streak++;
        if (streak > longestStreak) longestStreak = streak;
        if (!busiest || day.value > (busiest.value ?? 0)) busiest = day;
      } else {
        streak = 0;
      }
    }
    byIso.set(day.iso, day);
  }

  // 4. Weeks (columns) with month labels.
  const gridStart = startOfWeek(display.start, weekStartsOn);
  const weekCount = differenceInDays(gridStart, startOfWeek(display.end, weekStartsOn)) / 7 + 1;
  const monthNames = getMonthNames(locale, "short");
  const gridEpoch = toEpochDay(gridStart);
  const displayStart = toEpochDay(display.start);
  const displayEnd = toEpochDay(display.end);
  const monthStarts: (number | null)[] = [];
  const weeks: HeatmapWeek[] = [];
  for (let w = 0; w < weekCount; w++) {
    const cells: (HeatmapDay | null)[] = [];
    let monthStart: number | null = null;
    for (let r = 0; r < 7; r++) {
      const epoch = gridEpoch + w * 7 + r;
      const date = fromEpochDay(epoch);
      if (epoch >= displayStart && epoch <= displayEnd && date.day === 1) monthStart = date.month;
      cells.push(byIso.get(toISODate(date)) ?? null);
    }
    monthStarts.push(monthStart);
    const first = fromEpochDay(Math.max(gridEpoch + w * 7, displayStart));
    weeks.push({
      key: toISODate(fromEpochDay(gridEpoch + w * 7)),
      monthLabel: null,
      header: messages.weekHeader({ month: monthNames[first.month - 1] ?? "", day: formatDayNumber(first, locale) }),
      cells,
    });
  }
  const labelled = monthStarts.flatMap((m, w) => (m === null ? [] : [w]));
  for (let i = 0; i < labelled.length; i++) {
    const w = labelled[i] as number;
    const next = labelled[i + 1] ?? weekCount;
    const week = weeks[w];
    if (week && next - w >= MONTH_LABEL_MIN_WEEKS - (i === labelled.length - 1 ? 1 : 0)) {
      week.monthLabel = monthNames[(monthStarts[w] as number) - 1] ?? null;
    }
  }
  // The first column names its month too when the next label is far enough away.
  const firstWeek = weeks[0];
  if (firstWeek && monthStarts[0] === null && (labelled[0] ?? weekCount) >= MONTH_LABEL_MIN_WEEKS) {
    firstWeek.monthLabel = monthNames[display.start.month - 1] ?? null;
  }

  // 5. Summary, legend labels, table rows.
  const empty = !range || days.length === 0 || !anyFinite;
  const summary =
    range && !empty
      ? messages.summary({
          start: formatDateLabel(range.start, locale),
          end: formatDateLabel(range.end, locale),
          total: fmt(total),
          days: days.length,
          activeDays,
          activeDaysText: formatNumber(activeDays, locale),
          busiest: busiest ? { date: busiest.dateLabel, valueText: busiest.valueText ?? "" } : null,
          longestStreak,
          longestStreakText: formatNumber(longestStreak, locale),
          noDataDays,
        })
      : "";
  const levelLabels = scale.buckets.map((b) =>
    messages.levelLabel({
      level: b.level,
      count: scale.buckets.length,
      range: b.min === null || b.max === null ? messages.bucketEmpty : messages.bucketRange({ min: fmt(b.min), max: fmt(b.max) }),
    }),
  );
  return {
    range,
    days,
    byIso,
    weeks,
    scale,
    hasNoData: noDataDays > 0,
    empty,
    tableRows: days.map((d) => ({ date: d.iso, value: d.value })),
    summary,
    levelLabels,
    zeroLabel: messages.valueText({ value: 0, formattedValue: fmt(0) }),
  };
}

function toCell(day: HeatmapDay): CalendarHeatmapCell {
  return { date: day.date, iso: day.iso, value: day.value, level: day.level, state: day.state, label: day.label };
}

/* -------------------------------------------------------------------------------------------------
 * CalendarHeatmap
 * -----------------------------------------------------------------------------------------------*/

const EMPTY_ROWS: ChartRow[] = [];

/** Default CSS variables (declared early in the root's classes, so a consumer's className wins). */
const CALENDAR_HEATMAP_VARS = [
  "[--heatmap-cell-size:0.75rem]",
  "[--heatmap-cell-gap:3px]",
  "[--heatmap-cell-radius:max(0px,calc(var(--radius)_-_8px))]",
  "[--heatmap-zero-color:var(--color-muted)]",
  "[--heatmap-scale-start:var(--chart-sequential-start)]",
  "[--heatmap-scale-end:var(--chart-sequential-end)]",
];

/**
 * A calendar heatmap inside ChartContainer (caption, states, data-table fallback, CSV export).
 *
 * CSS variables: `--heatmap-cell-size` (0.75rem), `--heatmap-cell-gap` (3px),
 * `--heatmap-cell-radius` (`--radius` − 8px, never negative), `--heatmap-zero-color`
 * (`--color-muted`), `--heatmap-scale-start` / `--heatmap-scale-end` (the sequential tokens).
 */
export function CalendarHeatmap({
  data,
  start,
  end,
  year,
  today: todayProp,
  timeZone: timeZoneProp,
  weekStartsOn: weekStartsOnProp,
  missing = "zero",
  bucket = "quantize",
  buckets,
  thresholds,
  format,
  weekdayLabels = "alternate",
  monthLabels = true,
  selected: selectedProp,
  defaultSelected,
  onSelectedChange,
  onCellClick,
  showLegend = true,
  showTooltip = true,
  renderTooltip,
  messages: messageOverrides,
  classNames,
  chartMessages,
  chartClassNames,
  summary: summaryProp,
  empty: emptyProp,
  status,
  locale: localeProp,
  dir: dirProp,
  className,
  ...props
}: CalendarHeatmapProps) {
  const messages = useMessages(DEFAULT_CALENDAR_HEATMAP_MESSAGES, messageOverrides);
  const locale = useResolvedLocale(localeProp);
  const timeZone = useResolvedTimeZone(timeZoneProp);
  const localeConfig = useLocale();
  const declaredDir: Direction | undefined = dirProp ?? localeConfig.dir;
  const weekStartsOn: WeekDay = weekStartsOnProp ?? localeConfig.weekStartsOn ?? getWeekStartsOn(locale);

  const today = resolveDate(todayProp) ?? todayInZone(timeZone);
  const startDate = resolveDate(start);
  const endDate = resolveDate(end);
  // Memo keys are strings, so a new-but-equal PlainDate object doesn't rebuild the model.
  const todayIso = toISODate(today);
  const startIso = startDate ? toISODate(startDate) : null;
  const endIso = endDate ? toISODate(endDate) : null;
  const { display, range } = React.useMemo(
    () =>
      resolveCalendarRange({
        start: startIso ? parseISODate(startIso) : null,
        end: endIso ? parseISODate(endIso) : null,
        year,
        today: parseISODate(todayIso) ?? { year: 1970, month: 1, day: 1 },
      }),
    [startIso, endIso, year, todayIso],
  );

  const fmt = React.useMemo(() => createValueFormatter(format, locale), [format, locale]);
  const model = React.useMemo(
    () => buildModel({ data, display, range, weekStartsOn, locale, missing, bucket, buckets, thresholds, fmt, messages }),
    [data, display, range, weekStartsOn, locale, missing, bucket, buckets, thresholds, fmt, messages],
  );

  const [selected, setSelected] = useControllableState<PlainDate | null>({
    value: selectedProp,
    defaultValue: defaultSelected ?? null,
    onChange: onSelectedChange,
  });
  const selectable = selectedProp !== undefined || defaultSelected !== undefined || onSelectedChange !== undefined;
  const selectedIso = selected && isValid(selected) ? toISODate(selected) : null;

  const activate = (day: HeatmapDay) => {
    if (selectable) setSelected(day.date);
    onCellClick?.(toCell(day));
  };

  const config = React.useMemo<ChartConfig>(() => ({ value: { label: messages.valueLabel, format } }), [messages.valueLabel, format]);
  const formatCategory = React.useCallback((_value: unknown, _row: ChartRow, index: number) => model.days[index]?.dateLabel ?? "", [model]);
  const help = messages.keyboardHelp({ clickable: Boolean(onCellClick) || selectable });
  const containerMessages = React.useMemo<Partial<ChartMessages>>(() => ({ keyboardHelp: () => help, ...chartMessages }), [help, chartMessages]);

  const isEmpty = emptyProp ?? model.empty;
  const summaryText = typeof summaryProp === "string" ? summaryProp : summaryProp ? summaryProp(model.summary) : model.summary;
  const drawn = status !== "loading" && !isEmpty && status !== "error";

  const legendLevels = [
    { key: "zero", color: model.scale.zero.color, label: model.zeroLabel },
    ...model.scale.buckets.map((b, i) => ({ key: String(b.level), color: b.color, label: model.levelLabels[i] ?? "" })),
  ];
  const specials: HeatmapLegendSpecial[] = model.hasNoData ? [{ key: "no-data", kind: "no-data", label: messages.noData }] : [];

  return (
    <ChartContainer
      {...props}
      status={status}
      locale={localeProp}
      dir={dirProp}
      config={config}
      data={isEmpty ? EMPTY_ROWS : model.tableRows}
      categoryKey="date"
      formatCategory={formatCategory}
      kind="heatmap"
      interaction="custom"
      height="auto"
      initialSize={HEATMAP_INITIAL_SIZE}
      exportFormats={HEATMAP_EXPORT_FORMATS}
      summary={summaryText}
      empty={isEmpty}
      messages={containerMessages}
      classNames={chartClassNames}
      legend={
        showLegend ? (
          <HeatmapBucketLegend levels={legendLevels} specials={specials} messages={messages} className={classNames?.legend} />
        ) : undefined
      }
      className={cn(CALENDAR_HEATMAP_VARS, drawn ? "[--chart-min-height:0px]" : "[--chart-min-height:9rem]", className)}
    >
      <CalendarHeatmapGrid
        model={model}
        locale={locale}
        weekStartsOn={weekStartsOn}
        weekdayLabels={weekdayLabels}
        monthLabels={monthLabels}
        selectedIso={selectedIso}
        selectable={selectable}
        clickable={Boolean(onCellClick) || selectable}
        todayIso={todayIso}
        dir={declaredDir}
        onActivate={activate}
        showTooltip={showTooltip}
        renderTooltip={renderTooltip}
        messages={messages}
        classNames={classNames}
      />
    </ChartContainer>
  );
}

/* -------------------------------------------------------------------------------------------------
 * Grid
 * -----------------------------------------------------------------------------------------------*/

function CalendarHeatmapGrid({
  model,
  locale,
  weekStartsOn,
  weekdayLabels,
  monthLabels,
  selectedIso,
  selectable,
  clickable,
  todayIso,
  dir,
  onActivate,
  showTooltip,
  renderTooltip,
  messages,
  classNames,
}: {
  model: CalendarModel;
  locale: string | undefined;
  weekStartsOn: WeekDay;
  weekdayLabels: CalendarHeatmapWeekdayLabels;
  monthLabels: boolean;
  selectedIso: string | null;
  selectable: boolean;
  clickable: boolean;
  todayIso: string;
  dir: Direction | undefined;
  onActivate: (day: HeatmapDay) => void;
  showTooltip: boolean;
  renderTooltip?: (cell: CalendarHeatmapCell) => React.ReactNode;
  messages: CalendarHeatmapMessages;
  classNames?: SlotClassNames<CalendarHeatmapSlot>;
}) {
  const { ids } = useChart();
  const [focusIso, setFocusIso] = React.useState<string | null>(null);
  const pendingFocus = React.useRef<string | null>(null);
  const gridRef = React.useRef<HTMLTableElement>(null);
  const tooltipRef = React.useRef<HeatmapTooltipHandle>(null);
  const range = model.range;
  const scrollKey = range ? `${toISODate(range.start)}/${toISODate(range.end)}` : "none";
  const scroller = useHeatmapScroller({ scrollKey, dir, scrollToEnd: true });

  // The tab stop is derived during render, so a day that left the range can't keep it.
  const inRange = (iso: string | null) => (iso !== null && model.byIso.has(iso) ? iso : null);
  const tabStop = inRange(focusIso) ?? inRange(selectedIso) ?? (range ? toISODate(range.end) : null);

  React.useLayoutEffect(() => {
    const iso = pendingFocus.current;
    if (iso === null) return;
    const cell = gridRef.current?.querySelector<HTMLElement>(`[data-date="${iso}"]`);
    if (!cell) return;
    pendingFocus.current = null;
    cell.focus();
  });

  const weekdayNames = getWeekdayNames(locale, "short", weekStartsOn);
  const rows = Array.from({ length: 7 }, (_, r) => {
    const weekday = ((weekStartsOn + r) % 7) as WeekDay;
    return { weekday, short: weekdayNames[r] ?? "", long: getWeekdayName(weekday, locale), visible: weekdayVisible(weekdayLabels, r, weekday) };
  });
  const showWeekdayColumn = weekdayLabels !== "none";

  const tooltipContent = (day: HeatmapDay) => {
    if (renderTooltip) return renderTooltip(toCell(day));
    return (
      <>
        <span className="font-medium text-foreground">{day.dateLabel}</span>
        <span>{day.valueText ?? messages.noData}</span>
        {day.level !== null && day.level > 0 && <span className="text-muted-foreground">{model.levelLabels[day.level - 1]}</span>}
      </>
    );
  };

  const cellFromEvent = (target: EventTarget | null) => {
    const cell = target instanceof Element ? target.closest<HTMLElement>("td[data-date]") : null;
    const day = cell?.dataset.date ? model.byIso.get(cell.dataset.date) : undefined;
    return cell && day ? { cell, day } : null;
  };

  const showFor = (cell: HTMLElement, day: HeatmapDay) => {
    if (showTooltip) tooltipRef.current?.show(cell, tooltipContent(day));
  };

  const focusDay = (iso: string) => {
    if (iso === tabStop) {
      gridRef.current?.querySelector<HTMLElement>(`[data-date="${iso}"]`)?.focus();
      return;
    }
    pendingFocus.current = iso;
    setFocusIso(iso);
  };

  const onKeyDown = (event: React.KeyboardEvent<HTMLTableElement>) => {
    if (event.defaultPrevented || !range || tabStop === null) return;
    const intent = readHeatmapKey(event, resolveRtl(dir, event.currentTarget));
    const current = model.byIso.get(tabStop);
    if (!intent || !current) return;
    if (intent.type === "activate") {
      event.preventDefault();
      onActivate(current);
      return;
    }
    let next: PlainDate;
    switch (intent.type) {
      case "move":
        // Columns are weeks, rows are days.
        next = addDays(current.date, intent.dx * 7 + intent.dy);
        break;
      case "lineStart":
        next = startOfWeek(current.date, weekStartsOn);
        break;
      case "lineEnd":
        next = addDays(startOfWeek(current.date, weekStartsOn), 6);
        break;
      case "first":
        next = range.start;
        break;
      case "last":
        next = range.end;
        break;
      case "page":
        // addMonths clamps the day to the target month (31 March → 28 February).
        next = addMonths(current.date, intent.delta);
        break;
    }
    event.preventDefault();
    focusDay(toISODate(clamp(next, range.start, range.end)));
  };

  return (
    <div data-slot="calendar-heatmap" className={cn("relative min-w-0", classNames?.root)}>
      <div
        ref={scroller.ref}
        data-slot="calendar-heatmap-scroller"
        data-overflowing={dataAttr(scroller.overflowing)}
        {...(scroller.overflowing ? { role: "region", "aria-label": messages.scrollRegion } : {})}
        className={cn("max-w-full overflow-x-auto overscroll-x-contain p-0.5", classNames?.scroller)}
      >
        <table
          ref={gridRef}
          role="grid"
          aria-labelledby={ids.title}
          aria-describedby={`${ids.summary} ${ids.help}`}
          aria-readonly="true"
          data-slot="calendar-heatmap-grid"
          className={cn("w-max border-separate border-spacing-(--heatmap-cell-gap) text-xs", classNames?.grid)}
          onKeyDown={onKeyDown}
          onFocus={(event) => {
            const hit = cellFromEvent(event.target);
            if (!hit) return;
            if (hit.day.iso !== focusIso) setFocusIso(hit.day.iso);
            showFor(hit.cell, hit.day);
          }}
          onBlur={(event) => {
            if (!event.currentTarget.contains(event.relatedTarget as Node | null)) tooltipRef.current?.hide();
          }}
          onPointerOver={(event) => {
            if (event.pointerType === "touch") return;
            const hit = cellFromEvent(event.target);
            if (hit) showFor(hit.cell, hit.day);
          }}
          onPointerLeave={(event) => {
            const active = typeof document !== "undefined" ? document.activeElement : null;
            const hit = active && event.currentTarget.contains(active) ? cellFromEvent(active) : null;
            if (hit) showFor(hit.cell, hit.day);
            else tooltipRef.current?.hide();
          }}
          onClick={(event) => {
            const hit = cellFromEvent(event.target);
            if (hit) onActivate(hit.day);
          }}
        >
          <thead>
            <tr>
              <th scope="col" className={cn("p-0", !showWeekdayColumn && "w-0")}>
                <span className={HEATMAP_SR_ONLY}>{messages.weekdayHeader}</span>
              </th>
              {model.weeks.map((week) => (
                <th
                  key={week.key}
                  scope="col"
                  data-slot="calendar-heatmap-month"
                  className={cn("relative h-4 p-0 text-start align-bottom text-[0.6875rem] leading-none font-normal text-muted-foreground", classNames?.monthLabel)}
                >
                  <span className={HEATMAP_SR_ONLY}>{week.header}</span>
                  {monthLabels && week.monthLabel && (
                    <span aria-hidden className="absolute start-0 bottom-0.5 whitespace-nowrap">
                      {week.monthLabel}
                    </span>
                  )}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row, r) => (
              <tr key={row.weekday}>
                <th
                  scope="row"
                  data-slot="calendar-heatmap-weekday"
                  className={cn(
                    "p-0 pe-1 text-end align-middle text-[0.625rem] leading-none font-normal whitespace-nowrap text-muted-foreground",
                    !showWeekdayColumn && "w-0 pe-0",
                    classNames?.weekdayLabel,
                  )}
                >
                  {row.visible && <span aria-hidden>{row.short}</span>}
                  <span className={HEATMAP_SR_ONLY}>{row.long}</span>
                </th>
                {model.weeks.map((week) => {
                  const day = week.cells[r];
                  if (!day) {
                    return <td key={week.key} aria-hidden="true" data-slot="calendar-heatmap-pad" className="size-(--heatmap-cell-size) p-0" />;
                  }
                  const isSelected = day.iso === selectedIso;
                  return (
                    <td
                      key={week.key}
                      tabIndex={day.iso === tabStop ? 0 : -1}
                      aria-label={day.label}
                      aria-selected={selectable ? isSelected : undefined}
                      data-slot="calendar-heatmap-cell"
                      data-date={day.iso}
                      data-level={day.level ?? undefined}
                      data-state={day.state}
                      data-selected={dataAttr(isSelected)}
                      data-today={dataAttr(day.iso === todayIso)}
                      className={cn(
                        "size-(--heatmap-cell-size) min-w-(--heatmap-cell-size) rounded-(--heatmap-cell-radius) p-0",
                        HEATMAP_CELL_FOCUS,
                        HEATMAP_SELECTED,
                        day.value === null && HEATMAP_NO_DATA,
                        clickable && "cursor-pointer",
                        classNames?.cell,
                      )}
                      style={day.level === null ? undefined : { background: model.scale.colorOf(day.level) }}
                    />
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <HeatmapTooltip ref={tooltipRef} className={classNames?.tooltip} />
    </div>
  );
}
