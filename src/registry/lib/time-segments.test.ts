import { describe, expect, it } from "vitest";
import { must } from "@/test/must";
import { EMPTY_EDITOR, EMPTY_VALUES, type EditorState } from "./date-segments";
import { MS_PER_MINUTE, plainTime, type PlainTime } from "./datetime";
import { getDayPeriodNames, type HourCycle } from "./time-locale";
import {
  buildTimeSegments,
  formatTimeSegment,
  fromPlainTime,
  isTimeComplete,
  isTimeSegment,
  joinSegments,
  jumpTimeSegment,
  parsePastedTime,
  stepTimeSegment,
  stepToMs,
  timeMatchesStep,
  timePageStep,
  timeSegmentAriaValue,
  timeSegmentRange,
  timeSegmentValueText,
  toPlainTime,
  typeDayPeriod,
  typeTimeDigit,
  withDayPeriod,
} from "./time-segments";

/** An editor holding the given values, with no buffer. */
const editor = (values: Partial<EditorState["values"]> = {}): EditorState => ({
  values: { ...EMPTY_VALUES, ...values },
  buffer: "",
  bufferSegment: null,
});

/** Types a run of digits into one segment, returning the final state and whether it advanced. */
function typeAll(
  start: EditorState,
  type: "hour" | "minute" | "second",
  digits: string,
  hourCycle: HourCycle,
) {
  let state = start;
  let advance = false;
  let accepted = true;
  for (const digit of digits) {
    const result = typeTimeDigit(state, type, digit, hourCycle);
    state = result.state;
    advance = result.advance;
    accepted = result.accepted;
  }
  return { state, advance, accepted };
}

describe("buildTimeSegments", () => {
  it("builds hour and minute segments with a separator", () => {
    const segments = buildTimeSegments({ locale: "en-GB", hourCycle: "h23" });
    const editable = segments.filter((segment) => segment.editable).map((segment) => segment.type);
    expect(editable).toContain("hour");
    expect(editable).toContain("minute");
    expect(segments.some((segment) => segment.type === "literal")).toBe(true);
  });

  it("adds a day period on a 12-hour clock and omits it on a 24-hour one", () => {
    const twelve = buildTimeSegments({ locale: "en-US", hourCycle: "h12" });
    expect(twelve.some((segment) => segment.type === "dayPeriod")).toBe(true);
    const twentyFour = buildTimeSegments({ locale: "en-GB", hourCycle: "h23" });
    expect(twentyFour.some((segment) => segment.type === "dayPeriod")).toBe(false);
  });

  it("adds a second segment only at second granularity", () => {
    const minute = buildTimeSegments({ locale: "en-GB", hourCycle: "h23", granularity: "minute" });
    expect(minute.some((segment) => segment.type === "second")).toBe(false);
    const second = buildTimeSegments({ locale: "en-GB", hourCycle: "h23", granularity: "second" });
    expect(second.some((segment) => segment.type === "second")).toBe(true);
  });

  it("produces exactly one of each editable segment, in every tested locale", () => {
    for (const locale of ["en-US", "en-GB", "de-DE", "ja-JP", "ko-KR", "ar-EG", "hi-IN"]) {
      for (const hourCycle of ["h11", "h12", "h23", "h24"] as const) {
        const segments = buildTimeSegments({ locale, hourCycle });
        const hours = segments.filter((segment) => segment.type === "hour");
        expect(hours).toHaveLength(1);
        expect(segments.filter((segment) => segment.type === "minute")).toHaveLength(1);
      }
    }
  });

  it("joins date and time segments with a separator", () => {
    const date = buildTimeSegments({ locale: "en-GB", hourCycle: "h23" });
    const time = buildTimeSegments({ locale: "en-GB", hourCycle: "h23" });
    const joined = joinSegments(date, time, ", ");
    expect(joined).toHaveLength(date.length + time.length + 1);
    expect(must(joined[date.length], "separator").text).toBe(", ");
  });

  it("knows which types are time segments", () => {
    expect(isTimeSegment("hour")).toBe(true);
    expect(isTimeSegment("minute")).toBe(true);
    expect(isTimeSegment("second")).toBe(true);
    expect(isTimeSegment("dayPeriod")).toBe(true);
    expect(isTimeSegment("year")).toBe(false);
    expect(isTimeSegment("literal")).toBe(false);
  });
});

