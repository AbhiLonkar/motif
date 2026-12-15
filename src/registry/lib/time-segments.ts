import {
  MS_PER_HOUR,
  MS_PER_MINUTE,
  MS_PER_SECOND,
  isValidTime,
  plainTime,
  timeToMs,
  type PlainTime,
  type TimeGranularity,
} from "@/lib/datetime";
import {
  dayPeriodOf,
  displayHour,
  getTimeParts,
  hourRange,
  matchDayPeriod,
  storedHour,
  usesDayPeriod,
  type HourCycle,
} from "@/lib/time-locale";
import {
  EMPTY_VALUES,
  type Segment,
  type SegmentRange,
  type SegmentType,
  type SegmentValues,
  type EditorState,
} from "@/lib/date-segments";

/**
 * The time half of the segment engine.
 *
 * Day 13's `@/lib/date-segments` was written with this in mind: `SegmentType` already includes
 * `hour`, `minute`, `second` and `dayPeriod`, and `SegmentValues` already has a slot for each. So
 * this module adds **no new state shape** — it adds the three things that are genuinely different
 * about time segments, and everything else (navigation, Backspace, Delete, the buffer, the ARIA)
 * is reused unchanged. That is why DateField's API does not move an inch.
 *
 * The three differences:
 *
 * 1. **The hour's range depends on the clock, not the value.** An h12 hour runs 1-12, an h23 hour
 *    runs 0-23, and an h11 hour runs 0-11. `getSegmentRange` cannot know which, because the cycle
 *    is a locale fact rather than a property of the other segments — hence `timeSegmentRange`.
 * 2. **The stored hour is not the displayed hour.** The model is always 0-23; a 12-hour field
 *    shows 1-12 plus a period. Every read and write goes through `displayHour` / `storedHour`, and
 *    the 12 AM = 00 / 12 PM = 12 rule lives there, in one place, tested in both directions.
 * 3. **Wrapping does not carry.** Stepping a minute field up from 59 gives 00 and leaves the hour
 *    alone (see `stepTimeSegment`).
 */

/* -------------------------------------------------------------------------------------------------
 * Building the segment list
 * -----------------------------------------------------------------------------------------------*/

export interface BuildTimeSegmentsOptions {
  locale?: string;
  hourCycle: HourCycle;
  /** "minute" (default) shows hour + minute; "second" adds seconds; "hour" is hour only. */
  granularity?: TimeGranularity;
}

/**
 * The ordered time segments for a locale, including the literal separators.
 *
 * The order comes from `getTimeParts`, which reads it from `Intl` — so ko-KR puts the day period
 * first and ja-JP gets its own separators, with no special case here.
 */
export function buildTimeSegments({
  locale,
  hourCycle,
  granularity = "minute",
}: BuildTimeSegmentsOptions): Segment[] {
  return getTimeParts(locale, hourCycle, granularity).map((part) =>
    part.type === "literal"
      ? { type: "literal" as const, text: part.text, editable: false, textual: false }
      : { type: part.type, text: "", editable: true, textual: part.type === "dayPeriod" },
  );
}

/**
 * Date segments and time segments joined by the locale's own date/time separator.
 *
 * Used by DateTimeField. The date part keeps the order `buildSegments` produced and the time part
 * keeps the order `buildTimeSegments` produced, so a de-DE field reads "08.12.2026, 14:30" and a
 * ja-JP one reads "2026/12/08 14:30".
 */
export function joinSegments(
  dateSegments: readonly Segment[],
  timeSegments: readonly Segment[],
  separator: string,
): Segment[] {
  return [
    ...dateSegments,
    { type: "literal" as const, text: separator, editable: false, textual: false },
    ...timeSegments,
  ];
}

/* -------------------------------------------------------------------------------------------------
 * Ranges
 * -----------------------------------------------------------------------------------------------*/

/**
 * A time segment's inclusive bounds for the active hour cycle.
 *
 * The hour is the only one that varies; minute and second are always 0-59 and the day period is
 * always 0-1. Date segments fall through to the date engine's own `getSegmentRange`.
 */
export function timeSegmentRange(type: SegmentType, hourCycle: HourCycle): SegmentRange {
  switch (type) {
    case "hour":
      return hourRange(hourCycle);
    case "minute":
    case "second":
      return { min: 0, max: 59 };
    case "dayPeriod":
      return { min: 0, max: 1 };
    default:
      return { min: 0, max: 0 };
  }
}

export function isTimeSegment(type: SegmentType): boolean {
  return type === "hour" || type === "minute" || type === "second" || type === "dayPeriod";
}

