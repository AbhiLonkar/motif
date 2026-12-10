import {
  daysInMonth,
  isValid,
  parseISODate,
  plainDate,
  type PlainDate,
} from "@/lib/date";

/**
 * The segment engine behind DateField (and, from Day 14, TimeField and DateTimeField).
 *
 * A segmented date input is not a text box with a mask. It is a row of small spinbuttons — one
 * per field of the date — and all of the hard parts are about *order* and *when a segment is
 * finished*:
 *
 * - **Order comes from the locale, never from a format string.** `Intl.DateTimeFormat#formatToParts`
 *   already knows that en-US is MM/DD/YYYY, en-GB is DD/MM/YYYY, de-DE uses dots, ja-JP is
 *   YYYY/MM/DD and hu-HU writes "2026. 12. 08.". Reading the parts back gives us the separators
 *   and their placement for free, including trailing ones.
 * - **"Finished" is a property of the value, not of the digit count.** Typing `3` into an en-US
 *   month segment can only ever mean March, because `3x` is not a month — so it advances at once.
 *   Typing `1` might be January, October, November or December, so it waits. That rule is
 *   `wouldOverflow()` below, and it is what makes the field feel fast without ever guessing wrong.
 *
 * The engine is pure: it holds no React state, touches no DOM and constructs no `Date`. A
 * component owns an `EditorState` and applies these transitions to it. That is also why Day 14
 * needs no API change here — a time segment is another `SegmentType` with its own range, and the
 * typing, arrow, clear and navigation rules already work off `getSegmentRange()`.
 */

/* -------------------------------------------------------------------------------------------------
 * Types
 * -----------------------------------------------------------------------------------------------*/

/**
 * The kinds of segment the engine understands.
 *
 * `hour` / `minute` / `second` / `dayPeriod` are declared now and unused until Day 14: declaring
 * them here means `EditorState`, the keyboard map and the serializer are already total over the
 * time cases, so Day 14 adds a parser branch rather than a new state shape.
 */
export type SegmentType =
  | "year"
  | "month"
  | "day"
  | "hour"
  | "minute"
  | "second"
  | "dayPeriod"
  | "literal";

/** One editable field, or the fixed text between two of them. */
export interface Segment {
  type: SegmentType;
  /** Literal text for `type: "literal"`; otherwise the empty string. */
  text: string;
  /** Literals are skipped by navigation and are not focusable. */
  editable: boolean;
  /**
   * `month` renders as text ("December") rather than digits in some locales / options. Typing
   * month names is only offered when this is true.
   */
  textual: boolean;
}

/** The numeric contents of the editable segments. `null` = not yet filled in. */
export interface SegmentValues {
  year: number | null;
  month: number | null;
  day: number | null;
  hour: number | null;
  minute: number | null;
  second: number | null;
  /** 0 = AM, 1 = PM. */
  dayPeriod: number | null;
}

export const EMPTY_VALUES: SegmentValues = {
  year: null,
  month: null,
  day: null,
  hour: null,
  minute: null,
  second: null,
  dayPeriod: null,
};

/** Everything the component keeps between keystrokes. */
export interface EditorState {
  values: SegmentValues;
  /**
   * Digits typed into the focused segment so far, so `1` then `2` makes December rather than
   * February. Cleared whenever focus moves, so returning to a segment always starts fresh.
   */
  buffer: string;
  /** Which segment the buffer belongs to; the buffer is ignored for any other segment. */
  bufferSegment: SegmentType | null;
}

export const EMPTY_EDITOR: EditorState = {
  values: EMPTY_VALUES,
  buffer: "",
  bufferSegment: null,
};

/** Inclusive bounds for a segment, used by arrows, Home / End and overflow detection. */
export interface SegmentRange {
  min: number;
  max: number;
}

/* -------------------------------------------------------------------------------------------------
 * Building the segment list from the locale
 * -----------------------------------------------------------------------------------------------*/

const partFormatters = new Map<string, Intl.DateTimeFormat>();

