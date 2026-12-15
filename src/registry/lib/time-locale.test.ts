import { describe, expect, it } from "vitest";
import { MS_PER_HOUR, MS_PER_MINUTE, plainTime } from "./datetime";
import {
  dayPeriodOf,
  displayHour,
  formatDuration,
  formatTime,
  getDateTimeSeparator,
  getDayPeriodNames,
  getHourCycle,
  getTimeParts,
  hourRange,
  matchDayPeriod,
  storedHour,
  usesDayPeriod,
  type HourCycle,
} from "./time-locale";

describe("getHourCycle", () => {
  it("reads the locale's own clock", () => {
    expect(getHourCycle("en-US")).toBe("h12");
    expect(getHourCycle("en-GB")).toBe("h23");
    expect(getHourCycle("de-DE")).toBe("h23");
    expect(getHourCycle("fr-FR")).toBe("h23");
  });

  it("honours an explicit -u-hc- extension in the tag", () => {
    // A user who asked for a 24-hour clock in a 12-hour locale gets one.
    expect(getHourCycle("en-US-u-hc-h23")).toBe("h23");
    expect(getHourCycle("en-GB-u-hc-h12")).toBe("h12");
  });

  it("returns one of the four cycles for every locale it is asked about", () => {
    const valid: HourCycle[] = ["h11", "h12", "h23", "h24"];
    for (const locale of ["en-US", "en-GB", "de-DE", "ja-JP", "ko-KR", "ar-EG", "hi-IN", "zh-CN"]) {
      expect(valid).toContain(getHourCycle(locale));
    }
  });

  it("does not throw on a nonsense tag", () => {
    expect(() => getHourCycle("not-a-locale-!!")).not.toThrow();
  });

  it("knows which cycles show a day period", () => {
    expect(usesDayPeriod("h12")).toBe(true);
    expect(usesDayPeriod("h11")).toBe(true);
    expect(usesDayPeriod("h23")).toBe(false);
    expect(usesDayPeriod("h24")).toBe(false);
  });
});

describe("displayHour / storedHour — the 12 AM / 12 PM rule", () => {
  it("shows midnight as 12 AM and noon as 12 PM in h12", () => {
    // The case nearly every hand-rolled implementation gets wrong.
    expect(displayHour(0, "h12")).toBe(12);
    expect(dayPeriodOf(0)).toBe(0); // AM
    expect(displayHour(12, "h12")).toBe(12);
    expect(dayPeriodOf(12)).toBe(1); // PM
  });

  it("converts BACK correctly: 12 AM is hour 0 and 12 PM is hour 12", () => {
    expect(storedHour(12, "h12", 0)).toBe(0);
    expect(storedHour(12, "h12", 1)).toBe(12);
  });

  it("round-trips every hour of the day in h12", () => {
    for (let hour = 0; hour < 24; hour++) {
      const displayed = displayHour(hour, "h12");
      const period = dayPeriodOf(hour);
      expect(displayed).toBeGreaterThanOrEqual(1);
      expect(displayed).toBeLessThanOrEqual(12);
      expect(storedHour(displayed, "h12", period)).toBe(hour);
    }
  });

  it("round-trips every hour in the other three cycles", () => {
    for (const cycle of ["h11", "h23", "h24"] as const) {
      for (let hour = 0; hour < 24; hour++) {
        const displayed = displayHour(hour, cycle);
        const period = dayPeriodOf(hour);
        expect(storedHour(displayed, cycle, period)).toBe(hour);
      }
    }
  });

  it("shows h11's midnight as 0 and h24's as 24", () => {
    expect(displayHour(0, "h11")).toBe(0);
    expect(displayHour(12, "h11")).toBe(0);
    expect(displayHour(0, "h24")).toBe(24);
    expect(displayHour(12, "h24")).toBe(12);
    expect(displayHour(0, "h23")).toBe(0);
  });

  it("reports the segment bounds each cycle uses", () => {
    expect(hourRange("h12")).toEqual({ min: 1, max: 12 });
    expect(hourRange("h11")).toEqual({ min: 0, max: 11 });
    expect(hourRange("h23")).toEqual({ min: 0, max: 23 });
    expect(hourRange("h24")).toEqual({ min: 1, max: 24 });
  });

  it("splits the day at noon", () => {
    expect(dayPeriodOf(11)).toBe(0);
    expect(dayPeriodOf(12)).toBe(1);
    expect(dayPeriodOf(23)).toBe(1);
  });
});

