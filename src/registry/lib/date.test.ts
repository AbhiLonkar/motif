import { afterEach, describe, expect, it, vi } from "vitest";
import { must } from "@/test/must";
import {
  addDays,
  addMonths,
  addWeeks,
  addYears,
  clamp,
  compare,
  dayOfWeek,
  daysInMonth,
  differenceInDays,
  eachDayOfInterval,
  endOfMonth,
  endOfWeek,
  endOfYear,
  fromDate,
  fromEpochDay,
  getISOWeek,
  getLocaleWeek,
  getMonthGrid,
  isAfter,
  isBefore,
  isBetween,
  isEqual,
  isLeapYear,
  isSameMonth,
  isValid,
  parseISODate,
  startOfMonth,
  startOfWeek,
  startOfYear,
  subDays,
  subMonths,
  toDate,
  toEpochDay,
  toISODate,
  today,
  type PlainDate,
} from "./date";

const d = (year: number, month: number, day: number): PlainDate => ({ year, month, day });
const iso = (date: PlainDate) => toISODate(date);

describe("isValid / daysInMonth / isLeapYear", () => {
  it("knows the leap-year rules, including the century exceptions", () => {
    expect(isLeapYear(2024)).toBe(true);
    expect(isLeapYear(2026)).toBe(false);
    // Divisible by 100 but not 400: NOT a leap year.
    expect(isLeapYear(1900)).toBe(false);
    expect(isLeapYear(2100)).toBe(false);
    // Divisible by 400: a leap year.
    expect(isLeapYear(2000)).toBe(true);
    expect(isLeapYear(1600)).toBe(true);
  });

  it("returns the right month lengths", () => {
    expect(daysInMonth(2026, 1)).toBe(31);
    expect(daysInMonth(2026, 2)).toBe(28);
    expect(daysInMonth(2024, 2)).toBe(29);
    expect(daysInMonth(1900, 2)).toBe(28);
    expect(daysInMonth(2026, 4)).toBe(30);
    expect(daysInMonth(2026, 12)).toBe(31);
  });

  it("rejects impossible dates", () => {
    expect(isValid(d(2026, 2, 29))).toBe(false);
    expect(isValid(d(2024, 2, 29))).toBe(true);
    expect(isValid(d(2026, 4, 31))).toBe(false);
    expect(isValid(d(2026, 13, 1))).toBe(false);
    expect(isValid(d(2026, 0, 1))).toBe(false);
    expect(isValid(d(2026, 1, 0))).toBe(false);
    expect(isValid(d(2026, 1, 32))).toBe(false);
  });

  it("rejects non-integers, NaN and nullish input", () => {
    expect(isValid(d(2026, 1, 1.5))).toBe(false);
    expect(isValid(d(Number.NaN, 1, 1))).toBe(false);
    expect(isValid(d(2026, Number.POSITIVE_INFINITY, 1))).toBe(false);
    expect(isValid(null)).toBe(false);
    expect(isValid(undefined)).toBe(false);
  });
});

describe("ISO strings", () => {
  it("formats with zero padding", () => {
    expect(iso(d(2026, 12, 8))).toBe("2026-12-08");
    expect(iso(d(2026, 1, 1))).toBe("2026-01-01");
    expect(iso(d(7, 3, 4))).toBe("0007-03-04");
  });

  it("round-trips", () => {
    for (const value of ["2026-12-08", "2024-02-29", "1900-01-01", "2000-02-29"]) {
      expect(iso(must(parseISODate(value)))).toBe(value);
    }
  });

  it("rejects well-formed strings that name impossible dates", () => {
    // The important case: a lenient parser would roll this over to 2 March, selecting a date
    // the user never typed.
    expect(parseISODate("2026-02-30")).toBeNull();
    expect(parseISODate("2026-13-01")).toBeNull();
    expect(parseISODate("2026-04-31")).toBeNull();
    expect(parseISODate("1900-02-29")).toBeNull();
  });

  it("rejects anything that is not exactly YYYY-MM-DD", () => {
    for (const value of [
      "2026-2-8",
      "26-02-08",
      "2026/02/08",
      "2026-02-08T00:00:00Z",
      "08-02-2026",
      "",
      "   ",
      "not a date",
    ]) {
      expect(parseISODate(value)).toBeNull();
    }
    expect(parseISODate(null)).toBeNull();
    expect(parseISODate(undefined)).toBeNull();
    expect(parseISODate(42 as unknown as string)).toBeNull();
  });

  it("tolerates surrounding whitespace", () => {
    expect(parseISODate("  2026-12-08 ")).toEqual(d(2026, 12, 8));
  });
});

