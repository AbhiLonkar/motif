import type { PlainDate, WeekDay } from "@/lib/date";
import { toDate } from "@/lib/date";

/**
 * Locale data for calendars: which day the week starts on, which days are the weekend, month
 * and weekday names, and fully localized date labels.
 *
 * Everything comes from `Intl`, so names, digits (Arabic-Indic, Devanagari…) and word order
 * follow the locale without a translation table. Only the week-start / weekend data needs a
 * fallback, because `Intl.Locale#getWeekInfo` is newer than the rest.
 *
 * **Gregorian only.** Non-Gregorian calendar systems (Hijri, Hebrew, Japanese imperial era…)
 * are out of scope: the grid, the month lengths and the arithmetic in `@/lib/date` are all
 * Gregorian. Formatting still respects the locale's language, numerals and name forms, so an
 * `ar-EG` calendar shows Arabic month names and ٠-٩ digits over a Gregorian grid.
 */

/* -------------------------------------------------------------------------------------------------
 * Week info
 * -----------------------------------------------------------------------------------------------*/

export interface WeekInfo {
  /** 0 = Sunday … 6 = Saturday. */
  firstDay: WeekDay;
  /** Which days render as weekend (styling only; they stay selectable). */
  weekend: readonly WeekDay[];
}

/**
 * Regions whose week does not start on Monday, plus their weekends.
 *
 * Used only when `Intl.Locale#getWeekInfo` is missing (Firefox at time of writing). CLDR's
 * default is Monday with a Sat/Sun weekend, so this lists the exceptions rather than every
 * region. Keyed by region subtag.
 */
const WEEK_INFO_FALLBACK: Record<string, WeekInfo> = {
  // Sunday-start, Sat/Sun weekend.
  US: { firstDay: 0, weekend: [6, 0] },
  CA: { firstDay: 0, weekend: [6, 0] },
  JP: { firstDay: 0, weekend: [6, 0] },
  BR: { firstDay: 0, weekend: [6, 0] },
  MX: { firstDay: 0, weekend: [6, 0] },
  PH: { firstDay: 0, weekend: [6, 0] },
  KR: { firstDay: 0, weekend: [6, 0] },
  TW: { firstDay: 0, weekend: [6, 0] },
  ZA: { firstDay: 0, weekend: [6, 0] },
  IL: { firstDay: 0, weekend: [5, 6] },
  IN: { firstDay: 0, weekend: [0] },
  // Saturday-start, Friday/Saturday weekend (much of the Arabic-speaking world).
  EG: { firstDay: 6, weekend: [5, 6] },
  JO: { firstDay: 6, weekend: [5, 6] },
  KW: { firstDay: 6, weekend: [5, 6] },
  QA: { firstDay: 6, weekend: [5, 6] },
  IQ: { firstDay: 6, weekend: [5, 6] },
  LY: { firstDay: 6, weekend: [5, 6] },
  SY: { firstDay: 6, weekend: [5, 6] },
  // Saturday-start, Saturday/Sunday weekend: the UAE moved to a Sat/Sun weekend in 2022.
  AE: { firstDay: 6, weekend: [6, 0] },
  // Sunday-start, Friday/Saturday weekend.
  SA: { firstDay: 0, weekend: [5, 6] },
  // Saturday-start, Thursday/Friday weekend.
  AF: { firstDay: 6, weekend: [4, 5] },
  // Saturday-start, Friday-only weekend.
  IR: { firstDay: 6, weekend: [5] },
  // Friday-start.
  MV: { firstDay: 5, weekend: [5, 6] },
};

const DEFAULT_WEEK_INFO: WeekInfo = { firstDay: 1, weekend: [6, 0] };

const weekInfoCache = new Map<string, WeekInfo>();

/**
 * The locale's week start and weekend days.
 *
 * `getWeekInfo()` reports Monday as 1 … Sunday as 7 (ISO), which this converts to the 0-6
 * convention used everywhere else in the date code.
 */
