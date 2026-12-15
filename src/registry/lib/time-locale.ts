import { MS_PER_MINUTE, timeToMs, type PlainTime, type TimeGranularity } from "@/lib/datetime";

/**
 * Everything `Intl` knows about writing a time: which clock the locale uses, what it calls AM and
 * PM, and in what order the parts go.
 *
 * The companion to `@/lib/date-locale`, and it exists for the same reason: a time field must not
 * contain a format string. en-US writes "9:00 AM", en-GB writes "09:00", ja-JP writes "9:00", and
 * ko-KR writes "오전 9:00" — with the day period **first**. Hard-coding any of that produces a field
 * that is subtly wrong for most of the world, and the information is already in `formatToParts`.
 *
 * **Every formatter is memoized.** Constructing one loads locale data, and a time list formats
 * ninety-six values per render.
 */

/** Which clock a locale (or a user) uses. Matches `Intl.Locale#hourCycles` and Temporal. */
export type HourCycle = "h11" | "h12" | "h23" | "h24";

const formatters = new Map<string, Intl.DateTimeFormat>();

function formatter(locale: string | undefined, options: Intl.DateTimeFormatOptions) {
  const key = `${locale ?? ""}|${JSON.stringify(options)}`;
  const cached = formatters.get(key);
  if (cached) return cached;
  const made = new Intl.DateTimeFormat(locale, options);
  formatters.set(key, made);
  return made;
}

/* -------------------------------------------------------------------------------------------------
 * Hour cycle
 * -----------------------------------------------------------------------------------------------*/

const hourCycleCache = new Map<string, HourCycle>();

/**
 * The hour cycle a locale writes times in.
 *
 * Read from `resolvedOptions().hourCycle` on a formatter that was **not** told which cycle to use,
 * so the answer is the locale's own preference rather than an echo of our request. The locale's
 * `hourCycles` array (via `Intl.Locale`) is consulted first where available, because it is the
 * authoritative CLDR list and reflects a `-u-hc-` extension in the tag ("en-US-u-hc-h23" really is
 * a 24-hour en-US).
 *
 * Defaults to "h12" only when the host tells us nothing at all, which in practice means a locale
 * the engine has no data for.
 *
 * The four cycles differ in how they write the two edge hours, and all four are in real use:
 *
 * | Cycle | Midnight | Noon  | Range  | Used by              |
 * | ----- | -------- | ----- | ------ | -------------------- |
 * | h12   | 12 AM    | 12 PM | 1-12   | en-US, most of the Anglosphere |
 * | h23   | 00       | 12    | 0-23   | en-GB, de-DE, fr-FR  |
 * | h11   | 0 AM     | 0 PM  | 0-11   | ja-JP                |
 * | h24   | 24       | 12    | 1-24   | rare; some ja-JP data |
 */
export function getHourCycle(locale?: string): HourCycle {
  const key = locale ?? "";
  const cached = hourCycleCache.get(key);
  if (cached) return cached;

  let cycle: HourCycle = "h12";
  try {
    if (locale) {
      const resolved = new Intl.Locale(locale) as Intl.Locale & {
        hourCycles?: string[];
        getHourCycles?: () => string[];
      };
      // An explicit -u-hc- extension in the tag wins outright.
      const explicit = resolved.hourCycle as HourCycle | undefined;
      if (explicit && isHourCycle(explicit)) {
        hourCycleCache.set(key, explicit);
        return explicit;
      }
      const list = resolved.getHourCycles?.() ?? resolved.hourCycles;
      const first = list?.[0];
      if (first && isHourCycle(first)) cycle = first;
      else cycle = resolveFromFormatter(locale);
    } else {
      cycle = resolveFromFormatter(locale);
    }
  } catch {
    cycle = resolveFromFormatter(locale);
  }

  hourCycleCache.set(key, cycle);
  return cycle;
}

function resolveFromFormatter(locale: string | undefined): HourCycle {
  try {
    const options = formatter(locale, { hour: "numeric" }).resolvedOptions();
    const resolved = options.hourCycle;
    if (resolved && isHourCycle(resolved)) return resolved;
    // Older engines report `hour12` but not `hourCycle`.
    return options.hour12 ? "h12" : "h23";
  } catch {
    return "h12";
  }
}

function isHourCycle(value: string): value is HourCycle {
  return value === "h11" || value === "h12" || value === "h23" || value === "h24";
}