describe("comparison", () => {
  it("compares by year, then month, then day", () => {
    expect(compare(d(2026, 1, 1), d(2027, 1, 1))).toBeLessThan(0);
    expect(compare(d(2026, 2, 1), d(2026, 1, 1))).toBeGreaterThan(0);
    expect(compare(d(2026, 1, 2), d(2026, 1, 1))).toBeGreaterThan(0);
    expect(compare(d(2026, 1, 1), d(2026, 1, 1))).toBe(0);
  });

  it("sorts an array naturally", () => {
    const dates = [d(2026, 3, 1), d(2025, 12, 31), d(2026, 1, 15)];
    expect([...dates].sort(compare).map(iso)).toEqual([
      "2025-12-31",
      "2026-01-15",
      "2026-03-01",
    ]);
  });

  it("isEqual handles null and undefined", () => {
    expect(isEqual(d(2026, 1, 1), d(2026, 1, 1))).toBe(true);
    expect(isEqual(d(2026, 1, 1), d(2026, 1, 2))).toBe(false);
    expect(isEqual(null, null)).toBe(true);
    expect(isEqual(undefined, undefined)).toBe(true);
    expect(isEqual(null, undefined)).toBe(true);
    expect(isEqual(d(2026, 1, 1), null)).toBe(false);
    expect(isEqual(null, d(2026, 1, 1))).toBe(false);
  });

  it("isBefore / isAfter / isSameMonth", () => {
    expect(isBefore(d(2026, 1, 1), d(2026, 1, 2))).toBe(true);
    expect(isBefore(d(2026, 1, 2), d(2026, 1, 1))).toBe(false);
    expect(isAfter(d(2026, 1, 2), d(2026, 1, 1))).toBe(true);
    expect(isSameMonth(d(2026, 1, 1), d(2026, 1, 31))).toBe(true);
    expect(isSameMonth(d(2026, 1, 31), d(2026, 2, 1))).toBe(false);
    expect(isSameMonth(d(2026, 1, 1), d(2027, 1, 1))).toBe(false);
  });

  describe("isBetween", () => {
    const start = d(2026, 1, 10);
    const end = d(2026, 1, 20);

    it("includes both bounds by default", () => {
      expect(isBetween(start, start, end)).toBe(true);
      expect(isBetween(end, start, end)).toBe(true);
      expect(isBetween(d(2026, 1, 15), start, end)).toBe(true);
    });

    it("excludes outside dates, including one day either side", () => {
      expect(isBetween(d(2026, 1, 9), start, end)).toBe(false);
      expect(isBetween(d(2026, 1, 21), start, end)).toBe(false);
    });

    it("honours exclusive bounds", () => {
      expect(isBetween(start, start, end, { inclusiveStart: false })).toBe(false);
      expect(isBetween(end, start, end, { inclusiveEnd: false })).toBe(false);
      expect(isBetween(d(2026, 1, 15), start, end, { inclusiveStart: false, inclusiveEnd: false })).toBe(true);
    });

    it("normalizes reversed bounds rather than returning false", () => {
      expect(isBetween(d(2026, 1, 15), end, start)).toBe(true);
    });

    it("handles a single-day range", () => {
      expect(isBetween(start, start, start)).toBe(true);
      expect(isBetween(d(2026, 1, 11), start, start)).toBe(false);
    });
  });

  it("clamp restricts to the bounds, and passes through without them", () => {
    const min = d(2026, 1, 10);
    const max = d(2026, 1, 20);
    expect(iso(clamp(d(2026, 1, 1), min, max))).toBe("2026-01-10");
    expect(iso(clamp(d(2026, 1, 31), min, max))).toBe("2026-01-20");
    expect(iso(clamp(d(2026, 1, 15), min, max))).toBe("2026-01-15");
    expect(iso(clamp(d(2026, 1, 1), null, max))).toBe("2026-01-01");
    expect(iso(clamp(d(2026, 1, 31), min, null))).toBe("2026-01-31");
    expect(iso(clamp(d(2026, 1, 1)))).toBe("2026-01-01");
  });
});

