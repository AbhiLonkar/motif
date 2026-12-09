import { describe, expect, it } from "vitest";
import { must } from "@/test/must";
import type { WeekDay } from "./date";
import {
  formatDateLabel,
  formatDayNumber,
  formatMonthYear,
  formatNumber,
  formatYear,
  getMonthNames,
  getWeekInfo,
  getWeekStartsOn,
  getWeekdayName,
  getWeekdayNames,
  isRTLLocale,
  isWeekend,
} from "./date-locale";

/**
 * `Intl.Locale#getWeekInfo` is not available in every engine (it is missing in the Node that
 * runs these tests), so the assertions below are written to hold for both paths: they check the
 * properties that must be true either way, and compare against `getWeekInfo` itself where the
 * exact value is engine data rather than something we decide.
 */
const HAS_NATIVE_WEEK_INFO =
  typeof (new Intl.Locale("en-US") as Intl.Locale & { getWeekInfo?: unknown }).getWeekInfo ===
  "function";

describe("week info", () => {
  it("starts the week on Sunday in the US and Monday in the UK and Germany", () => {
    expect(getWeekStartsOn("en-US")).toBe(0);
    expect(getWeekStartsOn("en-GB")).toBe(1);
    expect(getWeekStartsOn("de-DE")).toBe(1);
    expect(getWeekStartsOn("fr-FR")).toBe(1);
  });

  it("starts the week on Saturday in Egypt", () => {
    expect(getWeekStartsOn("ar-EG")).toBe(6);
  });

  it("always returns a day in 0..6 for any locale, including odd tags", () => {
    for (const locale of ["en-US", "ar-EG", "he-IL", "ja-JP", "hi-IN", "xx-XX", "en", ""]) {
      const info = getWeekInfo(locale);
      expect(info.firstDay).toBeGreaterThanOrEqual(0);
      expect(info.firstDay).toBeLessThanOrEqual(6);
      for (const day of info.weekend) {
        expect(day).toBeGreaterThanOrEqual(0);
        expect(day).toBeLessThanOrEqual(6);
      }
    }
  });

  it("does not throw on an invalid locale tag", () => {
    expect(() => getWeekInfo("not a locale!!")).not.toThrow();
    expect(getWeekInfo("not a locale!!").firstDay).toBeGreaterThanOrEqual(0);
  });

  it("reports a Friday/Saturday weekend for Egypt and Saturday/Sunday for the US", () => {
    expect([...getWeekInfo("ar-EG").weekend].sort()).toEqual([5, 6]);
    expect([...getWeekInfo("en-US").weekend].sort()).toEqual([0, 6]);
  });

  it("isWeekend agrees with the locale's weekend list", () => {
    for (const locale of ["en-US", "en-GB", "ar-EG"]) {
      const info = getWeekInfo(locale);
      for (let day = 0; day < 7; day++) {
        expect(isWeekend(day as WeekDay, locale)).toBe(info.weekend.includes(day as WeekDay));
      }
    }
  });

  it("matches the engine's own data when getWeekInfo is available", () => {
    if (!HAS_NATIVE_WEEK_INFO) return;
    for (const locale of ["en-US", "en-GB", "de-DE", "ar-EG", "he-IL"]) {
      const native = (
        new Intl.Locale(locale) as Intl.Locale & {
          getWeekInfo: () => { firstDay: number; weekend: number[] };
        }
      ).getWeekInfo();
      // Intl reports Monday=1 … Sunday=7; we use 0=Sunday.
      expect(getWeekInfo(locale).firstDay).toBe(native.firstDay % 7);
    }
  });

  it("caches, returning a stable value for repeated calls", () => {
    expect(getWeekInfo("en-GB")).toBe(getWeekInfo("en-GB"));
  });
});

