import {
  addDays,
  addMonths,
  addYears,
  parseISODate,
  startOfWeek,
  toEpochDay,
  type PlainDate,
  type WeekDay,
} from "@/lib/date";
import {
  MS_PER_DAY,
  MS_PER_HOUR,
  MS_PER_MINUTE,
  MS_PER_SECOND,
  dateTimeToUTCms,
  parseISODateTime,
  toPlainDate,
} from "@/lib/datetime";
import {
  fromEpochMs,
  instantFromISO,
  parseRFC9557,
  toEpochMs,
  toInstant,
  type ZonedDateTime,
} from "@/lib/timezone";

/**
 * Formatting and tick helpers for chart axes, tooltips, tables and summaries.
 *
 * - Numbers go through `Intl.NumberFormat`, memoized per locale + options (an axis formats
 *   dozens of values per render; constructing a formatter loads locale data).
 * - Ticks are "nice" (1 / 2 / 2.5 / 5 × 10ⁿ) and their **count follows the available space**,
 *   so labels never overlap: `tickCountForSize(px)`.
 * - Time values may be `PlainDate`, ISO strings, RFC 9557 strings, epoch ms or a
 *   `ZonedDateTime`. Plain values (no zone) are placed and formatted in UTC so no viewer's zone
 *   can shift a day; zoned values are formatted in their zone. Tick granularity (minute … year)
 *   is chosen from the range **and** the width. No `Date` is constructed in the maths.
 */

/* -------------------------------------------------------------------------------------------------
 * Numbers
 * -----------------------------------------------------------------------------------------------*/

/** A series' value format: `Intl.NumberFormat` options, or a function. */
export type ChartValueFormat = Intl.NumberFormatOptions | ((value: number) => string);

const numberFormats = new Map<string, Intl.NumberFormat>();

/** A memoized `Intl.NumberFormat`. Invalid options (an unknown currency) fall back to plain. */
export function getNumberFormat(locale?: string, options: Intl.NumberFormatOptions = {}) {
  const key = `${locale ?? ""}|${JSON.stringify(options)}`;
  let format = numberFormats.get(key);
  if (!format) {
    try {
      format = new Intl.NumberFormat(locale, options);
    } catch {
      format = new Intl.NumberFormat(locale);
    }
    numberFormats.set(key, format);
  }
  return format;
}

export function formatNumber(value: number, options?: Intl.NumberFormatOptions, locale?: string) {
  return Number.isFinite(value) ? getNumberFormat(locale, options).format(value) : "";
}

/** "1.2K", "3.4M" (locale-aware: "1,2 k" in fr, "1.2万" in ja). */
export function formatCompact(value: number, locale?: string, maximumFractionDigits = 1) {
  return formatNumber(value, { notation: "compact", maximumFractionDigits }, locale);
}

/** Currency, optionally compact ("$1.2K"). */
export function formatCurrency(
  value: number,
  currency: string,
  locale?: string,
  { compact = false }: { compact?: boolean } = {},
) {
  return formatNumber(
    value,
    compact
      ? { style: "currency", currency, notation: "compact", maximumFractionDigits: 1 }
      : { style: "currency", currency },
    locale,
  );
}

/** Percent of a **fraction** (0.42 → "42%"), the same convention as DataTable's percentColumn. */
export function formatPercent(value: number, locale?: string, maximumFractionDigits = 1) {
  return formatNumber(value, { style: "percent", maximumFractionDigits }, locale);
}

/** A value with a unit ("12 km/h", "3 GB"), falling back to "12 unit" for unknown units. */
export function formatUnit(
  value: number,
  unit: string,
  locale?: string,
  unitDisplay: "short" | "long" | "narrow" = "short",
) {
  if (!Number.isFinite(value)) return "";
  try {
    return new Intl.NumberFormat(locale, { style: "unit", unit, unitDisplay }).format(value);
  } catch {
    return `${formatNumber(value, undefined, locale)} ${unit}`;
  }
}

/** Builds a `(value) => string` from a series format. Non-finite values format as "". */
export function createValueFormatter(format?: ChartValueFormat, locale?: string) {
  if (typeof format === "function") {
    return (value: number) => (Number.isFinite(value) ? format(value) : "");
  }
  const nf = getNumberFormat(locale, format ?? { maximumFractionDigits: 2 });
  return (value: number) => (Number.isFinite(value) ? nf.format(value) : "");
}