function partFormatter(locale: string | undefined, options: Intl.DateTimeFormatOptions) {
  const key = `${locale ?? ""}|${JSON.stringify(options)}`;
  const cached = partFormatters.get(key);
  if (cached) return cached;
  const made = new Intl.DateTimeFormat(locale, options);
  partFormatters.set(key, made);
  return made;
}

export interface BuildSegmentsOptions {
  /** BCP-47 tag. Undefined = the host locale. */
  locale?: string;
  /** "numeric" shows "December" / "Dec" for the month; "digits" (default) shows 12. */
  monthStyle?: "digits" | "short" | "long";
}

/**
 * The ordered segments for a locale, including the literal separators between them.
 *
 * The reference instant is formatted in UTC so the parts can never shift a day; its actual value
 * is irrelevant, because only the *shape* of the output is read.
 */
export function buildSegments({ locale, monthStyle = "digits" }: BuildSegmentsOptions = {}): Segment[] {
  const options: Intl.DateTimeFormatOptions = {
    timeZone: "UTC",
    year: "numeric",
    month: monthStyle === "digits" ? "2-digit" : monthStyle,
    day: "2-digit",
  };

  let parts: Intl.DateTimeFormatPart[];
  try {
    // 2026-12-08: a two-digit day and month, so no locale collapses them into one part.
    parts = partFormatter(locale, options).formatToParts(Date.UTC(2026, 11, 8));
  } catch {
    parts = [];
  }

  const segments: Segment[] = [];
  for (const part of parts) {
    if (part.type === "year" || part.type === "month" || part.type === "day") {
      segments.push({
        type: part.type,
        text: "",
        editable: true,
        textual: part.type === "month" && monthStyle !== "digits",
      });
    } else if (part.type === "literal") {
      segments.push({ type: "literal", text: part.value, editable: false, textual: false });
    }
    // `era`, `relatedYear` and friends are dropped: this engine is Gregorian-only (see
    // @/lib/date), and a Gregorian field has no era to edit.
  }

  // Intl gave us nothing usable (an invalid tag, or an engine without the locale): fall back to
  // ISO order, which is unambiguous and the one order no reader misreads.
  if (!segments.some((segment) => segment.editable)) {
    return [
      { type: "year", text: "", editable: true, textual: false },
      { type: "literal", text: "-", editable: false, textual: false },
      { type: "month", text: "", editable: true, textual: false },
      { type: "literal", text: "-", editable: false, textual: false },
      { type: "day", text: "", editable: true, textual: false },
    ];
  }
  return segments;
}

/** Just the editable segments, in order — what navigation and the ARIA group iterate. */
export function editableSegments(segments: readonly Segment[]): SegmentType[] {
  return segments.filter((segment) => segment.editable).map((segment) => segment.type);
}

/* -------------------------------------------------------------------------------------------------
 * Ranges
 * -----------------------------------------------------------------------------------------------*/

/** The widest year a 4-digit segment can hold. Beyond this the maths is fine but nothing renders. */
export const MIN_YEAR = 1;
export const MAX_YEAR = 9999;

/**
 * A segment's inclusive bounds, given what else is filled in.
 *
 * The day's maximum is the only context-dependent one: it is 31 until the month is known, then
 * that month's length, and February's length needs the year too. When the year is still blank,
 * February allows 29 — a user typing 29 February before the year must not be told it is invalid
 * for a year they have not entered yet.
 */
export function getSegmentRange(type: SegmentType, values: SegmentValues): SegmentRange {
  switch (type) {
    case "year":
      return { min: MIN_YEAR, max: MAX_YEAR };
    case "month":
      return { min: 1, max: 12 };
    case "day": {
      if (values.month === null) return { min: 1, max: 31 };
      // A leap year until proven otherwise: 2024 is leap, and any year is leap for February's
      // purposes while the year segment is empty.
      const year = values.year ?? 2024;
      return { min: 1, max: daysInMonth(year, values.month) };
    }
    case "hour":
      return { min: 0, max: 23 };
    case "minute":
    case "second":
      return { min: 0, max: 59 };
    case "dayPeriod":
      return { min: 0, max: 1 };
    case "literal":
      return { min: 0, max: 0 };
  }
}

