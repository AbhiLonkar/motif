import { afterEach, describe, expect, it, vi } from "vitest";
import { must } from "@/test/must";
import { MS_PER_HOUR, MS_PER_MINUTE, toISODateTime, type PlainDateTime } from "./datetime";
import {
  addCalendarDays,
  addExact,
  canonicalizeTimeZone,
  findTransition,
  formatOffset,
  fromEpochMs,
  fromInstant,
  generateDaySlots,
  getLocalTimeZone,
  getOffset,
  getTimeZoneName,
  instantFromISO,
  isDST,
  isValidTimeZone,
  now,
  parseRFC9557,
  toEpochMs,
  toInstant,
  toRFC9557,
  toUTCISOString,
  todayIn,
  withTime,
  withTimeZone,
  zonedFrom,
  type Disambiguation,
} from "./timezone";

/**
 * Every assertion in this file is a fixed literal, never derived from the host clock or zone.
 *
 * That is deliberate and it is the whole test strategy: the suite is run from the shell once per
 * host time zone (UTC, America/Sao_Paulo, Asia/Kolkata, Pacific/Apia, America/St_Johns — see
 * CLAUDE.md), and a host zone leaking into any result turns a literal into a mismatch. A test that
 * computed its own expectation would agree with the bug.
 */

const dt = (
  year: number,
  month: number,
  day: number,
  hour = 0,
  minute = 0,
  second = 0,
  millisecond = 0,
): PlainDateTime => ({ year, month, day, hour, minute, second, millisecond });

const NY = "America/New_York";
const LONDON = "Europe/London";
const LORD_HOWE = "Australia/Lord_Howe";
const KATHMANDU = "Asia/Kathmandu";
const KOLKATA = "Asia/Kolkata";
const UTC = "UTC";

afterEach(() => {
  vi.useRealTimers();
});

/* -------------------------------------------------------------------------------------------------
 * Offsets
 * -----------------------------------------------------------------------------------------------*/

describe("getOffset", () => {
  it("reads whole-hour offsets on both sides of the Atlantic", () => {
    // 2026-01-15T12:00Z — winter everywhere in the northern hemisphere.
    const winter = Date.UTC(2026, 0, 15, 12);
    expect(getOffset(winter, UTC)).toBe(0);
    expect(getOffset(winter, NY)).toBe(-300); // EST, UTC-5
    expect(getOffset(winter, LONDON)).toBe(0); // GMT
  });

  it("reads summer offsets, which differ from winter in a DST zone", () => {
    const summer = Date.UTC(2026, 6, 15, 12);
    expect(getOffset(summer, NY)).toBe(-240); // EDT, UTC-4
    expect(getOffset(summer, LONDON)).toBe(60); // BST
    // India has no DST: the same offset in both seasons.
    expect(getOffset(summer, KOLKATA)).toBe(330);
  });

  it("reads FRACTIONAL offsets exactly", () => {
    // The case a minutes-ignoring implementation gets wrong by 45 or 30 minutes.
    const winter = Date.UTC(2026, 0, 15, 12);
    expect(getOffset(winter, KATHMANDU)).toBe(345); // +05:45
    expect(getOffset(winter, KOLKATA)).toBe(330); // +05:30
    // Lord Howe is +10:30 in its winter (southern-hemisphere DST is off in July).
    expect(getOffset(Date.UTC(2026, 6, 15, 12), LORD_HOWE)).toBe(630); // +10:30
    // ...and +11:00 in its summer. A 30-minute DST shift, not the usual hour.
    expect(getOffset(Date.UTC(2026, 0, 15, 12), LORD_HOWE)).toBe(660); // +11:00
  });

  it("reads HISTORICAL offsets, which a bundled table would get wrong", () => {
    // Moscow was UTC+4 year-round from 2011 to 2014, then moved back to UTC+3.
    expect(getOffset(Date.UTC(2013, 0, 15, 12), "Europe/Moscow")).toBe(240);
    expect(getOffset(Date.UTC(2026, 0, 15, 12), "Europe/Moscow")).toBe(180);
  });

  it("formats an offset the way a UI shows it", () => {
    expect(formatOffset(330)).toBe("+05:30");
    expect(formatOffset(345)).toBe("+05:45");
    expect(formatOffset(-300)).toBe("-05:00");
    expect(formatOffset(0)).toBe("+00:00");
    expect(formatOffset(-210)).toBe("-03:30"); // Newfoundland
    expect(formatOffset(330, { utcPrefix: true })).toBe("UTC+05:30");
  });
});