/**
 * The tick formatter for an axis that shows a series with `format`: the same style, compacted
 * so ticks stay short ("$12,400.00" in the tooltip is "$12K" on the axis). A function format
 * is used as is.
 */
export function createAxisFormatter(format?: ChartValueFormat, locale?: string) {
  if (typeof format === "function") return createValueFormatter(format, locale);
  const base = format ?? {};
  if (base.style === "percent") {
    return createValueFormatter({ style: "percent", maximumFractionDigits: 0, ...pick(base) }, locale);
  }
  return createValueFormatter(
    { ...base, notation: "compact", maximumFractionDigits: 1, minimumFractionDigits: 0 },
    locale,
  );
}

function pick(options: Intl.NumberFormatOptions): Intl.NumberFormatOptions {
  const { maximumFractionDigits } = options;
  return maximumFractionDigits === undefined ? {} : { maximumFractionDigits };
}

/* -------------------------------------------------------------------------------------------------
 * Nice ticks
 * -----------------------------------------------------------------------------------------------*/

/** The 1 / 2 / 2.5 / 5 × 10ⁿ step closest to `span / count`. */
export function niceStep(span: number, count: number): number {
  if (!Number.isFinite(span) || span <= 0) return 1;
  const raw = span / Math.max(1, count);
  const power = 10 ** Math.floor(Math.log10(raw));
  const fraction = raw / power;
  const nice = fraction <= 1 ? 1 : fraction <= 2 ? 2 : fraction <= 2.5 ? 2.5 : fraction <= 5 ? 5 : 10;
  return nice * power;
}

/**
 * Nice tick values covering [min, max] with about `count` intervals. Equal or non-finite bounds
 * are widened instead of producing a zero-width axis (all-zero data gets 0…1).
 */
export function niceTicks(min: number, max: number, count = 5): number[] {
  let lo = Number.isFinite(min) ? min : 0;
  let hi = Number.isFinite(max) ? max : lo + 1;
  if (lo > hi) [lo, hi] = [hi, lo];
  if (lo === hi) {
    if (lo === 0) hi = 1;
    else if (lo > 0) lo = 0;
    else hi = 0;
  }
  const n = Number.isFinite(count) ? Math.min(Math.max(Math.round(count), 1), 20) : 5;
  const step = niceStep(hi - lo, n);
  const start = Math.floor(lo / step) * step;
  const end = Math.ceil(hi / step) * step;
  const ticks: number[] = [];
  // Rounding to the step's precision avoids 0.30000000000000004.
  const digits = Math.max(0, -Math.floor(Math.log10(step)) + 1);
  for (let v = start; v <= end + step / 2 && ticks.length < 50; v += step) {
    ticks.push(Number(v.toFixed(digits)));
  }
  return ticks;
}

/** [first, last] of `niceTicks`. */
export function niceDomain(min: number, max: number, count = 5): [number, number] {
  const ticks = niceTicks(min, max, count);
  return [ticks[0] ?? 0, ticks[ticks.length - 1] ?? 1];
}

/**
 * How many ticks fit along `lengthPx` with at least `minSpacingPx` between them (2–10).
 * Use the height for a value axis and the width for a horizontal one.
 */
export function tickCountForSize(lengthPx: number, minSpacingPx = 48): number {
  if (!Number.isFinite(lengthPx) || lengthPx <= 0) return 2;
  return Math.min(10, Math.max(2, Math.floor(lengthPx / Math.max(8, minSpacingPx)) + 1));
}

/* -------------------------------------------------------------------------------------------------
 * Category labels
 * -----------------------------------------------------------------------------------------------*/

/**
 * Approximate rendered width of `text` at `fontSizePx`, without touching the DOM (so it works
 * on the server and in tests). Average glyph ≈ 0.58em; wide scripts (CJK) count as 1em.
 */
export function estimateTextWidth(text: string, fontSizePx = 12): number {
  let em = 0;
  for (const ch of text) em += /[ᄀ-ᅟ⺀-꓏가-힣豈-﫿＀-￯]/.test(ch) ? 1 : 0.58;
  return em * fontSizePx;
}