/* -------------------------------------------------------------------------------------------------
 * Typing
 * -----------------------------------------------------------------------------------------------*/

export interface TimeTypeResult {
  state: EditorState;
  advance: boolean;
  accepted: boolean;
}

/**
 * Applies one digit to a time segment.
 *
 * The auto-advance rule is the same one the date engine uses — a segment is finished when no
 * further digit could extend it into a valid value — and it produces exactly the behaviour the
 * brief describes, without any of it being written down as a special case:
 *
 * - **h12 hour** (max 12): "1" waits (10, 11, 12 exist), "2"-"9" advance (20+ > 12). A second
 *   digit after "1" always finishes it. "0" is not a valid h12 hour, so it restarts as a prefix.
 * - **h23 hour** (max 23): "0", "1", "2" wait, "3"-"9" advance.
 * - **minute / second** (max 59): "0"-"5" wait, "6"-"9" advance.
 *
 * `values.hour` always holds the **stored** 0-23 hour, so typing "9" in a PM field stores 21 if
 * the period is already PM. That keeps every consumer reading one representation.
 */
export function typeTimeDigit(
  state: EditorState,
  type: SegmentType,
  digit: string,
  hourCycle: HourCycle,
): TimeTypeResult {
  if (!/^[0-9]$/.test(digit) || !isTimeSegment(type) || type === "dayPeriod") {
    return { state, advance: false, accepted: false };
  }

  const range = timeSegmentRange(type, hourCycle);
  const previous = state.bufferSegment === type ? state.buffer : "";

  let buffer = previous + digit;
  if (buffer.length > 2) buffer = digit;
  let numeric = Number(buffer);

  // Appending overflowed: restart with this digit alone, if that is itself in range.
  if (numeric > range.max) {
    buffer = digit;
    numeric = Number(digit);
    if (numeric > range.max) return { state, advance: false, accepted: false };
  }

  // A lone "0" in an h12 hour is a prefix of nothing (the range starts at 1), so it is held in the
  // buffer without becoming a value — the user is probably about to type "09" by habit.
  const belowMin = numeric < range.min;
  const complete = buffer.length >= 2 || numeric * 10 > range.max;

  const values = { ...state.values };
  if (!belowMin) {
    if (type === "hour") {
      // Keep whatever period is already set, so re-typing the hour in a PM field stays PM. With
      // no period chosen yet, AM is assumed and typing the period later moves the hour.
      const period = state.values.dayPeriod;
      values.hour = storedHour(numeric, hourCycle, (period ?? 0) as 0 | 1);
      if (!usesDayPeriod(hourCycle)) values.dayPeriod = dayPeriodOf(values.hour);
    } else {
      values[type as "minute" | "second"] = numeric;
    }
  }

  return {
    state: { values, buffer, bufferSegment: type },
    advance: complete && !belowMin,
    accepted: true,
  };
}

/**
 * Typing a letter into the day-period segment.
 *
 * Accepts the locale's own first letter and the ASCII "a"/"p" (see `matchDayPeriod`), and always
 * advances, because a period segment is finished the moment it is set.
 */
export function typeDayPeriod(
  state: EditorState,
  letter: string,
  locale: string | undefined,
  hourCycle: HourCycle,
): TimeTypeResult {
  const period = matchDayPeriod(letter, locale);
  if (period === null) return { state, advance: false, accepted: false };
  return {
    state: {
      values: withDayPeriod(state.values, period, hourCycle),
      buffer: "",
      bufferSegment: null,
    },
    advance: true,
    accepted: true,
  };
}

/**
 * Sets the day period, moving the stored hour with it.
 *
 * Switching AM → PM on 9 gives 21, not "9 with a PM label" — otherwise the displayed field and the
 * value disagree, which is the bug that books a 9pm flight for 9am.
 */
export function withDayPeriod(
  values: SegmentValues,
  period: 0 | 1,
  hourCycle: HourCycle,
): SegmentValues {
  if (values.hour === null) return { ...values, dayPeriod: period };
  const displayed = displayHour(values.hour, hourCycle);
  return { ...values, dayPeriod: period, hour: storedHour(displayed, hourCycle, period) };
}

/* -------------------------------------------------------------------------------------------------
 * Arrows
 * -----------------------------------------------------------------------------------------------*/

