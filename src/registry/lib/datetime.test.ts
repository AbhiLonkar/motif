import { describe, expect, it } from "vitest";
import {
  MIDNIGHT,
  MS_PER_DAY,
  MS_PER_HOUR,
  MS_PER_MINUTE,
  addDateTime,
  addHours,
  addMinutes,
  addTime,
  addTimeWithOverflow,
  clampDateTime,
  clampTime,
  compareDateTime,
  compareTime,
  dateTimeToUTCms,
  differenceInMs,
  differenceInMsDateTime,
  durationUntil,
  isEqualDateTime,
  isEqualTime,
  isOnStep,
  isValidDateTime,
  isValidTime,
  msToTime,
  parseISODateTime,
  parseISOTime,
  plainTime,
  roundTime,
  timeToMinutes,
  timeToMs,
  toISODateTime,
  toISOTime,
  toPlainDate,
  toPlainDateTime,
  toPlainTime,
  utcMsToDateTime,
  type PlainDateTime,
  type PlainTime,
} from "./datetime";

const t = (hour: number, minute = 0, second = 0, millisecond = 0): PlainTime =>
  plainTime(hour, minute, second, millisecond);

const dt = (
  year: number,
  month: number,
  day: number,
  hour = 0,
  minute = 0,
  second = 0,
  millisecond = 0,
): PlainDateTime => ({ year, month, day, hour, minute, second, millisecond });

describe("isValidTime", () => {
  it("accepts every real clock reading", () => {
    expect(isValidTime(t(0, 0, 0, 0))).toBe(true);
    expect(isValidTime(t(23, 59, 59, 999))).toBe(true);
    expect(isValidTime(t(12, 30))).toBe(true);
  });

  it("rejects 24:00, which is not a clock reading", () => {
    // Temporal rejects it too: a day has no 24th hour, only a next day's 0th.
    expect(isValidTime(t(24, 0))).toBe(false);
  });

  it("rejects out-of-range, negative and non-integer parts", () => {
    expect(isValidTime(t(12, 60))).toBe(false);
    expect(isValidTime(t(12, 30, 60))).toBe(false);
    expect(isValidTime(t(12, 30, 0, 1000))).toBe(false);
    expect(isValidTime(t(-1, 0))).toBe(false);
    expect(isValidTime(t(12.5, 0))).toBe(false);
    expect(isValidTime(t(Number.NaN, 0))).toBe(false);
    expect(isValidTime(t(Number.POSITIVE_INFINITY, 0))).toBe(false);
    expect(isValidTime(null)).toBe(false);
    expect(isValidTime(undefined)).toBe(false);
  });

  it("validates a date-time on both halves", () => {
    expect(isValidDateTime(dt(2026, 12, 10, 9, 30))).toBe(true);
    // Real time, impossible date.
    expect(isValidDateTime(dt(2026, 2, 30, 9, 30))).toBe(false);
    // Real date, impossible time.
    expect(isValidDateTime(dt(2026, 12, 10, 25, 0))).toBe(false);
  });
});

describe("ms-of-day conversion", () => {
  it("round-trips every part", () => {
    const time = t(13, 45, 30, 250);
    expect(msToTime(timeToMs(time))).toEqual(time);
  });

  it("flattens to the expected counts", () => {
    expect(timeToMs(t(0))).toBe(0);
    expect(timeToMs(t(1))).toBe(MS_PER_HOUR);
    expect(timeToMs(t(0, 1))).toBe(MS_PER_MINUTE);
    expect(timeToMs(t(23, 59, 59, 999))).toBe(MS_PER_DAY - 1);
    expect(timeToMinutes(t(9, 30))).toBe(570);
  });

  it("wraps negative and over-a-day values into the day", () => {
    expect(msToTime(-MS_PER_HOUR)).toEqual(t(23));
    expect(msToTime(MS_PER_DAY)).toEqual(t(0));
    expect(msToTime(MS_PER_DAY + MS_PER_HOUR)).toEqual(t(1));
    expect(msToTime(-MS_PER_DAY - MS_PER_HOUR)).toEqual(t(23));
  });
});