describe("getDayPeriodNames / matchDayPeriod", () => {
  it("reads the locale's own AM and PM", () => {
    const en = getDayPeriodNames("en-US");
    expect(en.am).toMatch(/AM/i);
    expect(en.pm).toMatch(/PM/i);
  });

  it("gives a non-empty name for every tested locale", () => {
    for (const locale of ["en-US", "ko-KR", "ja-JP", "ar-EG", "de-DE", "hi-IN"]) {
      const names = getDayPeriodNames(locale);
      expect(names.am.length).toBeGreaterThan(0);
      expect(names.pm.length).toBeGreaterThan(0);
      expect(names.am).not.toBe(names.pm);
    }
  });

  it("always accepts the ASCII a / p fallback, so a US keyboard works in any locale", () => {
    // Without this, a user whose keyboard cannot type the locale's letter has no way to set
    // the period at all.
    for (const locale of ["en-US", "ko-KR", "ja-JP", "ar-EG", "de-DE"]) {
      expect(matchDayPeriod("a", locale)).toBe(0);
      expect(matchDayPeriod("p", locale)).toBe(1);
      expect(matchDayPeriod("A", locale)).toBe(0);
      expect(matchDayPeriod("P", locale)).toBe(1);
    }
  });

  it("accepts the locale's own first letter", () => {
    const names = getDayPeriodNames("ko-KR");
    const amFirst = [...names.am][0];
    const pmFirst = [...names.pm][0];
    if (amFirst && pmFirst && amFirst !== pmFirst) {
      expect(matchDayPeriod(amFirst, "ko-KR")).toBe(0);
      expect(matchDayPeriod(pmFirst, "ko-KR")).toBe(1);
    }
  });

  it("returns null for a letter that is neither", () => {
    expect(matchDayPeriod("x", "en-US")).toBeNull();
    expect(matchDayPeriod("", "en-US")).toBeNull();
    expect(matchDayPeriod("5", "en-US")).toBeNull();
  });
});

describe("getTimeParts", () => {
  it("puts hour before minute in en-US, with a day period", () => {
    const parts = getTimeParts("en-US", "h12", "minute");
    const types = parts.map((part) => part.type);
    expect(types).toContain("hour");
    expect(types).toContain("minute");
    expect(types).toContain("dayPeriod");
    expect(types.indexOf("hour")).toBeLessThan(types.indexOf("minute"));
  });

  it("omits the day period on a 24-hour clock", () => {
    const types = getTimeParts("en-GB", "h23", "minute").map((part) => part.type);
    expect(types).not.toContain("dayPeriod");
  });

  it("honours the granularity", () => {
    expect(getTimeParts("en-GB", "h23", "hour").map((p) => p.type)).not.toContain("minute");
    expect(getTimeParts("en-GB", "h23", "minute").map((p) => p.type)).not.toContain("second");
    expect(getTimeParts("en-GB", "h23", "second").map((p) => p.type)).toContain("second");
  });

  it("reads a locale that puts the day period FIRST", () => {
    // ko-KR writes "오전 9:00". A hard-coded "h:mm a" order would be wrong here, which is the
    // whole reason the order is read rather than assumed.
    const types = getTimeParts("ko-KR", "h12", "minute").map((part) => part.type);
    if (types.includes("dayPeriod")) {
      // Whatever the engine's data says, the order must be internally consistent: every
      // editable part appears exactly once.
      expect(types.filter((type) => type === "dayPeriod")).toHaveLength(1);
      expect(types.filter((type) => type === "hour")).toHaveLength(1);
    }
  });

  it("always produces at least one editable part, for every locale and cycle", () => {
    for (const locale of ["en-US", "en-GB", "de-DE", "ja-JP", "ko-KR", "ar-EG", "hi-IN"]) {
      for (const cycle of ["h11", "h12", "h23", "h24"] as const) {
        const parts = getTimeParts(locale, cycle, "minute");
        expect(parts.some((part) => part.type !== "literal")).toBe(true);
        expect(parts.filter((part) => part.type === "hour")).toHaveLength(1);
      }
    }
  });

  it("falls back to ISO order on a nonsense locale rather than producing nothing", () => {
    const parts = getTimeParts("!!not-a-locale", "h23", "minute");
    expect(parts.some((part) => part.type === "hour")).toBe(true);
    expect(parts.some((part) => part.type === "minute")).toBe(true);
  });
});