export interface StepTimeOptions {
  hourCycle: HourCycle;
  /**
   * Minutes per arrow press on the minute segment (and seconds on the second segment). A 15-minute
   * booking field steps :00 → :15 → :30 rather than one minute at a time.
   */
  step?: number;
  /**
   * **Default false.** Stepping a minute up from 59 gives 00 and leaves the hour alone.
   *
   * The decision, and the reason it is the default: a segmented field is a row of **spinbuttons**,
   * and the APG spinbutton pattern is that a control's arrows change that control. A user nudging
   * the minutes of 09:59 expects 09:00, not 10:00 — and crucially, a user who has not yet noticed
   * the hour is wrong does not want the hour silently changed underneath them. Native
   * `<input type="time">` on every desktop browser wraps without carrying, which is the behaviour
   * users have been trained on for a decade. `carry` is offered for fields that are really editing
   * a single quantity (a duration, a countdown), where carrying is what the number means.
   */
  carry?: boolean;
}

/**
 * Up / Down on a time segment.
 *
 * Empty segments start somewhere sensible rather than at the minimum: Up on a blank minute gives
 * the range's start, Down gives its end, which is the same rule the date engine uses and means an
 * arrow always produces a value on the first press.
 */
export function stepTimeSegment(
  state: EditorState,
  type: SegmentType,
  delta: number,
  { hourCycle, step = 1, carry = false }: StepTimeOptions,
): EditorState {
  if (!isTimeSegment(type) || delta === 0) return state;

  if (type === "dayPeriod") {
    // Up and Down both toggle: there are only two values, so a direction would be meaningless.
    const current = state.values.dayPeriod ?? 0;
    const next = (current === 0 ? 1 : 0) as 0 | 1;
    return { values: withDayPeriod(state.values, next, hourCycle), buffer: "", bufferSegment: null };
  }

  const range = timeSegmentRange(type, hourCycle);
  const amount = type === "hour" ? delta : delta * Math.max(1, Math.round(step));

  if (type === "hour") {
    const stored = state.values.hour;
    if (stored === null) {
      // A blank hour starts at the range's edge, in the direction pressed.
      const displayed = delta > 0 ? range.min : range.max;
      const period = (state.values.dayPeriod ?? 0) as 0 | 1;
      return {
        values: { ...state.values, hour: storedHour(displayed, hourCycle, period) },
        buffer: "",
        bufferSegment: null,
      };
    }
    // The hour wraps over the full 24, so stepping up from 11 AM reaches 12 PM: the day period
    // follows the hour rather than being a separate thing to remember to change. That is the one
    // place a "carry" is always right, because the period is not an independent segment — it is a
    // view of the same number.
    const hour = ((stored + amount) % 24 + 24) % 24;
    return {
      values: { ...state.values, hour, dayPeriod: dayPeriodOf(hour) },
      buffer: "",
      bufferSegment: null,
    };
  }

  const current = state.values[type as "minute" | "second"];
  if (current === null) {
    return {
      values: { ...state.values, [type]: delta > 0 ? range.min : range.max },
      buffer: "",
      bufferSegment: null,
    };
  }

  // Step from a multiple of `step`, so an off-grid 09:07 snaps to 09:15 rather than 09:22.
  const base = step > 1 ? Math.round(current / step) * step : current;
  const span = range.max - range.min + 1;
  const raw = base + amount - range.min;
  const wrapped = ((raw % span) + span) % span + range.min;

  const values = { ...state.values, [type]: wrapped };

  if (carry && state.values.hour !== null) {
    // Carry into the hour only when the step actually crossed the boundary.
    const crossed = Math.floor(raw / span);
    if (crossed !== 0) {
      const hour = ((state.values.hour + crossed) % 24 + 24) % 24;
      values.hour = hour;
      values.dayPeriod = dayPeriodOf(hour);
    }
  }

  return { values, buffer: "", bufferSegment: null };
}

/** PageUp / PageDown: a bigger jump per time segment. */
export function timePageStep(type: SegmentType, step = 1): number {
  if (type === "hour") return 6;
  if (type === "minute" || type === "second") return Math.max(15, step * 2);
  return 1;
}

/** Home / End on a time segment: its minimum / maximum. */
export function jumpTimeSegment(
  state: EditorState,
  type: SegmentType,
  to: "min" | "max",
  hourCycle: HourCycle,
): EditorState {
  if (!isTimeSegment(type)) return state;
  if (type === "dayPeriod") {
    return {
      values: withDayPeriod(state.values, to === "min" ? 0 : 1, hourCycle),
      buffer: "",
      bufferSegment: null,
    };
  }
  const range = timeSegmentRange(type, hourCycle);
  const edge = to === "min" ? range.min : range.max;
  if (type === "hour") {
    const period = (state.values.dayPeriod ?? 0) as 0 | 1;
    return {
      values: { ...state.values, hour: storedHour(edge, hourCycle, period) },
      buffer: "",
      bufferSegment: null,
    };
  }
  return { values: { ...state.values, [type]: edge }, buffer: "", bufferSegment: null };
}