function graphemes(text: string): string[] {
  const Segmenter = (Intl as { Segmenter?: typeof Intl.Segmenter }).Segmenter;
  if (Segmenter) {
    return Array.from(new Segmenter(undefined, { granularity: "grapheme" }).segment(text), (s) => s.segment);
  }
  return Array.from(text);
}

/**
 * Shortens `text` with an ellipsis to fit `maxWidthPx`. Cuts between graphemes (never inside
 * an emoji or a combining mark). Returns the text unchanged when it fits.
 */
export function truncateLabel(text: string, maxWidthPx: number, fontSizePx = 12): string {
  if (!Number.isFinite(maxWidthPx) || estimateTextWidth(text, fontSizePx) <= maxWidthPx) return text;
  const parts = graphemes(text);
  const ellipsis = "…";
  let out = "";
  for (const part of parts) {
    if (estimateTextWidth(out + part + ellipsis, fontSizePx) > maxWidthPx) break;
    out += part;
  }
  return out.trimEnd() + ellipsis;
}

export type CategoryLabelMode = "auto" | "truncate" | "angled" | "wrap";

/**
 * How to lay out category tick labels in `bandPx` per category:
 * - `horizontal` when the longest label fits,
 * - `angled` (-35°) when `mode` allows and an angled label fits the band,
 * - `truncate` otherwise; plus `interval` (show every n-th label) when even a truncated label of
 *   `minChars` would not fit.
 */
export function planCategoryLabels(
  labels: readonly string[],
  bandPx: number,
  { mode = "auto", fontSizePx = 12, minChars = 4, gapPx = 8 }: {
    mode?: CategoryLabelMode;
    fontSizePx?: number;
    minChars?: number;
    gapPx?: number;
  } = {},
): { layout: "horizontal" | "angled" | "truncate"; maxWidth: number; interval: number } {
  const widest = labels.reduce((w, l) => Math.max(w, estimateTextWidth(l, fontSizePx)), 0);
  const room = Math.max(0, bandPx - gapPx);
  if (widest <= room) return { layout: "horizontal", maxWidth: room, interval: 0 };
  if (mode === "angled" || mode === "auto") {
    // A -35° label needs about its height / sin(35°) of horizontal room per band.
    const angledNeed = (fontSizePx * 1.2) / Math.sin((35 * Math.PI) / 180);
    if (mode === "angled" || (bandPx >= angledNeed && widest <= 160)) {
      return { layout: "angled", maxWidth: 120, interval: bandPx >= angledNeed ? 0 : Math.ceil(angledNeed / Math.max(1, bandPx)) - 1 };
    }
  }
  const minWidth = estimateTextWidth("M".repeat(minChars), fontSizePx) * 0.8;
  const interval = room >= minWidth ? 0 : Math.ceil((minWidth + gapPx) / Math.max(1, bandPx)) - 1;
  return { layout: "truncate", maxWidth: Math.max(room * (interval + 1), minWidth), interval };
}

/* -------------------------------------------------------------------------------------------------
 * Time values
 * -----------------------------------------------------------------------------------------------*/

/** Anything a time axis accepts. */
export type ChartTimeValue = PlainDate | ZonedDateTime | string | number | Date;

export interface NormalizedTime {
  /** Epoch milliseconds (for plain values: the reading read as UTC). */
  ms: number;
  /** The zone to format in: the value's own, or "UTC" for plain values. */
  timeZone: string;
  /** True for values without a zone (PlainDate, "2026-03-08", "2026-03-08T09:00"). */
  plain: boolean;
  /** True when the value had no time of day. */
  dateOnly: boolean;
}

function isPlainDate(value: unknown): value is PlainDate {
  return (
    typeof value === "object" &&
    value !== null &&
    "year" in value &&
    "month" in value &&
    "day" in value &&
    !("hour" in value)
  );
}

function isZoned(value: unknown): value is ZonedDateTime {
  return typeof value === "object" && value !== null && "dateTime" in value && "timeZone" in value;
}

/**
 * Reads a time value. Returns `null` for anything unparseable (never guesses with
 * `Date.parse`). `fallbackTimeZone` applies to instants that carry no zone (epoch ms, "…Z").
 */