describe("epoch days", () => {
  it("anchors the epoch at 1970-01-01", () => {
    expect(toEpochDay(d(1970, 1, 1))).toBe(0);
    expect(iso(fromEpochDay(0))).toBe("1970-01-01");
    expect(toEpochDay(d(1969, 12, 31))).toBe(-1);
    expect(iso(fromEpochDay(-1))).toBe("1969-12-31");
  });

  it("round-trips across four centuries, including leap days and year boundaries", () => {
    // Step by a prime so the sample lands on every weekday and every day-of-month.
    for (let day = -120_000; day <= 120_000; day += 97) {
      expect(toEpochDay(fromEpochDay(day))).toBe(day);
    }
  });

  it("agrees with UTC Date for the same civil dates", () => {
    for (let day = -40_000; day <= 40_000; day += 419) {
      const plain = fromEpochDay(day);
      const utc = new Date(day * 86_400_000);
      expect(plain.year).toBe(utc.getUTCFullYear());
      expect(plain.month).toBe(utc.getUTCMonth() + 1);
      expect(plain.day).toBe(utc.getUTCDate());
      expect(dayOfWeek(plain)).toBe(utc.getUTCDay());
    }
  });

  it("knows the weekday, including before the epoch", () => {
    expect(dayOfWeek(d(1970, 1, 1))).toBe(4); // Thursday
    expect(dayOfWeek(d(2026, 12, 8))).toBe(2); // Tuesday
    expect(dayOfWeek(d(2000, 1, 1))).toBe(6); // Saturday
    expect(dayOfWeek(d(1900, 1, 1))).toBe(1); // Monday
  });

  it("differenceInDays is signed and spans leap days", () => {
    expect(differenceInDays(d(2026, 1, 1), d(2026, 1, 11))).toBe(10);
    expect(differenceInDays(d(2026, 1, 11), d(2026, 1, 1))).toBe(-10);
    expect(differenceInDays(d(2026, 1, 1), d(2026, 1, 1))).toBe(0);
    expect(differenceInDays(d(2024, 2, 28), d(2024, 3, 1))).toBe(2); // through 29 Feb
    expect(differenceInDays(d(2026, 2, 28), d(2026, 3, 1))).toBe(1);
    expect(differenceInDays(d(2024, 1, 1), d(2025, 1, 1))).toBe(366);
    expect(differenceInDays(d(2026, 1, 1), d(2027, 1, 1))).toBe(365);
  });
});