describe("timeSegmentRange", () => {
  it("gives the hour's bounds per cycle and fixed bounds for the rest", () => {
    expect(timeSegmentRange("hour", "h12")).toEqual({ min: 1, max: 12 });
    expect(timeSegmentRange("hour", "h23")).toEqual({ min: 0, max: 23 });
    expect(timeSegmentRange("minute", "h12")).toEqual({ min: 0, max: 59 });
    expect(timeSegmentRange("second", "h23")).toEqual({ min: 0, max: 59 });
    expect(timeSegmentRange("dayPeriod", "h12")).toEqual({ min: 0, max: 1 });
  });
});

describe("typeTimeDigit — auto-advance", () => {
  it("h12 hour: '1' WAITS (10, 11, 12 exist), '2'-'9' ADVANCE", () => {
    expect(typeTimeDigit(EMPTY_EDITOR, "hour", "1", "h12").advance).toBe(false);
    for (const digit of ["2", "3", "4", "5", "6", "7", "8", "9"]) {
      expect(typeTimeDigit(EMPTY_EDITOR, "hour", digit, "h12").advance).toBe(true);
    }
  });

  it("h23 hour: '0'-'2' WAIT, '3'-'9' ADVANCE", () => {
    for (const digit of ["0", "1", "2"]) {
      expect(typeTimeDigit(EMPTY_EDITOR, "hour", digit, "h23").advance).toBe(false);
    }
    for (const digit of ["3", "4", "5", "6", "7", "8", "9"]) {
      expect(typeTimeDigit(EMPTY_EDITOR, "hour", digit, "h23").advance).toBe(true);
    }
  });

  it("minute and second: '0'-'5' WAIT, '6'-'9' ADVANCE", () => {
    for (const type of ["minute", "second"] as const) {
      for (const digit of ["0", "1", "2", "3", "4", "5"]) {
        expect(typeTimeDigit(EMPTY_EDITOR, type, digit, "h23").advance).toBe(false);
      }
      for (const digit of ["6", "7", "8", "9"]) {
        expect(typeTimeDigit(EMPTY_EDITOR, type, digit, "h23").advance).toBe(true);
      }
    }
  });

  it("a second digit always finishes the segment", () => {
    const { state, advance } = typeAll(EMPTY_EDITOR, "hour", "12", "h12");
    expect(advance).toBe(true);
    // Typed "12" with no period chosen yet means 12 AM, which is hour 0 — the same rule
    // `storedHour` applies everywhere. Typing the period afterwards moves it to 12.
    expect(state.values.hour).toBe(0);
    expect(typeAll(editor({ dayPeriod: 1 }), "hour", "12", "h12").state.values.hour).toBe(12);
    // An h23 field has no such ambiguity.
    expect(typeAll(EMPTY_EDITOR, "hour", "12", "h23").state.values.hour).toBe(12);
  });

  it("stores the 24-hour value from a 12-hour field", () => {
    // AM by default: typing 9 means 09:00.
    expect(typeAll(EMPTY_EDITOR, "hour", "9", "h12").state.values.hour).toBe(9);
    // With PM already chosen, typing 9 means 21:00 — the field and the value must agree.
    const pm = editor({ dayPeriod: 1 });
    expect(typeAll(pm, "hour", "9", "h12").state.values.hour).toBe(21);
  });

  it("types 12 AM as hour 0 and 12 PM as hour 12", () => {
    expect(typeAll(editor({ dayPeriod: 0 }), "hour", "12", "h12").state.values.hour).toBe(0);
    expect(typeAll(editor({ dayPeriod: 1 }), "hour", "12", "h12").state.values.hour).toBe(12);
  });

  it("restarts the buffer when appending would overflow", () => {
    // "5" then "9" in an h12 hour would be 59; the buffer restarts at 9.
    const first = typeTimeDigit(EMPTY_EDITOR, "hour", "5", "h12");
    const second = typeTimeDigit(first.state, "hour", "9", "h12");
    expect(second.accepted).toBe(true);
    expect(second.state.values.hour).toBe(9);
  });

  it("holds a lone '0' in an h12 hour as a prefix without storing a value", () => {
    // The range starts at 1, so "0" alone is not a value — the user is typing "09".
    const zero = typeTimeDigit(EMPTY_EDITOR, "hour", "0", "h12");
    expect(zero.accepted).toBe(true);
    expect(zero.advance).toBe(false);
    expect(zero.state.values.hour).toBeNull();
    // ...and "09" completes it.
    const nine = typeTimeDigit(zero.state, "hour", "9", "h12");
    expect(nine.state.values.hour).toBe(9);
    expect(nine.advance).toBe(true);
  });

  it("accepts 00 in an h23 hour", () => {
    const { state } = typeAll(EMPTY_EDITOR, "hour", "00", "h23");
    expect(state.values.hour).toBe(0);
  });

  it("rejects a non-digit and a literal segment", () => {
    expect(typeTimeDigit(EMPTY_EDITOR, "hour", "x", "h12").accepted).toBe(false);
    expect(typeTimeDigit(EMPTY_EDITOR, "literal", "1", "h12").accepted).toBe(false);
    expect(typeTimeDigit(EMPTY_EDITOR, "dayPeriod", "1", "h12").accepted).toBe(false);
  });

  it("types every minute of the hour correctly", () => {
    for (let minute = 0; minute < 60; minute++) {
      const digits = String(minute).padStart(2, "0");
      expect(typeAll(EMPTY_EDITOR, "minute", digits, "h23").state.values.minute).toBe(minute);
    }
  });
});