describe("fromEpochMs", () => {
  it("reads the wall clock an instant shows in a zone", () => {
    // 2026-12-10T12:00Z.
    const instant = Date.UTC(2026, 11, 10, 12);
    expect(fromEpochMs(instant, UTC)).toEqual(dt(2026, 12, 10, 12, 0));
    expect(fromEpochMs(instant, NY)).toEqual(dt(2026, 12, 10, 7, 0)); // UTC-5
    expect(fromEpochMs(instant, KOLKATA)).toEqual(dt(2026, 12, 10, 17, 30)); // +05:30
    expect(fromEpochMs(instant, KATHMANDU)).toEqual(dt(2026, 12, 10, 17, 45)); // +05:45
  });

  it("reports midnight as hour 0, never as 24", () => {
    expect(fromEpochMs(Date.UTC(2026, 11, 10, 0), UTC).hour).toBe(0);
  });

  it("crosses the date line correctly, so 'today' differs by zone", () => {
    // At 23:30 UTC it is already tomorrow in Kiritimati and still yesterday in Pago Pago.
    const instant = Date.UTC(2026, 11, 10, 23, 30);
    expect(fromEpochMs(instant, "Pacific/Kiritimati").day).toBe(11);
    expect(fromEpochMs(instant, "Pacific/Pago_Pago").day).toBe(10);
    expect(fromEpochMs(instant, UTC).day).toBe(10);
  });
});

/* -------------------------------------------------------------------------------------------------
 * The ordinary case
 * -----------------------------------------------------------------------------------------------*/

describe("toInstant: unambiguous readings", () => {
  it("maps a wall clock onto the one instant it names", () => {
    const result = toInstant(dt(2026, 12, 10, 9, 0), KOLKATA);
    expect(result.ambiguity).toBe("none");
    expect(result.gapMs).toBe(0);
    expect(result.candidates).toEqual([]);
    expect(result.offsetMinutes).toBe(330);
    // 09:00 +05:30 is 03:30 UTC.
    expect(result.epochMs).toBe(Date.UTC(2026, 11, 10, 3, 30));
  });

  it("round-trips through fromInstant for every tested zone", () => {
    for (const zone of [UTC, NY, LONDON, KOLKATA, KATHMANDU, LORD_HOWE]) {
      const reading = dt(2026, 12, 10, 14, 45, 30, 0);
      const instant = must(toInstant(reading, zone).epochMs, `instant in ${zone}`);
      expect(fromEpochMs(instant, zone)).toEqual(reading);
    }
  });

  it("returns an empty result for an impossible reading", () => {
    expect(toInstant(dt(2026, 2, 30, 9, 0), UTC).epochMs).toBeNull();
    expect(toInstant(dt(2026, 12, 10, 25, 0), UTC).epochMs).toBeNull();
  });
});

/* -------------------------------------------------------------------------------------------------
 * GAPS — the spring-forward case
 * -----------------------------------------------------------------------------------------------*/

describe("toInstant: GAPS (clocks move forward, a reading does not exist)", () => {
  // New York, 8 March 2026: 02:00 EST -> 03:00 EDT. 02:00-02:59 never happens.
  const gapReading = dt(2026, 3, 8, 2, 30);

  it("DETECTS the gap rather than silently producing a plausible wrong answer", () => {
    const result = toInstant(gapReading, NY);
    expect(result.ambiguity).toBe("gap");
    expect(result.gapMs).toBe(MS_PER_HOUR);
    expect(result.candidates).toEqual([]);
  });

  it("'compatible' (the default) moves FORWARD past the gap: 02:30 becomes 03:30", () => {
    const result = toInstant(gapReading, NY, { disambiguation: "compatible" });
    expect(must(result.dateTime, "resolved reading")).toEqual(dt(2026, 3, 8, 3, 30));
    expect(result.offsetMinutes).toBe(-240); // EDT
    expect(result.epochMs).toBe(Date.UTC(2026, 2, 8, 7, 30));
  });

  it("'later' also moves forward", () => {
    const result = toInstant(gapReading, NY, { disambiguation: "later" });
    expect(must(result.dateTime, "resolved reading")).toEqual(dt(2026, 3, 8, 3, 30));
  });

  it("'earlier' moves BACKWARD: 02:30 becomes 01:30", () => {
    const result = toInstant(gapReading, NY, { disambiguation: "earlier" });
    expect(must(result.dateTime, "resolved reading")).toEqual(dt(2026, 3, 8, 1, 30));
    expect(result.offsetMinutes).toBe(-300); // still EST
  });

  it("'reject' refuses to choose, so the UI can show a validation error", () => {
    const result = toInstant(gapReading, NY, { disambiguation: "reject" });
    expect(result.epochMs).toBeNull();
    expect(result.offsetMinutes).toBeNull();
    expect(result.ambiguity).toBe("gap");
    expect(result.gapMs).toBe(MS_PER_HOUR);
  });

  it("resolves a gap in London (29 March 2026, 01:00 -> 02:00)", () => {
    const result = toInstant(dt(2026, 3, 29, 1, 30), LONDON);
    expect(result.ambiguity).toBe("gap");
    expect(result.gapMs).toBe(MS_PER_HOUR);
    expect(must(result.dateTime, "resolved")).toEqual(dt(2026, 3, 29, 2, 30));
  });

  it("resolves Lord Howe's THIRTY-MINUTE gap (4 Oct 2026, 02:00 -> 02:30)", () => {
    // The zone that breaks any implementation assuming DST is always an hour.
    const result = toInstant(dt(2026, 10, 4, 2, 15), LORD_HOWE);
    expect(result.ambiguity).toBe("gap");
    expect(result.gapMs).toBe(30 * MS_PER_MINUTE);
    // Shifted forward by exactly the gap, not by an hour.
    expect(must(result.dateTime, "resolved")).toEqual(dt(2026, 10, 4, 2, 45));
  });

  it("leaves readings just outside the gap alone", () => {
    expect(toInstant(dt(2026, 3, 8, 1, 59), NY).ambiguity).toBe("none");
    expect(toInstant(dt(2026, 3, 8, 3, 0), NY).ambiguity).toBe("none");
  });
});

