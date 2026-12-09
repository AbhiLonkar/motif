/**
 * A plain calendar date: year, month and day, with no time and no time zone.
 *
 * Why not `Date`? A `Date` is an instant in time, so every calendar operation has to pick a
 * time zone, and the answer changes with it: "2026-03-08 + 1 day" is 24 hours in UTC but 23 or
 * 25 across a DST boundary, and `new Date("2026-03-08")` is parsed as UTC midnight, which is
 * already the 7th in New York. Those off-by-one bugs are the single most common source of
 * calendar defects. A plain record has no such ambiguity: adding a day changes a number.
 *
 * The shape matches `Temporal.PlainDate` ({ year, month, day }, month 1-based), so this maps
 * 1:1 onto Temporal once it ships, and onto ISO "YYYY-MM-DD" strings for transport. There is
 * no date library dependency.
 *
 * `Date` appears only at the boundaries — `today()`, `fromDate()` and `toDate()` (plus the
 * private `zoneOffsetMs` helper `toDate` uses) — and nowhere in calendar logic. `date.test.ts`
 * enforces this with a Proxy over the `Date` constructor that asserts zero constructions
 * during the pure operations.
 */
export interface PlainDate {
  year: number;
  /** 1-12. January is 1, matching ISO and Temporal (NOT JavaScript's 0-based months). */
  month: number;
  /** 1-31. */
  day: number;
}

/** A half-open or closed span of dates. `end` may be before `start` until normalized. */
export interface DateRange {
  start: PlainDate;
  end: PlainDate;
}

/** 0 = Sunday … 6 = Saturday, matching `Date#getDay` and `Intl` week data. */
export type WeekDay = 0 | 1 | 2 | 3 | 4 | 5 | 6;

/* -------------------------------------------------------------------------------------------------
 * Construction and validation
 * -----------------------------------------------------------------------------------------------*/

/** Builds a date without validating it. Use `isValid` when the parts come from user input. */
export function plainDate(year: number, month: number, day: number): PlainDate {
  return { year, month, day };
}

/**
 * True when the parts describe a real date. Rejects month 13, day 0, 31 April and 29 February
 * in a common year, and any non-integer or non-finite number.
 */
export function isValid(date: PlainDate | null | undefined): date is PlainDate {
  if (!date) return false;
  const { year, month, day } = date;
  if (!Number.isInteger(year) || !Number.isInteger(month) || !Number.isInteger(day)) return false;
  if (month < 1 || month > 12) return false;
  if (day < 1) return false;
  return day <= daysInMonth(year, month);
}

/** Days in a month, 1-based (`daysInMonth(2024, 2)` is 29). */
export function daysInMonth(year: number, month: number): number {
  if (month === 2) return isLeapYear(year) ? 29 : 28;
  return month === 4 || month === 6 || month === 9 || month === 11 ? 30 : 31;
}