/** True for the cycles that show a day period (AM/PM) segment. */
export function usesDayPeriod(hourCycle: HourCycle): boolean {
  return hourCycle === "h11" || hourCycle === "h12";
}

/* -------------------------------------------------------------------------------------------------
 * 24-hour <-> displayed hour
 *
 * The model always stores 0-23. These two convert to and from what a segment shows, and they are
 * the only place the 12 AM / 12 PM trap lives.
 * -----------------------------------------------------------------------------------------------*/

/**
 * The hour a segment displays, from the stored 0-23 hour.
 *
 * The h12 rule everyone gets wrong: **midnight is 12 AM and noon is 12 PM**, so hour 0 shows as
 * 12 and hour 12 shows as 12 as well — the same digits, different periods. `hour % 12 || 12` is
 * the whole of it, and the `|| 12` is the part that is usually missing.
 */
export function displayHour(hour: number, hourCycle: HourCycle): number {
  switch (hourCycle) {
    case "h12":
      return hour % 12 || 12;
    case "h11":
      return hour % 12;
    case "h24":
      return hour === 0 ? 24 : hour;
    case "h23":
      return hour;
  }
}

/** The day period of a stored hour: 0 = AM (00:00-11:59), 1 = PM (12:00-23:59). */
export function dayPeriodOf(hour: number): 0 | 1 {
  return hour >= 12 ? 1 : 0;
}

/**
 * The stored 0-23 hour, from what a segment shows plus its day period.
 *
 * The inverse of `displayHour`, and the other half of the 12 AM / 12 PM trap: displayed 12 with
 * period AM is hour **0**, displayed 12 with period PM is hour **12**.
 */
export function storedHour(
  displayed: number,
  hourCycle: HourCycle,
  dayPeriod: 0 | 1 = 0,
): number {
  switch (hourCycle) {
    case "h12":
      // 12 AM -> 0, 12 PM -> 12; 1-11 AM -> 1-11, 1-11 PM -> 13-23.
      return (displayed % 12) + dayPeriod * 12;
    case "h11":
      return (displayed % 12) + dayPeriod * 12;
    case "h24":
      return displayed % 24;
    case "h23":
      return displayed;
  }
}

/** The inclusive bounds of the hour segment for a cycle. */
export function hourRange(hourCycle: HourCycle): { min: number; max: number } {
  switch (hourCycle) {
    case "h12":
      return { min: 1, max: 12 };
    case "h11":
      return { min: 0, max: 11 };
    case "h24":
      return { min: 1, max: 24 };
    case "h23":
      return { min: 0, max: 23 };
  }
}

/* -------------------------------------------------------------------------------------------------
 * Day period names
 * -----------------------------------------------------------------------------------------------*/

export interface DayPeriodNames {
  /** What AM is called ("AM", "오전", "ص", "vorm."). */
  am: string;
  pm: string;
  /**
   * The letters that select each period when typed, folded and lowercased. Includes the ASCII
   * "a"/"p" fallback for every locale, so a US keyboard still works in a Korean field — a user
   * whose keyboard cannot type "오" otherwise has no way to set the period at all.
   */
  amKeys: string[];
  pmKeys: string[];
}

const dayPeriodCache = new Map<string, DayPeriodNames>();

/**
 * The locale's AM and PM, read from a formatted time rather than hard-coded.
 *
 * Formatted at 06:00 and 18:00 — away from noon and midnight, where several locales substitute
 * "noon"/"midnight" for the period and would give us the wrong string.
 */
export function getDayPeriodNames(locale?: string): DayPeriodNames {
  const key = locale ?? "";
  const cached = dayPeriodCache.get(key);
  if (cached) return cached;

  let am = "AM";
  let pm = "PM";
  try {
    const format = formatter(locale, { hour: "numeric", hourCycle: "h12", timeZone: "UTC" });
    const read = (utcMs: number) =>
      format.formatToParts(utcMs).find((part) => part.type === "dayPeriod")?.value;
    // 1970-01-01 06:00 and 18:00 UTC.
    am = read(6 * 3600_000) ?? "AM";
    pm = read(18 * 3600_000) ?? "PM";
  } catch {
    am = "AM";
    pm = "PM";
  }

  const names: DayPeriodNames = {
    am,
    pm,
    amKeys: uniqueKeys([firstLetter(am), "a"]),
    pmKeys: uniqueKeys([firstLetter(pm), "p"]),
  };
  dayPeriodCache.set(key, names);
  return names;
}