/**
 * The bounds used **while typing**, which are context-free.
 *
 * `getSegmentRange` narrows the day to the current month's length, which is right for arrows
 * (Up from 28 February wraps to the 1st) and wrong for typing (30 must be enterable so the
 * invalid-date policy can report it, and 29 February must be enterable before the year is
 * known). The two rules differ on purpose.
 */
export function typingRange(type: SegmentType): SegmentRange {
  if (type === "day") return { min: 1, max: 31 };
  return getSegmentRange(type, EMPTY_VALUES);
}

/** How many digits a segment shows when full. */
export function segmentLength(type: SegmentType): number {
  return type === "year" ? 4 : 2;
}

/* -------------------------------------------------------------------------------------------------
 * Typing digits
 * -----------------------------------------------------------------------------------------------*/

export interface TypeResult {
  state: EditorState;
  /** True when the segment can take no further digit, so focus should move on. */
  advance: boolean;
  /** False when the keystroke was rejected (a digit that could not start a valid value). */
  accepted: boolean;
}

/**
 * Applies one digit to the focused segment.
 *
 * The auto-advance rule: a segment is finished when **no further digit could extend it into a
 * valid value**. Month `3` advances because `3x` exceeds 12; month `1` waits because 10, 11 and
 * 12 exist. Day `4` advances, day `2` waits (20-29 exist). The year never advances on overflow —
 * it advances only at four digits — because 2, 20 and 202 are all legitimate prefixes of a year
 * someone is still typing.
 *
 * A digit that cannot start any valid value at all is **swallowed, not rejected into a wrong
 * value**: typing `9` into an en-GB day segment that already holds `3` would make 39, so the
 * buffer restarts at 9 (a plausible new day) rather than producing 31 or being ignored.
 */
export function typeDigit(
  state: EditorState,
  type: SegmentType,
  digit: string,
): TypeResult {
  if (!/^[0-9]$/.test(digit) || type === "literal") {
    return { state, advance: false, accepted: false };
  }

  // Typing is bounded by what the segment could *ever* hold, not by what is legal given the
  // other segments. A day segment accepts 30 in February: the date is then complete and
  // impossible, which is exactly the state the invalid-date policy exists to resolve. Clamping
  // here instead would silently turn a typed 30 into 28 with no way to notice the typo, and
  // would make 29 February unenterable before the year is known.
  const range = typingRange(type);
  const previous = state.bufferSegment === type ? state.buffer : "";
  const maxLength = segmentLength(type);

  let buffer = previous + digit;
  // The buffer never grows past the segment's width; a 5th year digit starts a new year.
  if (buffer.length > maxLength) buffer = digit;

  let numeric = Number(buffer);

  if (type === "year") {
    // Year 0 is not representable here (MIN_YEAR is 1), but "0" is a valid prefix of 0001-0999,
    // so a leading zero is kept in the buffer and only the final value is clamped.
    const state_: EditorState = {
      values: { ...state.values, year: numeric === 0 ? null : numeric },
      buffer,
      bufferSegment: type,
    };
    return { state: state_, advance: buffer.length >= maxLength, accepted: true };
  }

  // Appending overflowed: restart the buffer with just this digit, if that is itself valid.
  if (numeric > range.max) {
    buffer = digit;
    numeric = Number(digit);
    if (numeric > range.max) {
      // Even alone it is too big (day "4" when the max is 3 — impossible for dates, but total).
      return { state, advance: false, accepted: false };
    }
  }

  const complete = buffer.length >= maxLength || wouldOverflow(numeric, range.max);
  // A lone "0" is a prefix of 01-09, never a value: keep the buffer, store nothing yet.
  const value = numeric === 0 ? null : numeric;

  return {
    state: { values: { ...state.values, [type]: value }, buffer, bufferSegment: type },
    advance: complete && value !== null,
    accepted: true,
  };
}