describe("addTime", () => {
  it("adds within the day", () => {
    expect(addMinutes(t(9, 0), 30)).toEqual(t(9, 30));
    expect(addHours(t(9, 0), 3)).toEqual(t(12, 0));
    expect(addTime(t(9, 0), 0)).toEqual(t(9, 0));
  });

  it("wraps across midnight in both directions", () => {
    expect(addHours(t(23, 0), 2)).toEqual(t(1, 0));
    expect(addHours(t(1, 0), -2)).toEqual(t(23, 0));
    expect(addMinutes(t(23, 59), 1)).toEqual(t(0, 0));
  });

  it("reports the day overflow, so an overnight range is not minus twenty hours", () => {
    expect(addTimeWithOverflow(t(22, 0), 4 * MS_PER_HOUR)).toEqual({
      time: t(2, 0),
      dayOffset: 1,
    });
    expect(addTimeWithOverflow(t(1, 0), -2 * MS_PER_HOUR)).toEqual({
      time: t(23, 0),
      dayOffset: -1,
    });
    expect(addTimeWithOverflow(t(9, 0), MS_PER_HOUR)).toEqual({ time: t(10, 0), dayOffset: 0 });
    // Exactly a day forward.
    expect(addTimeWithOverflow(t(9, 0), MS_PER_DAY)).toEqual({ time: t(9, 0), dayOffset: 1 });
  });
});

describe("durationUntil", () => {
  it("measures a same-day span", () => {
    expect(durationUntil(t(9, 0), t(17, 30))).toBe(8 * MS_PER_HOUR + 30 * MS_PER_MINUTE);
  });

  it("treats an earlier end as the next day", () => {
    // The whole point: a 22:00-02:00 shift is four hours.
    expect(durationUntil(t(22, 0), t(2, 0))).toBe(4 * MS_PER_HOUR);
  });

  it("treats equal times as a full day, never as zero", () => {
    expect(durationUntil(t(10, 0), t(10, 0))).toBe(MS_PER_DAY);
  });

  it("differenceInMs stays signed, unlike durationUntil", () => {
    expect(differenceInMs(t(22, 0), t(2, 0))).toBe(-20 * MS_PER_HOUR);
  });
});

describe("roundTime / isOnStep", () => {
  const step = 15 * MS_PER_MINUTE;

  it("rounds to the grid measured from midnight", () => {
    expect(roundTime(t(9, 7), step)).toEqual(t(9, 0));
    expect(roundTime(t(9, 8), step)).toEqual(t(9, 15));
    expect(roundTime(t(9, 7), step, "up")).toEqual(t(9, 15));
    expect(roundTime(t(9, 7), step, "down")).toEqual(t(9, 0));
  });

  it("leaves a value already on the grid alone in every direction", () => {
    for (const direction of ["nearest", "up", "down"] as const) {
      expect(roundTime(t(9, 15), step, direction)).toEqual(t(9, 15));
    }
  });

  it("wraps when rounding up past the end of the day", () => {
    expect(roundTime(t(23, 50), step, "up")).toEqual(t(0, 0));
  });

  it("ignores an invalid step rather than dividing by zero", () => {
    expect(roundTime(t(9, 7), 0)).toEqual(t(9, 7));
    expect(roundTime(t(9, 7), -5)).toEqual(t(9, 7));
    expect(roundTime(t(9, 7), Number.NaN)).toEqual(t(9, 7));
    expect(isOnStep(t(9, 7), 0)).toBe(true);
  });

  it("reports whether a time sits on the grid", () => {
    expect(isOnStep(t(9, 15), step)).toBe(true);
    expect(isOnStep(t(9, 7), step)).toBe(false);
    expect(isOnStep(t(0, 0), step)).toBe(true);
  });
});

describe("date-time arithmetic", () => {
  it("carries into the calendar date", () => {
    expect(addDateTime(dt(2026, 12, 10, 23, 0), 2 * MS_PER_HOUR)).toEqual(dt(2026, 12, 11, 1, 0));
    expect(addDateTime(dt(2026, 12, 10, 1, 0), -2 * MS_PER_HOUR)).toEqual(dt(2026, 12, 9, 23, 0));
  });

  it("crosses a month and a year boundary", () => {
    expect(addDateTime(dt(2026, 12, 31, 23, 30), MS_PER_HOUR)).toEqual(dt(2027, 1, 1, 0, 30));
    expect(addDateTime(dt(2026, 2, 28, 23, 0), 2 * MS_PER_HOUR)).toEqual(dt(2026, 3, 1, 1, 0));
    // 2024 is a leap year, so the same addition lands on the 29th.
    expect(addDateTime(dt(2024, 2, 28, 23, 0), 2 * MS_PER_HOUR)).toEqual(dt(2024, 2, 29, 1, 0));
  });

  it("is wall-clock arithmetic: a day is always the same clock time", () => {
    // Deliberately a DST date in many zones. Plain date-times know nothing about zones.
    expect(addDateTime(dt(2026, 3, 7, 9, 0), MS_PER_DAY)).toEqual(dt(2026, 3, 8, 9, 0));
  });

  it("measures across days", () => {
    expect(differenceInMsDateTime(dt(2026, 12, 10, 9, 0), dt(2026, 12, 11, 9, 0))).toBe(MS_PER_DAY);
    expect(differenceInMsDateTime(dt(2026, 12, 10, 9, 0), dt(2026, 12, 10, 10, 30))).toBe(
      90 * MS_PER_MINUTE,
    );
    expect(differenceInMsDateTime(dt(2026, 12, 11, 9, 0), dt(2026, 12, 10, 9, 0))).toBe(-MS_PER_DAY);
  });
});