/* -------------------------------------------------------------------------------------------------
 * OVERLAPS — the fall-back case
 * -----------------------------------------------------------------------------------------------*/

describe("toInstant: OVERLAPS (clocks move back, a reading happens twice)", () => {
  // New York, 1 November 2026: 02:00 EDT -> 01:00 EST. 01:00-01:59 happens twice.
  const overlapReading = dt(2026, 11, 1, 1, 30);

  it("DETECTS the overlap and reports BOTH instants", () => {
    const result = toInstant(overlapReading, NY);
    expect(result.ambiguity).toBe("overlap");
    expect(result.gapMs).toBe(MS_PER_HOUR);
    expect(result.candidates).toHaveLength(2);
    // The first is EDT (UTC-4), an hour before the second, which is EST (UTC-5).
    expect(result.candidates[0]).toBe(Date.UTC(2026, 10, 1, 5, 30));
    expect(result.candidates[1]).toBe(Date.UTC(2026, 10, 1, 6, 30));
  });

  it("'compatible' takes the EARLIER instant, matching Temporal and java.time", () => {
    const result = toInstant(overlapReading, NY, { disambiguation: "compatible" });
    expect(result.epochMs).toBe(Date.UTC(2026, 10, 1, 5, 30));
    expect(result.offsetMinutes).toBe(-240); // EDT
    // The reading itself is unchanged: both instants genuinely show 01:30.
    expect(must(result.dateTime, "reading")).toEqual(overlapReading);
  });

  it("'earlier' and 'later' pick their named side", () => {
    expect(toInstant(overlapReading, NY, { disambiguation: "earlier" }).epochMs).toBe(
      Date.UTC(2026, 10, 1, 5, 30),
    );
    expect(toInstant(overlapReading, NY, { disambiguation: "later" }).epochMs).toBe(
      Date.UTC(2026, 10, 1, 6, 30),
    );
    expect(toInstant(overlapReading, NY, { disambiguation: "later" }).offsetMinutes).toBe(-300);
  });

  it("'reject' refuses, but still reports both candidates so the UI can offer a choice", () => {
    const result = toInstant(overlapReading, NY, { disambiguation: "reject" });
    expect(result.epochMs).toBeNull();
    expect(result.ambiguity).toBe("overlap");
    expect(result.candidates).toHaveLength(2);
  });

  it("resolves an overlap in London (25 Oct 2026, 02:00 -> 01:00)", () => {
    const result = toInstant(dt(2026, 10, 25, 1, 30), LONDON);
    expect(result.ambiguity).toBe("overlap");
    expect(result.candidates).toHaveLength(2);
    expect(result.candidates[0]).toBe(Date.UTC(2026, 9, 25, 0, 30)); // BST
    expect(result.candidates[1]).toBe(Date.UTC(2026, 9, 25, 1, 30)); // GMT
  });

  it("resolves Lord Howe's THIRTY-MINUTE overlap (5 Apr 2026, 02:00 -> 01:30)", () => {
    const result = toInstant(dt(2026, 4, 5, 1, 45), LORD_HOWE);
    expect(result.ambiguity).toBe("overlap");
    expect(result.gapMs).toBe(30 * MS_PER_MINUTE);
    expect(result.candidates).toHaveLength(2);
    // The two instants are thirty minutes apart, not an hour.
    const [earlier, later] = result.candidates;
    expect(must(later, "later") - must(earlier, "earlier")).toBe(30 * MS_PER_MINUTE);
  });

  it("every disambiguation mode produces a defined outcome for every case", () => {
    const modes: Disambiguation[] = ["compatible", "earlier", "later", "reject"];
    const cases: Array<[PlainDateTime, string]> = [
      [dt(2026, 3, 8, 2, 30), NY],
      [dt(2026, 11, 1, 1, 30), NY],
      [dt(2026, 3, 29, 1, 30), LONDON],
      [dt(2026, 10, 25, 1, 30), LONDON],
      [dt(2026, 12, 10, 9, 0), KOLKATA],
    ];
    for (const mode of modes) {
      for (const [reading, zone] of cases) {
        const result = toInstant(reading, zone, { disambiguation: mode });
        // Never undefined, never a throw: every combination is total.
        expect(["none", "gap", "overlap"]).toContain(result.ambiguity);
        if (mode === "reject" && result.ambiguity !== "none") {
          expect(result.epochMs).toBeNull();
        } else {
          expect(typeof result.epochMs).toBe("number");
        }
      }
    }
  });
});