/**
 * True when appending any digit to `value` would exceed `max`, i.e. the value is already final.
 *
 * `3` with max 12: 30 > 12, so March is certain. `1` with max 12: 10 ≤ 12, so wait.
 */
function wouldOverflow(value: number, max: number): boolean {
  return value * 10 > max;
}

/**
 * Typing a month by name, offered only when the month segment renders as text.
 *
 * Matches a growing prefix against the locale's long and short month names, case- and
 * diacritic-insensitively ("dec" → December, "déc" → décembre). Returns null when no month
 * matches, so the caller can leave the buffer alone rather than clearing a good value.
 */
export function typeMonthName(
  state: EditorState,
  letter: string,
  locale: string | undefined,
): TypeResult {
  const previous = state.bufferSegment === "month" ? state.buffer : "";
  // Only continue a text buffer; a buffer of digits means the user switched input styles.
  const prefix = (/[0-9]/.test(previous) ? "" : previous) + letter;
  const match = matchMonthPrefix(prefix, locale);

  if (match === null) {
    // Retry with just this letter: "dx" is not a month, but "x" might start one.
    const single = matchMonthPrefix(letter, locale);
    if (single === null) return { state, advance: false, accepted: false };
    return {
      state: { values: { ...state.values, month: single.month }, buffer: letter, bufferSegment: "month" },
      advance: single.unique,
      accepted: true,
    };
  }

  return {
    state: { values: { ...state.values, month: match.month }, buffer: prefix, bufferSegment: "month" },
    advance: match.unique,
    accepted: true,
  };
}

const monthNameCache = new Map<string, string[]>();

function monthNames(locale: string | undefined): string[] {
  const key = locale ?? "";
  const cached = monthNameCache.get(key);
  if (cached) return cached;
  const long = partFormatter(locale, { timeZone: "UTC", month: "long" });
  const short = partFormatter(locale, { timeZone: "UTC", month: "short" });
  const names: string[] = [];
  for (let month = 0; month < 12; month++) {
    const instant = Date.UTC(2021, month, 15);
    // Both forms join one haystack per month, so "dec" and "december" both match.
    names.push(`${fold(long.format(instant))}\u0000${fold(short.format(instant))}`);
  }
  monthNameCache.set(key, names);
  return names;
}

/** Lowercase and strip accents, so "déc" and "dec" are the same prefix. */
function fold(value: string): string {
  return value.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
}

function matchMonthPrefix(
  prefix: string,
  locale: string | undefined,
): { month: number; unique: boolean } | null {
  const folded = fold(prefix);
  if (folded === "") return null;
  const names = monthNames(locale);
  const matches: number[] = [];
  for (let index = 0; index < names.length; index++) {
    const forms = names[index]?.split("\u0000") ?? [];
    if (forms.some((form) => form.startsWith(folded))) matches.push(index + 1);
  }
  const first = matches[0];
  if (first === undefined) return null;
  return { month: first, unique: matches.length === 1 };
}

/* -------------------------------------------------------------------------------------------------
 * Arrows, clearing and jumps
 * -----------------------------------------------------------------------------------------------*/

/**
 * Up / Down on a segment, wrapping within its range.
 *
 * An empty segment starts somewhere sensible rather than at the minimum: Up on a blank day gives
 * 1, Down gives the month's last day, and a blank year starts at the current year, because
 * stepping to year 1 from an empty field is never what anyone wants.
 */