describe("comparison", () => {
  it("orders times and date-times", () => {
    expect(compareTime(t(9, 0), t(10, 0))).toBeLessThan(0);
    expect(compareTime(t(10, 0), t(9, 0))).toBeGreaterThan(0);
    expect(compareTime(t(9, 0), t(9, 0))).toBe(0);
    expect(compareDateTime(dt(2026, 12, 10, 23, 0), dt(2026, 12, 11, 1, 0))).toBeLessThan(0);
    // Same date, different time.
    expect(compareDateTime(dt(2026, 12, 10, 9, 0), dt(2026, 12, 10, 10, 0))).toBeLessThan(0);
  });

  it("treats null consistently in equality", () => {
    expect(isEqualTime(null, null)).toBe(true);
    expect(isEqualTime(t(9, 0), null)).toBe(false);
    expect(isEqualTime(t(9, 0), t(9, 0))).toBe(true);
    expect(isEqualDateTime(null, undefined)).toBe(true);
    expect(isEqualDateTime(dt(2026, 12, 10), dt(2026, 12, 10))).toBe(true);
  });

  it("clamps to bounds", () => {
    expect(clampTime(t(8, 0), t(9, 0), t(17, 0))).toEqual(t(9, 0));
    expect(clampTime(t(18, 0), t(9, 0), t(17, 0))).toEqual(t(17, 0));
    expect(clampTime(t(12, 0), t(9, 0), t(17, 0))).toEqual(t(12, 0));
    // Either bound may be omitted.
    expect(clampTime(t(8, 0), null, t(17, 0))).toEqual(t(8, 0));
    expect(clampDateTime(dt(2026, 12, 9), dt(2026, 12, 10), null)).toEqual(dt(2026, 12, 10));
  });
});

describe("toISOTime / parseISOTime", () => {
  it("emits the shortest round-tripping form by default", () => {
    expect(toISOTime(t(9, 0))).toBe("09:00");
    expect(toISOTime(t(9, 0, 30))).toBe("09:00:30");
    expect(toISOTime(t(9, 0, 30, 250))).toBe("09:00:30.250");
    expect(toISOTime(t(0, 0))).toBe("00:00");
  });

  it("honours an explicit precision", () => {
    expect(toISOTime(t(9, 0), { precision: "second" })).toBe("09:00:00");
    expect(toISOTime(t(9, 0), { precision: "millisecond" })).toBe("09:00:00.000");
    expect(toISOTime(t(9, 0, 30), { precision: "minute" })).toBe("09:00");
  });

  it("parses what it emits", () => {
    for (const time of [t(0, 0), t(9, 5), t(23, 59, 59, 999), t(12, 0, 30)]) {
      expect(parseISOTime(toISOTime(time, { precision: "millisecond" }))).toEqual(time);
    }
  });

  it("is strict about the input", () => {
    expect(parseISOTime("9:00")).toBeNull(); // unpadded
    expect(parseISOTime("24:00")).toBeNull(); // not a clock reading
    expect(parseISOTime("12:60")).toBeNull();
    expect(parseISOTime("12:00:60")).toBeNull();
    expect(parseISOTime("")).toBeNull();
    expect(parseISOTime("noon")).toBeNull();
    expect(parseISOTime(null)).toBeNull();
    expect(parseISOTime(undefined)).toBeNull();
    expect(parseISOTime(123 as unknown as string)).toBeNull();
  });

  it("truncates fractional digits beyond milliseconds rather than rejecting them", () => {
    // A server sending microseconds is sending a real time we cannot fully represent.
    expect(parseISOTime("09:00:30.123456")).toEqual(t(9, 0, 30, 123));
    expect(parseISOTime("09:00:30.1")).toEqual(t(9, 0, 30, 100));
    expect(parseISOTime("09:00:30.12")).toEqual(t(9, 0, 30, 120));
  });

  it("tolerates surrounding whitespace", () => {
    expect(parseISOTime("  09:30  ")).toEqual(t(9, 30));
  });
});