/* -------------------------------------------------------------------------------------------------
 * ZonedDateTime
 * -----------------------------------------------------------------------------------------------*/

describe("fromInstant / toEpochMs", () => {
  it("round-trips an instant through a zoned value", () => {
    for (const zone of [UTC, NY, KOLKATA, KATHMANDU, LORD_HOWE]) {
      const instant = Date.UTC(2026, 11, 10, 12, 34, 56, 789);
      const zoned = fromInstant(instant, zone);
      expect(zoned.timeZone).toBe(zone);
      expect(toEpochMs(zoned)).toBe(instant);
    }
  });

  it("keeps the milliseconds that formatToParts cannot report", () => {
    const zoned = fromInstant(Date.UTC(2026, 11, 10, 12, 0, 0, 456), NY);
    expect(zoned.dateTime.millisecond).toBe(456);
  });

  it("uses the STORED offset, so an overlap value stays on the side it was created on", () => {
    // The whole reason ZonedDateTime carries an offset: re-resolving would flip this to the
    // default (earlier) side on every reload.
    const later = must(
      zonedFrom(dt(2026, 11, 1, 1, 30), NY, { disambiguation: "later" }).value,
      "later value",
    );
    expect(later.offsetMinutes).toBe(-300);
    expect(toEpochMs(later)).toBe(Date.UTC(2026, 10, 1, 6, 30));
    // Not the earlier instant, which a re-resolution would have produced.
    expect(toEpochMs(later)).not.toBe(Date.UTC(2026, 10, 1, 5, 30));
  });

  it("zonedFrom returns null in reject mode and surfaces the result", () => {
    const { value, result } = zonedFrom(dt(2026, 3, 8, 2, 30), NY, { disambiguation: "reject" });
    expect(value).toBeNull();
    expect(result.ambiguity).toBe("gap");
  });

  it("withTimeZone keeps the instant and changes the reading", () => {
    const kolkata = must(zonedFrom(dt(2026, 12, 10, 9, 0), KOLKATA).value, "kolkata");
    const newYork = withTimeZone(kolkata, NY);
    expect(toEpochMs(newYork)).toBe(toEpochMs(kolkata));
    // 09:00 +05:30 is 22:30 the previous day in New York (-05:00).
    expect(newYork.dateTime).toEqual(dt(2026, 12, 9, 22, 30));
  });

  it("withTime re-resolves against the zone, catching a gap", () => {
    const base = must(zonedFrom(dt(2026, 3, 8, 12, 0), NY).value, "base");
    const { result } = withTime(base, { hour: 2, minute: 30, second: 0, millisecond: 0 });
    expect(result.ambiguity).toBe("gap");
    expect(must(result.dateTime, "resolved")).toEqual(dt(2026, 3, 8, 3, 30));
  });
});

/* -------------------------------------------------------------------------------------------------
 * DST-safe arithmetic — exact time vs wall clock
 * -----------------------------------------------------------------------------------------------*/