function firstLetter(value: string): string {
  // `[...value]` splits by code point, so a non-BMP first character is not cut in half.
  return fold([...value][0] ?? "");
}

function uniqueKeys(values: string[]): string[] {
  return [...new Set(values.filter((value) => value !== ""))];
}

/** Lowercase and strip accents, so "Dé" and "de" match. */
function fold(value: string): string {
  return value.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
}

/**
 * Which period a typed letter selects, or null.
 *
 * Matches the locale's own first letter and the ASCII fallback, so both "오" and "a" work in ko-KR.
 */
export function matchDayPeriod(letter: string, locale?: string): 0 | 1 | null {
  const folded = fold(letter);
  if (folded === "") return null;
  const names = getDayPeriodNames(locale);
  if (names.amKeys.includes(folded)) return 0;
  if (names.pmKeys.includes(folded)) return 1;
  return null;
}

/* -------------------------------------------------------------------------------------------------
 * Segment order
 * -----------------------------------------------------------------------------------------------*/

/** One part of a formatted time: a field to edit, or the fixed text between two of them. */
export interface TimePart {
  type: "hour" | "minute" | "second" | "dayPeriod" | "literal";
  /** The literal text, for `type: "literal"`. */
  text: string;
}

/**
 * The parts of a time in a locale's own order, including separators.
 *
 * Why read it rather than assume "H:mm:ss a": ko-KR puts the day period **first** ("오전 9:00"),
 * several locales use a non-breaking or narrow space before it, and ja-JP uses "時" / "分" as
 * separators in some styles. Each of those breaks a hard-coded order in a way that looks fine in
 * en-US review.
 */
export function getTimeParts(
  locale: string | undefined,
  hourCycle: HourCycle,
  granularity: TimeGranularity = "minute",
): TimePart[] {
  const options: Intl.DateTimeFormatOptions = {
    timeZone: "UTC",
    hour: "2-digit",
    hourCycle,
    ...(granularity === "hour" ? {} : { minute: "2-digit" }),
    ...(granularity === "second" ? { second: "2-digit" } : {}),
  };

  let parts: Intl.DateTimeFormatPart[] = [];
  try {
    // 1970-01-01 10:20:30 UTC: two digits everywhere, and a PM-free hour so no locale collapses
    // the day period into the hour part.
    parts = formatter(locale, options).formatToParts(10 * 3600_000 + 20 * 60_000 + 30_000);
  } catch {
    parts = [];
  }

  const out: TimePart[] = [];
  for (const part of parts) {
    if (
      part.type === "hour" ||
      part.type === "minute" ||
      part.type === "second" ||
      part.type === "dayPeriod"
    ) {
      out.push({ type: part.type, text: "" });
    } else if (part.type === "literal") {
      out.push({ type: "literal", text: part.value });
    }
  }

  // The locale gave us nothing usable: fall back to the 24-hour ISO order, which no reader
  // misreads.
  if (!out.some((part) => part.type !== "literal")) {
    const fallback: TimePart[] = [{ type: "hour", text: "" }];
    if (granularity !== "hour") {
      fallback.push({ type: "literal", text: ":" }, { type: "minute", text: "" });
    }
    if (granularity === "second") {
      fallback.push({ type: "literal", text: ":" }, { type: "second", text: "" });
    }
    if (usesDayPeriod(hourCycle)) {
      fallback.push({ type: "literal", text: " " }, { type: "dayPeriod", text: "" });
    }
    return fallback;
  }

  // `hourCycle: "h12"` makes Intl emit a dayPeriod; h23/h24 do not. Trust the formatter, but add
  // the period if the cycle needs one and the locale somehow omitted it.
  if (usesDayPeriod(hourCycle) && !out.some((part) => part.type === "dayPeriod")) {
    out.push({ type: "literal", text: " " }, { type: "dayPeriod", text: "" });
  }
  return out;
}

/**
 * The separator a locale puts between the date and the time in a combined field ("8/12/2026, 9:00").
 *
 * Found by formatting a full date-time and taking the literal that sits between the last date part
 * and the first time part — ", " in en-US, " " in de-DE, " " in ja-JP. Reading it beats guessing,
 * because the comma is present in rather more locales than an English reader expects, and absent
 * in rather more than they expect too.
 */
