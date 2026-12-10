import { describe, expect, it } from "vitest";
import {
  EMPTY_EDITOR,
  EMPTY_VALUES,
  backspaceSegment,
  buildSegments,
  clearSegment,
  editableSegments,
  expandTwoDigitYear,
  formatSegment,
  getSegmentRange,
  isDateComplete,
  jumpSegment,
  pageStep,
  parsePastedDate,
  segmentValueText,
  stepSegment,
  toPlainDate,
  typeDigit,
  typeMonthName,
  type EditorState,
  type SegmentValues,
} from "./date-segments";

/** Type a whole string into one segment, returning the final state and whether it advanced. */
function typeAll(type: Parameters<typeof typeDigit>[1], digits: string, from = EMPTY_EDITOR) {
  let state = from;
  let advance = false;
  for (const digit of digits) {
    const result = typeDigit(state, type, digit);
    state = result.state;
    advance = result.advance;
  }
  return { state, advance };
}

function values(partial: Partial<SegmentValues>): SegmentValues {
  return { ...EMPTY_VALUES, ...partial };
}

function editor(partial: Partial<SegmentValues>): EditorState {
  return { values: values(partial), buffer: "", bufferSegment: null };
}

describe("buildSegments", () => {
  it("derives the order and separators from the locale", () => {
    expect(editableSegments(buildSegments({ locale: "en-US" }))).toEqual(["month", "day", "year"]);
    expect(editableSegments(buildSegments({ locale: "en-GB" }))).toEqual(["day", "month", "year"]);
    expect(editableSegments(buildSegments({ locale: "de-DE" }))).toEqual(["day", "month", "year"]);
    expect(editableSegments(buildSegments({ locale: "ja-JP" }))).toEqual(["year", "month", "day"]);
    expect(editableSegments(buildSegments({ locale: "hu-HU" }))).toEqual(["year", "month", "day"]);
  });

  it("uses each locale's own separator characters", () => {
    const literal = (locale: string) =>
      buildSegments({ locale })
        .filter((segment) => segment.type === "literal")
        .map((segment) => segment.text);

    expect(literal("en-US")).toContain("/");
    expect(literal("de-DE")).toContain(".");
    // hu-HU writes "2026. 12. 08." — including a trailing literal after the last segment.
    const hungarian = buildSegments({ locale: "hu-HU" });
    expect(hungarian.at(-1)?.type).toBe("literal");
  });

  it("marks the month textual only when it renders as a name", () => {
    const digits = buildSegments({ locale: "en-US", monthStyle: "digits" });
    const long = buildSegments({ locale: "en-US", monthStyle: "long" });
    expect(digits.find((s) => s.type === "month")?.textual).toBe(false);
    expect(long.find((s) => s.type === "month")?.textual).toBe(true);
  });

  it("falls back to ISO order for an unusable locale", () => {
    // An invalid tag makes Intl throw; the engine must still produce a usable field.
    expect(editableSegments(buildSegments({ locale: "not a locale!!" }))).toEqual([
      "year",
      "month",
      "day",
    ]);
  });
});

describe("typeDigit auto-advance", () => {
  it("advances a month as soon as no further digit could be valid", () => {
    // 3 can only be March.
    const march = typeDigit(EMPTY_EDITOR, "month", "3");
    expect(march.state.values.month).toBe(3);
    expect(march.advance).toBe(true);

    // 1 might become 10, 11 or 12.
    const one = typeDigit(EMPTY_EDITOR, "month", "1");
    expect(one.state.values.month).toBe(1);
    expect(one.advance).toBe(false);
  });

  it("completes a two-digit month on the second digit", () => {
    const { state, advance } = typeAll("month", "12");
    expect(state.values.month).toBe(12);
    expect(advance).toBe(true);
  });

  it("advances day 4 but waits on day 2", () => {
    expect(typeDigit(EMPTY_EDITOR, "day", "4").advance).toBe(true);
    expect(typeDigit(EMPTY_EDITOR, "day", "2").advance).toBe(false);
    expect(typeAll("day", "28").state.values.day).toBe(28);
  });

  it("restarts the buffer when appending would overflow", () => {
    // Day 3 then 9 would be 39: the 9 starts a new day instead.
    const { state } = typeAll("day", "39");
    expect(state.values.day).toBe(9);
  });

  it("treats a lone zero as a prefix, not a value", () => {
    const zero = typeDigit(EMPTY_EDITOR, "month", "0");
    expect(zero.state.values.month).toBeNull();
    expect(zero.advance).toBe(false);
    // 0 then 9 is September.
    const { state, advance } = typeAll("month", "09");
    expect(state.values.month).toBe(9);
    expect(advance).toBe(true);
  });

  it("only advances the year after four digits", () => {
    expect(typeAll("year", "2").advance).toBe(false);
    expect(typeAll("year", "20").advance).toBe(false);
    expect(typeAll("year", "202").advance).toBe(false);
    const full = typeAll("year", "2026");
    expect(full.state.values.year).toBe(2026);
    expect(full.advance).toBe(true);
  });

  it("starts a new year after the fourth digit", () => {
    const { state } = typeAll("year", "20261");
    expect(state.values.year).toBe(1);
  });

  it("rejects a non-digit", () => {
    expect(typeDigit(EMPTY_EDITOR, "month", "x").accepted).toBe(false);
  });
});