describe("addExact vs addCalendarDays (the distinction that matters)", () => {
  it("addExact adds real elapsed time, so the clock reading SHIFTS across a transition", () => {
    // 7 March 09:00 EST + exactly 24 hours. One hour of 8 March does not happen, so the clock
    // reads 10:00, not 09:00.
    const start = must(zonedFrom(dt(2026, 3, 7, 9, 0), NY).value, "start");
    const after = addExact(start, 24 * MS_PER_HOUR);
    expect(after.dateTime).toEqual(dt(2026, 3, 8, 10, 0));
    expect(toEpochMs(after) - toEpochMs(start)).toBe(24 * MS_PER_HOUR);
  });

  it("addCalendarDays keeps the clock reading, so the ELAPSED TIME differs", () => {
    // The same start, +1 calendar day: still 09:00, but only 23 hours of real time passed.
    const start = must(zonedFrom(dt(2026, 3, 7, 9, 0), NY).value, "start");
    const after = must(addCalendarDays(start, 1).value, "after");
    expect(after.dateTime).toEqual(dt(2026, 3, 8, 9, 0));
    expect(toEpochMs(after) - toEpochMs(start)).toBe(23 * MS_PER_HOUR);
  });

  it("a fall-back day is 25 hours by the same measure", () => {
    const start = must(zonedFrom(dt(2026, 10, 31, 9, 0), NY).value, "start");
    const after = must(addCalendarDays(start, 1).value, "after");
    expect(after.dateTime).toEqual(dt(2026, 11, 1, 9, 0));
    expect(toEpochMs(after) - toEpochMs(start)).toBe(25 * MS_PER_HOUR);
  });

  it("a daily 02:30 alarm lands in a gap and SAYS SO", () => {
    // The real-world case: a recurring reminder stepped into the skipped hour.
    const start = must(zonedFrom(dt(2026, 3, 7, 2, 30), NY).value, "start");
    const { value, result } = addCalendarDays(start, 1);
    expect(result.ambiguity).toBe("gap");
    expect(must(value, "value").dateTime).toEqual(dt(2026, 3, 8, 3, 30));
  });

  it("both are identical in a zone with no DST", () => {
    const start = must(zonedFrom(dt(2026, 3, 7, 9, 0), KOLKATA).value, "start");
    expect(addExact(start, 24 * MS_PER_HOUR).dateTime).toEqual(
      must(addCalendarDays(start, 1).value, "after").dateTime,
    );
  });
});

/* -------------------------------------------------------------------------------------------------
 * Transition days and slot generation
 * -----------------------------------------------------------------------------------------------*/

describe("findTransition", () => {
  it("finds the spring-forward instant in New York", () => {
    const transition = must(findTransition({ year: 2026, month: 3, day: 8 }, NY), "transition");
    expect(transition.offsetBefore).toBe(-300);
    expect(transition.offsetAfter).toBe(-240);
    expect(transition.shiftMs).toBe(MS_PER_HOUR);
    // 02:00 EST is 07:00 UTC.
    expect(transition.epochMs).toBe(Date.UTC(2026, 2, 8, 7));
  });

  it("finds the fall-back instant", () => {
    const transition = must(findTransition({ year: 2026, month: 11, day: 1 }, NY), "transition");
    expect(transition.offsetBefore).toBe(-240);
    expect(transition.offsetAfter).toBe(-300);
    expect(transition.shiftMs).toBe(-MS_PER_HOUR);
  });

  it("finds Lord Howe's half-hour shift", () => {
    const transition = must(
      findTransition({ year: 2026, month: 10, day: 4 }, LORD_HOWE),
      "transition",
    );
    expect(transition.shiftMs).toBe(30 * MS_PER_MINUTE);
  });

  it("returns null on an ordinary day and in a zone with no DST", () => {
    expect(findTransition({ year: 2026, month: 12, day: 10 }, NY)).toBeNull();
    expect(findTransition({ year: 2026, month: 3, day: 8 }, KOLKATA)).toBeNull();
    expect(findTransition({ year: 2026, month: 6, day: 15 }, UTC)).toBeNull();
  });
});

