import { addDays, type PlainDate } from "@/lib/date";
import {
  MS_PER_DAY,
  MS_PER_HOUR,
  MS_PER_MINUTE,
  dateTimeToUTCms,
  isValidDateTime,
  parseISODateTime,
  toISODateTime,
  toPlainDate,
  toPlainDateTime,
  toPlainTime,
  utcMsToDateTime,
  type PlainDateTime,
  type PlainTime,
} from "@/lib/datetime";

/**
 * Time zones, built on `Intl` alone.
 *
 * **Why this file is the hard one.** `@/lib/date` and `@/lib/datetime` are pure integer maths over
 * records; nothing in them can be wrong in a way that depends on the user. This file is where
 * wall-clock readings meet real instants, and that mapping is neither total nor one-to-one:
 *
 * - **Gaps.** On 8 March 2026 in New York, clocks jump 02:00 → 03:00. The wall-clock reading
 *   "02:30" **does not exist**. A naive implementation produces 01:30 or 03:30 depending on which
 *   way its arithmetic happens to round, silently, with no indication to the user.
 * - **Overlaps.** On 1 November 2026, clocks fall 02:00 → 01:00. "01:30" happens **twice**, an
 *   hour apart. A naive implementation picks one and the user's 01:30 flight reminder fires at the
 *   wrong one.
 *
 * Both are real, both are common (twice a year, in most of the populated world), and both produce
 * a *plausible-looking* wrong answer rather than an error. So this module does not just resolve
 * them — it **reports** what it did, in `ToInstantResult`, so the UI can tell the user. That is the
 * one non-negotiable requirement of the whole date/time block: a DST transition never silently
 * produces a wrong time.
 *
 * **No zone database.** There is no bundled tzdata and no library. Every offset is read back from
 * `Intl.DateTimeFormat#formatToParts`, which every engine implements against the host's own,
 * always-current IANA database. That handles fractional offsets (+05:45 Kathmandu, +10:30 Lord
 * Howe), historical offsets (Europe/Moscow was +04:00 in 2013), and zones that changed their rules
 * last month — none of which a bundled table would, and all of which are tested.
 *
 * **Temporal.** `ZonedDateTime` carries the same data as `Temporal.ZonedDateTime`, and the
 * disambiguation modes are Temporal's, with Temporal's defaults. If `globalThis.Temporal` exists
 * this module could delegate internally; it deliberately does not, because the `Intl` path is the
 * one that runs everywhere and a second code path that only some users exercise is a second code
 * path that only some users debug.
 */

/* -------------------------------------------------------------------------------------------------
 * Types
 * -----------------------------------------------------------------------------------------------*/

/**
 * An exact instant, told as the wall-clock reading in a particular zone.
 *
 * All three fields are redundant with each other by design: `dateTime` + `timeZone` determines the
 * instant (modulo the gap/overlap above), and `offsetMinutes` records **which** resolution was
 * chosen. That is what makes an overlap round-trip: "01:30-04:00" and "01:30-05:00" are the same
 * wall clock, different instants, and only the offset tells them apart.
 *
 * `Temporal.ZonedDateTime` carries exactly this, which is why RFC 9557 (below) is its string form.
 */
export interface ZonedDateTime {
  /** The wall-clock reading in `timeZone`. */
  dateTime: PlainDateTime;
  /** An IANA identifier ("Asia/Kolkata"), or "UTC". */
  timeZone: string;
  /** Minutes ahead of UTC at this instant. +330 for India, -300 for New York in winter. */
  offsetMinutes: number;
}

/** What happened when a wall-clock reading was mapped onto an instant. */
export type Disambiguation =
  /** Temporal's default: a gap moves **forward** past it, an overlap takes the **earlier**. */
  | "compatible"
  /** Both ambiguities resolve to the earlier instant. In a gap, that is the time before it. */
  | "earlier"
  /** Both resolve to the later instant. */
  | "later"
  /** Refuse to guess: the result carries an error for the UI to show. */
  | "reject";

/** Which of the two pathological cases a wall-clock reading fell into, if either. */
export type OffsetAmbiguity =
  /** Exactly one instant. The overwhelmingly common case. */
  | "none"
  /** The reading does not exist: clocks skipped over it. */
  | "gap"
  /** The reading happens twice: clocks repeated it. */
  | "overlap";

export interface ToInstantResult {
  /** The chosen instant in epoch milliseconds, or `null` when `reject` refused to choose. */
  epochMs: number | null;
  ambiguity: OffsetAmbiguity;
  /**
   * For a gap, the length skipped (usually 1 hour; 30 minutes on Lord Howe). For an overlap, the
   * length repeated. Zero when there is no ambiguity. In milliseconds.
   */
  gapMs: number;
  /** Both candidate instants, earlier first, for an overlap. Empty otherwise. */
  candidates: number[];
  /**
   * The reading actually used after disambiguation, which for a gap is **not** the one asked for:
   * 02:30 in a spring-forward gap becomes 03:30. The UI shows this in its notice.
   */
  dateTime: PlainDateTime | null;
  offsetMinutes: number | null;
}