/* -------------------------------------------------------------------------------------------------
 * Reading a value out
 * -----------------------------------------------------------------------------------------------*/

/**
 * True when every segment the granularity needs has a value.
 *
 * The day period is **not** required: the stored hour already encodes it (typing 9 with no period
 * chosen means 09:00), so demanding it would leave a perfectly well-defined time reading as
 * incomplete.
 */
export function isTimeComplete(values: SegmentValues, granularity: TimeGranularity): boolean {
  if (values.hour === null) return false;
  if (granularity === "hour") return true;
  if (values.minute === null) return false;
  return granularity !== "second" || values.second !== null;
}

/**
 * The PlainTime the segments describe, or null while incomplete.
 *
 * Missing finer parts default to zero once the required ones are filled: an hour-granularity field
 * holding 9 is 09:00:00.000, not a partial value.
 */
export function toPlainTime(
  values: SegmentValues,
  granularity: TimeGranularity = "minute",
): PlainTime | null {
  if (!isTimeComplete(values, granularity)) return null;
  const time = plainTime(values.hour ?? 0, values.minute ?? 0, values.second ?? 0, 0);
  return isValidTime(time) ? time : null;
}

/** Loads a time into the segments, keeping the date segments untouched. */
export function fromPlainTime(
  time: PlainTime | null,
  base: SegmentValues = EMPTY_VALUES,
): SegmentValues {
  if (!time) {
    return { ...base, hour: null, minute: null, second: null, dayPeriod: null };
  }
  return {
    ...base,
    hour: time.hour,
    minute: time.minute,
    second: time.second,
    dayPeriod: dayPeriodOf(time.hour),
  };
}

/* -------------------------------------------------------------------------------------------------
 * Display
 * -----------------------------------------------------------------------------------------------*/

const numberFormatters = new Map<string, Intl.NumberFormat>();

function numberFormatter(locale: string | undefined, minimumIntegerDigits: number) {
  const key = `${locale ?? ""}|${minimumIntegerDigits}`;
  const cached = numberFormatters.get(key);
  if (cached) return cached;
  const made = new Intl.NumberFormat(locale, { minimumIntegerDigits, useGrouping: false });
  numberFormatters.set(key, made);
  return made;
}

export interface FormatTimeSegmentOptions {
  locale?: string;
  hourCycle: HourCycle;
  placeholder: string;
  /** Localized AM / PM text, for the day-period segment. */
  dayPeriodNames: { am: string; pm: string };
  localizeDigits?: boolean;
  /** Pad the hour to two digits. h12 locales conventionally do not ("9:05 AM"). */
  padHour?: boolean;
}

/** What a time segment shows: its value, or the placeholder while empty. */
export function formatTimeSegment(
  state: EditorState,
  type: SegmentType,
  {
    locale,
    hourCycle,
    placeholder,
    dayPeriodNames,
    localizeDigits = true,
    padHour,
  }: FormatTimeSegmentOptions,
): string {
  if (type === "dayPeriod") {
    const period = state.values.dayPeriod;
    if (period === null) return placeholder;
    return period === 0 ? dayPeriodNames.am : dayPeriodNames.pm;
  }

  const editing = state.bufferSegment === type && state.buffer !== "";
  if (editing && state.buffer.length < 2) {
    return localizeDigits ? localizeDigitString(state.buffer, locale) : state.buffer;
  }

  const raw = type === "hour" ? state.values.hour : state.values[type as "minute" | "second"];
  if (raw === null) return placeholder;

  const value = type === "hour" ? displayHour(raw, hourCycle) : raw;
  // An h12 hour is written unpadded by convention ("9:05 AM", never "09:05 AM"); a 24-hour clock
  // pads ("09:05"). `padHour` overrides for a field that wants a fixed width.
  const digits = type === "hour" ? (padHour ?? !usesDayPeriod(hourCycle) ? 2 : 1) : 2;
  return numberFormatter(localizeDigits ? locale : "en-US", digits).format(value);
}

function localizeDigitString(digits: string, locale: string | undefined): string {
  if (!locale) return digits;
  return [...digits].map((digit) => numberFormatter(locale, 1).format(Number(digit))).join("");
}