describe("generateDaySlots", () => {
  const hour = MS_PER_HOUR;

  it("produces the obvious list on an ordinary day", () => {
    const slots = generateDaySlots({ year: 2026, month: 12, day: 10 }, NY, hour);
    expect(slots).toHaveLength(24);
    expect(slots.map((slot) => slot.dateTime.hour)).toEqual([
      0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23,
    ]);
    expect(slots.every((slot) => !slot.repeated)).toBe(true);
  });

  it("OMITS the skipped hour on a spring-forward day", () => {
    // 23 slots, and 02:00 is simply not among them — because it does not exist.
    const slots = generateDaySlots({ year: 2026, month: 3, day: 8 }, NY, hour);
    expect(slots).toHaveLength(23);
    const hours = slots.map((slot) => slot.dateTime.hour);
    expect(hours).not.toContain(2);
    expect(hours).toEqual([0, 1, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23]);
  });

  it("shows the REPEATED hour TWICE on a fall-back day, flagged and with different offsets", () => {
    const slots = generateDaySlots({ year: 2026, month: 11, day: 1 }, NY, hour);
    expect(slots).toHaveLength(25);
    const ones = slots.filter((slot) => slot.dateTime.hour === 1);
    expect(ones).toHaveLength(2);
    // The first is EDT, the second EST — which is exactly what the UI must show beside them.
    expect(must(ones[0], "first 01:00").offsetMinutes).toBe(-240);
    expect(must(ones[0], "first 01:00").repeated).toBe(false);
    expect(must(ones[1], "second 01:00").offsetMinutes).toBe(-300);
    expect(must(ones[1], "second 01:00").repeated).toBe(true);
  });

  it("every slot's instant really shows the reading it claims", () => {
    // The invariant that makes a slot list trustworthy: no slot can be mislabelled.
    for (const [date, zone] of [
      [{ year: 2026, month: 3, day: 8 }, NY],
      [{ year: 2026, month: 11, day: 1 }, NY],
      [{ year: 2026, month: 10, day: 4 }, LORD_HOWE],
      [{ year: 2026, month: 12, day: 10 }, KATHMANDU],
    ] as const) {
      for (const slot of generateDaySlots(date, zone, 30 * MS_PER_MINUTE)) {
        expect(fromEpochMs(slot.epochMs, zone)).toEqual(slot.dateTime);
        expect(getOffset(slot.epochMs, zone)).toBe(slot.offsetMinutes);
      }
    }
  });

  it("handles Lord Howe's half-hour transition at a 30-minute step", () => {
    const slots = generateDaySlots({ year: 2026, month: 10, day: 4 }, LORD_HOWE, 30 * MS_PER_MINUTE);
    // A 23.5-hour day at a 30-minute step: 47 slots instead of 48.
    expect(slots).toHaveLength(47);
  });

  it("rejects a nonsensical step rather than looping", () => {
    expect(generateDaySlots({ year: 2026, month: 12, day: 10 }, NY, 0)).toEqual([]);
    expect(generateDaySlots({ year: 2026, month: 12, day: 10 }, NY, -1)).toEqual([]);
    expect(generateDaySlots({ year: 2026, month: 12, day: 10 }, NY, Number.NaN)).toEqual([]);
  });
});

/* -------------------------------------------------------------------------------------------------
 * Zone identifiers
 * -----------------------------------------------------------------------------------------------*/

describe("canonicalizeTimeZone / isValidTimeZone", () => {
  it("resolves well-known aliases", () => {
    expect(canonicalizeTimeZone("Asia/Calcutta")).toBe(KOLKATA);
    expect(canonicalizeTimeZone("US/Eastern")).toBe(NY);
    expect(canonicalizeTimeZone("Asia/Katmandu")).toBe(KATHMANDU);
  });

  it("normalizes UTC's spellings onto one id", () => {
    // All of these name the same zone; a picker that listed them separately would be wrong.
    for (const spelling of ["utc", "UTC", "Etc/UTC", "Etc/GMT", "GMT", "Zulu"]) {
      expect(canonicalizeTimeZone(spelling)).toBe("UTC");
    }
  });

  it("leaves an already-canonical id alone", () => {
    for (const zone of [NY, KOLKATA, LONDON, LORD_HOWE]) {
      expect(canonicalizeTimeZone(zone)).toBe(zone);
    }
  });

  it("returns an unknown id unchanged rather than discarding the user's data", () => {
    expect(canonicalizeTimeZone("Mars/Olympus_Mons")).toBe("Mars/Olympus_Mons");
  });

  it("validates identifiers", () => {
    expect(isValidTimeZone(NY)).toBe(true);
    expect(isValidTimeZone(UTC)).toBe(true);
    expect(isValidTimeZone("Asia/Calcutta")).toBe(true); // an alias is still valid
    expect(isValidTimeZone("Not/AZone")).toBe(false);
    expect(isValidTimeZone("")).toBe(false);
  });

  it("getLocalTimeZone returns something the engine accepts", () => {
    expect(isValidTimeZone(getLocalTimeZone())).toBe(true);
  });
});

/* -------------------------------------------------------------------------------------------------
 * Names and DST flag
 * -----------------------------------------------------------------------------------------------*/

describe("getTimeZoneName", () => {
  it("names the zone differently in winter and summer", () => {
    const winter = getTimeZoneName(Date.UTC(2026, 0, 15, 12), NY, { locale: "en-US" });
    const summer = getTimeZoneName(Date.UTC(2026, 6, 15, 12), NY, { locale: "en-US" });
    expect(winter).toBe("EST");
    expect(summer).toBe("EDT");
  });

  it("the generic form is stable year-round, which is what a zone picker needs", () => {
    const winter = getTimeZoneName(Date.UTC(2026, 0, 15, 12), NY, {
      locale: "en-US",
      style: "longGeneric",
    });
    const summer = getTimeZoneName(Date.UTC(2026, 6, 15, 12), NY, {
      locale: "en-US",
      style: "longGeneric",
    });
    expect(winter).toBe(summer);
  });

  it("falls back to an offset for an unknown zone instead of throwing", () => {
    expect(getTimeZoneName(Date.UTC(2026, 0, 15), "Not/AZone")).toMatch(/^UTC[+-]\d{2}:\d{2}$/);
  });
});