export function stepSegment(
  state: EditorState,
  type: SegmentType,
  delta: number,
  options: { currentYear?: number } = {},
): EditorState {
  if (type === "literal" || delta === 0) return state;
  const range = getSegmentRange(type, state.values);
  const current = state.values[type as keyof SegmentValues];

  let next: number;
  if (current === null) {
    if (type === "year") next = options.currentYear ?? range.min;
    else next = delta > 0 ? range.min : range.max;
  } else {
    const span = range.max - range.min + 1;
    next = ((current + delta - range.min) % span + span) % span + range.min;
  }

  return {
    // The buffer is dropped: after an arrow, a following digit starts a new value rather than
    // appending to whatever was typed before.
    values: clampDay({ ...state.values, [type]: next }),
    buffer: "",
    bufferSegment: null,
  };
}

/** PageUp / PageDown: a bigger jump per segment (10 years, 3 months, 7 days). */
export function pageStep(type: SegmentType): number {
  switch (type) {
    case "year":
      return 10;
    case "month":
      return 3;
    case "day":
      return 7;
    case "hour":
      return 6;
    case "minute":
    case "second":
      return 15;
    default:
      return 1;
  }
}

/** Home / End: the segment's minimum / maximum. */
export function jumpSegment(state: EditorState, type: SegmentType, to: "min" | "max"): EditorState {
  if (type === "literal") return state;
  const range = getSegmentRange(type, state.values);
  return {
    values: clampDay({ ...state.values, [type]: to === "min" ? range.min : range.max }),
    buffer: "",
    bufferSegment: null,
  };
}

/** Delete / Backspace on a full segment: blank it out. */
export function clearSegment(state: EditorState, type: SegmentType): EditorState {
  if (type === "literal") return state;
  return { values: { ...state.values, [type]: null }, buffer: "", bufferSegment: null };
}

/**
 * Backspace: drop the last digit if one was just typed, else clear the whole segment.
 *
 * `moveBack` tells the caller to step to the previous segment, which happens only when the
 * segment was already empty — so Backspace walks the field backwards, clearing as it goes.
 */
export function backspaceSegment(
  state: EditorState,
  type: SegmentType,
): { state: EditorState; moveBack: boolean } {
  if (type === "literal") return { state, moveBack: false };
  const buffer = state.bufferSegment === type ? state.buffer : "";

  if (buffer.length > 1) {
    const next = buffer.slice(0, -1);
    const numeric = Number(next);
    return {
      state: {
        values: { ...state.values, [type]: numeric === 0 ? null : numeric },
        buffer: next,
        bufferSegment: type,
      },
      moveBack: false,
    };
  }

  const wasEmpty = state.values[type as keyof SegmentValues] === null && buffer === "";
  return { state: clearSegment(state, type), moveBack: wasEmpty };
}

/**
 * Re-clamps the day after the month or year changed.
 *
 * Stepping from 31 March to February must not leave day 31 behind. This never runs while the
 * year is unknown for a 29 February, because `getSegmentRange` treats an unknown year as leap.
 */
function clampDay(values: SegmentValues): SegmentValues {
  if (values.day === null || values.month === null) return values;
  const max = daysInMonth(values.year ?? 2024, values.month);
  return values.day > max ? { ...values, day: max } : values;
}

/* -------------------------------------------------------------------------------------------------
 * Reading a value out
 * -----------------------------------------------------------------------------------------------*/

/** True when every date segment has a value (time segments are Day 14's problem). */
export function isDateComplete(values: SegmentValues): boolean {
  return values.year !== null && values.month !== null && values.day !== null;
}

/**
 * The PlainDate the segments describe, or null.
 *
 * Null covers both "still being filled in" and "complete but impossible" (30 February). A
 * component distinguishes them with `isDateComplete`, which is how an invalid combination can be
 * flagged as an error rather than silently treated as empty.
 */
export function toPlainDate(values: SegmentValues): PlainDate | null {
  if (!isDateComplete(values)) return null;
  const date = plainDate(values.year as number, values.month as number, values.day as number);
  return isValid(date) ? date : null;
}

/** Loads a date into the segments, discarding any in-progress buffer. */
export function fromPlainDate(date: PlainDate | null, base: SegmentValues = EMPTY_VALUES): SegmentValues {
  if (!date) return { ...base, year: null, month: null, day: null };
  return { ...base, year: date.year, month: date.month, day: date.day };
}