export function getWeekInfo(locale?: string): WeekInfo {
  const key = locale ?? "";
  const cached = weekInfoCache.get(key);
  if (cached) return cached;

  const info = readWeekInfo(locale);
  weekInfoCache.set(key, info);
  return info;
}

interface IntlWeekInfo {
  firstDay: number;
  weekend: number[];
}

function readWeekInfo(locale?: string): WeekInfo {
  try {
    const resolved = new Intl.Locale(locale ?? resolvedLocale());
    // Chrome/Safari expose getWeekInfo(); some versions exposed a `weekInfo` getter instead.
    const candidate = resolved as Intl.Locale & {
      getWeekInfo?: () => IntlWeekInfo;
      weekInfo?: IntlWeekInfo;
    };
    const raw = candidate.getWeekInfo?.() ?? candidate.weekInfo;
    if (raw && typeof raw.firstDay === "number") {
      return {
        firstDay: isoToWeekDay(raw.firstDay),
        weekend: (raw.weekend ?? [6, 7]).map(isoToWeekDay),
      };
    }
    const region = resolved.region ?? regionOf(locale ?? resolvedLocale());
    const fallback = region ? WEEK_INFO_FALLBACK[region] : undefined;
    if (fallback) return fallback;
  } catch {
    // Invalid locale tag, or no Intl.Locale: fall through to the default.
  }
  const region = regionOf(locale ?? resolvedLocale());
  return (region ? WEEK_INFO_FALLBACK[region] : undefined) ?? DEFAULT_WEEK_INFO;
}

/** ISO day (Mon=1 … Sun=7) to the 0=Sunday convention. */
function isoToWeekDay(day: number): WeekDay {
  return (day % 7) as WeekDay;
}

function regionOf(locale: string): string | undefined {
  const parts = locale.split(/[-_]/);
  return parts.find((part) => /^[A-Z]{2}$/.test(part));
}

function resolvedLocale(): string {
  try {
    return new Intl.DateTimeFormat().resolvedOptions().locale;
  } catch {
    return "en-US";
  }
}

/** Convenience: just the week start, which is what the grid needs. */
export function getWeekStartsOn(locale?: string): WeekDay {
  return getWeekInfo(locale).firstDay;
}

/** Whether a date falls on the locale's weekend (for `data-weekend` styling). */
export function isWeekend(dayOfWeekIndex: WeekDay, locale?: string): boolean {
  return getWeekInfo(locale).weekend.includes(dayOfWeekIndex);
}

/* -------------------------------------------------------------------------------------------------
 * Formatters
 *
 * Intl formatters are expensive to construct (they load locale data), and a calendar formats
 * 42 days plus headings on every render. All of them are cached by their full option set.
 * -----------------------------------------------------------------------------------------------*/

const formatters = new Map<string, Intl.DateTimeFormat>();

function formatter(locale: string | undefined, options: Intl.DateTimeFormatOptions) {
  const key = `${locale ?? ""}|${JSON.stringify(options)}`;
  const cached = formatters.get(key);
  if (cached) return cached;
  const made = new Intl.DateTimeFormat(locale, options);
  formatters.set(key, made);
  return made;
}

/**
 * Formats a PlainDate.
 *
 * The date is converted to a UTC instant and formatted with `timeZone: "UTC"`, so the
 * formatter can never shift it into a neighbouring day — the usual cause of a calendar showing
 * the wrong weekday name.
 */
function format(date: PlainDate, locale: string | undefined, options: Intl.DateTimeFormatOptions) {
  return formatter(locale, { ...options, timeZone: "UTC" }).format(toDate(date));
}

export type NameWidth = "long" | "short" | "narrow";

/**
 * Month names, January first. `width` maps to Intl's `month` option.
 *
 * Built from a fixed reference year, so the names never depend on today's date.
 */
export function getMonthNames(locale?: string, width: NameWidth = "long"): string[] {
  return Array.from({ length: 12 }, (_, index) =>
    format({ year: 2021, month: index + 1, day: 1 }, locale, { month: width }),
  );
}