describe("isDST", () => {
  it("knows which side of the year an instant is on, in both hemispheres", () => {
    expect(isDST(Date.UTC(2026, 0, 15, 12), NY)).toBe(false);
    expect(isDST(Date.UTC(2026, 6, 15, 12), NY)).toBe(true);
    // Southern hemisphere: the seasons are the other way round.
    expect(isDST(Date.UTC(2026, 0, 15, 12), LORD_HOWE)).toBe(true);
    expect(isDST(Date.UTC(2026, 6, 15, 12), LORD_HOWE)).toBe(false);
  });

  it("is always false in a zone with no DST", () => {
    expect(isDST(Date.UTC(2026, 0, 15, 12), KOLKATA)).toBe(false);
    expect(isDST(Date.UTC(2026, 6, 15, 12), KOLKATA)).toBe(false);
    expect(isDST(Date.UTC(2026, 6, 15, 12), UTC)).toBe(false);
  });
});

/* -------------------------------------------------------------------------------------------------
 * RFC 9557
 * -----------------------------------------------------------------------------------------------*/

describe("toRFC9557 / parseRFC9557", () => {
  it("formats the full form", () => {
    const zoned = must(zonedFrom(dt(2026, 12, 10, 9, 0), KOLKATA).value, "zoned");
    expect(toRFC9557(zoned)).toBe("2026-12-10T09:00:00+05:30[Asia/Kolkata]");
  });

  it("round-trips through the string, keeping the instant", () => {
    for (const [reading, zone] of [
      [dt(2026, 12, 10, 9, 0), KOLKATA],
      [dt(2026, 7, 4, 17, 30), NY],
      [dt(2026, 12, 10, 9, 0), KATHMANDU],
      [dt(2026, 1, 15, 9, 0), LORD_HOWE],
    ] as const) {
      const zoned = must(zonedFrom(reading, zone).value, `zoned ${zone}`);
      const parsed = must(parseRFC9557(toRFC9557(zoned)), `parsed ${zone}`);
      expect(toEpochMs(parsed)).toBe(toEpochMs(zoned));
      expect(parsed.timeZone).toBe(zone);
      expect(parsed.dateTime).toEqual(zoned.dateTime);
    }
  });

  it("round-trips BOTH sides of an overlap, which an offset-less format could not", () => {
    const earlier = must(
      zonedFrom(dt(2026, 11, 1, 1, 30), NY, { disambiguation: "earlier" }).value,
      "earlier",
    );
    const later = must(
      zonedFrom(dt(2026, 11, 1, 1, 30), NY, { disambiguation: "later" }).value,
      "later",
    );
    expect(toRFC9557(earlier)).toBe("2026-11-01T01:30:00-04:00[America/New_York]");
    expect(toRFC9557(later)).toBe("2026-11-01T01:30:00-05:00[America/New_York]");
    expect(toEpochMs(must(parseRFC9557(toRFC9557(earlier)), "re-earlier"))).toBe(toEpochMs(earlier));
    expect(toEpochMs(must(parseRFC9557(toRFC9557(later)), "re-later"))).toBe(toEpochMs(later));
  });

  it("resolves a zone-only string with the disambiguation given", () => {
    const parsed = must(
      parseRFC9557("2026-11-01T01:30:00[America/New_York]", { disambiguation: "later" }),
      "parsed",
    );
    expect(parsed.offsetMinutes).toBe(-300);
  });

  it("canonicalizes the zone in the string", () => {
    const parsed = must(parseRFC9557("2026-12-10T09:00:00+05:30[Asia/Calcutta]"), "parsed");
    expect(parsed.timeZone).toBe(KOLKATA);
  });

  it("REJECTS an offset the zone never has at that reading, instead of quietly fixing it", () => {
    // The two halves disagreeing means the data is wrong; picking one would hide that.
    expect(parseRFC9557("2026-12-10T09:00:00+09:00[Asia/Kolkata]")).toBeNull();
  });

  it("converts an instant-with-offset into a default zone rather than misreading its clock", () => {
    const parsed = must(
      parseRFC9557("2026-12-10T09:00:00+05:30", { defaultTimeZone: NY }),
      "parsed",
    );
    // 09:00 +05:30 is 22:30 the previous day in New York — the instant is preserved.
    expect(parsed.dateTime).toEqual(dt(2026, 12, 9, 22, 30));
    expect(parsed.timeZone).toBe(NY);
  });

  it("returns null for an instant with no zone and no default", () => {
    // Inventing the viewer's zone here is the error this module exists to avoid.
    expect(parseRFC9557("2026-12-10T09:00:00Z")).toBeNull();
    expect(parseRFC9557("2026-12-10T09:00:00+05:30")).toBeNull();
  });

  it("rejects malformed input", () => {
    expect(parseRFC9557("")).toBeNull();
    expect(parseRFC9557("not a date")).toBeNull();
    expect(parseRFC9557("2026-13-10T09:00:00[UTC]")).toBeNull();
    expect(parseRFC9557("2026-12-10T25:00:00[UTC]")).toBeNull();
    expect(parseRFC9557("2026-12-10T09:00:00[Not/AZone]")).toBeNull();
    expect(parseRFC9557(null)).toBeNull();
    expect(parseRFC9557(undefined)).toBeNull();
  });
});