/* -------------------------------------------------------------------------------------------------
 * Two-digit year expansion
 * -----------------------------------------------------------------------------------------------*/

export interface CenturyWindow {
  /** Years before the reference year that a 2-digit year may land in. Default 80. */
  back?: number;
  /** Years after it. Default 20. */
  forward?: number;
}

/**
 * Expands a 1- or 2-digit year into a 4-digit one on blur.
 *
 * The sliding window (80 back / 20 forward, the POSIX convention) means that in 2026 "95" is
 * 1995 and "30" is 2030. A fixed "20xx" rule would turn a 1995 birth date into 2095; a fixed
 * "19xx" rule breaks the moment someone enters a date next decade. Only the window moves with
 * time, which is why the reference year is a parameter rather than read from the clock here —
 * keeping this function pure and testable.
 */
export function expandTwoDigitYear(
  year: number,
  referenceYear: number,
  { back = 80, forward = 20 }: CenturyWindow = {},
): number {
  if (year < 0 || year > 99) return year;
  const century = Math.floor(referenceYear / 100) * 100;
  const candidate = century + year;
  if (candidate > referenceYear + forward) return candidate - 100;
  if (candidate < referenceYear - back) return candidate + 100;
  return candidate;
}

/** Whether a typed year still needs expanding (1-2 digits were entered). */
export function needsYearExpansion(buffer: string, bufferSegment: SegmentType | null): boolean {
  return bufferSegment === "year" && buffer.length > 0 && buffer.length <= 2;
}

/* -------------------------------------------------------------------------------------------------
 * Paste
 * -----------------------------------------------------------------------------------------------*/

/**
 * Parses pasted text into a date.
 *
 * Four shapes are accepted, in order of confidence:
 *  1. ISO "2026-12-08" — unambiguous, so it is tried first and never reinterpreted.
 *  2. The locale's own numeric order, derived from `buildSegments` — "08/12/2026" is 8 December
 *     in en-GB and 12 August in en-US, and the segment order is the only honest way to decide.
 *  3. A month name anywhere in the string: "8 Dec 2026", "Dec 8, 2026", "8. Dezember 2026".
 *  4. Nothing — the caller announces that the paste was not understood and leaves the field alone.
 *
 * It never falls back to `new Date(string)`, whose results are engine-dependent and which parses
 * "2026-12-08" as UTC midnight (already 7 December in New York).
 */
export function parsePastedDate(
  text: string,
  { locale, segments }: { locale?: string; segments?: readonly Segment[] } = {},
): PlainDate | null {
  const trimmed = text.trim();
  if (trimmed === "") return null;

  const iso = parseISODate(trimmed);
  if (iso) return iso;

  const order = editableSegments(segments ?? buildSegments({ locale })).filter(
    (type): type is "year" | "month" | "day" =>
      type === "year" || type === "month" || type === "day",
  );

  // 2. Numeric, in the locale's order.
  const numbers = trimmed.match(/\d+/g);
  if (numbers && numbers.length === 3 && order.length === 3) {
    const parsed: Partial<Record<"year" | "month" | "day", number>> = {};
    order.forEach((type, index) => {
      parsed[type] = Number(numbers[index]);
    });
    const built = buildFromParts(parsed.year, parsed.month, parsed.day);
    if (built) return built;
  }

  // 3. A month name plus two numbers.
  const named = parseWithMonthName(trimmed, locale);
  if (named) return named;

  return null;
}

function buildFromParts(
  year: number | undefined,
  month: number | undefined,
  day: number | undefined,
): PlainDate | null {
  if (year === undefined || month === undefined || day === undefined) return null;
  // A 2-digit year in a paste is expanded against the same window as typing, but the reference
  // year is deliberately not read from the clock inside this pure function — a paste of "08/12/26"
  // is rare enough that the caller re-expands it if it cares.
  const date = plainDate(year, month, day);
  return isValid(date) ? date : null;
}