export function getDateTimeSeparator(
  locale: string | undefined,
  hourCycle: HourCycle,
): string {
  try {
    const parts = formatter(locale, {
      timeZone: "UTC",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle,
    }).formatToParts(10 * 3600_000);

    const dateTypes = new Set(["year", "month", "day"]);
    const timeTypes = new Set(["hour", "minute", "second", "dayPeriod"]);
    let seenDate = false;
    for (let index = 0; index < parts.length; index++) {
      const part = parts[index];
      if (!part) continue;
      if (dateTypes.has(part.type)) seenDate = true;
      if (seenDate && part.type === "literal") {
        const next = parts[index + 1];
        if (next && timeTypes.has(next.type)) return part.value;
      }
    }
  } catch {
    // Fall through.
  }
  return ", ";
}

/* -------------------------------------------------------------------------------------------------
 * Formatting
 * -----------------------------------------------------------------------------------------------*/

export interface FormatTimeDisplayOptions {
  locale?: string;
  hourCycle?: HourCycle;
  granularity?: TimeGranularity;
}

/**
 * A time written the way the locale writes it: "9:00 AM", "09:00", "오전 9:00".
 *
 * Formatted in UTC from a milliseconds-since-midnight value, so no zone can shift it. The result
 * is display text only; the value itself stays a `PlainTime`.
 */
export function formatTime(
  time: PlainTime,
  { locale, hourCycle, granularity = "minute" }: FormatTimeDisplayOptions = {},
): string {
  const cycle = hourCycle ?? getHourCycle(locale);
  const options: Intl.DateTimeFormatOptions = {
    timeZone: "UTC",
    hour: "numeric",
    hourCycle: cycle,
    ...(granularity === "hour" ? {} : { minute: "2-digit" }),
    ...(granularity === "second" ? { second: "2-digit" } : {}),
  };
  try {
    return formatter(locale, options).format(timeToMs(time));
  } catch {
    const pad = (value: number) => String(value).padStart(2, "0");
    return `${pad(time.hour)}:${pad(time.minute)}`;
  }
}

/**
 * The spoken label for a time ("9:00 AM"), for `aria-label` on a slot button.
 *
 * Deliberately the same as the visible text: unlike a date — where a bare "8" in a grid cell tells
 * a screen-reader user nothing, so `formatDateLabel` spells out "Tuesday, 8 December 2026" — a
 * formatted time is already a complete, unambiguous phrase. Adding words would make every slot in
 * a ninety-six-item list longer to hear for no gain.
 */
export function formatTimeLabel(
  time: PlainTime,
  options: FormatTimeDisplayOptions = {},
): string {
  return formatTime(time, options);
}

const durationFormatters = new Map<string, Intl.NumberFormat>();

/**
 * A duration in milliseconds as "2 hr 30 min", localized.
 *
 * `Intl.DurationFormat` is the right tool and is too new to rely on (no Firefox or Node 20 at time
 * of writing), so it is used when present and otherwise composed from `Intl.NumberFormat`'s `unit`
 * style, which has been everywhere for years and still gives localized unit names.
 */
export function formatDuration(ms: number, locale?: string): string {
  const totalMinutes = Math.max(0, Math.round(ms / MS_PER_MINUTE));
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;

  const DurationFormat = (
    Intl as unknown as {
      DurationFormat?: new (
        locale?: string,
        options?: Record<string, unknown>,
      ) => { format: (value: Record<string, number>) => string };
    }
  ).DurationFormat;

  if (DurationFormat) {
    try {
      const format = new DurationFormat(locale, { style: "short" });
      if (hours === 0) return format.format({ minutes });
      if (minutes === 0) return format.format({ hours });
      return format.format({ hours, minutes });
    } catch {
      // Fall through to the NumberFormat path.
    }
  }

  const unit = (value: number, name: "hour" | "minute") => {
    const key = `${locale ?? ""}|${name}`;
    let format = durationFormatters.get(key);
    if (!format) {
      try {
        format = new Intl.NumberFormat(locale, {
          style: "unit",
          unit: name,
          unitDisplay: "short",
        });
      } catch {
        format = new Intl.NumberFormat(locale);
      }
      durationFormatters.set(key, format);
    }
    return format.format(value);
  };

  if (hours === 0) return unit(minutes, "minute");
  if (minutes === 0) return unit(hours, "hour");
  return `${unit(hours, "hour")} ${unit(minutes, "minute")}`;
}