/* -------------------------------------------------------------------------------------------------
 * Reading offsets
 * -----------------------------------------------------------------------------------------------*/

const offsetFormatters = new Map<string, Intl.DateTimeFormat>();

/**
 * Formatters are expensive (each loads locale and zone data) and a time list formats dozens of
 * values per render. Cached per zone; zones are few and the cache is effectively bounded by how
 * many a page shows.
 */
function offsetFormatter(timeZone: string): Intl.DateTimeFormat {
  const cached = offsetFormatters.get(timeZone);
  if (cached) return cached;
  // "en-US-u-ca-gregory" pins the Gregorian calendar and ASCII digits so the parts parse back as
  // numbers whatever the user's locale is. h23 avoids the "24" that h24 produces at midnight.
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

/** The wall-clock reading an instant shows as in a zone. */
export function fromEpochMs(epochMs: number, timeZone: string): PlainDateTime {
  const parts = offsetFormatter(timeZone).formatToParts(epochMs);
  const read = (type: Intl.DateTimeFormatPartTypes) => {
    const found = parts.find((part) => part.type === type)?.value;
    return found === undefined ? 0 : Number(found);
  };
  const era = parts.find((part) => part.type === "era")?.value;
  const year = read("year");
  return {
    // "BC"/"B" means year N is astronomical year 1-N (1 BC is year 0).
    year: era === "BC" || era === "B" ? 1 - year : year,
    month: read("month"),
    day: read("day"),
    // h23 reports midnight as 0; the modulo is belt and braces for an engine that reports 24.
    hour: read("hour") % 24,
    minute: read("minute"),
    second: read("second"),
    // Formatted parts have no sub-second precision; the caller keeps the real milliseconds.
    millisecond: 0,
  };
}

/**
 * How far ahead of UTC a zone is at a given instant, **in minutes**.
 *
 * Derived by formatting the instant in that zone and reading the wall-clock parts back as if they
 * were UTC: the difference between that and the real instant is the offset. Minutes rather than
 * milliseconds because every real offset is a whole number of minutes (the last sub-minute offset
 * was Liberia's -00:44:30, abolished in 1972) and minutes are what UIs show.
 *
 * Returns a whole number for +05:45 and +10:30 exactly as it does for -05:00.
 */
export function getOffset(epochMs: number, timeZone: string): number {
  const asUTC = dateTimeToUTCms(fromEpochMs(epochMs, timeZone));
  // Both sides are floored to the second, because the formatted parts have no milliseconds.
  return Math.round((asUTC - Math.floor(epochMs / 1000) * 1000) / MS_PER_MINUTE);
}

/** "+05:45", "-05:00", "+00:00". The form every offset UI shows. */
export function formatOffset(offsetMinutes: number, { utcPrefix = false } = {}): string {
  const sign = offsetMinutes < 0 ? "-" : "+";
  const total = Math.abs(offsetMinutes);
  const hours = String(Math.floor(total / 60)).padStart(2, "0");
  const minutes = String(total % 60).padStart(2, "0");
  return `${utcPrefix ? "UTC" : ""}${sign}${hours}:${minutes}`;
}

/* -------------------------------------------------------------------------------------------------
 * Wall clock -> instant (the hard direction)
 * -----------------------------------------------------------------------------------------------*/

/**
 * Maps a wall-clock reading in a zone onto an exact instant, reporting any ambiguity.
 *
 * **The algorithm.** Treat the reading as if it were UTC to get a first guess, then correct it by
 * the zone's offset. One correction is not enough — the offset *at the guess* may differ from the
 * offset *at the answer*, which is precisely what happens near a transition — so both candidate
 * offsets (the one before the transition and the one after) are computed and each is tested:
 *
 * - **Both candidates valid, and different** → the reading happens twice: an **overlap**.
 * - **Neither valid** → the reading is skipped: a **gap**.
 * - **Exactly one valid** → the ordinary case.
 *
 * "Valid" means: applying offset *o* to the reading gives an instant that, formatted back in the
 * zone, shows that same reading. That round-trip test is the only reliable check, because it asks
 * the zone database rather than guessing at its rules.
 *
 * A gap's resolution is a **shift, not a clamp**: 02:30 in a one-hour gap becomes 03:30 under
 * `compatible`/`later`, and 01:30 under `earlier`. Both are an hour from the requested reading, in
 * the direction the mode names. Returning 03:00 (the edge) would be a different, wrong answer that
 * happens to look tidier.
 */
export function toInstant(
  dateTime: PlainDateTime,
  timeZone: string,
  { disambiguation = "compatible" }: { disambiguation?: Disambiguation } = {},
): ToInstantResult {
  if (!isValidDateTime(dateTime)) {
    return EMPTY_RESULT;
  }

  const asUTC = dateTimeToUTCms(dateTime);

  // Two guesses, one on each side of any nearby transition. A day either side is far more than any
  // real transition (the largest ever was 24 hours, when Samoa skipped 30 December 2011; offsets
  // themselves span -12 to +14, hence the day).
  const offsetBefore = getOffset(asUTC - MS_PER_DAY, timeZone);
  const offsetAfter = getOffset(asUTC + MS_PER_DAY, timeZone);

  const candidates: number[] = [];
  for (const offset of offsetBefore === offsetAfter ? [offsetBefore] : [offsetBefore, offsetAfter]) {
    const instant = asUTC - offset * MS_PER_MINUTE;
    // The round-trip test: does the zone actually show this reading at this instant?
    if (getOffset(instant, timeZone) === offset && !candidates.includes(instant)) {
      candidates.push(instant);
    }
  }
  candidates.sort((a, b) => a - b);

  /* ---- the ordinary case ---- */

  if (candidates.length === 1) {
    const epochMs = candidates[0] as number;
    return {
      epochMs,
      ambiguity: "none",
      gapMs: 0,
      candidates: [],
      dateTime,
      offsetMinutes: getOffset(epochMs, timeZone),
    };
  }

  /* ---- overlap: the reading happens twice ---- */

  if (candidates.length > 1) {
    const earlier = candidates[0] as number;
    const later = candidates[candidates.length - 1] as number;
    if (disambiguation === "reject") {
      return {
        epochMs: null,
        ambiguity: "overlap",
        gapMs: later - earlier,
        candidates,
        dateTime,
        offsetMinutes: null,
      };
    }
    // Temporal's "compatible" takes the earlier instant in an overlap, matching every other
    // platform (java.time, NodaTime, python's fold=0).
    const chosen = disambiguation === "later" ? later : earlier;
    return {
      epochMs: chosen,
      ambiguity: "overlap",
      gapMs: later - earlier,
      candidates,
      dateTime,
      offsetMinutes: getOffset(chosen, timeZone),
    };
  }

  /* ---- gap: the reading does not exist ---- */

  // The gap's length is the difference between the offsets on either side of it.
  const gapMs = (offsetAfter - offsetBefore) * MS_PER_MINUTE;

  if (disambiguation === "reject") {
    return {
      epochMs: null,
      ambiguity: "gap",
      gapMs: Math.abs(gapMs),
      candidates: [],
      dateTime,
      offsetMinutes: null,
    };
  }

  // Shift by the gap: forward for "compatible"/"later", backward for "earlier". Temporal's
  // "compatible" moves a nonexistent time *later*, which is what a human means by "the clocks went
  // forward, so my 2:30 alarm rings at 3:30".
  const shift = disambiguation === "earlier" ? -Math.abs(gapMs) : Math.abs(gapMs);
  const shifted = utcMsToDateTime(asUTC + shift);
  const resolved = toInstant(shifted, timeZone, { disambiguation: "compatible" });

  return {
    epochMs: resolved.epochMs,
    ambiguity: "gap",
    gapMs: Math.abs(gapMs),
    candidates: [],
    dateTime: resolved.dateTime,
    offsetMinutes: resolved.offsetMinutes,
  };
}

const EMPTY_RESULT: ToInstantResult = {
  epochMs: null,
  ambiguity: "none",
  gapMs: 0,
  candidates: [],
  dateTime: null,
  offsetMinutes: null,
};

/* -------------------------------------------------------------------------------------------------
 * ZonedDateTime
 * -----------------------------------------------------------------------------------------------*/

/** Reads an instant as a zoned date-time. Always succeeds: this direction is total. */
export function fromInstant(epochMs: number, timeZone: string): ZonedDateTime {
  const dateTime = fromEpochMs(epochMs, timeZone);
  return {
    // Formatted parts have no milliseconds, so they come from the instant itself.
    dateTime: { ...dateTime, millisecond: ((epochMs % 1000) + 1000) % 1000 },
    timeZone,
    offsetMinutes: getOffset(epochMs, timeZone),
  };
}

/**
 * The instant a zoned date-time names.
 *
 * Uses the **stored offset** rather than re-resolving the wall clock, which is what makes an
 * overlap stable: a value created as the earlier 01:30 stays the earlier 01:30 across a save and
 * reload, instead of flipping to whichever side the default disambiguation prefers.
 */
export function toEpochMs(value: ZonedDateTime): number {
  return dateTimeToUTCms(value.dateTime) - value.offsetMinutes * MS_PER_MINUTE;
}

/** Builds a zoned value from a wall-clock reading, reporting any ambiguity alongside it. */
export function zonedFrom(
  dateTime: PlainDateTime,
  timeZone: string,
  options: { disambiguation?: Disambiguation } = {},
): { value: ZonedDateTime | null; result: ToInstantResult } {
  const result = toInstant(dateTime, timeZone, options);
  if (result.epochMs === null || result.dateTime === null || result.offsetMinutes === null) {
    return { value: null, result };
  }
  return {
    value: {
      // The *resolved* reading, which differs from the requested one inside a gap.
      dateTime: { ...result.dateTime, millisecond: dateTime.millisecond },
      timeZone,
      offsetMinutes: result.offsetMinutes,
    },
    result,
  };
}

/** The current instant as a zoned value. The one place this module reads the clock. */
export function now(timeZone: string): ZonedDateTime {
  return fromInstant(Date.now(), timeZone);
}

/** The current wall-clock reading in a zone. */
export function nowDateTime(timeZone: string): PlainDateTime {
  return now(timeZone).dateTime;
}

/** Today's date in a zone, as a PlainDate. */
export function todayIn(timeZone: string): PlainDate {
  return toPlainDate(nowDateTime(timeZone));
}

/* -------------------------------------------------------------------------------------------------
 * DST-safe arithmetic
 *
 * The distinction this section exists for: **exact time** vs **wall clock**. They give different
 * answers across a transition, and which one is right depends entirely on what the user meant.
 * -----------------------------------------------------------------------------------------------*/

/**
 * Adds **exact elapsed time**. 24 hours is always 86,400,000 milliseconds.
 *
 * Across a spring-forward boundary this lands on a *different clock reading*: 09:00 + 24h in New
 * York on 7 March 2026 is **10:00** on the 8th, because an hour of that day did not happen.
 *
 * Use this for anything measured in real elapsed time: a 90-minute meeting's end, a timer, a
 * token's expiry, "in 3 hours".
 */
export function addExact(value: ZonedDateTime, ms: number): ZonedDateTime {
  return fromInstant(toEpochMs(value) + ms, value.timeZone);
}

/**
 * Adds **calendar days**, keeping the clock reading, then re-resolves it.
 *
 * 09:00 + 1 day is 09:00 the next day, whatever the clocks did — which may be 23 or 25 hours of
 * elapsed time. Use this for anything a human would describe in days: a daily stand-up, "same time
 * tomorrow", a recurring reminder.
 *
 * The re-resolution is what makes it safe: if the new reading lands in a gap (a 02:30 daily alarm
 * on a spring-forward day), the disambiguation applies and the returned `result` says so, exactly
 * as it does on first entry.
 */
export function addCalendarDays(
  value: ZonedDateTime,
  days: number,
  options: { disambiguation?: Disambiguation } = {},
): { value: ZonedDateTime | null; result: ToInstantResult } {
  const moved = toPlainDateTime(
    addDays(toPlainDate(value.dateTime), days),
    toPlainTime(value.dateTime),
  );
  return zonedFrom(moved, value.timeZone, options);
}

/**
 * Sets the clock reading on the same calendar day, re-resolving against the zone.
 *
 * What a time picker does when the user picks a slot: the date is already chosen, the time changes,
 * and the result must be re-checked for a gap or overlap on that date.
 */
export function withTime(
  value: ZonedDateTime,
  time: PlainTime,
  options: { disambiguation?: Disambiguation } = {},
): { value: ZonedDateTime | null; result: ToInstantResult } {
  return zonedFrom(toPlainDateTime(toPlainDate(value.dateTime), time), value.timeZone, options);
}

/** Moves a zoned value to another zone, keeping the same instant. The clock reading changes. */
export function withTimeZone(value: ZonedDateTime, timeZone: string): ZonedDateTime {
  return fromInstant(toEpochMs(value), timeZone);
}

/* -------------------------------------------------------------------------------------------------
 * Zone identifiers
 * -----------------------------------------------------------------------------------------------*/

const validZones = new Map<string, boolean>();

/**
 * Whether the host recognises a zone identifier.
 *
 * Probed by constructing a formatter, which throws `RangeError` for an unknown zone. Cached,
 * because the throw-and-catch is the expensive part and a TimeZoneSelect asks about hundreds.
 */
export function isValidTimeZone(timeZone: string): boolean {
  const cached = validZones.get(timeZone);
  if (cached !== undefined) return cached;
  let valid = false;
  try {
    new Intl.DateTimeFormat("en-US", { timeZone });
    valid = true;
  } catch {
    valid = false;
  }
  validZones.set(timeZone, valid);
  return valid;
}

const canonicalZones = new Map<string, string>();

/**
 * Link names the host may not resolve on its own.
 *
 * **Why a table exists at all**, when the whole point of this module is to have no bundled data:
 * engines genuinely disagree about whether `resolvedOptions().timeZone` canonicalizes. The spec
 * permits echoing the input back, and several engines in current use do — Node's ICU build
 * returns "Asia/Calcutta" unchanged, which is verified by `timezone.test.ts`. Without a fallback,
 * a TimeZoneSelect would show "Asia/Calcutta" and "Asia/Kolkata" as two separate zones with
 * identical offsets, and a value stored under one would not match a list built from the other.
 *
 * It is used **only as a fallback**: the host is asked first, and a host that does canonicalize
 * wins outright, so this never overrides a more current answer. It covers the links a user is
 * realistically holding in stored data — the pre-2017 names and the `US/*` and `Etc/*` families —
 * rather than attempting the full ~600-entry link list, which would be the rotting copy of tzdata
 * this design avoids. An unlisted alias simply stays as it is, which is correct behaviour rather
 * than a wrong answer.
 */
const ZONE_LINKS: Record<string, string> = {
  "Asia/Calcutta": "Asia/Kolkata",
  "Asia/Katmandu": "Asia/Kathmandu",
  "Asia/Rangoon": "Asia/Yangon",
  "Asia/Saigon": "Asia/Ho_Chi_Minh",
  "Asia/Chungking": "Asia/Chongqing",
  "Asia/Dacca": "Asia/Dhaka",
  "Asia/Macao": "Asia/Macau",
  "Asia/Thimbu": "Asia/Thimphu",
  "Asia/Ulan_Bator": "Asia/Ulaanbaatar",
  "America/Buenos_Aires": "America/Argentina/Buenos_Aires",
  "America/Godthab": "America/Nuuk",
  "Atlantic/Faeroe": "Atlantic/Faroe",
  "Europe/Kiev": "Europe/Kyiv",
  "Pacific/Ponape": "Pacific/Pohnpei",
  "Pacific/Truk": "Pacific/Chuuk",
  "Australia/Canberra": "Australia/Sydney",
  "US/Eastern": "America/New_York",
  "US/Central": "America/Chicago",
  "US/Mountain": "America/Denver",
  "US/Pacific": "America/Los_Angeles",
  "US/Alaska": "America/Anchorage",
  "US/Hawaii": "Pacific/Honolulu",
  "US/Arizona": "America/Phoenix",
  "Canada/Eastern": "America/Toronto",
  "Canada/Pacific": "America/Vancouver",
  "Canada/Central": "America/Winnipeg",
  "Canada/Mountain": "America/Edmonton",
  "Brazil/East": "America/Sao_Paulo",
  "Europe/Belfast": "Europe/London",
  GB: "Europe/London",
  "GB-Eire": "Europe/London",
  Eire: "Europe/Dublin",
  NZ: "Pacific/Auckland",
  "Etc/UTC": "UTC",
  "Etc/GMT": "UTC",
  "Etc/Universal": "UTC",
  "Etc/Zulu": "UTC",
  Universal: "UTC",
  Zulu: "UTC",
  GMT: "UTC",
  "GMT+0": "UTC",
  "GMT-0": "UTC",
  GMT0: "UTC",
  Greenwich: "UTC",
  UCT: "UTC",
  "Etc/UCT": "UTC",
};

/**
 * The modern IANA name for a zone, resolving aliases: "Asia/Calcutta" → "Asia/Kolkata",
 * "US/Eastern" → "America/New_York", "utc" → "UTC".
 *
 * Asks `Intl.DateTimeFormat#resolvedOptions` first, so a host that keeps its own current alias
 * table wins. When the host echoes the input back — which the spec permits and several engines do
 * — `ZONE_LINKS` resolves the common cases (see its note). Case is normalised either way, so
 * "utc" and "UTC" are one zone.
 *
 * A stored "Asia/Calcutta" must be run through this before being compared with a list of zone
 * ids, which is what TimeZoneSelect does to dedupe.
 *
 * An unrecognised identifier is returned unchanged rather than thrown away: a value from a backend
 * the host does not know about is still the user's data.
 */
export function canonicalizeTimeZone(timeZone: string): string {
  const cached = canonicalZones.get(timeZone);
  if (cached !== undefined) return cached;

  let canonical = timeZone;
  try {
    const resolved = new Intl.DateTimeFormat("en-US", { timeZone }).resolvedOptions().timeZone;
    if (resolved) canonical = resolved;
  } catch {
    canonical = timeZone;
  }

  // The host echoed the input (or does not canonicalize at all): resolve the link ourselves.
  // Matched case-insensitively, because zone ids are compared that way and "utc" is common.
  const linked = ZONE_LINKS[canonical] ?? findLink(canonical);
  if (linked) canonical = linked;

  canonicalZones.set(timeZone, canonical);
  return canonical;
}

function findLink(timeZone: string): string | undefined {
  const lower = timeZone.toLowerCase();
  for (const [alias, target] of Object.entries(ZONE_LINKS)) {
    if (alias.toLowerCase() === lower) return target;
  }
  return undefined;
}

/** The host's own zone, canonicalized. "UTC" when the host will not say. */
export function getLocalTimeZone(): string {
  try {
    return canonicalizeTimeZone(Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC");
  } catch {
    return "UTC";
  }
}

/* -------------------------------------------------------------------------------------------------
 * RFC 9557 serialization
 *
 * "2026-12-10T09:00:00+05:30[Asia/Kolkata]" — the format Temporal.ZonedDateTime round-trips
 * through, standardised as RFC 9557 (an extension of RFC 3339).
 *
 * Both the offset and the zone are carried because neither alone is enough: the offset pins the
 * instant (which is what disambiguates an overlap) and the zone says how to do arithmetic later
 * (an offset alone cannot tell you what next Tuesday's offset will be).
 * -----------------------------------------------------------------------------------------------*/

const RFC_9557 =
  /^(.+?[Tt ][0-9:.]+)(Z|[+-]\d{2}:?\d{2})?(?:\[([A-Za-z0-9_+\-/.]+)\])?$/;

/** "2026-12-10T09:00:00+05:30[Asia/Kolkata]". */
export function toRFC9557(
  value: ZonedDateTime,
  { precision = "second" }: { precision?: "minute" | "second" | "millisecond" | "auto" } = {},
): string {
  const stamp = toISODateTime(value.dateTime, { precision });
  return `${stamp}${formatOffset(value.offsetMinutes)}[${value.timeZone}]`;
}

/**
 * Strict RFC 9557 parse.
 *
 * Three shapes are accepted, in descending order of information:
 *  1. **reading + offset + zone** — complete. The offset is honoured, so a value saved during an
 *     overlap reloads onto the same instant it was saved as. A *conflicting* offset (one the zone
 *     never has at that reading) is rejected rather than quietly corrected, because the two parts
 *     disagreeing means the data is wrong and picking one hides that.
 *  2. **reading + zone, no offset** — resolved with `disambiguation` (default "compatible").
 *  3. **reading + "Z" or offset, no zone** — an instant with no zone. Needs `defaultTimeZone` to
 *     become a `ZonedDateTime`; without one it is `null`, because inventing the viewer's zone here
 *     is the error this whole module avoids.
 */
export function parseRFC9557(
  value: string | null | undefined,
  {
    disambiguation = "compatible",
    defaultTimeZone,
  }: { disambiguation?: Disambiguation; defaultTimeZone?: string } = {},
): ZonedDateTime | null {
  if (typeof value !== "string") return null;
  const match = RFC_9557.exec(value.trim());
  if (!match) return null;

  const dateTime = parseISODateTime(match[1] ?? "");
  if (!dateTime) return null;

  const offsetText = match[2];
  const zoneText = match[3];
  const offsetMinutes = offsetText === undefined ? null : parseOffsetMinutes(offsetText);
  if (offsetText !== undefined && offsetMinutes === null) return null;

  const timeZone = zoneText ?? defaultTimeZone;
  if (timeZone === undefined || !isValidTimeZone(timeZone)) {
    // An instant with no zone, and no default to put it in. See (3) above.
    return null;
  }
  const canonical = canonicalizeTimeZone(timeZone);

  if (offsetMinutes === null) {
    // (2): resolve the reading.
    return zonedFrom(dateTime, canonical, { disambiguation }).value;
  }

  if (zoneText === undefined) {
    // (3) with a default zone: the string names an instant, so convert it into the zone rather
    // than reading its wall clock as that zone's.
    return fromInstant(dateTimeToUTCms(dateTime) - offsetMinutes * MS_PER_MINUTE, canonical);
  }

  // (1): verify the offset is one the zone really has at this reading.
  const instant = dateTimeToUTCms(dateTime) - offsetMinutes * MS_PER_MINUTE;
  if (getOffset(instant, canonical) !== offsetMinutes) return null;
  return { dateTime, timeZone: canonical, offsetMinutes };
}

/** "+05:30", "-0500", "Z" → minutes. Null for anything else. */
function parseOffsetMinutes(text: string): number | null {
  if (text === "Z" || text === "z") return 0;
  const match = /^([+-])(\d{2}):?(\d{2})$/.exec(text);
  if (!match) return null;
  const hours = Number(match[2]);
  const minutes = Number(match[3]);
  if (hours > 23 || minutes > 59) return null;
  const total = hours * 60 + minutes;
  return match[1] === "-" ? -total : total;
}

/** The UTC ISO instant a zoned value names: "2026-12-10T03:30:00.000Z". For backends. */
export function toUTCISOString(value: ZonedDateTime): string {
  const utc = utcMsToDateTime(toEpochMs(value));
  return `${toISODateTime(utc, { precision: "millisecond" })}Z`;
}

/**
 * Parses an instant — "…Z" or "…±HH:mm" — into epoch milliseconds, without `Date.parse`.
 *
 * `Date.parse` is specified to be implementation-defined for anything but the exact ISO grammar,
 * and engines genuinely differ on the edges. This accepts precisely RFC 3339 and nothing else.
 */
export function instantFromISO(value: string | null | undefined): number | null {
  if (typeof value !== "string") return null;
  const match = /^(.+?[Tt ][0-9:.]+)(Z|z|[+-]\d{2}:?\d{2})$/.exec(value.trim());
  if (!match) return null;
  const dateTime = parseISODateTime(match[1] ?? "");
  const offsetMinutes = parseOffsetMinutes(match[2] ?? "");
  if (!dateTime || offsetMinutes === null) return null;
  return dateTimeToUTCms(dateTime) - offsetMinutes * MS_PER_MINUTE;
}

/* -------------------------------------------------------------------------------------------------
 * Zone names
 * -----------------------------------------------------------------------------------------------*/

const nameFormatters = new Map<string, Intl.DateTimeFormat>();

function nameFormatter(
  timeZone: string,
  locale: string | undefined,
  style: "short" | "long" | "shortGeneric" | "longGeneric",
): Intl.DateTimeFormat {
  const key = `${timeZone}|${locale ?? ""}|${style}`;
  const cached = nameFormatters.get(key);
  if (cached) return cached;
  const made = new Intl.DateTimeFormat(locale, { timeZone, timeZoneName: style });
  nameFormatters.set(key, made);
  return made;
}

/**
 * The zone's name at an instant: "EST" / "Eastern Standard Time" / "Eastern Time".
 *
 * The instant matters — the same zone is "EST" in January and "EDT" in July — which is why this
 * takes one rather than being a property of the zone.
 *
 * - `short` ("EST", "GMT+5:30") is what a compact time display shows.
 * - `long` ("Eastern Standard Time") names the current *offset*, so it flips with DST.
 * - `longGeneric` ("Eastern Time") names the *zone*, so it is stable year-round — the right
 *   choice for a zone picker, where "Eastern Standard Time" in July would be wrong.
 *
 * Falls back to the formatted offset when the engine has no name, which is common for `*Generic`
 * styles in locales with thin CLDR data.
 */
export function getTimeZoneName(
  epochMs: number,
  timeZone: string,
  {
    locale,
    style = "short",
  }: { locale?: string; style?: "short" | "long" | "shortGeneric" | "longGeneric" } = {},
): string {
  try {
    const parts = nameFormatter(timeZone, locale, style).formatToParts(epochMs);
    const name = parts.find((part) => part.type === "timeZoneName")?.value;
    if (name) return name;
  } catch {
    // An engine without the style, or an unknown zone: fall through to the offset.
  }
  try {
    return formatOffset(getOffset(epochMs, timeZone), { utcPrefix: true });
  } catch {
    // An entirely unknown zone: `getOffset` cannot build a formatter either. A label is still
    // owed to the caller — this runs inside a render — so UTC is reported rather than throwing
    // a RangeError out of a component tree.
    return formatOffset(0, { utcPrefix: true });
  }
}

/**
 * Whether the zone is observing daylight saving at an instant.
 *
 * Determined by comparing against the **minimum** offset the zone shows across the year, which is
 * its standard offset in every northern- and southern-hemisphere zone alike. Not read from a flag
 * because `Intl` exposes none.
 */
export function isDST(epochMs: number, timeZone: string): boolean {
  const offset = getOffset(epochMs, timeZone);
  const { year } = fromEpochMs(epochMs, timeZone);
  let standard = offset;
  // January and July bracket both hemispheres' DST periods.
  for (const month of [1, 7]) {
    const probe = dateTimeToUTCms({
      year,
      month,
      day: 1,
      hour: 12,
      minute: 0,
      second: 0,
      millisecond: 0,
    });
    standard = Math.min(standard, getOffset(probe, timeZone));
  }
  return offset > standard;
}

/* -------------------------------------------------------------------------------------------------
 * Transitions
 * -----------------------------------------------------------------------------------------------*/

export interface Transition {
  /** The instant the offset changes. */
  epochMs: number;
  offsetBefore: number;
  offsetAfter: number;
  /** Positive when clocks move forward (a gap), negative when they move back (an overlap). */
  shiftMs: number;
}

/**
 * Finds the offset change within a calendar day in a zone, if there is one.
 *
 * Needed because a time list for a transition day cannot be generated by stepping a clock: on a
 * spring-forward day one hour of readings does not exist, and on a fall-back day one hour of
 * readings happens twice. `generateDaySlots` uses this to produce slots from **real instants**
 * instead, so the list never shows an impossible time or hides a real one.
 *
 * Found by binary search on the offset between the day's start and end — around 17 `Intl` calls,
 * done once per day shown, which is far cheaper than scanning minute by minute.
 */
export function findTransition(date: PlainDate, timeZone: string): Transition | null {
  // Probe from noon the previous day to noon the next, so a midnight transition is inside the
  // window. (Several zones do transition at midnight; Chile and Cuba among them.)
  const dayStart = dateTimeToUTCms(toPlainDateTime(date)) - MS_PER_DAY / 2;
  const dayEnd = dayStart + 2 * MS_PER_DAY;

  let low = dayStart;
  let high = dayEnd;
  const offsetLow = getOffset(low, timeZone);
  const offsetHigh = getOffset(high, timeZone);
  if (offsetLow === offsetHigh) return null;

  // Narrow to the exact millisecond. Stopping at a minute of resolution would leave `high` up to
  // a minute past the true boundary, and a transition instant that is 28 seconds late is a
  // transition instant that compares unequal to the real one — so the search runs to the end.
  // It is ~41 iterations over a two-day window, done once per day displayed.
  while (high - low > 1) {
    const mid = low + Math.floor((high - low) / 2);
    if (getOffset(mid, timeZone) === offsetLow) low = mid;
    else high = mid;
  }

  const shiftMs = (offsetHigh - offsetLow) * MS_PER_MINUTE;
  // The transition is only this day's if it actually falls on it.
  const transitionDate = toPlainDate(fromEpochMs(high, timeZone));
  if (
    transitionDate.year !== date.year ||
    transitionDate.month !== date.month ||
    transitionDate.day !== date.day
  ) {
    return null;
  }
  return { epochMs: high, offsetBefore: offsetLow, offsetAfter: offsetHigh, shiftMs };
}

export interface DaySlot {
  /** The exact instant this slot names. */
  epochMs: number;
  /** The wall-clock reading shown for it. */
  dateTime: PlainDateTime;
  offsetMinutes: number;
  /**
   * True for the second of a repeated pair on a fall-back day. The UI shows the offset or
   * abbreviation beside these, because "01:30" alone appears twice and names two instants.
   */
  repeated: boolean;
}

/**
 * Every slot of `stepMs` on a calendar day in a zone, generated from **instants**.
 *
 * This is the function that makes transition days correct. Stepping a clock face from midnight
 * produces 02:30 on a spring-forward day (a time that does not exist) and produces 01:30 once on a
 * fall-back day (hiding one of the two real slots). Stepping *instants* instead produces exactly
 * the readings that occur: the skipped hour is simply absent, and the repeated hour appears twice,
 * each with its own offset.
 *
 * On an ordinary day — which is 363 days a year — this returns the obvious list.
 */
export function generateDaySlots(
  date: PlainDate,
  timeZone: string,
  stepMs: number,
): DaySlot[] {
  if (!Number.isFinite(stepMs) || stepMs <= 0) return [];

  const startOfDay = toInstant(toPlainDateTime(date), timeZone, { disambiguation: "compatible" });
  const nextDay = toInstant(toPlainDateTime(addDays(date, 1)), timeZone, {
    disambiguation: "compatible",
  });
  if (startOfDay.epochMs === null || nextDay.epochMs === null) return [];

  const slots: DaySlot[] = [];
  const seen = new Map<number, number>();
  // A day is at most 25 hours plus a little; the cap is a guard against a pathological step.
  const limit = Math.ceil((26 * MS_PER_HOUR) / stepMs) + 2;

  for (
    let instant = startOfDay.epochMs, index = 0;
    instant < nextDay.epochMs && index < limit;
    instant += stepMs, index++
  ) {
    const offsetMinutes = getOffset(instant, timeZone);
    const dateTime = { ...fromEpochMs(instant, timeZone), millisecond: 0 };
    // Two instants showing the same reading: the later one is the repeat.
    const key = dateTimeToUTCms(dateTime);
    const previous = seen.get(key);
    seen.set(key, instant);
    slots.push({ epochMs: instant, dateTime, offsetMinutes, repeated: previous !== undefined });
  }

  return slots;
}