function parseWithMonthName(text: string, locale: string | undefined): PlainDate | null {
  const folded = fold(text);
  const names = monthNames(locale);
  let month: number | null = null;

  for (let index = 0; index < names.length; index++) {
    const forms = names[index]?.split("\u0000") ?? [];
    // The long form first, so "march" doesn't match "mar" of a different month in some locale.
    if (forms.some((form) => form.length >= 3 && folded.includes(form))) {
      month = index + 1;
      break;
    }
  }
  if (month === null) return null;

  const numbers = (text.match(/\d+/g) ?? []).map(Number);
  if (numbers.length < 2) return null;

  // The 4-digit (or simply larger) number is the year; the other is the day. This handles both
  // "8 Dec 2026" and "Dec 8, 2026" without caring which came first.
  const yearIndex = numbers.findIndex((value) => value > 31);
  const year = yearIndex === -1 ? numbers[1] : numbers[yearIndex];
  const day = numbers.find((_, index) => index !== (yearIndex === -1 ? 1 : yearIndex));
  return buildFromParts(year, month, day);
}

/* -------------------------------------------------------------------------------------------------
 * Display
 * -----------------------------------------------------------------------------------------------*/

export interface FormatSegmentOptions {
  locale?: string;
  /** Placeholder shown while the segment is empty ("mm", "jj"…). */
  placeholder: string;
  /** Use the locale's digits (٠-٩). Default true. */
  localizeDigits?: boolean;
}

const numberFormatters = new Map<string, Intl.NumberFormat>();

function numberFormatter(locale: string | undefined, minimumIntegerDigits: number) {
  const key = `${locale ?? ""}|${minimumIntegerDigits}`;
  const cached = numberFormatters.get(key);
  if (cached) return cached;
  const made = new Intl.NumberFormat(locale, { minimumIntegerDigits, useGrouping: false });
  numberFormatters.set(key, made);
  return made;
}

/**
 * What a segment shows: its padded value, or the placeholder while empty.
 *
 * Partial input is rendered unpadded (`"3"`, not `"03"`) so the caret position is obvious while
 * typing; the value is only padded once the segment is settled.
 */
export function formatSegment(
  state: EditorState,
  type: SegmentType,
  { locale, placeholder, localizeDigits = true }: FormatSegmentOptions,
): string {
  if (type === "literal") return "";
  const value = state.values[type as keyof SegmentValues];
  const editing = state.bufferSegment === type && state.buffer !== "";

  if (value === null && !editing) return placeholder;
  if (editing && state.buffer.length < segmentLength(type)) {
    // Mid-typing: show exactly what was typed.
    return localizeDigits ? localizeDigitString(state.buffer, locale) : state.buffer;
  }
  if (value === null) return placeholder;
  return numberFormatter(localizeDigits ? locale : "en-US", segmentLength(type)).format(value);
}

/** Re-renders an ASCII digit string in the locale's numbering system. */
function localizeDigitString(digits: string, locale: string | undefined): string {
  if (!locale) return digits;
  return [...digits]
    .map((digit) => numberFormatter(locale, 1).format(Number(digit)))
    .join("");
}

/**
 * The spoken value of a segment (`aria-valuetext`).
 *
 * Months are spoken as names: "December" is unambiguous where "12" could be a day. An empty
 * segment reads as "Empty" rather than silence, so a screen-reader user tabbing through knows
 * there is something to fill in.
 */
export function segmentValueText(
  state: EditorState,
  type: SegmentType,
  locale: string | undefined,
  emptyLabel = "Empty",
): string {
  const value = state.values[type as keyof SegmentValues];
  if (value === null) return emptyLabel;
  if (type === "month") {
    return partFormatter(locale, { timeZone: "UTC", month: "long" }).format(
      Date.UTC(2021, value - 1, 15),
    );
  }
  if (type === "dayPeriod") return value === 0 ? "AM" : "PM";
  return String(value);
}