describe("toISODateTime / parseISODateTime", () => {
  it("round-trips", () => {
    expect(toISODateTime(dt(2026, 12, 10, 9, 0))).toBe("2026-12-10T09:00");
    expect(toISODateTime(dt(2026, 12, 10, 9, 0, 30))).toBe("2026-12-10T09:00:30");
    expect(parseISODateTime("2026-12-10T09:00")).toEqual(dt(2026, 12, 10, 9, 0));
  });

  it("accepts a space separator (SQL) and a lowercase t (ISO allows it)", () => {
    expect(parseISODateTime("2026-12-10 09:00")).toEqual(dt(2026, 12, 10, 9, 0));
    expect(parseISODateTime("2026-12-10t09:00")).toEqual(dt(2026, 12, 10, 9, 0));
  });

  it("REJECTS a string carrying an offset, which names an instant and not a wall clock", () => {
    // Reading these as a wall-clock time is the bug that shows a 9am meeting at 4am.
    expect(parseISODateTime("2026-12-10T09:00Z")).toBeNull();
    expect(parseISODateTime("2026-12-10T09:00+05:30")).toBeNull();
    expect(parseISODateTime("2026-12-10T09:00-05:00")).toBeNull();
  });

  it("rejects an impossible date or time", () => {
    expect(parseISODateTime("2026-02-30T09:00")).toBeNull();
    expect(parseISODateTime("2026-12-10T25:00")).toBeNull();
    expect(parseISODateTime("2026-12-10")).toBeNull(); // no time part
    expect(parseISODateTime("")).toBeNull();
  });
});

describe("splitting and joining", () => {
  it("splits and rejoins a date-time", () => {
    const value = dt(2026, 12, 10, 9, 30, 15, 250);
    expect(toPlainDate(value)).toEqual({ year: 2026, month: 12, day: 10 });
    expect(toPlainTime(value)).toEqual(t(9, 30, 15, 250));
    expect(toPlainDateTime(toPlainDate(value), toPlainTime(value))).toEqual(value);
  });

  it("promotes a date to midnight when no time is given", () => {
    expect(toPlainDateTime({ year: 2026, month: 12, day: 10 })).toEqual(dt(2026, 12, 10));
    expect(MIDNIGHT).toEqual(t(0, 0, 0, 0));
  });
});

describe("UTC-ms bridge", () => {
  it("round-trips a date-time through the UTC-based count", () => {
    for (const value of [
      dt(1970, 1, 1, 0, 0),
      dt(2026, 12, 10, 9, 30, 15, 250),
      dt(1969, 7, 20, 20, 17),
      dt(2100, 1, 1, 23, 59, 59, 999),
    ]) {
      expect(utcMsToDateTime(dateTimeToUTCms(value))).toEqual(value);
    }
  });

  it("anchors on the epoch", () => {
    expect(dateTimeToUTCms(dt(1970, 1, 1, 0, 0))).toBe(0);
    expect(dateTimeToUTCms(dt(1970, 1, 2, 0, 0))).toBe(MS_PER_DAY);
    expect(dateTimeToUTCms(dt(1969, 12, 31, 0, 0))).toBe(-MS_PER_DAY);
  });
});

describe("purity", () => {
  it("never constructs a Date anywhere in the time maths", () => {
    // The same guard date.test.ts uses. A `new Date()` creeping into this module would make
    // every result depend on the host zone, which is the one failure this design exists to
    // prevent — and it would do so silently, since the host zone is usually the right answer
    // for the developer who introduced it.
    const original = globalThis.Date;
    let constructed = 0;
    const SpyDate = new Proxy(original, {
      construct(target, args: unknown[]) {
        constructed++;
        return Reflect.construct(target, args) as object;
      },
    });
    globalThis.Date = SpyDate;
    try {
      addDateTime(dt(2026, 3, 8, 1, 30), 2 * MS_PER_HOUR);
      durationUntil(t(22, 0), t(2, 0));
      roundTime(t(9, 7), 15 * MS_PER_MINUTE);
      parseISODateTime("2026-12-10T09:00:30.250");
      toISODateTime(dt(2026, 12, 10, 9, 0));
      differenceInMsDateTime(dt(2026, 1, 1, 0, 0), dt(2027, 1, 1, 0, 0));
      dateTimeToUTCms(dt(2026, 12, 10, 9, 0));
      utcMsToDateTime(1_765_356_000_000);
      compareDateTime(dt(2026, 1, 1), dt(2026, 1, 2));
      addTimeWithOverflow(t(22, 0), 4 * MS_PER_HOUR);
    } finally {
      globalThis.Date = original;
    }
    expect(constructed).toBe(0);
  });
});