/** Proleptic Gregorian leap years: 2024 yes, 1900 no, 2000 yes. */
export function isLeapYear(year: number): boolean {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

/* -------------------------------------------------------------------------------------------------
 * ISO strings
 * -----------------------------------------------------------------------------------------------*/

const ISO_DATE = /^(-?\d{4,6})-(\d{2})-(\d{2})$/;

/** "2026-12-08". Years outside 0000-9999 get an explicit sign, as ISO 8601 requires. */
export function toISODate(date: PlainDate): string {
  const year =
    date.year < 0
      ? `-${String(Math.abs(date.year)).padStart(6, "0")}`
      : date.year > 9999
        ? `+${String(date.year).padStart(6, "0")}`
        : String(date.year).padStart(4, "0");
  return `${year}-${String(date.month).padStart(2, "0")}-${String(date.day).padStart(2, "0")}`;
}

/**
 * Strict ISO parse: returns `null` for anything that isn't exactly "YYYY-MM-DD" naming a real
 * date. "2026-02-30" is null, not a silently rolled-over 2 March — a picker that accepts a
 * date the user never chose is worse than one that rejects the input.
 */
export function parseISODate(value: string | null | undefined): PlainDate | null {
  if (typeof value !== "string") return null;
  const match = ISO_DATE.exec(value.trim());
  if (!match) return null;
  const date = {
    year: Number(match[1]),
    month: Number(match[2]),
    day: Number(match[3]),
  };
  return isValid(date) ? date : null;
}

/* -------------------------------------------------------------------------------------------------
 * Boundaries: the only places a JS Date is allowed
 * -----------------------------------------------------------------------------------------------*/

/**
 * Reads the calendar date an instant falls on, in a given time zone.
 *
 * Done with `Intl.DateTimeFormat` rather than `getFullYear()` so the zone is explicit: the
 * host's zone is a default, never an assumption.
 */
export function fromDate(date: Date, timeZone?: string): PlainDate {
  const parts = partsFormatter(timeZone).formatToParts(date);
  const read = (type: Intl.DateTimeFormatPartTypes) =>
    Number(parts.find((part) => part.type === type)?.value ?? Number.NaN);
  const era = parts.find((part) => part.type === "era")?.value;
  const year = read("year");
  return {
    // "BC"/"B" means year N is the astronomical year 1-N (1 BC is year 0).
    year: era === "BC" || era === "B" ? 1 - year : year,
    month: read("month"),
    day: read("day"),
  };
}

/**
 * The instant at the start of this calendar day in a time zone (UTC midnight when omitted).
 *
 * Only for talking to APIs that want a `Date`. Never call this and then do calendar maths on
 * the result — that is exactly the bug this module exists to prevent.
 */
export function toDate(date: PlainDate, timeZone?: string): Date {
  const utc = Date.UTC(date.year, date.month - 1, date.day);
  // Date.UTC maps years 0-99 to 1900-1999; undo that for the few callers who need year 42.
  const base = new Date(utc);
  if (date.year >= 0 && date.year <= 99) base.setUTCFullYear(date.year);
  if (timeZone === undefined) return base;
  // Shift so the wall clock in `timeZone` reads midnight. The zone's offset is found by asking
  // what UTC time the instant displays as there; subtracting it moves the instant back onto
  // local midnight. Offsets are not whole days (Tokyo +9h, Kathmandu +5:45), so this works in
  // milliseconds, and it is applied twice because the offset itself can differ on the other
  // side of a DST boundary.
  let instant = base.getTime() - zoneOffsetMs(base, timeZone);
  instant = base.getTime() - zoneOffsetMs(new Date(instant), timeZone);
  return new Date(instant);
}

/**
 * How far ahead of UTC a zone is at a given instant, in milliseconds.
 *
 * Derived by formatting the instant in that zone and reading the wall-clock parts back as if
 * they were UTC: the difference between that and the real instant is the offset.
 */
function zoneOffsetMs(instant: Date, timeZone: string): number {
  const parts = offsetFormatter(timeZone).formatToParts(instant);
  const read = (type: Intl.DateTimeFormatPartTypes) =>
    Number(parts.find((part) => part.type === type)?.value ?? "0");
  const era = parts.find((part) => part.type === "era")?.value;
  const year = read("year");
  const asUTC = Date.UTC(
    era === "BC" || era === "B" ? 1 - year : year,
    read("month") - 1,
    read("day"),
    read("hour") % 24,
    read("minute"),
    read("second"),
  );
  // Formatted parts have no sub-second precision, so round away the milliseconds on both sides.
  return asUTC - Math.floor(instant.getTime() / 1000) * 1000;
}

const offsetFormatters = new Map<string, Intl.DateTimeFormat>();

function offsetFormatter(timeZone: string): Intl.DateTimeFormat {
  const cached = offsetFormatters.get(timeZone);
  if (cached) return cached;
  const made = new Intl.DateTimeFormat("en-US-u-ca-gregory", {
    timeZone,
    year: "numeric",
    month: "numeric",
    day: "numeric",
    hour: "numeric",
    minute: "numeric",
    second: "numeric",
    era: "short",
    hourCycle: "h23",
  });
  offsetFormatters.set(timeZone, made);
  return made;
}

/**
 * Today's date in a time zone (the host's when omitted).
 *
 * Always pass the zone the dates are *about*. A booking calendar for a Tokyo hotel highlights
 * Tokyo's today, which can be a different date from the viewer's — at 23:00 UTC it is already
 * tomorrow in Kiritimati and still yesterday in Pago Pago.
 */
export function today(timeZone?: string): PlainDate {
  return fromDate(new Date(), timeZone);
}

/* -------------------------------------------------------------------------------------------------
 * Comparison
 * -----------------------------------------------------------------------------------------------*/

/** Negative when `a` is earlier, 0 when equal, positive when later. Sorts naturally. */
export function compare(a: PlainDate, b: PlainDate): number {
  return a.year - b.year || a.month - b.month || a.day - b.day;
}

export function isEqual(a: PlainDate | null | undefined, b: PlainDate | null | undefined): boolean {
  if (!a || !b) return a === b || (!a && !b);
  return a.year === b.year && a.month === b.month && a.day === b.day;
}

export function isBefore(a: PlainDate, b: PlainDate): boolean {
  return compare(a, b) < 0;
}

export function isAfter(a: PlainDate, b: PlainDate): boolean {
  return compare(a, b) > 0;
}

/** Same calendar month and year (used to flag days from the previous / next month). */
export function isSameMonth(a: PlainDate, b: PlainDate): boolean {
  return a.year === b.year && a.month === b.month;
}

export interface IsBetweenOptions {
  /** Count `start` itself as inside. Default true. */
  inclusiveStart?: boolean;
  /** Count `end` itself as inside. Default true. */
  inclusiveEnd?: boolean;
}

/** Whether `date` falls between two bounds. Bounds in either order are normalized. */
export function isBetween(
  date: PlainDate,
  start: PlainDate,
  end: PlainDate,
  { inclusiveStart = true, inclusiveEnd = true }: IsBetweenOptions = {},
): boolean {
  const [from, to] = compare(start, end) <= 0 ? [start, end] : [end, start];
  const afterStart = inclusiveStart ? compare(date, from) >= 0 : compare(date, from) > 0;
  const beforeEnd = inclusiveEnd ? compare(date, to) <= 0 : compare(date, to) < 0;
  return afterStart && beforeEnd;
}

/** Restricts a date to a range. Either bound may be omitted. */
export function clamp(
  date: PlainDate,
  min?: PlainDate | null,
  max?: PlainDate | null,
): PlainDate {
  if (min && isBefore(date, min)) return min;
  if (max && isAfter(date, max)) return max;
  return date;
}

/* -------------------------------------------------------------------------------------------------
 * Epoch-day arithmetic
 *
 * Days are counted from 1970-01-01 with a closed-form civil-calendar algorithm (Howard Hinnant's
 * `days_from_civil`), so date maths never builds a Date and never touches a time zone.
 * -----------------------------------------------------------------------------------------------*/

/** Days since 1970-01-01 (negative before). The inverse of `fromEpochDay`. */
export function toEpochDay({ year, month, day }: PlainDate): number {
  const y = month <= 2 ? year - 1 : year;
  const era = Math.floor(y / 400);
  const yearOfEra = y - era * 400;
  const dayOfYear = Math.floor((153 * (month + (month > 2 ? -3 : 9)) + 2) / 5) + day - 1;
  const dayOfEra = yearOfEra * 365 + Math.floor(yearOfEra / 4) - Math.floor(yearOfEra / 100) + dayOfYear;
  return era * 146_097 + dayOfEra - 719_468;
}

/** The date `days` after 1970-01-01. The inverse of `toEpochDay`. */
export function fromEpochDay(days: number): PlainDate {
  const z = days + 719_468;
  const era = Math.floor(z / 146_097);
  const dayOfEra = z - era * 146_097;
  const yearOfEra = Math.floor(
    (dayOfEra - Math.floor(dayOfEra / 1460) + Math.floor(dayOfEra / 36_524) - Math.floor(dayOfEra / 146_096)) / 365,
  );
  const year = yearOfEra + era * 400;
  const dayOfYear = dayOfEra - (365 * yearOfEra + Math.floor(yearOfEra / 4) - Math.floor(yearOfEra / 100));
  const mp = Math.floor((5 * dayOfYear + 2) / 153);
  const day = dayOfYear - Math.floor((153 * mp + 2) / 5) + 1;
  const month = mp + (mp < 10 ? 3 : -9);
  return { year: month <= 2 ? year + 1 : year, month, day };
}

/** Whole days from `a` to `b`: positive when `b` is later. */
export function differenceInDays(a: PlainDate, b: PlainDate): number {
  return toEpochDay(b) - toEpochDay(a);
}

/** 0 = Sunday … 6 = Saturday. */
export function dayOfWeek(date: PlainDate): WeekDay {
  // 1970-01-01 was a Thursday (4). The extra +7 keeps the result non-negative before 1970.
  return (((toEpochDay(date) + 4) % 7) + 7) % 7 as WeekDay;
}

/* -------------------------------------------------------------------------------------------------
 * Arithmetic
 * -----------------------------------------------------------------------------------------------*/

export function addDays(date: PlainDate, amount: number): PlainDate {
  return amount === 0 ? date : fromEpochDay(toEpochDay(date) + amount);
}

export function addWeeks(date: PlainDate, amount: number): PlainDate {
  return addDays(date, amount * 7);
}

/**
 * Adds months, clamping the day to the target month's length.
 *
 * 31 January + 1 month is 28 (or 29) February, not 3 March: a calendar's "next month" button
 * must land in the next month. This matches Temporal's default `overflow: "constrain"`.
 */
export function addMonths(date: PlainDate, amount: number): PlainDate {
  if (amount === 0) return date;
  const index = date.year * 12 + (date.month - 1) + amount;
  const year = Math.floor(index / 12);
  const month = index - year * 12 + 1;
  return { year, month, day: Math.min(date.day, daysInMonth(year, month)) };
}

/** Adds years, clamping 29 February in a common year to the 28th. */
export function addYears(date: PlainDate, amount: number): PlainDate {
  if (amount === 0) return date;
  const year = date.year + amount;
  return { year, month: date.month, day: Math.min(date.day, daysInMonth(year, date.month)) };
}

export function subDays(date: PlainDate, amount: number): PlainDate {
  return addDays(date, -amount);
}

export function subMonths(date: PlainDate, amount: number): PlainDate {
  return addMonths(date, -amount);
}

/* -------------------------------------------------------------------------------------------------
 * Period boundaries
 * -----------------------------------------------------------------------------------------------*/

/** The first day of `date`'s week. `weekStartsOn` comes from the locale (see `@/lib/date-locale`). */
export function startOfWeek(date: PlainDate, weekStartsOn: WeekDay = 0): PlainDate {
  const shift = (((dayOfWeek(date) - weekStartsOn) % 7) + 7) % 7;
  return addDays(date, -shift);
}

export function endOfWeek(date: PlainDate, weekStartsOn: WeekDay = 0): PlainDate {
  return addDays(startOfWeek(date, weekStartsOn), 6);
}

export function startOfMonth(date: PlainDate): PlainDate {
  return { year: date.year, month: date.month, day: 1 };
}

export function endOfMonth(date: PlainDate): PlainDate {
  return { year: date.year, month: date.month, day: daysInMonth(date.year, date.month) };
}

export function startOfYear(date: PlainDate): PlainDate {
  return { year: date.year, month: 1, day: 1 };
}

export function endOfYear(date: PlainDate): PlainDate {
  return { year: date.year, month: 12, day: 31 };
}

/* -------------------------------------------------------------------------------------------------
 * ISO week numbers
 * -----------------------------------------------------------------------------------------------*/

/**
 * ISO-8601 week number (1-53) and the week-year it belongs to.
 *
 * ISO weeks start on Monday and belong to the year containing their Thursday, so the first days
 * of January can be week 52/53 of the previous year and late December can be week 1 of the next:
 * 2027-01-01 is week 53 of 2026. The week-year is returned alongside the number because showing
 * "week 53" next to a January date is otherwise nonsense.
 */
export function getISOWeek(date: PlainDate): { week: number; year: number } {
  // The Thursday of this ISO week identifies the week-year.
  const thursday = addDays(startOfWeek(date, 1), 3);
  const firstThursday = addDays(startOfWeek({ year: thursday.year, month: 1, day: 4 }, 1), 3);
  const week = Math.round(differenceInDays(firstThursday, thursday) / 7) + 1;
  return { week, year: thursday.year };
}

/**
 * Locale week number: the week containing `firstDayOfYear` (1 for US-style "week 1 contains
 * 1 January") is week 1, counting from `weekStartsOn`.
 */
export function getLocaleWeek(
  date: PlainDate,
  weekStartsOn: WeekDay = 0,
  firstDayOfYear = 1,
): { week: number; year: number } {
  const start = startOfWeek(date, weekStartsOn);
  const anchor = (year: number) =>
    startOfWeek({ year, month: 1, day: firstDayOfYear }, weekStartsOn);
  let weekYear = start.year;
  // A week starting in late December can already belong to the next year's week 1.
  if (compare(start, anchor(start.year + 1)) >= 0) weekYear = start.year + 1;
  else if (compare(start, anchor(start.year)) < 0) weekYear = start.year - 1;
  return { week: Math.round(differenceInDays(anchor(weekYear), start) / 7) + 1, year: weekYear };
}

/* -------------------------------------------------------------------------------------------------
 * Intervals and grids
 * -----------------------------------------------------------------------------------------------*/

/** Every date from `start` to `end` inclusive. Reversed bounds are normalized, never thrown. */
export function eachDayOfInterval(start: PlainDate, end: PlainDate): PlainDate[] {
  const [from, to] = compare(start, end) <= 0 ? [start, end] : [end, start];
  const total = differenceInDays(from, to);
  const out: PlainDate[] = [];
  for (let i = 0; i <= total; i++) out.push(addDays(from, i));
  return out;
}

export interface MonthGridDay {
  date: PlainDate;
  /** True for the leading / trailing days that belong to the neighbouring month. */
  outsideMonth: boolean;
}

export interface MonthGridWeek {
  days: MonthGridDay[];
  /** ISO week number and week-year of this row, for `showWeekNumbers`. */
  isoWeek: { week: number; year: number };
}

export interface GetMonthGridOptions {
  weekStartsOn?: WeekDay;
  /**
   * Always emit 6 rows. Without it a month needs 4-6 rows and the grid changes height as you
   * page through, which moves everything below it.
   */
  fixedWeeks?: boolean;
}

/**
 * The weeks × days grid for a month, including the neighbouring days that fill the first and
 * last rows. Pure: the same arguments always give the same grid, in any time zone.
 */
export function getMonthGrid(
  year: number,
  month: number,
  { weekStartsOn = 0, fixedWeeks = false }: GetMonthGridOptions = {},
): MonthGridWeek[] {
  const first = { year, month, day: 1 };
  const gridStart = startOfWeek(first, weekStartsOn);
  const last = endOfMonth(first);

  // Count whole weeks from the row containing the 1st to the row containing the last day.
  // Measuring to endOfWeek(last) and dividing by 7 rounds up to a spurious extra row whenever
  // the month ends mid-week (Dec 2026 ends Thursday: 34 days / 7 rounds to 5, +1 = 6 rows,
  // the last of which is entirely in January).
  const lastRowStart = startOfWeek(last, weekStartsOn);
  let weekCount = differenceInDays(gridStart, lastRowStart) / 7 + 1;
  if (fixedWeeks) weekCount = 6;

  const weeks: MonthGridWeek[] = [];
  for (let w = 0; w < weekCount; w++) {
    const rowStart = addDays(gridStart, w * 7);
    const days: MonthGridDay[] = [];
    for (let d = 0; d < 7; d++) {
      const date = addDays(rowStart, d);
      days.push({ date, outsideMonth: !isSameMonth(date, first) });
    }
    // The ISO week is read from the row's MIDDLE day, not its first. ISO weeks run Monday to
    // Sunday, so in a Sunday-start grid the row's first day belongs to the PREVIOUS ISO week
    // and the row would be labelled one short. The 4th day is in the row's ISO week for every
    // week start, because the two numberings differ by at most six days.
    weeks.push({ days, isoWeek: getISOWeek(addDays(rowStart, 3)) });
  }
  return weeks;
}

/* -------------------------------------------------------------------------------------------------
 * Internal
 * -----------------------------------------------------------------------------------------------*/

/**
 * Formatters are expensive to construct (locale data loading), and a calendar builds one per
 * render otherwise. Cached by time zone; the cache is bounded because zones are few.
 */
const partsFormatters = new Map<string, Intl.DateTimeFormat>();

function partsFormatter(timeZone?: string): Intl.DateTimeFormat {
  const key = timeZone ?? "";
  const cached = partsFormatters.get(key);
  if (cached) return cached;
  // "en-US-u-ca-gregory" pins the Gregorian calendar and ASCII digits, so parsing the parts
  // back to numbers works regardless of the user's locale or numbering system.
  const formatter = new Intl.DateTimeFormat("en-US-u-ca-gregory", {
    timeZone,
    year: "numeric",
    month: "numeric",
    day: "numeric",
    era: "short",
  });
  partsFormatters.set(key, formatter);
  return formatter;
}
