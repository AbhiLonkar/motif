import {
  addDays,
  compare as compareDate,
  fromEpochDay,
  isValid as isValidDate,
  parseISODate,
  toEpochDay,
  toISODate,
  type PlainDate,
} from "@/lib/date";

/**
 * Wall-clock times and date-times, with no zone and no instant.
 *
 * This is the time half of the model `@/lib/date` started. The reasoning is the same and bears
 * repeating, because it is the whole argument for not reaching for a `Date`:
 *
 * A `Date` is an **instant** — a count of milliseconds since the epoch. "09:00" is not an instant.
 * It is a reading on a clock face, and which instant it names depends entirely on where you are
 * standing and what the government did to the clocks that year. A recurring 09:00 stand-up is
 * 09:00 after a DST shift too, which is a *different* instant from the week before. Modelling that
 * as a `Date` forces every operation to invent a zone, and the invented zone is almost always the
 * viewer's, which is almost always wrong.
 *
 * So there are three shapes, and picking between them is the one decision a caller has to make:
 *
 * | Shape           | Holds                           | Use for                                      |
 * | --------------- | ------------------------------- | -------------------------------------------- |
 * | `PlainTime`     | a clock face                    | opening hours, a daily reminder, a duration  |
 * | `PlainDateTime` | a calendar page + a clock face  | "8 March, 2:30pm", local to whoever reads it |
 * | `ZonedDateTime` | an exact instant + its zone     | a meeting, a deadline, a log entry           |
 *
 * **Temporal mapping.** `PlainTime` is `Temporal.PlainTime` minus microseconds and nanoseconds
 * (which no `Intl` API, no JSON transport and no HTML input can express, so carrying them would be
 * a lie). `PlainDateTime` is `Temporal.PlainDateTime`. `ZonedDateTime` is the data
 * `Temporal.ZonedDateTime` carries, as a record rather than an opaque class. Every field name
 * matches, so `Temporal.PlainTime.from(plainTime)` works today in engines that have it, and a
 * future migration is a type change rather than a rewrite.
 *
 * **No `Date` in the arithmetic.** Adding a minute is integer maths on a minute-of-day count, the
 * same way adding a day is integer maths on an epoch-day count. `Date` appears only where an
 * *instant* is genuinely required — that is `@/lib/timezone`, not here. `datetime.test.ts` enforces
 * it with the same `Date`-constructor Proxy that `date.test.ts` uses.
 */

/* -------------------------------------------------------------------------------------------------
 * Types
 * -----------------------------------------------------------------------------------------------*/

/** A reading on a 24-hour clock face. No date, no zone. `Temporal.PlainTime`-compatible. */
export interface PlainTime {
  /** 0-23. Always 24-hour internally; `hourCycle` is a *display* concern (see `@/lib/time-locale`). */
  hour: number;
  /** 0-59. */
  minute: number;
  /** 0-59. Leap seconds are not representable, matching Temporal and every `Intl` API. */
  second: number;
  /** 0-999. */
  millisecond: number;
}

/** A calendar page and a clock face together, still with no zone. `Temporal.PlainDateTime`. */
export type PlainDateTime = PlainDate & PlainTime;

/** Midnight. The identity used wherever a date is promoted to a date-time. */
export const MIDNIGHT: PlainTime = { hour: 0, minute: 0, second: 0, millisecond: 0 };

/** How precise a time value is, which decides how many segments a field shows. */
export type TimeGranularity = "hour" | "minute" | "second";

/** The same, extended to date-only. Used by DateTimePicker. */
export type DateTimeGranularity = "day" | TimeGranularity;

/* -------------------------------------------------------------------------------------------------
 * Construction and validation
 * -----------------------------------------------------------------------------------------------*/

/** Builds a time without validating it. Omitted parts are zero. */
export function plainTime(hour: number, minute = 0, second = 0, millisecond = 0): PlainTime {
  return { hour, minute, second, millisecond };
}

/** True when the parts describe a real clock reading. Rejects 24:00, negatives and non-integers. */
export function isValidTime(time: PlainTime | null | undefined): time is PlainTime {
  if (!time) return false;
  const { hour, minute, second, millisecond } = time;
  if (![hour, minute, second, millisecond].every(Number.isInteger)) return false;
  return (
    hour >= 0 &&
    hour <= 23 &&
    minute >= 0 &&
    minute <= 59 &&
    second >= 0 &&
    second <= 59 &&
    millisecond >= 0 &&
    millisecond <= 999
  );
}