describe("typeDayPeriod / withDayPeriod", () => {
  it("sets the period from the locale's letters and the ASCII fallback", () => {
    expect(typeDayPeriod(EMPTY_EDITOR, "a", "en-US", "h12").state.values.dayPeriod).toBe(0);
    expect(typeDayPeriod(EMPTY_EDITOR, "p", "en-US", "h12").state.values.dayPeriod).toBe(1);
    expect(typeDayPeriod(EMPTY_EDITOR, "a", "ko-KR", "h12").state.values.dayPeriod).toBe(0);
  });

  it("always advances, because a period segment is finished once set", () => {
    expect(typeDayPeriod(EMPTY_EDITOR, "p", "en-US", "h12").advance).toBe(true);
  });

  it("rejects a letter that is neither period", () => {
    const result = typeDayPeriod(EMPTY_EDITOR, "x", "en-US", "h12");
    expect(result.accepted).toBe(false);
    expect(result.state).toBe(EMPTY_EDITOR);
  });

  it("MOVES THE STORED HOUR when the period changes", () => {
    // 9 AM -> PM must become 21, not "9 with a PM label". Otherwise the field and the value
    // disagree, which is the bug that books a 9pm flight for 9am.
    const nineAM = editor({ hour: 9, dayPeriod: 0 });
    expect(withDayPeriod(nineAM.values, 1, "h12").hour).toBe(21);
    const ninePM = editor({ hour: 21, dayPeriod: 1 });
    expect(withDayPeriod(ninePM.values, 0, "h12").hour).toBe(9);
  });

  it("moves 12 AM <-> 12 PM between hours 0 and 12", () => {
    expect(withDayPeriod(editor({ hour: 0, dayPeriod: 0 }).values, 1, "h12").hour).toBe(12);
    expect(withDayPeriod(editor({ hour: 12, dayPeriod: 1 }).values, 0, "h12").hour).toBe(0);
  });

  it("records the period with no hour yet, so a later hour lands in the right half", () => {
    const result = withDayPeriod(EMPTY_VALUES, 1, "h12");
    expect(result.dayPeriod).toBe(1);
    expect(result.hour).toBeNull();
  });
});