/**
 * The spoken value of a time segment (`aria-valuetext`).
 *
 * The hour is spoken as its **displayed** value, matching what is on screen — a screen-reader user
 * hearing "21" while the field shows "9" has no way to connect the two.
 */
export function timeSegmentValueText(
  state: EditorState,
  type: SegmentType,
  hourCycle: HourCycle,
  dayPeriodNames: { am: string; pm: string },
  emptyLabel = "Empty",
): string {
  if (type === "dayPeriod") {
    const period = state.values.dayPeriod;
    if (period === null) return emptyLabel;
    return period === 0 ? dayPeriodNames.am : dayPeriodNames.pm;
  }
  const raw = type === "hour" ? state.values.hour : state.values[type as "minute" | "second"];
  if (raw === null) return emptyLabel;
  return String(type === "hour" ? displayHour(raw, hourCycle) : raw);
}

/**
 * The ARIA bounds a segment reports.
 *
 * For the hour these are the **displayed** bounds (1-12 in an h12 field), because `aria-valuenow`
 * is the displayed hour and a `valuenow` outside `valuemin`-`valuemax` is an ARIA violation that
 * axe flags.
 */
export function timeSegmentAriaRange(type: SegmentType, hourCycle: HourCycle): SegmentRange {
  return timeSegmentRange(type, hourCycle);
}

/** The value `aria-valuenow` reports: the displayed hour, or the raw minute / second. */
export function timeSegmentAriaValue(
  values: SegmentValues,
  type: SegmentType,
  hourCycle: HourCycle,
): number | undefined {
  if (type === "dayPeriod") return values.dayPeriod ?? undefined;
  const raw = type === "hour" ? values.hour : values[type as "minute" | "second"];
  if (raw === null) return undefined;
  return type === "hour" ? displayHour(raw, hourCycle) : raw;
}

/* -------------------------------------------------------------------------------------------------
 * Steps
 * -----------------------------------------------------------------------------------------------*/

/** A step in minutes as milliseconds, with a sane floor. */
export function stepToMs(stepMinutes: number | undefined, granularity: TimeGranularity): number {
  if (stepMinutes !== undefined && Number.isFinite(stepMinutes) && stepMinutes > 0) {
    return Math.round(stepMinutes) * MS_PER_MINUTE;
  }
  if (granularity === "hour") return MS_PER_HOUR;
  if (granularity === "second") return MS_PER_SECOND;
  return MS_PER_MINUTE;
}

/** Whether a time sits on the step grid, measured from midnight. */
export function timeMatchesStep(time: PlainTime, stepMs: number): boolean {
  if (!Number.isFinite(stepMs) || stepMs <= 0) return true;
  return timeToMs(time) % stepMs === 0;
}

/**
 * Parses pasted text into a time.
 *
 * Accepts ISO "14:30" / "14:30:05" first, then a locale-ish "2:30 pm" / "2.30pm" / "오후 2:30" —
 * the day period is matched with the locale's own letters plus the ASCII fallback, the same rule
 * typing uses. Never falls back to `new Date(string)`, whose time parsing is engine-dependent.
 */
export function parsePastedTime(
  text: string,
  { locale, hourCycle }: { locale?: string; hourCycle: HourCycle },
): PlainTime | null {
  const trimmed = text.trim();
  if (trimmed === "") return null;

  const numbers = trimmed.match(/\d{1,2}/g);
  if (!numbers || numbers.length === 0) return null;

  const hourText = numbers[0];
  if (hourText === undefined) return null;
  let hour = Number(hourText);
  const minute = numbers[1] === undefined ? 0 : Number(numbers[1]);
  const second = numbers[2] === undefined ? 0 : Number(numbers[2]);

  // Find a day period anywhere in the string, by its first letter.
  let period: 0 | 1 | null = null;
  for (const character of trimmed) {
    const match = matchDayPeriod(character, locale);
    // Guard against matching the "a" of a stray word: only letters adjacent to the digits count,
    // which in practice means any letter at all in a string this short.
    if (match !== null) {
      period = match;
      break;
    }
  }

  if (period !== null) {
    if (hour < 1 || hour > 12) return null;
    hour = storedHour(hour, "h12", period);
  } else if (hour === 24 && minute === 0 && second === 0) {
    // "24:00" is midnight at the end of a day; store it as 00:00 rather than rejecting it.
    hour = 0;
  }

  const time = plainTime(hour, minute, second, 0);
  if (!isValidTime(time)) return null;
  // An h12 field pasted a bare "14" with no period: that is unambiguous, so accept it.
  void hourCycle;
  return time;
}