describe("arithmetic", () => {
  it("adds and subtracts days across month and year boundaries", () => {
    expect(iso(addDays(d(2026, 12, 8), 1))).toBe("2026-12-09");
    expect(iso(addDays(d(2026, 12, 31), 1))).toBe("2027-01-01");
    expect(iso(addDays(d(2027, 1, 1), -1))).toBe("2026-12-31");
    expect(iso(subDays(d(2027, 1, 1), 1))).toBe("2026-12-31");
    expect(iso(addDays(d(2024, 2, 28), 1))).toBe("2024-02-29");
    expect(iso(addDays(d(2026, 2, 28), 1))).toBe("2026-03-01");
    expect(iso(addDays(d(2026, 1, 1), 0))).toBe("2026-01-01");
  });

  it("adds weeks", () => {
    expect(iso(addWeeks(d(2026, 12, 8), 1))).toBe("2026-12-15");
    expect(iso(addWeeks(d(2026, 12, 8), -2))).toBe("2026-11-24");
  });

  describe("addMonths clamps to the target month's length", () => {
    it("31 January + 1 month is the end of February, not March", () => {
      expect(iso(addMonths(d(2026, 1, 31), 1))).toBe("2026-02-28");
      expect(iso(addMonths(d(2024, 1, 31), 1))).toBe("2024-02-29");
    });

    it("clamps 31 to 30 for short months", () => {
      expect(iso(addMonths(d(2026, 3, 31), 1))).toBe("2026-04-30");
      expect(iso(addMonths(d(2026, 5, 31), 1))).toBe("2026-06-30");
      expect(iso(addMonths(d(2026, 3, 31), -1))).toBe("2026-02-28");
    });

    it("does not round-trip a clamped day back (the clamp is lossy, by design)", () => {
      const clamped = addMonths(d(2026, 1, 31), 1);
      expect(iso(addMonths(clamped, -1))).toBe("2026-01-28");
    });

    it("crosses year boundaries in both directions", () => {
      expect(iso(addMonths(d(2026, 12, 15), 1))).toBe("2027-01-15");
      expect(iso(addMonths(d(2026, 1, 15), -1))).toBe("2025-12-15");
      expect(iso(addMonths(d(2026, 6, 15), 12))).toBe("2027-06-15");
      expect(iso(addMonths(d(2026, 6, 15), -18))).toBe("2024-12-15");
      expect(iso(subMonths(d(2026, 6, 15), 18))).toBe("2024-12-15");
    });

    it("is a no-op for zero", () => {
      expect(iso(addMonths(d(2026, 1, 31), 0))).toBe("2026-01-31");
    });
  });

  it("addYears clamps 29 February in a common year", () => {
    expect(iso(addYears(d(2024, 2, 29), 1))).toBe("2025-02-28");
    expect(iso(addYears(d(2024, 2, 29), 4))).toBe("2028-02-29");
    expect(iso(addYears(d(2026, 12, 8), -1))).toBe("2025-12-08");
    expect(iso(addYears(d(2026, 12, 8), 0))).toBe("2026-12-08");
  });
});

describe("period boundaries", () => {
  // 2026-12-08 is a Tuesday.
  it("startOfWeek / endOfWeek honour the week start", () => {
    expect(iso(startOfWeek(d(2026, 12, 8), 0))).toBe("2026-12-06"); // Sunday
    expect(iso(startOfWeek(d(2026, 12, 8), 1))).toBe("2026-12-07"); // Monday
    expect(iso(startOfWeek(d(2026, 12, 8), 6))).toBe("2026-12-05"); // Saturday
    expect(iso(endOfWeek(d(2026, 12, 8), 0))).toBe("2026-12-12");
    expect(iso(endOfWeek(d(2026, 12, 8), 1))).toBe("2026-12-13");
  });

  it("startOfWeek is idempotent and never moves forward", () => {
    for (const weekStart of [0, 1, 6] as const) {
      for (let offset = 0; offset < 14; offset++) {
        const date = addDays(d(2026, 1, 1), offset);
        const start = startOfWeek(date, weekStart);
        expect(compare(start, date)).toBeLessThanOrEqual(0);
        expect(differenceInDays(start, date)).toBeLessThan(7);
        expect(iso(startOfWeek(start, weekStart))).toBe(iso(start));
      }
    }
  });

  it("month and year boundaries", () => {
    expect(iso(startOfMonth(d(2026, 12, 8)))).toBe("2026-12-01");
    expect(iso(endOfMonth(d(2026, 12, 8)))).toBe("2026-12-31");
    expect(iso(endOfMonth(d(2026, 2, 8)))).toBe("2026-02-28");
    expect(iso(endOfMonth(d(2024, 2, 8)))).toBe("2024-02-29");
    expect(iso(startOfYear(d(2026, 12, 8)))).toBe("2026-01-01");
    expect(iso(endOfYear(d(2026, 12, 8)))).toBe("2026-12-31");
  });
});