describe("day range awareness", () => {
  it("limits the day to the month's length once the month is known", () => {
    expect(getSegmentRange("day", values({ month: 2, year: 2026 }))).toEqual({ min: 1, max: 28 });
    expect(getSegmentRange("day", values({ month: 2, year: 2024 }))).toEqual({ min: 1, max: 29 });
    expect(getSegmentRange("day", values({ month: 4, year: 2026 }))).toEqual({ min: 1, max: 30 });
  });

  it("allows 29 February while the year is unknown", () => {
    // The key rule: a day typed before the year must not be clamped prematurely.
    expect(getSegmentRange("day", values({ month: 2 }))).toEqual({ min: 1, max: 29 });
    const { state } = typeAll("day", "29", editor({ month: 2 }));
    expect(state.values.day).toBe(29);
  });

  it("allows any day before the month is known", () => {
    expect(getSegmentRange("day", EMPTY_VALUES)).toEqual({ min: 1, max: 31 });
  });
});

describe("arrows, page and jumps", () => {
  it("wraps within the segment's range", () => {
    expect(stepSegment(editor({ month: 12 }), "month", 1).values.month).toBe(1);
    expect(stepSegment(editor({ month: 1 }), "month", -1).values.month).toBe(12);
  });

  it("wraps the day using the current month's length", () => {
    expect(stepSegment(editor({ month: 2, year: 2026, day: 28 }), "day", 1).values.day).toBe(1);
    expect(stepSegment(editor({ month: 2, year: 2024, day: 29 }), "day", 1).values.day).toBe(1);
  });

  it("starts an empty segment somewhere sensible", () => {
    expect(stepSegment(EMPTY_EDITOR, "day", 1).values.day).toBe(1);
    expect(stepSegment(EMPTY_EDITOR, "day", -1).values.day).toBe(31);
    expect(stepSegment(EMPTY_EDITOR, "year", 1, { currentYear: 2026 }).values.year).toBe(2026);
  });

  it("re-clamps the day when the month shrinks", () => {
    // 31 January, step the month to February.
    const next = stepSegment(editor({ year: 2026, month: 1, day: 31 }), "month", 1);
    expect(next.values).toMatchObject({ month: 2, day: 28 });
  });

  it("uses larger page steps", () => {
    expect(pageStep("year")).toBe(10);
    expect(pageStep("month")).toBe(3);
    expect(pageStep("day")).toBe(7);
  });

  it("jumps to the segment's min and max", () => {
    expect(jumpSegment(editor({ month: 6 }), "month", "min").values.month).toBe(1);
    expect(jumpSegment(editor({ month: 6 }), "month", "max").values.month).toBe(12);
    expect(jumpSegment(editor({ month: 2, year: 2026 }), "day", "max").values.day).toBe(28);
  });

  it("drops the typing buffer so a later digit starts fresh", () => {
    const typed = typeAll("month", "1").state;
    const stepped = stepSegment(typed, "month", 1);
    expect(stepped.buffer).toBe("");
    expect(stepped.bufferSegment).toBeNull();
  });
});

describe("Backspace and Delete", () => {
  it("drops the last digit, then clears, then moves back", () => {
    const typed = typeAll("year", "2026").state;
    const first = backspaceSegment(typed, "year");
    expect(first.state.values.year).toBe(202);
    expect(first.moveBack).toBe(false);

    const empty = backspaceSegment(editor({ month: 5 }), "month");
    expect(empty.state.values.month).toBeNull();
    expect(empty.moveBack).toBe(false);

    const alreadyEmpty = backspaceSegment(EMPTY_EDITOR, "month");
    expect(alreadyEmpty.moveBack).toBe(true);
  });

  it("Delete clears the whole segment at once", () => {
    const typed = typeAll("year", "2026").state;
    expect(clearSegment(typed, "year").values.year).toBeNull();
  });
});

describe("two-digit year expansion", () => {
  it("uses a sliding window around the reference year", () => {
    // In 2026 with 80 back / 20 forward: 1946-2046.
    expect(expandTwoDigitYear(95, 2026)).toBe(1995);
    expect(expandTwoDigitYear(30, 2026)).toBe(2030);
    expect(expandTwoDigitYear(26, 2026)).toBe(2026);
    expect(expandTwoDigitYear(46, 2026)).toBe(2046);
    expect(expandTwoDigitYear(47, 2026)).toBe(1947);
  });

  it("honours a custom window", () => {
    expect(expandTwoDigitYear(30, 2026, { back: 0, forward: 99 })).toBe(2030);
    // forward: 0 pushes anything after the reference year back a century. 2026 is the
    // boundary and stays; 2027 would be in the future, so "27" becomes 1927.
    expect(expandTwoDigitYear(26, 2026, { back: 100, forward: 0 })).toBe(2026);
    expect(expandTwoDigitYear(27, 2026, { back: 100, forward: 0 })).toBe(1927);
  });

  it("leaves a 4-digit year alone", () => {
    expect(expandTwoDigitYear(1995, 2026)).toBe(1995);
  });
});