/**
 * Weekday names ordered from `weekStartsOn`, so they line up with the grid columns.
 *
 * 2021-08-01 was a Sunday, which anchors index 0 to Sunday before rotating.
 */
export function getWeekdayNames(
  locale?: string,
  width: NameWidth = "short",
  weekStartsOn: WeekDay = 0,
): string[] {
  return Array.from({ length: 7 }, (_, index) => {
    const offset = (index + weekStartsOn) % 7;
    return format({ year: 2021, month: 8, day: 1 + offset }, locale, { weekday: width });
  });
}

/** The full weekday name, used as the accessible name alongside the short column header. */
export function getWeekdayName(
  dayOfWeekIndex: WeekDay,
  locale?: string,
  width: NameWidth = "long",
): string {
  return format({ year: 2021, month: 8, day: 1 + dayOfWeekIndex }, locale, { weekday: width });
}

/**
 * A full spoken date: "Tuesday, 8 December 2026" / "mardi 8 décembre 2026".
 *
 * This is each day button's accessible name. The weekday is included because a bare number
 * ("8") tells a screen-reader user nothing about where they are in the grid.
 */
export function formatDateLabel(date: PlainDate, locale?: string): string {
  return format(date, locale, {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  });
}

/** The heading above a grid: "December 2026". */
export function formatMonthYear(date: PlainDate, locale?: string): string {
  return format(date, locale, { month: "long", year: "numeric" });
}

/**
 * The day number in the locale's numbering system ("8", "٨", "८").
 *
 * Uses `Intl.NumberFormat`, not `DateTimeFormat`: the latter adds the locale's day unit in
 * some languages ("8日" for ja-JP), which is right in a sentence but wrong in a grid cell that
 * is already labelled as a date. The accessible name (`formatDateLabel`) keeps the full form.
 */
export function formatDayNumber(date: PlainDate, locale?: string): string {
  return numberFormatter(locale).format(date.day);
}

/**
 * A year for the year grid, in the locale's digits but without era text or grouping
 * separators ("2026", not "2,026" or "令和8年").
 */
export function formatYear(year: number, locale?: string): string {
  return yearFormatter(locale).format(year);
}

/** A plain integer (week numbers) in the locale's numbering system. */
export function formatNumber(value: number, locale?: string): string {
  return numberFormatter(locale).format(value);
}

const yearFormatters = new Map<string, Intl.NumberFormat>();

function yearFormatter(locale?: string) {
  const key = locale ?? "";
  const cached = yearFormatters.get(key);
  if (cached) return cached;
  const made = new Intl.NumberFormat(locale, { useGrouping: false });
  yearFormatters.set(key, made);
  return made;
}

const numberFormatters = new Map<string, Intl.NumberFormat>();

function numberFormatter(locale?: string) {
  const key = locale ?? "";
  const cached = numberFormatters.get(key);
  if (cached) return cached;
  const made = new Intl.NumberFormat(locale);
  numberFormatters.set(key, made);
  return made;
}

/**
 * Whether a locale is written right-to-left.
 *
 * Prefers `getTextInfo()`; falls back to the known RTL language subtags, because the list is
 * short and stable.
 */
const RTL_LANGUAGES = new Set(["ar", "he", "fa", "ur", "ps", "sd", "ug", "yi", "dv", "ku"]);

export function isRTLLocale(locale?: string): boolean {
  try {
    const resolved = new Intl.Locale(locale ?? resolvedLocale());
    const candidate = resolved as Intl.Locale & {
      getTextInfo?: () => { direction?: string };
      textInfo?: { direction?: string };
    };
    const info = candidate.getTextInfo?.() ?? candidate.textInfo;
    if (info?.direction) return info.direction === "rtl";
    return RTL_LANGUAGES.has(resolved.language);
  } catch {
    const language = (locale ?? "").split(/[-_]/)[0] ?? "";
    return RTL_LANGUAGES.has(language.toLowerCase());
  }
}