describe("stepTimeSegment — arrows", () => {
  it("wraps the minute WITHOUT carrying into the hour (the default)", () => {
    // The decision: a segmented field is a row of spinbuttons, and a spinbutton's arrows change
    // that spinbutton. Native <input type="time"> behaves the same way.
    const state = editor({ hour: 9, minute: 59 });
    const stepped = stepTimeSegment(state, "minute", 1, { hourCycle: "h23" });
    expect(stepped.values.minute).toBe(0);
    expect(stepped.values.hour).toBe(9); // unchanged
  });

  it("wraps downward without carrying either", () => {
    const state = editor({ hour: 9, minute: 0 });
    const stepped = stepTimeSegment(state, "minute", -1, { hourCycle: "h23" });
    expect(stepped.values.minute).toBe(59);
    expect(stepped.values.hour).toBe(9);
  });

  it("carries when the opt-in carry flag is set", () => {
    const up = stepTimeSegment(editor({ hour: 9, minute: 59 }), "minute", 1, {
      hourCycle: "h23",
      carry: true,
    });
    expect(up.values.minute).toBe(0);
    expect(up.values.hour).toBe(10);

    const down = stepTimeSegment(editor({ hour: 9, minute: 0 }), "minute", -1, {
      hourCycle: "h23",
      carry: true,
    });
    expect(down.values.minute).toBe(59);
    expect(down.values.hour).toBe(8);
  });

  it("does not carry when the step stays inside the hour", () => {
    const stepped = stepTimeSegment(editor({ hour: 9, minute: 30 }), "minute", 1, {
      hourCycle: "h23",
      carry: true,
    });
    expect(stepped.values.hour).toBe(9);
  });

  it("respects a minute step and snaps an off-grid value onto it", () => {
    const stepped = stepTimeSegment(editor({ hour: 9, minute: 0 }), "minute", 1, {
      hourCycle: "h23",
      step: 15,
    });
    expect(stepped.values.minute).toBe(15);
    // 09:07 with a 15-minute step steps to 09:15, not 09:22.
    const offGrid = stepTimeSegment(editor({ hour: 9, minute: 7 }), "minute", 1, {
      hourCycle: "h23",
      step: 15,
    });
    expect(offGrid.values.minute).toBe(15);
  });

  it("the HOUR wraps over the full day, so the period follows it", () => {
    // The period is a view of the hour, not an independent segment: stepping 11 AM up must
    // reach 12 PM rather than leaving a contradictory 12 AM.
    const elevenAM = editor({ hour: 11, dayPeriod: 0 });
    const stepped = stepTimeSegment(elevenAM, "hour", 1, { hourCycle: "h12" });
    expect(stepped.values.hour).toBe(12);
    expect(stepped.values.dayPeriod).toBe(1);

    const midnight = stepTimeSegment(editor({ hour: 0, dayPeriod: 0 }), "hour", -1, {
      hourCycle: "h12",
    });
    expect(midnight.values.hour).toBe(23);
    expect(midnight.values.dayPeriod).toBe(1);
  });

  it("toggles the day period on either arrow", () => {
    const up = stepTimeSegment(editor({ hour: 9, dayPeriod: 0 }), "dayPeriod", 1, {
      hourCycle: "h12",
    });
    expect(up.values.dayPeriod).toBe(1);
    expect(up.values.hour).toBe(21);
    const down = stepTimeSegment(up, "dayPeriod", -1, { hourCycle: "h12" });
    expect(down.values.dayPeriod).toBe(0);
    expect(down.values.hour).toBe(9);
  });

  it("starts an empty segment at the edge in the direction pressed", () => {
    expect(stepTimeSegment(EMPTY_EDITOR, "minute", 1, { hourCycle: "h23" }).values.minute).toBe(0);
    expect(stepTimeSegment(EMPTY_EDITOR, "minute", -1, { hourCycle: "h23" }).values.minute).toBe(59);
    expect(stepTimeSegment(EMPTY_EDITOR, "hour", 1, { hourCycle: "h23" }).values.hour).toBe(0);
    expect(stepTimeSegment(EMPTY_EDITOR, "hour", -1, { hourCycle: "h23" }).values.hour).toBe(23);
    // An h12 field starts at 1, not 0.
    expect(stepTimeSegment(EMPTY_EDITOR, "hour", 1, { hourCycle: "h12" }).values.hour).toBe(1);
  });

  it("clears the buffer, so the next digit starts a fresh value", () => {
    const typed = typeTimeDigit(EMPTY_EDITOR, "minute", "3", "h23").state;
    const stepped = stepTimeSegment(typed, "minute", 1, { hourCycle: "h23" });
    expect(stepped.buffer).toBe("");
    expect(stepped.bufferSegment).toBeNull();
  });

  it("ignores a zero delta and a non-time segment", () => {
    const state = editor({ hour: 9 });
    expect(stepTimeSegment(state, "minute", 0, { hourCycle: "h23" })).toBe(state);
    expect(stepTimeSegment(state, "year", 1, { hourCycle: "h23" })).toBe(state);
  });

  it("gives a larger PageUp / PageDown jump", () => {
    expect(timePageStep("hour")).toBe(6);
    expect(timePageStep("minute")).toBeGreaterThanOrEqual(15);
    expect(timePageStep("minute", 30)).toBe(60);
    expect(timePageStep("dayPeriod")).toBe(1);
  });
});