describe("value semantics", () => {
  it("is null until every segment is filled", () => {
    expect(toPlainDate(values({ year: 2026, month: 12 }))).toBeNull();
    expect(isDateComplete(values({ year: 2026, month: 12 }))).toBe(false);
    expect(toPlainDate(values({ year: 2026, month: 12, day: 8 }))).toEqual({
      year: 2026,
      month: 12,
      day: 8,
    });
  });

  it("is null for a complete but impossible date, which stays distinguishable from empty", () => {
    const impossible = values({ year: 2026, month: 2, day: 29 });
    expect(toPlainDate(impossible)).toBeNull();
    // This is what lets a component flag "invalid" rather than treating it as empty.
    expect(isDateComplete(impossible)).toBe(true);
  });
});

describe("month-name typing", () => {
  it("matches a unique prefix and advances", () => {
    const result = typeMonthName(EMPTY_EDITOR, "d", "en-US");
    expect(result.state.values.month).toBe(12);
    expect(result.advance).toBe(true);
  });

  it("waits while a prefix is still ambiguous", () => {
    // "J" is January, June or July.
    const result = typeMonthName(EMPTY_EDITOR, "j", "en-US");
    expect(result.state.values.month).toBe(1);
    expect(result.advance).toBe(false);

    const second = typeMonthName(result.state, "u", "en-US");
    expect(second.state.values.month).toBe(6);
    expect(second.advance).toBe(false);

    const third = typeMonthName(second.state, "l", "en-US");
    expect(third.state.values.month).toBe(7);
    expect(third.advance).toBe(true);
  });

  it("ignores accents", () => {
    expect(typeMonthName(EMPTY_EDITOR, "d", "fr-FR").state.values.month).toBe(12);
  });

  it("rejects a letter that starts no month", () => {
    expect(typeMonthName(EMPTY_EDITOR, "x", "en-US").accepted).toBe(false);
  });
});

describe("paste", () => {
  it("accepts ISO regardless of locale", () => {
    expect(parsePastedDate("2026-12-08", { locale: "en-US" })).toEqual({
      year: 2026,
      month: 12,
      day: 8,
    });
  });

  it("reads numeric text in the locale's own order", () => {
    expect(parsePastedDate("08/12/2026", { locale: "en-GB" })).toEqual({
      year: 2026,
      month: 12,
      day: 8,
    });
    expect(parsePastedDate("08/12/2026", { locale: "en-US" })).toEqual({
      year: 2026,
      month: 8,
      day: 12,
    });
    expect(parsePastedDate("08.12.2026", { locale: "de-DE" })).toEqual({
      year: 2026,
      month: 12,
      day: 8,
    });
  });

  it("reads month names in either order", () => {
    expect(parsePastedDate("8 Dec 2026", { locale: "en-GB" })).toEqual({
      year: 2026,
      month: 12,
      day: 8,
    });
    expect(parsePastedDate("Dec 8, 2026", { locale: "en-US" })).toEqual({
      year: 2026,
      month: 12,
      day: 8,
    });
    expect(parsePastedDate("8. Dezember 2026", { locale: "de-DE" })).toEqual({
      year: 2026,
      month: 12,
      day: 8,
    });
  });

  it("returns null for text it cannot parse, and for impossible dates", () => {
    expect(parsePastedDate("hello", { locale: "en-US" })).toBeNull();
    expect(parsePastedDate("", { locale: "en-US" })).toBeNull();
    expect(parsePastedDate("2026-02-30", { locale: "en-US" })).toBeNull();
    expect(parsePastedDate("31/02/2026", { locale: "en-GB" })).toBeNull();
  });
});

describe("display and announcement", () => {
  it("shows the placeholder while empty and the padded value once set", () => {
    expect(formatSegment(EMPTY_EDITOR, "month", { placeholder: "mm", locale: "en-US" })).toBe("mm");
    expect(formatSegment(editor({ month: 3 }), "month", { placeholder: "mm", locale: "en-US" })).toBe(
      "03",
    );
    expect(formatSegment(editor({ year: 2026 }), "year", { placeholder: "yyyy", locale: "en-US" })).toBe(
      "2026",
    );
  });

  it("shows partial input unpadded while typing", () => {
    const typed = typeAll("month", "1").state;
    expect(formatSegment(typed, "month", { placeholder: "mm", locale: "en-US" })).toBe("1");
  });

  it("uses the locale's digits", () => {
    expect(formatSegment(editor({ day: 8 }), "day", { placeholder: "dd", locale: "ar-EG" })).toBe(
      "٠٨",
    );
  });

  it("speaks the month as a name and an empty segment as Empty", () => {
    expect(segmentValueText(editor({ month: 12 }), "month", "en-US")).toBe("December");
    expect(segmentValueText(EMPTY_EDITOR, "month", "en-US")).toBe("Empty");
    expect(segmentValueText(editor({ day: 8 }), "day", "en-US")).toBe("8");
  });
});