export function normalizeTime(value: unknown, fallbackTimeZone = "UTC"): NormalizedTime | null {
  if (value === null || value === undefined) return null;
  if (typeof value === "number") {
    return Number.isFinite(value) ? { ms: value, timeZone: fallbackTimeZone, plain: false, dateOnly: false } : null;
  }
  if (value instanceof Date) {
    const ms = value.getTime();
    return Number.isFinite(ms) ? { ms, timeZone: fallbackTimeZone, plain: false, dateOnly: false } : null;
  }
  if (isZoned(value)) {
    return { ms: toEpochMs(value), timeZone: value.timeZone, plain: false, dateOnly: false };
  }
  if (isPlainDate(value)) {
    return { ms: toEpochDay(value) * MS_PER_DAY, timeZone: "UTC", plain: true, dateOnly: true };
  }
  if (typeof value === "string") {
    const text = value.trim();
    const date = parseISODate(text);
    if (date) return { ms: toEpochDay(date) * MS_PER_DAY, timeZone: "UTC", plain: true, dateOnly: true };
    const dateTime = parseISODateTime(text);
    if (dateTime) return { ms: dateTimeToUTCms(dateTime), timeZone: "UTC", plain: true, dateOnly: false };
    if (text.includes("[")) {
      const zoned = parseRFC9557(text);
      if (zoned) return { ms: toEpochMs(zoned), timeZone: zoned.timeZone, plain: false, dateOnly: false };
    }
    const instant = instantFromISO(text);
    if (instant !== null) return { ms: instant, timeZone: fallbackTimeZone, plain: false, dateOnly: false };
  }
  return null;
}

/* -------------------------------------------------------------------------------------------------
 * Time ticks
 * -----------------------------------------------------------------------------------------------*/

export type TimeUnit = "second" | "minute" | "hour" | "day" | "week" | "month" | "year";

export interface TimeInterval {
  unit: TimeUnit;
  step: number;
}

const APPROX_MS: Record<TimeUnit, number> = {
  second: MS_PER_SECOND,
  minute: MS_PER_MINUTE,
  hour: MS_PER_HOUR,
  day: MS_PER_DAY,
  week: 7 * MS_PER_DAY,
  month: 30.44 * MS_PER_DAY,
  year: 365.25 * MS_PER_DAY,
};

const INTERVALS: TimeInterval[] = [
  ...[1, 5, 15, 30].map((step) => ({ unit: "second" as const, step })),
  ...[1, 5, 15, 30].map((step) => ({ unit: "minute" as const, step })),
  ...[1, 3, 6, 12].map((step) => ({ unit: "hour" as const, step })),
  ...[1, 2].map((step) => ({ unit: "day" as const, step })),
  { unit: "week", step: 1 },
  ...[1, 3, 6].map((step) => ({ unit: "month" as const, step })),
  ...[1, 2, 5, 10, 25, 50, 100].map((step) => ({ unit: "year" as const, step })),
];

/**
 * The finest interval that keeps at most `maxTicks` ticks over `spanMs`. Pick `maxTicks` from
 * the axis width (`tickCountForSize(width, 72)`), so a phone shows months where a desktop shows
 * weeks for the same data.
 */
export function chooseTimeInterval(spanMs: number, maxTicks: number): TimeInterval {
  const limit = Math.max(1, Math.floor(maxTicks));
  if (!Number.isFinite(spanMs) || spanMs <= 0) return { unit: "day", step: 1 };
  return (
    INTERVALS.find((i) => spanMs / (APPROX_MS[i.unit] * i.step) <= limit) ??
    { unit: "year", step: Math.ceil(spanMs / (APPROX_MS.year * limit)) }
  );
}

const MAX_TIME_TICKS = 200;

/**
 * Tick instants between `min` and `max`, aligned to calendar boundaries **in `timeZone`**
 * (midnights, first of month, 1 January). Day and longer steps walk the calendar (a month is a
 * month, a DST day is still one day); sub-day steps add exact time from an aligned start.
 */