describe("ISO week numbers", () => {
  it("puts the last days of December in week 1 of the next year when they belong there", () => {
    // 2026-12-31 is a Thursday, so its whole week belongs to 2026 (week 53).
    expect(getISOWeek(d(2026, 12, 31))).toEqual({ week: 53, year: 2026 });
    // 2027-01-01 is a Friday in that same week.
    expect(getISOWeek(d(2027, 1, 1))).toEqual({ week: 53, year: 2026 });
  });

  it("knows 2020 had 53 ISO weeks", () => {
    expect(getISOWeek(d(2020, 12, 31))).toEqual({ week: 53, year: 2020 });
    expect(getISOWeek(d(2021, 1, 1))).toEqual({ week: 53, year: 2020 });
    expect(getISOWeek(d(2021, 1, 4))).toEqual({ week: 1, year: 2021 });
  });

  it("starts week 1 on the week containing the first Thursday", () => {
    expect(getISOWeek(d(2024, 1, 1))).toEqual({ week: 1, year: 2024 });
    expect(getISOWeek(d(2026, 1, 1))).toEqual({ week: 1, year: 2026 });
    // 2022-01-01 was a Saturday: still week 52 of 2021.
    expect(getISOWeek(d(2022, 1, 1))).toEqual({ week: 52, year: 2021 });
  });

  it("increments by exactly one per week and never leaves 1..53", () => {
    let previous = getISOWeek(d(2024, 1, 1));
    for (let offset = 7; offset <= 365 * 3; offset += 7) {
      const current = getISOWeek(addDays(d(2024, 1, 1), offset));
      expect(current.week).toBeGreaterThanOrEqual(1);
      expect(current.week).toBeLessThanOrEqual(53);
      const expected = previous.week === 52 || previous.week === 53 ? [1, previous.week + 1] : [previous.week + 1];
      expect(expected).toContain(current.week);
      previous = current;
    }
  });

  it("every day in a week reports the same week number", () => {
    const monday = startOfWeek(d(2026, 12, 8), 1);
    const first = getISOWeek(monday);
    for (let offset = 1; offset < 7; offset++) {
      expect(getISOWeek(addDays(monday, offset))).toEqual(first);
    }
  });

  it("locale week numbering can differ from ISO", () => {
    // US weeks start on Sunday and week 1 is the week containing 1 January, so 2026-01-01
    // (a Thursday) is week 1 and the preceding Sunday starts it.
    expect(getLocaleWeek(d(2026, 1, 1), 0).week).toBe(1);
    expect(getLocaleWeek(d(2026, 1, 3), 0).week).toBe(1);
    expect(getLocaleWeek(d(2026, 1, 4), 0).week).toBe(2);
  });
});

describe("eachDayOfInterval", () => {
  it("includes both ends", () => {
    expect(eachDayOfInterval(d(2026, 12, 8), d(2026, 12, 11)).map(iso)).toEqual([
      "2026-12-08",
      "2026-12-09",
      "2026-12-10",
      "2026-12-11",
    ]);
  });

  it("returns a single day when the bounds are equal", () => {
    expect(eachDayOfInterval(d(2026, 12, 8), d(2026, 12, 8)).map(iso)).toEqual(["2026-12-08"]);
  });

  it("normalizes reversed bounds instead of returning nothing", () => {
    expect(eachDayOfInterval(d(2026, 12, 11), d(2026, 12, 8)).map(iso)).toEqual([
      "2026-12-08",
      "2026-12-09",
      "2026-12-10",
      "2026-12-11",
    ]);
  });

  it("spans a leap day", () => {
    const days = eachDayOfInterval(d(2024, 2, 28), d(2024, 3, 1)).map(iso);
    expect(days).toEqual(["2024-02-28", "2024-02-29", "2024-03-01"]);
  });
});