export function isValidDateTime(value: PlainDateTime | null | undefined): value is PlainDateTime {
  return !!value && isValidDate(value) && isValidTime(value);
}

/** Splits a date-time into its halves. */
export function toPlainDate(value: PlainDateTime): PlainDate {
  return { year: value.year, month: value.month, day: value.day };
}

export function toPlainTime(value: PlainDateTime): PlainTime {
  return {
    hour: value.hour,
    minute: value.minute,
    second: value.second,
    millisecond: value.millisecond,
  };
}

/** Joins a date and a time. Midnight when no time is given, so a date is always promotable. */
export function toPlainDateTime(date: PlainDate, time: PlainTime = MIDNIGHT): PlainDateTime {
  return { ...date, ...time };
}

/* -------------------------------------------------------------------------------------------------
 * Minute-of-day arithmetic
 *
 * Times are flattened to milliseconds-since-midnight, exactly as dates are flattened to epoch days.
 * Every operation is then integer maths that cannot touch a zone.
 * -----------------------------------------------------------------------------------------------*/

export const MS_PER_SECOND = 1000;
export const MS_PER_MINUTE = 60 * MS_PER_SECOND;
export const MS_PER_HOUR = 60 * MS_PER_MINUTE;
export const MS_PER_DAY = 24 * MS_PER_HOUR;

/** Milliseconds since midnight. */
export function timeToMs(time: PlainTime): number {
  return (
    time.hour * MS_PER_HOUR +
    time.minute * MS_PER_MINUTE +
    time.second * MS_PER_SECOND +
    time.millisecond
  );
}

/** Minutes since midnight, the unit most scheduling UI actually thinks in. */
export function timeToMinutes(time: PlainTime): number {
  return time.hour * 60 + time.minute;
}

/**
 * The time `ms` after midnight, wrapping across days.
 *
 * Wrapping rather than throwing is what makes overnight ranges (22:00 + 4h = 02:00) and a minute
 * segment's Up arrow at 23:59 both work without a special case. Callers that need to know a day
 * boundary was crossed use `addTimeWithOverflow`.
 */
export function msToTime(ms: number): PlainTime {
  const wrapped = ((ms % MS_PER_DAY) + MS_PER_DAY) % MS_PER_DAY;
  return {
    hour: Math.floor(wrapped / MS_PER_HOUR),
    minute: Math.floor((wrapped % MS_PER_HOUR) / MS_PER_MINUTE),
    second: Math.floor((wrapped % MS_PER_MINUTE) / MS_PER_SECOND),
    millisecond: wrapped % MS_PER_SECOND,
  };
}

/** Adds milliseconds, wrapping within the day. */
export function addTime(time: PlainTime, ms: number): PlainTime {
  return ms === 0 ? time : msToTime(timeToMs(time) + ms);
}

export function addMinutes(time: PlainTime, minutes: number): PlainTime {
  return addTime(time, minutes * MS_PER_MINUTE);
}

export function addHours(time: PlainTime, hours: number): PlainTime {
  return addTime(time, hours * MS_PER_HOUR);
}

/**
 * Adds milliseconds and reports how many whole days were crossed.
 *
 * `dayOffset` is -1, 0 or +1 for any sane amount, and it is what a TimeRangePicker shows as
 * "+1 day" on an overnight shift. Returning it instead of silently wrapping is the difference
 * between a 22:00-02:00 shift being four hours and being minus twenty.
 */
export function addTimeWithOverflow(
  time: PlainTime,
  ms: number,
): { time: PlainTime; dayOffset: number } {
  const total = timeToMs(time) + ms;
  return { time: msToTime(total), dayOffset: Math.floor(total / MS_PER_DAY) };
}

/** Whole milliseconds from `a` to `b` on the same clock face. Negative when `b` is earlier. */
export function differenceInMs(a: PlainTime, b: PlainTime): number {
  return timeToMs(b) - timeToMs(a);
}

/**
 * Milliseconds from `a` to `b`, treating `b` as the next day when it is not later.
 *
 * The rule every shift planner needs: 22:00 → 02:00 is 4 hours, not -20. Equal times are a whole
 * day (a 24-hour shift), because a zero-length shift is never what "10:00 to 10:00" means.
 */