export function timeTicks(
  min: number,
  max: number,
  { unit, step }: TimeInterval,
  { timeZone = "UTC", weekStartsOn = 1 }: { timeZone?: string; weekStartsOn?: WeekDay } = {},
): number[] {
  if (!Number.isFinite(min) || !Number.isFinite(max) || max < min) return [];
  const ticks: number[] = [];
  const wall = fromEpochMs(min, timeZone);

  if (unit === "second" || unit === "minute" || unit === "hour") {
    const size = APPROX_MS[unit] * step;
    const aligned = {
      ...wall,
      second: unit === "second" ? wall.second - (wall.second % step) : 0,
      minute: unit === "minute" ? wall.minute - (wall.minute % step) : unit === "hour" ? 0 : wall.minute,
      hour: unit === "hour" ? wall.hour - (wall.hour % step) : wall.hour,
      millisecond: 0,
    };
    let t = toInstant(aligned, timeZone).epochMs ?? min;
    while (t < min) t += size;
    for (; t <= max && ticks.length < MAX_TIME_TICKS; t += size) ticks.push(t);
    return ticks;
  }

  let date = toPlainDate(wall);
  if (unit === "week") date = startOfWeek(date, weekStartsOn);
  if (unit === "month") date = { year: date.year, month: date.month - ((date.month - 1) % step), day: 1 };
  if (unit === "year") date = { year: date.year - (((date.year % step) + step) % step), month: 1, day: 1 };
  const advance = (d: PlainDate) =>
    unit === "day" ? addDays(d, step) : unit === "week" ? addDays(d, 7 * step) : unit === "month" ? addMonths(d, step) : addYears(d, step);

  for (let guard = 0; guard < MAX_TIME_TICKS * 4 && ticks.length < MAX_TIME_TICKS; guard++) {
    const t = toInstant({ ...date, hour: 0, minute: 0, second: 0, millisecond: 0 }, timeZone).epochMs;
    if (t !== null) {
      if (t > max) break;
      if (t >= min) ticks.push(t);
    }
    date = advance(date);
  }
  return ticks;
}

const dateFormats = new Map<string, Intl.DateTimeFormat>();

function getDateFormat(locale: string | undefined, options: Intl.DateTimeFormatOptions) {
  const key = `${locale ?? ""}|${JSON.stringify(options)}`;
  let format = dateFormats.get(key);
  if (!format) {
    try {
      format = new Intl.DateTimeFormat(locale, options);
    } catch {
      format = new Intl.DateTimeFormat(locale, { ...options, timeZone: "UTC" });
    }
    dateFormats.set(key, format);
  }
  return format;
}

const TICK_OPTIONS: Record<TimeUnit, Intl.DateTimeFormatOptions> = {
  second: { hour: "numeric", minute: "2-digit", second: "2-digit" },
  minute: { hour: "numeric", minute: "2-digit" },
  hour: { hour: "numeric", minute: "2-digit" },
  day: { month: "short", day: "numeric" },
  week: { month: "short", day: "numeric" },
  month: { month: "short" },
  year: { year: "numeric" },
};

/**
 * A short, locale-aware tick label. `context` adds the larger unit where it changes: the first
 * tick and January show the year on a month axis ("Jan 2026"), midnight shows the date on an
 * hour axis.
 */