describe("names", () => {
  it("returns twelve month names starting with January", () => {
    const months = getMonthNames("en-US", "long");
    expect(months).toHaveLength(12);
    expect(months[0]).toBe("January");
    expect(months[11]).toBe("December");
  });

  it("supports the three widths", () => {
    expect(getMonthNames("en-US", "short")[0]).toBe("Jan");
    expect(must(getMonthNames("en-US", "narrow")[0]).length).toBeLessThanOrEqual(2);
  });

  it("localizes month names", () => {
    expect(getMonthNames("de-DE", "long")[11]).toBe("Dezember");
    expect(getMonthNames("fr-FR", "long")[11]).toBe("décembre");
  });

  it("orders weekday names from the given week start", () => {
    expect(getWeekdayNames("en-US", "short", 0)).toEqual([
      "Sun",
      "Mon",
      "Tue",
      "Wed",
      "Thu",
      "Fri",
      "Sat",
    ]);
    expect(getWeekdayNames("en-US", "short", 1)).toEqual([
      "Mon",
      "Tue",
      "Wed",
      "Thu",
      "Fri",
      "Sat",
      "Sun",
    ]);
    // Saturday start: the Egyptian layout.
    expect(must(getWeekdayNames("en-US", "short", 6)[0])).toBe("Sat");
  });

  it("returns seven distinct weekday names for every width", () => {
    for (const width of ["long", "short"] as const) {
      const names = getWeekdayNames("en-US", width, 0);
      expect(names).toHaveLength(7);
      expect(new Set(names).size).toBe(7);
    }
  });

  it("getWeekdayName indexes from Sunday", () => {
    expect(getWeekdayName(0, "en-US")).toBe("Sunday");
    expect(getWeekdayName(2, "en-US")).toBe("Tuesday");
    expect(getWeekdayName(6, "en-US")).toBe("Saturday");
  });
});

describe("labels", () => {
  // 2026-12-08 is a Tuesday.
  const date = { year: 2026, month: 12, day: 8 };

  it("spells out the weekday, day, month and year", () => {
    expect(formatDateLabel(date, "en-US")).toBe("Tuesday, December 8, 2026");
    expect(formatDateLabel(date, "en-GB")).toBe("Tuesday, 8 December 2026");
  });

  it("localizes the label", () => {
    expect(formatDateLabel(date, "de-DE")).toContain("Dienstag");
    expect(formatDateLabel(date, "fr-FR")).toContain("mardi");
  });

  it("never shifts the date into a neighbouring day", () => {
    // The usual bug: formatting through a local-midnight Date in a negative-offset zone
    // shows the previous day. Check the first and last day of a month in several locales.
    for (const locale of ["en-US", "en-GB", "ja-JP", "ar-EG"]) {
      expect(formatDateLabel({ year: 2026, month: 1, day: 1 }, locale)).toContain(
        formatDayNumber({ year: 2026, month: 1, day: 1 }, locale),
      );
      expect(formatMonthYear({ year: 2026, month: 12, day: 31 }, locale)).toBe(
        formatMonthYear({ year: 2026, month: 12, day: 1 }, locale),
      );
    }
  });

  it("formats the heading as month and year", () => {
    expect(formatMonthYear(date, "en-US")).toBe("December 2026");
    expect(formatMonthYear(date, "de-DE")).toBe("Dezember 2026");
  });
});

describe("numbering systems", () => {
  it("uses Arabic-Indic digits for ar-EG", () => {
    expect(formatDayNumber({ year: 2026, month: 12, day: 8 }, "ar-EG")).toBe("٨");
    expect(formatNumber(53, "ar-EG")).toBe("٥٣");
  });

  it("uses Latin digits for en-US and de-DE", () => {
    expect(formatDayNumber({ year: 2026, month: 12, day: 8 }, "en-US")).toBe("8");
    expect(formatNumber(53, "de-DE")).toBe("53");
  });

  it("gives a bare day number with no unit suffix", () => {
    // ja-JP's date formatter renders "8日"; a grid cell wants just the number.
    expect(formatDayNumber({ year: 2026, month: 12, day: 8 }, "ja-JP")).toBe("8");
  });

  it("formats years without grouping separators", () => {
    expect(formatYear(2026, "en-US")).toBe("2026");
    expect(formatYear(2026, "de-DE")).toBe("2026");
    expect(formatYear(2026, "ar-EG")).toBe("٢٠٢٦");
  });
});

describe("direction", () => {
  it("detects RTL locales", () => {
    expect(isRTLLocale("ar-EG")).toBe(true);
    expect(isRTLLocale("he-IL")).toBe(true);
    expect(isRTLLocale("fa-IR")).toBe(true);
    expect(isRTLLocale("ur-PK")).toBe(true);
  });

  it("detects LTR locales", () => {
    expect(isRTLLocale("en-US")).toBe(false);
    expect(isRTLLocale("de-DE")).toBe(false);
    expect(isRTLLocale("ja-JP")).toBe(false);
    expect(isRTLLocale("hi-IN")).toBe(false);
  });

  it("does not throw on a malformed tag", () => {
    expect(() => isRTLLocale("!!!")).not.toThrow();
  });
});