export function durationUntil(a: PlainTime, b: PlainTime): number {
  const raw = differenceInMs(a, b);
  return raw > 0 ? raw : raw + MS_PER_DAY;
}

/**
 * Rounds a time to a multiple of `stepMs` measured from midnight.
 *
 * Measuring from midnight rather than from the current value is what makes a 15-minute step land
 * on :00/:15/:30/:45 rather than on whatever offset the first value happened to have.
 */
export function roundTime(
  time: PlainTime,
  stepMs: number,
  direction: "nearest" | "up" | "down" = "nearest",
): PlainTime {
  if (!Number.isFinite(stepMs) || stepMs <= 0) return time;
  const ms = timeToMs(time);
  const quotient = ms / stepMs;
  const rounded =
    direction === "up"
      ? Math.ceil(quotient)
      : direction === "down"
        ? Math.floor(quotient)
        : Math.round(quotient);
  return msToTime(rounded * stepMs);
}

/** True when the time sits exactly on a `stepMs` boundary from midnight. */
export function isOnStep(time: PlainTime, stepMs: number): boolean {
  if (!Number.isFinite(stepMs) || stepMs <= 0) return true;
  return timeToMs(time) % stepMs === 0;
}

/* -------------------------------------------------------------------------------------------------
 * Date-time arithmetic
 * -----------------------------------------------------------------------------------------------*/

/**
 * Adds milliseconds to a date-time, carrying into the date.
 *
 * This is **wall-clock** arithmetic: it moves the clock face and the calendar page, and knows
 * nothing about DST. Adding 24 hours here always lands on the same clock time the next day. That
 * is right for a plain date-time and wrong for an instant — see the `addHours` / `addDays` note in
 * `@/lib/timezone`, which is where the distinction actually bites.
 */
export function addDateTime(value: PlainDateTime, ms: number): PlainDateTime {
  if (ms === 0) return value;
  const { time, dayOffset } = addTimeWithOverflow(toPlainTime(value), ms);
  return toPlainDateTime(addDays(toPlainDate(value), dayOffset), time);
}

/** Milliseconds from `a` to `b`, counting the calendar days between them. */
export function differenceInMsDateTime(a: PlainDateTime, b: PlainDateTime): number {
  const days = toEpochDay(toPlainDate(b)) - toEpochDay(toPlainDate(a));
  return days * MS_PER_DAY + (timeToMs(toPlainTime(b)) - timeToMs(toPlainTime(a)));
}

/* -------------------------------------------------------------------------------------------------
 * Comparison
 * -----------------------------------------------------------------------------------------------*/

/** Negative when `a` is earlier, 0 when equal, positive when later. */
export function compareTime(a: PlainTime, b: PlainTime): number {
  return timeToMs(a) - timeToMs(b);
}

export function compareDateTime(a: PlainDateTime, b: PlainDateTime): number {
  return compareDate(a, b) || compareTime(a, b);
}

export function isEqualTime(a: PlainTime | null | undefined, b: PlainTime | null | undefined): boolean {
  if (!a || !b) return (!a && !b) || a === b;
  return timeToMs(a) === timeToMs(b);
}

export function isEqualDateTime(
  a: PlainDateTime | null | undefined,
  b: PlainDateTime | null | undefined,
): boolean {
  if (!a || !b) return (!a && !b) || a === b;
  return compareDateTime(a, b) === 0;
}

/** Restricts a time to a range. Either bound may be omitted. */
export function clampTime(
  time: PlainTime,
  min?: PlainTime | null,
  max?: PlainTime | null,
): PlainTime {
  if (min && compareTime(time, min) < 0) return min;
  if (max && compareTime(time, max) > 0) return max;
  return time;
}

export function clampDateTime(
  value: PlainDateTime,
  min?: PlainDateTime | null,
  max?: PlainDateTime | null,
): PlainDateTime {
  if (min && compareDateTime(value, min) < 0) return min;
  if (max && compareDateTime(value, max) > 0) return max;
  return value;
}

/* -------------------------------------------------------------------------------------------------
 * Serialization
 *
 * Three formats, all strict on the way in. A parser that accepts "25:00" or silently rolls
 * "2026-02-30" forward is a parser that hands a wrong value to a backend, which is the single
 * failure mode this whole module exists to prevent.
 * -----------------------------------------------------------------------------------------------*/

const ISO_TIME = /^(\d{2}):(\d{2})(?::(\d{2})(?:\.(\d{1,3})\d*)?)?$/;