export function formatTimeTick(
  ms: number,
  unit: TimeUnit,
  { locale, timeZone = "UTC", previous }: { locale?: string; timeZone?: string; previous?: number } = {},
): string {
  if (!Number.isFinite(ms)) return "";
  const wall = fromEpochMs(ms, timeZone);
  const prev = previous === undefined ? undefined : fromEpochMs(previous, timeZone);
  let options = TICK_OPTIONS[unit];
  if (unit === "month" && (!prev || prev.year !== wall.year)) options = { month: "short", year: "numeric" };
  if ((unit === "day" || unit === "week") && prev && prev.year !== wall.year) {
    options = { month: "short", day: "numeric", year: "numeric" };
  }
  if ((unit === "hour" || unit === "minute") && (!prev || prev.day !== wall.day)) {
    options = { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" };
  }
  return getDateFormat(locale, { ...options, timeZone }).format(ms);
}

/** A full label for tooltips, tables and announcements, at the precision of `unit`. */
export function formatTimeLabel(
  ms: number,
  unit: TimeUnit,
  { locale, timeZone = "UTC" }: { locale?: string; timeZone?: string } = {},
): string {
  if (!Number.isFinite(ms)) return "";
  const options: Intl.DateTimeFormatOptions =
    unit === "year"
      ? { year: "numeric" }
      : unit === "month"
        ? { month: "long", year: "numeric" }
        : unit === "day" || unit === "week"
          ? { weekday: "short", day: "numeric", month: "short", year: "numeric" }
          : { day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit", ...(unit === "second" ? { second: "2-digit" } : {}) };
  // Zoned labels name the zone, so "09:00" is never ambiguous; plain ones must not.
  const withZone = timeZone !== "UTC" && (unit === "hour" || unit === "minute" || unit === "second");
  return getDateFormat(locale, { ...options, timeZone, ...(withZone ? { timeZoneName: "short" } : {}) }).format(ms);
}

/**
 * Everything a time axis needs from its values and width: the domain, aligned ticks, the
 * chosen unit, and formatters for ticks and full labels.
 */
export function createTimeAxis(
  values: readonly unknown[],
  {
    widthPx,
    locale,
    timeZone,
    minLabelSpacingPx = 72,
    weekStartsOn,
  }: {
    widthPx: number;
    locale?: string;
    timeZone?: string;
    minLabelSpacingPx?: number;
    weekStartsOn?: WeekDay;
  },
) {
  const times = values.map((v) => normalizeTime(v, timeZone)).filter((t): t is NormalizedTime => t !== null);
  const zone = timeZone ?? times.find((t) => !t.plain)?.timeZone ?? "UTC";
  // Plain values stay in UTC whatever the axis zone: they name a reading, not an instant.
  const formatZone = times.every((t) => t.plain) ? "UTC" : zone;
  const ms = times.map((t) => t.ms);
  const min = ms.length ? Math.min(...ms) : 0;
  const max = ms.length ? Math.max(...ms) : 0;
  const interval = chooseTimeInterval(max - min, tickCountForSize(widthPx, minLabelSpacingPx));
  // Daily data never needs sub-day ticks.
  const allDates = times.length > 0 && times.every((t) => t.dateOnly);
  const unitInterval =
    allDates && ["second", "minute", "hour"].includes(interval.unit) ? { unit: "day" as const, step: 1 } : interval;
  const ticks = timeTicks(min, max, unitInterval, { timeZone: formatZone, weekStartsOn });
  const labelUnit = timeLabelUnit(times, formatZone);
  return {
    domain: [min, max] as [number, number],
    ticks,
    unit: unitInterval.unit,
    /** The precision of full labels: from the data's own spacing, never from the axis width. */
    labelUnit,
    timeZone: formatZone,
    formatTick: (value: number, index?: number) =>
      formatTimeTick(value, unitInterval.unit, {
        locale,
        timeZone: formatZone,
        previous: index !== undefined && index > 0 ? ticks[index - 1] : undefined,
      }),
    formatLabel: (value: number) => formatTimeLabel(value, labelUnit, { locale, timeZone: formatZone }),
  };
}

/**
 * The precision a full label needs, from the values themselves: monthly dates ("2026-03-01",
 * "2026-04-01") read as "March 2026", yearly ones as "2026", other dates as a day, and instants
 * with their time (seconds when points are closer than a minute). A narrow axis showing month
 * ticks over daily data must still label each point with its day.
 */
export function timeLabelUnit(times: readonly NormalizedTime[], timeZone = "UTC"): TimeUnit {
  if (times.length === 0) return "day";
  const sorted = times.map((t) => t.ms).sort((a, b) => a - b);
  let resolution = Infinity;
  for (let i = 1; i < sorted.length; i++) {
    const gap = (sorted[i] as number) - (sorted[i - 1] as number);
    if (gap > 0 && gap < resolution) resolution = gap;
  }
  if (times.every((t) => t.dateOnly)) {
    const walls = times.map((t) => fromEpochMs(t.ms, timeZone));
    const firsts = walls.every((w) => w.day === 1);
    if (firsts && walls.every((w) => w.month === 1) && resolution >= 360 * MS_PER_DAY && resolution < Infinity) return "year";
    if (firsts && resolution >= 28 * MS_PER_DAY && resolution < Infinity) return "month";
    return "day";
  }
  return resolution < MS_PER_MINUTE ? "second" : "minute";
}