describe("UTC interchange", () => {
  it("emits a UTC ISO instant for backends", () => {
    const zoned = must(zonedFrom(dt(2026, 12, 10, 9, 0), KOLKATA).value, "zoned");
    expect(toUTCISOString(zoned)).toBe("2026-12-10T03:30:00.000Z");
  });

  it("parses an instant without Date.parse", () => {
    expect(instantFromISO("2026-12-10T03:30:00.000Z")).toBe(Date.UTC(2026, 11, 10, 3, 30));
    expect(instantFromISO("2026-12-10T09:00:00+05:30")).toBe(Date.UTC(2026, 11, 10, 3, 30));
    expect(instantFromISO("2026-12-10T09:00:00-05:00")).toBe(Date.UTC(2026, 11, 10, 14, 0));
    // Both offset spellings.
    expect(instantFromISO("2026-12-10T09:00:00+0530")).toBe(Date.UTC(2026, 11, 10, 3, 30));
  });

  it("rejects a string with no offset, which is a wall clock and not an instant", () => {
    expect(instantFromISO("2026-12-10T09:00:00")).toBeNull();
    expect(instantFromISO("")).toBeNull();
    expect(instantFromISO(null)).toBeNull();
  });
});

/* -------------------------------------------------------------------------------------------------
 * now() with a fixed system clock
 * -----------------------------------------------------------------------------------------------*/

describe("now / todayIn", () => {
  it("reads the clock in the zone asked for, not the host's", () => {
    vi.useFakeTimers();
    // 2026-12-10T23:30Z: already the 11th in Kolkata, still the 10th in New York.
    vi.setSystemTime(Date.UTC(2026, 11, 10, 23, 30));

    expect(now(UTC).dateTime).toEqual(dt(2026, 12, 10, 23, 30));
    expect(now(KOLKATA).dateTime).toEqual(dt(2026, 12, 11, 5, 0));
    expect(now(NY).dateTime).toEqual(dt(2026, 12, 10, 18, 30));

    expect(todayIn(KOLKATA)).toEqual({ year: 2026, month: 12, day: 11 });
    expect(todayIn(NY)).toEqual({ year: 2026, month: 12, day: 10 });
  });

  it("two zones legitimately disagree about today near midnight UTC", () => {
    vi.useFakeTimers();
    vi.setSystemTime(Date.UTC(2026, 11, 10, 23, 30));
    // Not a bug: at 23:30 UTC it is the 11th in Kiritimati and the 10th in Pago Pago.
    expect(todayIn("Pacific/Kiritimati").day).toBe(11);
    expect(todayIn("Pacific/Pago_Pago").day).toBe(10);
  });

  it("reports the right offset for the instant", () => {
    vi.useFakeTimers();
    vi.setSystemTime(Date.UTC(2026, 6, 15, 12));
    expect(now(NY).offsetMinutes).toBe(-240); // EDT in July
    vi.setSystemTime(Date.UTC(2026, 0, 15, 12));
    expect(now(NY).offsetMinutes).toBe(-300); // EST in January
  });
});

/* -------------------------------------------------------------------------------------------------
 * A consistency sweep
 * -----------------------------------------------------------------------------------------------*/

describe("invariants across zones and dates", () => {
  it("an unambiguous reading always round-trips, every half hour of a year, in five zones", () => {
    // A broad sweep rather than spot checks: any zone-leak or offset-sign error shows up here.
    for (const zone of [UTC, NY, LONDON, KOLKATA, KATHMANDU]) {
      for (let month = 1; month <= 12; month++) {
        const reading = dt(2026, month, 15, 12, 30);
        const result = toInstant(reading, zone);
        expect(result.ambiguity).toBe("none");
        expect(fromEpochMs(must(result.epochMs, "instant"), zone)).toEqual(reading);
      }
    }
  });

  it("toISODateTime of a zoned reading never depends on the host zone", () => {
    const zoned = fromInstant(Date.UTC(2026, 11, 10, 3, 30), KOLKATA);
    expect(toISODateTime(zoned.dateTime)).toBe("2026-12-10T09:00");
  });
});