export interface FormatTimeOptions {
  /** How much to emit. "auto" (default) drops trailing zero seconds / milliseconds. */
  precision?: "auto" | TimeGranularity | "millisecond";
}

/**
 * "09:00", "09:00:30", "09:00:30.250".
 *
 * `auto` emits the shortest form that round-trips: a value with no seconds serializes as "HH:mm",
 * which is also what `<input type="time">` and most APIs expect.
 */
export function toISOTime(time: PlainTime, { precision = "auto" }: FormatTimeOptions = {}): string {
  const pad = (value: number, width = 2) => String(value).padStart(width, "0");
  const base = `${pad(time.hour)}:${pad(time.minute)}`;

  const wantMs =
    precision === "millisecond" || (precision === "auto" && time.millisecond !== 0);
  const wantSeconds =
    wantMs ||
    precision === "second" ||
    (precision === "auto" && time.second !== 0);

  if (!wantSeconds) return base;
  const withSeconds = `${base}:${pad(time.second)}`;
  return wantMs ? `${withSeconds}.${pad(time.millisecond, 3)}` : withSeconds;
}

/**
 * Strict "HH:mm[:ss[.sss]]" parse. Returns `null` for anything else.
 *
 * Rejects "9:00" (unpadded), "24:00" (not a clock reading — Temporal rejects it too) and
 * "12:60". Fractional digits beyond three are truncated rather than rejected, because a server
 * that sends microseconds is sending a real time we simply cannot represent.
 */
export function parseISOTime(value: string | null | undefined): PlainTime | null {
  if (typeof value !== "string") return null;
  const match = ISO_TIME.exec(value.trim());
  if (!match) return null;
  const time: PlainTime = {
    hour: Number(match[1]),
    minute: Number(match[2]),
    second: match[3] === undefined ? 0 : Number(match[3]),
    millisecond: match[4] === undefined ? 0 : Number(match[4].padEnd(3, "0")),
  };
  return isValidTime(time) ? time : null;
}

/** "2026-12-10T09:00", with the same `auto` precision rule as `toISOTime`. */
export function toISODateTime(
  value: PlainDateTime,
  options: FormatTimeOptions = {},
): string {
  return `${toISODate(toPlainDate(value))}T${toISOTime(toPlainTime(value), options)}`;
}

/**
 * Strict "YYYY-MM-DDTHH:mm[:ss[.sss]]" parse.
 *
 * A space instead of "T" is accepted because it is what every SQL database emits, and a lowercase
 * "t" because ISO 8601 allows it. A trailing "Z" or offset is **rejected**: that string names an
 * instant, and reading it as a wall-clock time is exactly the bug that makes a 9am meeting show up
 * at 4am. Use `parseRFC9557` or `instantFromISO` for those.
 */
export function parseISODateTime(value: string | null | undefined): PlainDateTime | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  const separator = /[Tt ]/.exec(trimmed);
  if (!separator || separator.index === undefined) return null;
  const datePart = trimmed.slice(0, separator.index);
  const timePart = trimmed.slice(separator.index + 1);
  const date = parseISODate(datePart);
  const time = parseISOTime(timePart);
  if (!date || !time) return null;
  return toPlainDateTime(date, time);
}

/* -------------------------------------------------------------------------------------------------
 * Epoch-day + time-of-day helpers
 *
 * Used by the zone engine to convert a wall-clock reading to a UTC instant without a Date.
 * -----------------------------------------------------------------------------------------------*/

/**
 * The instant this wall-clock reading would be **if it were UTC**.
 *
 * Not an instant in any real zone, and never exposed as one: it is the intermediate value the zone
 * engine offsets to find the true instant. Kept here because it is pure date-time maths —
 * `Date.UTC` would do the same job but drags in `Date`'s year-0-99 remapping bug.
 */
export function dateTimeToUTCms(value: PlainDateTime): number {
  return toEpochDay(toPlainDate(value)) * MS_PER_DAY + timeToMs(toPlainTime(value));
}

/** The inverse: reads a UTC-based millisecond count back as a wall-clock date-time. */
export function utcMsToDateTime(ms: number): PlainDateTime {
  const days = Math.floor(ms / MS_PER_DAY);
  return toPlainDateTime(fromEpochDay(days), msToTime(ms - days * MS_PER_DAY));
}