describe("jumpTimeSegment — Home / End", () => {
  it("jumps to the segment's bounds", () => {
    expect(jumpTimeSegment(editor({ minute: 30 }), "minute", "min", "h23").values.minute).toBe(0);
    expect(jumpTimeSegment(editor({ minute: 30 }), "minute", "max", "h23").values.minute).toBe(59);
    expect(jumpTimeSegment(editor({ hour: 9 }), "hour", "max", "h23").values.hour).toBe(23);
  });

  it("jumps within the 12-hour range, keeping the period", () => {
    const pm = editor({ hour: 15, dayPeriod: 1 });
    // End on an h12 hour is 12 — which with PM is hour 12 (noon).
    expect(jumpTimeSegment(pm, "hour", "max", "h12").values.hour).toBe(12);
    // Home is 1 — 1 PM is hour 13.
    expect(jumpTimeSegment(pm, "hour", "min", "h12").values.hour).toBe(13);
  });

  it("sets the period to AM on Home and PM on End", () => {
    expect(jumpTimeSegment(editor({ hour: 9 }), "dayPeriod", "min", "h12").values.dayPeriod).toBe(0);
    expect(jumpTimeSegment(editor({ hour: 9 }), "dayPeriod", "max", "h12").values.dayPeriod).toBe(1);
  });
});

describe("toPlainTime / fromPlainTime / isTimeComplete", () => {
  it("is incomplete until the granularity's segments are filled", () => {
    expect(isTimeComplete(EMPTY_VALUES, "minute")).toBe(false);
    expect(isTimeComplete({ ...EMPTY_VALUES, hour: 9 }, "minute")).toBe(false);
    expect(isTimeComplete({ ...EMPTY_VALUES, hour: 9, minute: 0 }, "minute")).toBe(true);
    // An hour-granularity field needs only the hour.
    expect(isTimeComplete({ ...EMPTY_VALUES, hour: 9 }, "hour")).toBe(true);
    // A second-granularity field needs the second too.
    expect(isTimeComplete({ ...EMPTY_VALUES, hour: 9, minute: 0 }, "second")).toBe(false);
    expect(isTimeComplete({ ...EMPTY_VALUES, hour: 9, minute: 0, second: 0 }, "second")).toBe(true);
  });

  it("does NOT require the day period, which the stored hour already encodes", () => {
    expect(isTimeComplete({ ...EMPTY_VALUES, hour: 9, minute: 0, dayPeriod: null }, "minute")).toBe(
      true,
    );
  });

  it("reads a partial value as null", () => {
    expect(toPlainTime(EMPTY_VALUES)).toBeNull();
    expect(toPlainTime({ ...EMPTY_VALUES, hour: 9 })).toBeNull();
  });

  it("defaults the finer parts to zero once the required ones are filled", () => {
    expect(toPlainTime({ ...EMPTY_VALUES, hour: 9 }, "hour")).toEqual(plainTime(9, 0, 0, 0));
    expect(toPlainTime({ ...EMPTY_VALUES, hour: 9, minute: 30 })).toEqual(plainTime(9, 30, 0, 0));
  });

  it("round-trips a time through the segments", () => {
    for (const time of [plainTime(0, 0), plainTime(9, 5), plainTime(23, 59, 59), plainTime(12, 0)]) {
      const values = fromPlainTime(time);
      expect(toPlainTime(values, "second")).toEqual(plainTime(time.hour, time.minute, time.second));
    }
  });

  it("sets the day period from the hour when loading a value", () => {
    expect(fromPlainTime(plainTime(9, 0)).dayPeriod).toBe(0);
    expect(fromPlainTime(plainTime(21, 0)).dayPeriod).toBe(1);
    expect(fromPlainTime(plainTime(0, 0)).dayPeriod).toBe(0);
    expect(fromPlainTime(plainTime(12, 0)).dayPeriod).toBe(1);
  });

  it("clears only the time segments, leaving a date untouched", () => {
    const withDate = { ...EMPTY_VALUES, year: 2026, month: 12, day: 10, hour: 9, minute: 30 };
    const cleared = fromPlainTime(null, withDate);
    expect(cleared.hour).toBeNull();
    expect(cleared.minute).toBeNull();
    expect(cleared.year).toBe(2026);
    expect(cleared.month).toBe(12);
    expect(cleared.day).toBe(10);
  });
});