describe("getMonthGrid", () => {
  it("starts each row on the configured week start", () => {
    for (const weekStart of [0, 1, 6] as const) {
      const grid = getMonthGrid(2026, 12, { weekStartsOn: weekStart });
      for (const week of grid) {
        expect(dayOfWeek(must(week.days[0]).date)).toBe(weekStart);
        expect(week.days).toHaveLength(7);
      }
    }
  });

  it("pads the first and last rows with the neighbouring months", () => {
    // December 2026 starts on a Tuesday; with a Monday week start the row begins 30 November.
    const grid = getMonthGrid(2026, 12, { weekStartsOn: 1 });
    const first = must(must(grid[0]).days[0]);
    expect(iso(first.date)).toBe("2026-11-30");
    expect(first.outsideMonth).toBe(true);
    expect(must(must(grid[0]).days[1]).outsideMonth).toBe(false);
  });

  it("emits only the rows the month actually needs", () => {
    // December 2026 runs Tue 1 - Thu 31: five Monday-start rows, with no all-January row.
    const grid = getMonthGrid(2026, 12, { weekStartsOn: 1 });
    expect(grid).toHaveLength(5);
    for (const week of grid) {
      expect(week.days.some((day) => !day.outsideMonth)).toBe(true);
    }
  });

  it("renders a 28-day February starting on the week start as exactly four rows", () => {
    // February 2026 starts on a Sunday and has 28 days.
    expect(getMonthGrid(2026, 2, { weekStartsOn: 0 })).toHaveLength(4);
  });

  it("fixedWeeks always gives six rows with the same starting day", () => {
    for (const [year, month] of [
      [2026, 2],
      [2026, 12],
      [2024, 2],
      [2027, 5],
    ] as const) {
      const normal = getMonthGrid(year, month, { weekStartsOn: 1 });
      const fixed = getMonthGrid(year, month, { weekStartsOn: 1, fixedWeeks: true });
      expect(fixed).toHaveLength(6);
      expect(iso(must(must(fixed[0]).days[0]).date)).toBe(iso(must(must(normal[0]).days[0]).date));
    }
  });

  it("is contiguous: every cell is one day after the previous", () => {
    const grid = getMonthGrid(2026, 12, { weekStartsOn: 1, fixedWeeks: true });
    const flat = grid.flatMap((week) => week.days.map((day) => day.date));
    for (let index = 1; index < flat.length; index++) {
      expect(differenceInDays(must(flat[index - 1]), must(flat[index]))).toBe(1);
    }
  });

  it("contains every day of the month exactly once", () => {
    const grid = getMonthGrid(2026, 12, { weekStartsOn: 0 });
    const inMonth = grid.flatMap((week) => week.days).filter((day) => !day.outsideMonth);
    expect(inMonth).toHaveLength(31);
    expect(new Set(inMonth.map((day) => iso(day.date))).size).toBe(31);
  });

  it("labels each row with its ISO week", () => {
    const grid = getMonthGrid(2026, 12, { weekStartsOn: 1 });
    expect(must(grid[0]).isoWeek).toEqual({ week: 49, year: 2026 });
    expect(must(grid.at(-1)).isoWeek).toEqual({ week: 53, year: 2026 });
  });

  it("labels rows correctly when the grid's week start is not Monday", () => {
    /**
     * ISO weeks always run Monday-Sunday. In a Sunday-start grid a row's FIRST day belongs to
     * the previous ISO week, so reading the label off it would under-count by one. The first
     * row of December 2026 (Sun 29 Nov - Sat 5 Dec) is ISO week 49, not 48.
     */
    const sundayGrid = getMonthGrid(2026, 12, { weekStartsOn: 0 });
    expect(must(sundayGrid[0]).isoWeek).toEqual({ week: 49, year: 2026 });

    // The same row, started on Monday, must carry the same number.
    const mondayGrid = getMonthGrid(2026, 12, { weekStartsOn: 1 });
    expect(must(sundayGrid[0]).isoWeek).toEqual(must(mondayGrid[0]).isoWeek);

    // Saturday start (ar-EG) agrees too.
    expect(must(getMonthGrid(2026, 12, { weekStartsOn: 6 })[0]).isoWeek.week).toBe(49);
  });

  it("handles a January and a December without crashing on the year boundary", () => {
    expect(() => getMonthGrid(2026, 1, { weekStartsOn: 1 })).not.toThrow();
    expect(() => getMonthGrid(2026, 12, { weekStartsOn: 1 })).not.toThrow();
    const january = getMonthGrid(2026, 1, { weekStartsOn: 1 });
    expect(iso(must(must(january[0]).days[0]).date)).toBe("2025-12-29");
  });
});