describe("getDateTimeSeparator", () => {
  it("returns the literal the locale puts between the date and the time", () => {
    const separator = getDateTimeSeparator("en-US", "h12");
    expect(typeof separator).toBe("string");
    expect(separator.length).toBeGreaterThan(0);
  });

  it("returns something usable for every tested locale", () => {
    for (const locale of ["en-US", "en-GB", "de-DE", "ja-JP", "ko-KR"]) {
      const separator = getDateTimeSeparator(locale, "h23");
      expect(typeof separator).toBe("string");
      expect(separator.length).toBeGreaterThan(0);
    }
  });
});

describe("formatTime", () => {
  it("writes a time the way the locale writes it", () => {
    // Exact punctuation and spacing are the engine's business; the digits are ours.
    // `hour: "numeric"` leaves the hour unpadded; the minute is always two digits. Padding the
    // hour is a *segment* concern (see formatTimeSegment), not a formatted-string one.
    expect(formatTime(plainTime(9, 5), { locale: "en-US", hourCycle: "h12" })).toMatch(/9.05/);
    expect(formatTime(plainTime(9, 5), { locale: "en-GB", hourCycle: "h23" })).toMatch(/9.05/);
    expect(formatTime(plainTime(21, 5), { locale: "en-GB", hourCycle: "h23" })).toMatch(/21.05/);
  });

  it("writes midnight and noon correctly on a 12-hour clock", () => {
    const midnight = formatTime(plainTime(0, 0), { locale: "en-US", hourCycle: "h12" });
    const noon = formatTime(plainTime(12, 0), { locale: "en-US", hourCycle: "h12" });
    expect(midnight).toMatch(/12.00/);
    expect(noon).toMatch(/12.00/);
    // The digits are the same; the period is what distinguishes them.
    expect(midnight).not.toBe(noon);
  });

  it("honours the granularity", () => {
    const withSeconds = formatTime(plainTime(9, 5, 30), {
      locale: "en-GB",
      hourCycle: "h23",
      granularity: "second",
    });
    expect(withSeconds).toMatch(/30/);
    const withoutSeconds = formatTime(plainTime(9, 5, 30), {
      locale: "en-GB",
      hourCycle: "h23",
      granularity: "minute",
    });
    expect(withoutSeconds).not.toMatch(/30/);
  });

  it("is never empty, for any locale and any time", () => {
    for (const locale of ["en-US", "ja-JP", "ar-EG", "hi-IN", "ko-KR"]) {
      for (const hour of [0, 1, 11, 12, 13, 23]) {
        expect(formatTime(plainTime(hour, 30), { locale }).length).toBeGreaterThan(0);
      }
    }
  });
});

describe("formatDuration", () => {
  it("writes hours and minutes", () => {
    const result = formatDuration(2 * MS_PER_HOUR + 30 * MS_PER_MINUTE, "en-US");
    expect(result).toMatch(/2/);
    expect(result).toMatch(/30/);
  });

  it("drops the empty part", () => {
    expect(formatDuration(30 * MS_PER_MINUTE, "en-US")).not.toMatch(/\b0\b.*h/i);
    const hourOnly = formatDuration(2 * MS_PER_HOUR, "en-US");
    expect(hourOnly).toMatch(/2/);
  });

  it("handles zero and negative input without producing nonsense", () => {
    expect(formatDuration(0, "en-US")).toMatch(/0/);
    // A negative duration is clamped rather than rendered as "-2 hr".
    expect(formatDuration(-MS_PER_HOUR, "en-US")).toMatch(/0/);
  });

  it("produces a non-empty string for every tested locale", () => {
    for (const locale of ["en-US", "de-DE", "ja-JP", "ar-EG", "hi-IN"]) {
      expect(formatDuration(90 * MS_PER_MINUTE, locale).length).toBeGreaterThan(0);
    }
  });

  it("rounds to the nearest minute", () => {
    // 90 minutes and 29 seconds reads as 1 hr 30 min, not 1 hr 30 min 29 s.
    expect(formatDuration(90 * MS_PER_MINUTE + 29_000, "en-US")).toBe(
      formatDuration(90 * MS_PER_MINUTE, "en-US"),
    );
  });
});