describe("display", () => {
  const names = getDayPeriodNames("en-US");
  const options = {
    locale: "en-US",
    hourCycle: "h12" as HourCycle,
    placeholder: "--",
    dayPeriodNames: names,
    localizeDigits: false,
  };

  it("shows the placeholder while empty", () => {
    expect(formatTimeSegment(EMPTY_EDITOR, "hour", options)).toBe("--");
    expect(formatTimeSegment(EMPTY_EDITOR, "minute", options)).toBe("--");
    expect(formatTimeSegment(EMPTY_EDITOR, "dayPeriod", options)).toBe("--");
  });

  it("shows the DISPLAYED hour, not the stored one", () => {
    // A field showing "21" when the user picked 9 PM is unusable.
    expect(formatTimeSegment(editor({ hour: 21 }), "hour", options)).toBe("9");
    expect(formatTimeSegment(editor({ hour: 0 }), "hour", options)).toBe("12");
    expect(formatTimeSegment(editor({ hour: 12 }), "hour", options)).toBe("12");
  });

  it("pads the minute but not a 12-hour clock's hour", () => {
    expect(formatTimeSegment(editor({ minute: 5 }), "minute", options)).toBe("05");
    expect(formatTimeSegment(editor({ hour: 9 }), "hour", options)).toBe("9");
    // A 24-hour clock pads the hour.
    expect(
      formatTimeSegment(editor({ hour: 9 }), "hour", { ...options, hourCycle: "h23" }),
    ).toBe("09");
  });

  it("shows the localized day period", () => {
    expect(formatTimeSegment(editor({ dayPeriod: 0 }), "dayPeriod", options)).toBe(names.am);
    expect(formatTimeSegment(editor({ dayPeriod: 1 }), "dayPeriod", options)).toBe(names.pm);
  });

  it("shows exactly what was typed mid-entry", () => {
    const typed = typeTimeDigit(EMPTY_EDITOR, "minute", "3", "h23").state;
    expect(formatTimeSegment(typed, "minute", options)).toBe("3");
  });

  it("speaks the displayed hour, matching the screen", () => {
    expect(timeSegmentValueText(editor({ hour: 21 }), "hour", "h12", names)).toBe("9");
    expect(timeSegmentValueText(editor({ hour: 21 }), "hour", "h23", names)).toBe("21");
    expect(timeSegmentValueText(EMPTY_EDITOR, "hour", "h12", names, "Empty")).toBe("Empty");
    expect(timeSegmentValueText(editor({ dayPeriod: 1 }), "dayPeriod", "h12", names)).toBe(names.pm);
  });

  it("reports an aria-valuenow inside the aria bounds, which axe requires", () => {
    for (let hour = 0; hour < 24; hour++) {
      for (const cycle of ["h11", "h12", "h23", "h24"] as const) {
        const value = timeSegmentAriaValue(editor({ hour }).values, "hour", cycle);
        const range = timeSegmentRange("hour", cycle);
        expect(value).toBeGreaterThanOrEqual(range.min);
        expect(value).toBeLessThanOrEqual(range.max);
      }
    }
  });

  it("reports no aria value for an empty segment", () => {
    expect(timeSegmentAriaValue(EMPTY_VALUES, "hour", "h12")).toBeUndefined();
    expect(timeSegmentAriaValue(EMPTY_VALUES, "minute", "h12")).toBeUndefined();
  });
});