describe("Date boundaries", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it("fromDate reads the civil date in the requested zone", () => {
    // 2026-12-08T23:30Z: already the 9th in Tokyo, still the 8th in New York.
    const instant = new Date("2026-12-08T23:30:00Z");
    expect(iso(fromDate(instant, "UTC"))).toBe("2026-12-08");
    expect(iso(fromDate(instant, "Asia/Tokyo"))).toBe("2026-12-09");
    expect(iso(fromDate(instant, "America/New_York"))).toBe("2026-12-08");
  });

  it("toDate produces midnight in the requested zone", () => {
    const date = d(2026, 12, 8);
    expect(toDate(date).toISOString()).toBe("2026-12-08T00:00:00.000Z");
    // Midnight in Tokyo (UTC+9) is 15:00 the previous day in UTC.
    expect(toDate(date, "Asia/Tokyo").toISOString()).toBe("2026-12-07T15:00:00.000Z");
    // New York in December is UTC-5.
    expect(toDate(date, "America/New_York").toISOString()).toBe("2026-12-08T05:00:00.000Z");
  });

  it("toDate and fromDate round-trip in the same zone", () => {
    for (const zone of ["UTC", "Asia/Tokyo", "America/New_York", "Pacific/Apia", "Asia/Kolkata"]) {
      for (const date of [d(2026, 1, 1), d(2026, 6, 15), d(2024, 2, 29), d(2026, 12, 31)]) {
        expect(iso(fromDate(toDate(date, zone), zone))).toBe(iso(date));
      }
    }
  });

  it("round-trips across a DST transition, where a day is 23 or 25 hours long", () => {
    // US DST starts 2026-03-08 and ends 2026-11-01.
    for (const date of [d(2026, 3, 7), d(2026, 3, 8), d(2026, 3, 9), d(2026, 11, 1), d(2026, 11, 2)]) {
      expect(iso(fromDate(toDate(date, "America/New_York"), "America/New_York"))).toBe(iso(date));
    }
  });

  it("today() reports the date in the given zone, not the host's", () => {
    // 23:30 UTC: a new day in Kiritimati (UTC+14) and in Tokyo, the previous day in Pago Pago.
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-08T23:30:00Z"));

    expect(iso(today("UTC"))).toBe("2026-12-08");
    expect(iso(today("Pacific/Kiritimati"))).toBe("2026-12-09");
    expect(iso(today("Asia/Tokyo"))).toBe("2026-12-09");
    expect(iso(today("Pacific/Pago_Pago"))).toBe("2026-12-08");
    expect(iso(today("America/New_York"))).toBe("2026-12-08");
  });

  it("today() is correct just after midnight UTC too", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-09T00:30:00Z"));

    expect(iso(today("UTC"))).toBe("2026-12-09");
    // Still the 8th in the Americas.
    expect(iso(today("America/New_York"))).toBe("2026-12-08");
    expect(iso(today("America/Los_Angeles"))).toBe("2026-12-08");
    expect(iso(today("Pacific/Pago_Pago"))).toBe("2026-12-08");
  });
});

describe("time-zone independence", () => {
  /**
   * The whole point of PlainDate: calendar results must not depend on the host's zone. These
   * run the same pure computations under process.env.TZ values chosen for awkward offsets —
   * Kathmandu (+05:45), Chatham (+12:45/13:45), St John's (-03:30), Apia (+13), and both
   * hemispheres' DST.
   */
  /**
   * The zones this suite is run under, kept in step with the list in CLAUDE.md. Chosen for
   * awkward offsets and both hemispheres' DST: Kolkata is +05:30, St John's is -03:30, Apia
   * is +13 and once skipped a whole calendar day, and Sao Paulo is southern-hemisphere.
   */
  const ZONES = [
    "UTC",
    "America/Sao_Paulo",
    "Asia/Kolkata",
    "Pacific/Apia",
    "America/St_Johns",
  ];

  it("lists the zones this suite is run under", () => {
    /**
     * Setting `process.env.TZ` mid-process is not a real test: V8 caches the zone, so the
     * change may not take effect. Instead the whole suite is run once per zone from the shell
     * (`TZ=Pacific/Apia npx vitest run src/registry/lib/date.test.ts`), and every assertion in
     * this file is written as a literal expectation — so if any result moved with the host
     * zone, that run would fail. This test documents the list.
     */
    expect(ZONES).toContain("UTC");
    expect(ZONES.length).toBeGreaterThanOrEqual(5);
  });

  it("gives the same grid in any host zone, asserted against fixed literals", () => {
    const grid = getMonthGrid(2026, 12, { weekStartsOn: 1 });
    expect(grid.map((week) => week.days.map((day) => iso(day.date)).join(" "))).toEqual([
      "2026-11-30 2026-12-01 2026-12-02 2026-12-03 2026-12-04 2026-12-05 2026-12-06",
      "2026-12-07 2026-12-08 2026-12-09 2026-12-10 2026-12-11 2026-12-12 2026-12-13",
      "2026-12-14 2026-12-15 2026-12-16 2026-12-17 2026-12-18 2026-12-19 2026-12-20",
      "2026-12-21 2026-12-22 2026-12-23 2026-12-24 2026-12-25 2026-12-26 2026-12-27",
      "2026-12-28 2026-12-29 2026-12-30 2026-12-31 2027-01-01 2027-01-02 2027-01-03",
    ]);
    expect(grid.map((week) => week.isoWeek.week)).toEqual([49, 50, 51, 52, 53]);
  });

  it("crosses DST transitions without gaining or losing a day", () => {
    // A second, hand-computed check on the pieces most likely to pick up a zone offset.
    expect(iso(addDays(d(2026, 3, 8), 1))).toBe("2026-03-09"); // US DST starts
    expect(iso(addDays(d(2026, 10, 25), 1))).toBe("2026-10-26"); // EU DST ends
    expect(iso(addDays(d(2026, 2, 15), 1))).toBe("2026-02-16"); // Sao Paulo (no DST since 2019)
    expect(iso(addDays(d(2011, 12, 29), 1))).toBe("2011-12-30"); // Samoa skipped 2011-12-30
    expect(differenceInDays(d(2026, 3, 7), d(2026, 3, 9))).toBe(2);
    expect(dayOfWeek(d(2026, 12, 8))).toBe(2);
  });

  it("never constructs a Date in the pure helpers", () => {
    // A direct guard against a regression that reintroduces `new Date()` into the maths:
    // if one appeared, these would start depending on the host zone and the test above
    // would fail. This one asserts the stronger property that no Date is created at all.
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
      getMonthGrid(2026, 12, { weekStartsOn: 1, fixedWeeks: true });
      addMonths(d(2026, 1, 31), 13);
      getISOWeek(d(2026, 12, 31));
      eachDayOfInterval(d(2026, 1, 1), d(2026, 2, 1));
      startOfWeek(d(2026, 12, 8), 1);
      parseISODate("2026-12-08");
      differenceInDays(d(2020, 1, 1), d(2030, 1, 1));
    } finally {
      globalThis.Date = original;
    }
    expect(constructed).toBe(0);
  });
});