describe("steps", () => {
  it("converts a minute step to milliseconds with a sane default per granularity", () => {
    expect(stepToMs(15, "minute")).toBe(15 * MS_PER_MINUTE);
    expect(stepToMs(undefined, "minute")).toBe(MS_PER_MINUTE);
    expect(stepToMs(undefined, "hour")).toBe(60 * MS_PER_MINUTE);
    expect(stepToMs(undefined, "second")).toBe(1000);
    // Nonsense input falls back rather than producing a zero or negative step.
    expect(stepToMs(0, "minute")).toBe(MS_PER_MINUTE);
    expect(stepToMs(-5, "minute")).toBe(MS_PER_MINUTE);
    expect(stepToMs(Number.NaN, "minute")).toBe(MS_PER_MINUTE);
  });

  it("checks a time against the step grid, measured from midnight", () => {
    const step = 15 * MS_PER_MINUTE;
    expect(timeMatchesStep(plainTime(9, 0), step)).toBe(true);
    expect(timeMatchesStep(plainTime(9, 15), step)).toBe(true);
    expect(timeMatchesStep(plainTime(9, 7), step)).toBe(false);
    expect(timeMatchesStep(plainTime(9, 7), 0)).toBe(true); // no grid
  });
});

describe("parsePastedTime", () => {
  const options = { locale: "en-US", hourCycle: "h12" as HourCycle };

  it("parses an ISO time", () => {
    expect(parsePastedTime("14:30", options)).toEqual(plainTime(14, 30));
    expect(parsePastedTime("09:05:30", options)).toEqual(plainTime(9, 5, 30));
  });

  it("parses a 12-hour time with a day period", () => {
    expect(parsePastedTime("2:30 pm", options)).toEqual(plainTime(14, 30));
    expect(parsePastedTime("2:30PM", options)).toEqual(plainTime(14, 30));
    expect(parsePastedTime("2.30 p.m.", options)).toEqual(plainTime(14, 30));
    expect(parsePastedTime("9 am", options)).toEqual(plainTime(9, 0));
  });

  it("handles 12 AM and 12 PM", () => {
    expect(parsePastedTime("12:00 am", options)).toEqual(plainTime(0, 0));
    expect(parsePastedTime("12:00 pm", options)).toEqual(plainTime(12, 0));
  });

  it("accepts 24:00 as midnight rather than rejecting it", () => {
    expect(parsePastedTime("24:00", options)).toEqual(plainTime(0, 0));
  });

  it("rejects an out-of-range hour with a period, and unparseable text", () => {
    expect(parsePastedTime("14:30 pm", options)).toBeNull(); // 14 PM is nonsense
    expect(parsePastedTime("25:00", options)).toBeNull();
    expect(parsePastedTime("12:60", options)).toBeNull();
    expect(parsePastedTime("", options)).toBeNull();
    expect(parsePastedTime("lunchtime", options)).toBeNull();
  });

  it("round-trips what a field would emit", () => {
    for (const time of [plainTime(0, 0), plainTime(9, 5), plainTime(23, 59), plainTime(12, 0)]) {
      const text = `${String(time.hour).padStart(2, "0")}:${String(time.minute).padStart(2, "0")}`;
      expect(parsePastedTime(text, options)).toEqual(time);
    }
  });
});

describe("purity", () => {
  it("never constructs a Date", () => {
    const original = globalThis.Date;
    let constructed = 0;
    globalThis.Date = new Proxy(original, {
      construct(target, args: unknown[]) {
        constructed++;
        return Reflect.construct(target, args) as object;
      },
    });
    try {
      typeTimeDigit(EMPTY_EDITOR, "hour", "9", "h12");
      stepTimeSegment(editor({ hour: 9, minute: 59 }), "minute", 1, { hourCycle: "h23" });
      withDayPeriod(editor({ hour: 9 }).values, 1, "h12");
      toPlainTime({ ...EMPTY_VALUES, hour: 9, minute: 30 });
      fromPlainTime(plainTime(9, 30));
      jumpTimeSegment(editor({ minute: 30 }), "minute", "max", "h23");
      parsePastedTime("2:30 pm", { locale: "en-US", hourCycle: "h12" });
    } finally {
      globalThis.Date = original;
    }
    expect(constructed).toBe(0);
  });

  it("leaves the input state untouched (every transition returns a new object)", () => {
    const start = editor({ hour: 9, minute: 30 });
    const snapshot: PlainTime = plainTime(9, 30);
    stepTimeSegment(start, "minute", 1, { hourCycle: "h23" });
    typeTimeDigit(start, "hour", "5", "h12");
    withDayPeriod(start.values, 1, "h12");
    expect(toPlainTime(start.values)).toEqual(snapshot);
  });
});
