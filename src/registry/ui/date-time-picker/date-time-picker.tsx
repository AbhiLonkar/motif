import * as React from "react";
import { CalendarClock } from "lucide-react";
import { cn } from "@/lib/utils";
import { composeEventHandlers, dataAttr, type SlotClassNames } from "@/lib/compose";
import { useControllableState } from "@/lib/use-controllable-state";
import { useMergedRefs } from "@/lib/use-merged-refs";
import { useFieldContext } from "@/lib/use-field";
import { useLocale, useMessages } from "@/lib/locale";
import { startOfMonth, toISODate, type PlainDate } from "@/lib/date";
import { formatDateLabel } from "@/lib/date-locale";
import {
  MIDNIGHT,
  MS_PER_HOUR,
  MS_PER_MINUTE,
  clampDateTime,
  compareDateTime,
  isEqualDateTime,
  parseISODateTime,
  toISODateTime,
  toPlainDate,
  toPlainDateTime,
  toPlainTime,
  type DateTimeGranularity,
  type PlainDateTime,
  type PlainTime,
} from "@/lib/datetime";
import {
  formatOffset,
  fromInstant,
  generateDaySlots,
  getLocalTimeZone,
  getOffset,
  getTimeZoneName,
  parseRFC9557,
  toEpochMs,
  toRFC9557,
  toUTCISOString,
  withTimeZone,
  zonedFrom,
  type DaySlot,
  type Disambiguation,
  type ToInstantResult,
  type ZonedDateTime,
} from "@/lib/timezone";
import { formatTime, getHourCycle, type HourCycle } from "@/lib/time-locale";
import {
  EMPTY_EDITOR,
  backspaceSegment,
  buildSegments,
  clearSegment,
  editableSegments,
  formatSegment,
  fromPlainDate,
  getSegmentRange,
  jumpSegment,
  pageStep,
  segmentValueText,
  stepSegment,
  typeDigit,
  type EditorState,
  type Segment,
  type SegmentType,
} from "@/lib/date-segments";
import {
  buildTimeSegments,
  formatTimeSegment,
  fromPlainTime,
  jumpTimeSegment,
  stepTimeSegment,
  timePageStep,
  timeSegmentAriaRange,
  timeSegmentAriaValue,
  timeSegmentValueText,
  toPlainTime as timeFromSegments,
  typeDayPeriod,
  typeTimeDigit,
} from "@/lib/time-segments";
import { getDayPeriodNames, getDateTimeSeparator } from "@/lib/time-locale";
import {
  PickerDialog,
  pickerButtonClassName,
  pickerPrimaryButtonClassName,
  pickerTriggerClassName,
  useFocusCalendarDay,
  usePickerState,
  usePresentation,
  type PickerPresentation,
} from "@/lib/date-picker-core";

/**
 * A date **and** a time, with the DST problem taken seriously.
 *
 * ## The central design decision: plain or zoned
 *
 * There is no single right answer, so the component takes the one the consumer states, and states
 * it through the presence of one prop:
 *
 * | `timeZone`  | Value type      | Means                        | Example                       |
 * | ----------- | --------------- | ---------------------------- | ----------------------------- |
 * | not set     | `PlainDateTime` | a **wall clock**             | "remind me at 9am", a local   |
 * |             |                 | — whatever 9am is where      | alarm, a store's opening hour |
 * |             |                 | the reader is                |                               |
 * | set         | `ZonedDateTime` | an **exact instant**         | a meeting, a deadline, a      |
 * |             |                 | — one moment, everywhere     | flight, a log cut-off         |
 *
 * Collapsing the two is the bug that puts a 9am meeting at 4am. A "reminder" picker that silently
 * produced an instant would fire an hour early after a clock change; a "meeting" picker that
 * produced a wall clock would show attendees in Berlin a different meeting from the one in New
 * York. So the two modes are genuinely different value types, and the field, the panel, the hidden
 * inputs and the DST handling all follow from which one is in play.
 *
 * ## DST: the hard requirement
 *
 * **A gap or an overlap must never silently produce a wrong time.** `@/lib/timezone` detects both
 * and reports them in `ToInstantResult`; this component's job is to *show* what happened:
 *
 * - **Gap** (02:30 on 8 March 2026 in New York does not exist, clocks jump 02:00 → 03:00). The
 *   `disambiguation` mode resolves it — `"compatible"`, the default, moves forward — and an inline
 *   **polite notice** names the reading that was asked for, why it does not exist, and the reading
 *   that was used. The user is never left with a confirmation for a time they did not pick.
 * - **Overlap** (01:30 on 1 November 2026 happens twice, an hour apart). The earlier instant is
 *   taken by default, and an inline **choice** offers both, each labelled with its own abbreviation
 *   and offset — "1:30 AM EDT (UTC−04:00)" versus "1:30 AM EST (UTC−05:00)" — because those are two
 *   different real moments and only the user knows which one they meant.
 * - **`disambiguation: "reject"`** refuses to guess: the value stays `null` and a **validation
 *   error** is shown instead of a notice.
 *
 * The time list on a transition day comes from `generateDaySlots`, which generates from real
 * instants, so the skipped hour is simply absent from the list and the repeated hour appears twice
 * with its offset beside each. Stepping a clock face instead would offer a time that cannot be
 * booked and hide one that can.
 *
 * ## Composition
 *
 * Like DatePicker, the Calendar is a separate registry family and cannot be imported here, so it
 * arrives through a render prop (`<DateTimePickerCalendar>`). The **field**, by contrast, is built
 * in this file from `@/lib/date-segments` + `@/lib/time-segments` directly, the same engines
 * DateField and TimeField use — a picker that needed a sibling family for its own field would not
 * be installable on its own.
 */

/* -------------------------------------------------------------------------------------------------
 * Messages
 * -----------------------------------------------------------------------------------------------*/

export interface DateTimePickerMessages {
  chooseDateTime: string;
  chooseDateTimeWithValue: (value: string) => string;
  dialogLabel: string;
  now: string;
  clear: string;
  apply: string;
  cancel: string;
  placeholder: string;
  /** Headings in the panel. */
  dateHeading: string;
  timeHeading: string;
  /** The two-step mobile flow. */
  back: string;
  next: string;
  /** Segment labels. */
  year: string;
  month: string;
  day: string;
  hour: string;
  minute: string;
  second: string;
  dayPeriod: string;
  empty: string;
  yearPlaceholder: string;
  monthPlaceholder: string;
  dayPlaceholder: string;
  hourPlaceholder: string;
  minutePlaceholder: string;
  secondPlaceholder: string;
  dayPeriodPlaceholder: string;
  /** The secondary line under the field, when the viewer's zone differs. */
  localPreview: (time: string) => string;
  /** The gap notice: "2:30 AM doesn't exist on 8 Mar 2026 in New York … Using 3:30 AM." */
  gapNotice: (asked: string, date: string, zone: string, used: string) => string;
  /** The overlap prompt. */
  overlapPrompt: (time: string) => string;
  /** One overlap choice: "1:30 AM EDT (UTC−04:00)". */
  overlapOption: (time: string, abbreviation: string, offset: string) => string;
  /** `disambiguation: "reject"` on a gap / overlap. */
  gapError: (asked: string, zone: string) => string;
  overlapError: (asked: string, zone: string) => string;
  /** Range validation. */
  beforeMin: (min: string) => string;
  afterMax: (max: string) => string;
  unavailable: string;
  /** Repeated slots in a fall-back time list. */
  repeatedSlot: (time: string, abbreviation: string) => string;
}

export const DEFAULT_DATE_TIME_PICKER_MESSAGES: DateTimePickerMessages = {
  chooseDateTime: "Choose date and time",
  chooseDateTimeWithValue: (value) => `Choose date and time, currently ${value}`,
  dialogLabel: "Choose a date and time",
  now: "Now",
  clear: "Clear",
  apply: "Apply",
  cancel: "Cancel",
  placeholder: "Pick a date and time",
  dateHeading: "Date",
  timeHeading: "Time",
  back: "Back",
  next: "Next",
  year: "Year",
  month: "Month",
  day: "Day",
  hour: "Hour",
  minute: "Minute",
  second: "Second",
  dayPeriod: "AM/PM",
  empty: "Empty",
  yearPlaceholder: "yyyy",
  monthPlaceholder: "mm",
  dayPlaceholder: "dd",
  hourPlaceholder: "--",
  minutePlaceholder: "--",
  secondPlaceholder: "--",
  dayPeriodPlaceholder: "--",
  localPreview: (time) => `${time} your time`,
  gapNotice: (asked, date, zone, used) =>
    `${asked} doesn't exist on ${date} in ${zone} because clocks move forward. Using ${used}.`,
  overlapPrompt: (time) => `${time} happens twice. Which one?`,
  overlapOption: (time, abbreviation, offset) => `${time} ${abbreviation} (${offset})`,
  gapError: (asked, zone) => `${asked} does not exist in ${zone}.`,
  overlapError: (asked, zone) => `${asked} is ambiguous in ${zone}; pick one of the two.`,
  beforeMin: (min) => `Must be ${min} or later.`,
  afterMax: (max) => `Must be ${max} or earlier.`,
  unavailable: "That time is not available.",
  repeatedSlot: (time, abbreviation) => `${time} (${abbreviation})`,
};

/* -------------------------------------------------------------------------------------------------
 * Value helpers
 * -----------------------------------------------------------------------------------------------*/

/** The value type depends on the mode: wall clock without a zone, instant with one. */
export type DateTimeValue = PlainDateTime | ZonedDateTime;

/** True for the zoned shape. The two records are told apart by their fields, not by a tag. */
export function isZonedValue(value: DateTimeValue | null | undefined): value is ZonedDateTime {
  return !!value && typeof value === "object" && "timeZone" in value && "dateTime" in value;
}

/** The wall-clock reading a value shows, in whichever mode. */
export function readingOf(value: DateTimeValue | null | undefined): PlainDateTime | null {
  if (!value) return null;
  return isZonedValue(value) ? value.dateTime : value;
}

/**
 * What a change produced, including anything the zone engine had to resolve.
 *
 * This is the type the whole DST story hangs on: every path that turns a wall-clock reading into a
 * value returns one of these, so the notice, the choice and the error are all driven by the same
 * record rather than by three separate ad-hoc checks.
 */
export interface DateTimeResolution {
  value: DateTimeValue | null;
  /** `null` in plain mode: a wall clock is never ambiguous. */
  result: ToInstantResult | null;
}

/* -------------------------------------------------------------------------------------------------
 * Context
 * -----------------------------------------------------------------------------------------------*/

export type DateTimePickerLayout = "combined" | "split";

interface DateTimePickerContextValue {
  baseId: string;
  contentId: string;
  open: boolean;
  setOpen: (open: boolean) => void;
  dismiss: () => void;
  /** The committed value. */
  value: DateTimeValue | null;
  /** The draft while editing, else the value: what the field and panel show. */
  displayValue: DateTimeValue | null;
  /** The wall-clock reading of `displayValue`. */
  reading: PlainDateTime | null;
  setReading: (reading: PlainDateTime | null) => void;
  /** Keep the date, change the time (what a slot click does). */
  setTime: (time: PlainTime) => void;
  /** Keep the time, change the date (what a calendar click does). */
  setDate: (date: PlainDate) => void;
  /** Commit one of the two instants of an overlap. */
  chooseInstant: (epochMs: number) => void;
  clear: () => void;
  setNow: () => void;
  draft: boolean;
  applyDraft: () => void;
  cancelDraft: () => void;
  month: PlainDate;
  setMonth: (month: PlainDate) => void;
  today: PlainDate;
  timeZone: string | undefined;
  zoned: boolean;
  disambiguation: Disambiguation;
  /** The last resolution, which drives the notice / choice / error. */
  resolution: ToInstantResult | null;
  validationError: string | null;
  locale: string | undefined;
  hourCycle: HourCycle;
  granularity: DateTimeGranularity;
  layout: DateTimePickerLayout;
  stepMs: number;
  minDateTime: PlainDateTime | null | undefined;
  maxDateTime: PlainDateTime | null | undefined;
  isDateTimeUnavailable: ((value: PlainDateTime) => boolean) | undefined;
  disabled: boolean;
  readOnly: boolean;
  /** Whether the viewer's-time line may render at all (zoned mode only). */
  showLocalPreview: boolean;
  /** Per-part classes from the root, merged last on each part. */
  classNames: SlotClassNames<DateTimePickerSlot> | undefined;
  messages: DateTimePickerMessages;
  presentation: "popover" | "sheet";
  trigger: HTMLElement | null;
  setTrigger: (node: HTMLElement | null) => void;
  /** The mobile two-step flow: which step the sheet is showing. */
  step: "date" | "time";
  setStep: (step: "date" | "time") => void;
}

const DateTimePickerContext = React.createContext<DateTimePickerContextValue | null>(null);

/** The surrounding picker's state, so consumers can build their own parts. */
export function useDateTimePicker(part = "useDateTimePicker") {
  const ctx = React.useContext(DateTimePickerContext);
  if (!ctx) throw new Error(`<${part}> must be used inside <DateTimePicker>.`);
  return ctx;
}

/* -------------------------------------------------------------------------------------------------
 * Root
 * -----------------------------------------------------------------------------------------------*/

export interface DateTimePickerProps {
  value?: DateTimeValue | null;
  defaultValue?: DateTimeValue | null;
  onValueChange?: (value: DateTimeValue | null) => void;
  /** Fires with the full resolution, including the gap / overlap report. */
  onResolve?: (resolution: DateTimeResolution) => void;

  open?: boolean;
  defaultOpen?: boolean;
  onOpenChange?: (open: boolean) => void;

  /**
   * Setting this switches the value type to `ZonedDateTime` (an exact instant) and displays it in
   * this zone. Leaving it unset keeps the value a `PlainDateTime` (a wall clock). See the file
   * header: the two are not interchangeable.
   */
  timeZone?: string;
  /** How a gap / overlap is resolved. Default Temporal's "compatible". */
  disambiguation?: Disambiguation;
  /**
   * Show the viewer's own time under the field when their zone differs from `timeZone`.
   * Default true in zoned mode; meaningless (and ignored) in plain mode.
   */
  showLocalPreview?: boolean;

  locale?: string;
  hourCycle?: HourCycle;
  /** How many segments the field shows and how fine the time list is. Default "minute". */
  granularity?: DateTimeGranularity;
  /** Field layout: one run of segments, or separate date and time groups. Default "combined". */
  layout?: DateTimePickerLayout;
  /** Minutes between time slots. Default 30 at minute granularity, 60 at hour. */
  step?: number;

  /** Bounds, expressed in `timeZone` (zoned mode) or as wall clocks (plain mode). */
  minDateTime?: PlainDateTime | null;
  maxDateTime?: PlainDateTime | null;
  isDateTimeUnavailable?: (value: PlainDateTime) => boolean;
  isDateDisabled?: (date: PlainDate) => boolean;

  /** Close the dialog as soon as a time is picked. Default true. */
  closeOnSelect?: boolean;
  /** Hold changes until Apply; Cancel and Escape revert. Default false. */
  draft?: boolean;
  presentation?: PickerPresentation;

  disabled?: boolean;
  readOnly?: boolean;
  required?: boolean;
  /**
   * Submits the value in a hidden input: ISO plain ("2026-12-08T09:00") in plain mode, RFC 9557
   * ("2026-12-08T09:00:00+05:30[Asia/Kolkata]") in zoned mode.
   */
  name?: string;
  form?: string;
  /**
   * A second hidden input, named `<name>-epoch` / `<name>-utc`, carrying the instant for backends
   * that want one. Zoned mode only — a wall clock has no instant to submit.
   */
  alsoSubmit?: "epoch" | "utc" | false;

  messages?: Partial<DateTimePickerMessages>;
  className?: string;
  classNames?: SlotClassNames<DateTimePickerSlot>;
  children?: React.ReactNode;
}

export type DateTimePickerSlot =
  | "field"
  | "trigger"
  | "calendar"
  | "times"
  | "footer"
  | "notice"
  | "preview";

export function DateTimePicker({
  value: valueProp,
  defaultValue,
  onValueChange,
  onResolve,
  open: openProp,
  defaultOpen,
  onOpenChange,
  timeZone: timeZoneProp,
  disambiguation = "compatible",
  showLocalPreview = true,
  locale: localeProp,
  hourCycle: hourCycleProp,
  granularity = "minute",
  layout = "combined",
  step,
  minDateTime,
  maxDateTime,
  isDateTimeUnavailable,
  isDateDisabled,
  closeOnSelect = true,
  draft = false,
  presentation = "auto",
  disabled: disabledProp = false,
  readOnly: readOnlyProp = false,
  required: requiredProp = false,
  name,
  form,
  alsoSubmit = false,
  messages: messagesProp,
  className,
  classNames,
  children,
}: DateTimePickerProps) {
  const localeConfig = useLocale();
  const locale = localeProp ?? localeConfig.locale;
  /**
   * **Deliberately NOT `prop ?? context ?? host`**, unlike `locale` and `hourCycle` above.
   *
   * Everywhere else in the library a LocaleProvider value is a formatting default, and falling
   * back to it changes only how a value is displayed. Here the presence of `timeZone` is a MODE
   * SWITCH: it decides whether this picker's value is a `PlainDateTime` (a wall clock) or a
   * `ZonedDateTime` (an instant). Reading it from context would mean that wrapping a form in a
   * provider — perhaps only to set `locale` — silently changes the TYPE this component hands to
   * `onValueChange`, and a consumer narrowing with `isZonedValue` would start taking the other
   * branch for reasons nowhere near the call site.
   *
   * Plain versus zoned is a modelling decision about the data, not a presentation default, so it
   * is made explicitly at the call site or not at all. The host zone is still used further down
   * for the things that genuinely are presentation (the "Now" reading, the local preview).
   */
  const timeZone = timeZoneProp ?? undefined;
  const zoned = timeZone !== undefined;
  const messages = useMessages(DEFAULT_DATE_TIME_PICKER_MESSAGES, messagesProp);
  const baseId = React.useId();
  const resolvedPresentation = usePresentation(presentation);
  const hourCycle = hourCycleProp ?? localeConfig.hourCycle ?? getHourCycle(locale);

  const field = useFieldContext();
  const disabled = disabledProp || (field?.disabled ?? false);
  const readOnly = readOnlyProp || (field?.readOnly ?? false);

  const [value, setValueState] = useControllableState<DateTimeValue | null>({
    value: valueProp,
    defaultValue: defaultValue ?? null,
    onChange: onValueChange,
  });

  /** The last gap / overlap report, cleared whenever a clean value lands. */
  const [resolution, setResolution] = React.useState<ToInstantResult | null>(null);

  const stepMs = React.useMemo(() => {
    if (typeof step === "number" && Number.isFinite(step) && step > 0) {
      return Math.round(step) * MS_PER_MINUTE;
    }
    if (granularity === "hour") return MS_PER_HOUR;
    if (granularity === "second") return MS_PER_MINUTE;
    return 30 * MS_PER_MINUTE;
  }, [step, granularity]);

  const monthAnchor = React.useCallback(
    (current: DateTimeValue | null) => {
      const read = readingOf(current);
      return read ? toPlainDate(read) : startOfMonth(todayOf(timeZone));
    },
    [timeZone],
  );

  const state = usePickerState<DateTimeValue | null>({
    value,
    setValue: setValueState,
    open: openProp,
    defaultOpen,
    onOpenChange,
    draft,
    disabled,
    readOnly,
    monthAnchor,
    minDate: minDateTime ? toPlainDate(minDateTime) : undefined,
    maxDate: maxDateTime ? toPlainDate(maxDateTime) : undefined,
    timeZone,
  });

  const reading = readingOf(state.displayValue);

  /**
   * Turns a wall-clock reading into a value, in whichever mode, reporting what the zone engine had
   * to do about it.
   *
   * This is the single funnel: the field, the calendar, the time list, the Now button and the
   * overlap choice all come through here, so there is exactly one place where a gap or an overlap
   * can be mishandled — and it reports rather than guesses.
   */
  const resolve = React.useCallback(
    (next: PlainDateTime | null): DateTimeResolution => {
      if (next === null) return { value: null, result: null };
      if (!zoned || timeZone === undefined) return { value: next, result: null };
      const { value: zonedValue, result } = zonedFrom(next, timeZone, { disambiguation });
      return { value: zonedValue, result };
    },
    [zoned, timeZone, disambiguation],
  );

  const commit = React.useCallback(
    (next: PlainDateTime | null) => {
      if (readOnly || disabled) return;
      const resolved = resolve(next);
      // `reject` leaves the value null on purpose: the UI shows a validation error rather than a
      // plausible-looking wrong time.
      setResolution(resolved.result && resolved.result.ambiguity !== "none" ? resolved.result : null);
      state.change(resolved.value);
      onResolve?.(resolved);
    },
    [readOnly, disabled, resolve, state, onResolve],
  );

  /** Commits an exact instant, bypassing the wall clock — the only way to pin an overlap. */
  const chooseInstant = React.useCallback(
    (epochMs: number) => {
      if (readOnly || disabled || timeZone === undefined) return;
      const next = fromInstant(epochMs, timeZone);
      setResolution(null);
      state.change(next);
      onResolve?.({ value: next, result: null });
    },
    [readOnly, disabled, timeZone, state, onResolve],
  );

  const setReading = React.useCallback((next: PlainDateTime | null) => commit(next), [commit]);

  const setTime = React.useCallback(
    (time: PlainTime) => {
      // Selecting a time KEEPS the chosen date; with no date yet, today's.
      const base = reading ? toPlainDate(reading) : todayOf(timeZone);
      commit(toPlainDateTime(base, time));
    },
    [reading, timeZone, commit],
  );

  const setDate = React.useCallback(
    (date: PlainDate) => {
      // Selecting a date KEEPS the chosen time — the requirement that makes this a date-TIME
      // picker rather than two pickers stacked. With no time yet, midnight.
      const time = reading ? toPlainTime(reading) : MIDNIGHT;
      commit(toPlainDateTime(date, time));
    },
    [reading, commit],
  );

  const setNow = React.useCallback(() => {
    const zone = timeZone ?? getLocalTimeZone();
    const instant = Date.now();
    if (zoned && timeZone !== undefined) {
      chooseInstant(instant);
      return;
    }
    commit(fromInstant(instant, zone).dateTime);
  }, [timeZone, zoned, chooseInstant, commit]);

  const clear = React.useCallback(() => {
    setResolution(null);
    state.change(null);
  }, [state]);

  const [step_, setStep] = React.useState<"date" | "time">("date");
  React.useEffect(() => {
    if (!state.open) setStep("date");
  }, [state.open]);

  const [trigger, setTrigger] = React.useState<HTMLElement | null>(null);

  /* ---- validation ---- */

  const validationError = React.useMemo(() => {
    if (resolution && disambiguation === "reject" && resolution.epochMs === null) {
      const asked = resolution.dateTime
        ? formatTime(toPlainTime(resolution.dateTime), { locale, hourCycle, granularity: timeGranularityOf(granularity) })
        : "";
      const zoneName = timeZone === undefined ? "" : zoneLabel(timeZone);
      return resolution.ambiguity === "gap"
        ? messages.gapError(asked, zoneName)
        : messages.overlapError(asked, zoneName);
    }
    if (!reading) return null;
    if (minDateTime && compareDateTime(reading, minDateTime) < 0) {
      return messages.beforeMin(formatFull(minDateTime, locale, hourCycle, granularity));
    }
    if (maxDateTime && compareDateTime(reading, maxDateTime) > 0) {
      return messages.afterMax(formatFull(maxDateTime, locale, hourCycle, granularity));
    }
    if (isDateTimeUnavailable?.(reading)) return messages.unavailable;
    return null;
  }, [
    resolution,
    disambiguation,
    reading,
    minDateTime,
    maxDateTime,
    isDateTimeUnavailable,
    messages,
    locale,
    hourCycle,
    granularity,
    timeZone,
  ]);

  const context: DateTimePickerContextValue = {
    baseId,
    contentId: `${baseId}-dialog`,
    open: state.open,
    setOpen: state.setOpen,
    dismiss: state.dismiss,
    value,
    displayValue: state.displayValue,
    reading,
    setReading,
    setTime: (time) => {
      setTime(time);
      if (closeOnSelect && !draft) state.setOpen(false);
    },
    setDate,
    chooseInstant,
    clear,
    setNow,
    draft,
    applyDraft: state.applyDraft,
    cancelDraft: state.cancelDraft,
    month: state.month,
    setMonth: state.setMonth,
    today: state.today,
    timeZone,
    zoned,
    disambiguation,
    resolution,
    validationError,
    locale,
    hourCycle,
    granularity,
    layout,
    stepMs,
    minDateTime,
    maxDateTime,
    isDateTimeUnavailable,
    disabled,
    readOnly,
    showLocalPreview,
    classNames,
    messages,
    presentation: resolvedPresentation,
    trigger,
    setTrigger,
    step: step_,
    setStep,
  };

  void isDateDisabled;

  /* ---- hidden inputs ---- */

  const primaryValue = React.useMemo(() => {
    if (!value) return "";
    if (isZonedValue(value)) return toRFC9557(value);
    return toISODateTime(value, { precision: granularity === "second" ? "second" : "minute" });
  }, [value, granularity]);

  const secondaryValue = React.useMemo(() => {
    if (!value || !isZonedValue(value) || alsoSubmit === false) return null;
    return alsoSubmit === "epoch" ? String(toEpochMs(value)) : toUTCISOString(value);
  }, [value, alsoSubmit]);

  return (
    <DateTimePickerContext value={context}>
      <div
        data-slot="date-time-picker"
        data-state={state.open ? "open" : "closed"}
        data-mode={zoned ? "zoned" : "plain"}
        data-disabled={dataAttr(disabled)}
        data-invalid={dataAttr(validationError !== null)}
        className={cn("relative flex w-full min-w-0 flex-col gap-1", className)}
      >
        <div className="flex w-full min-w-0 items-center gap-2">{children}</div>

        {name !== undefined && (
          <>
            <input
              type="hidden"
              data-slot="date-time-picker-input"
              name={name}
              form={form}
              value={primaryValue}
              disabled={disabled || undefined}
              required={requiredProp || undefined}
            />
            {secondaryValue !== null && (
              <input
                type="hidden"
                data-slot="date-time-picker-instant-input"
                name={`${name}-${alsoSubmit === "epoch" ? "epoch" : "utc"}`}
                form={form}
                value={secondaryValue}
                disabled={disabled || undefined}
              />
            )}
          </>
        )}
      </div>
    </DateTimePickerContext>
  );
}

/** The initial month anchor before the engine computes the real zoned `today`. */
function todayOf(timeZone: string | undefined): PlainDate {
  const zone = timeZone ?? getLocalTimeZone();
  return toPlainDate(fromInstant(Date.now(), zone).dateTime);
}

/** "New York" from "America/New_York" — what a human calls the zone in a sentence. */
export function zoneLabel(timeZone: string): string {
  const parts = timeZone.split("/");
  return (parts[parts.length - 1] ?? timeZone).replace(/_/g, " ");
}

function timeGranularityOf(granularity: DateTimeGranularity): "hour" | "minute" | "second" {
  return granularity === "day" ? "minute" : granularity;
}

/** "8 December 2026 at 9:00 AM", for a bound in an error message. */
function formatFull(
  value: PlainDateTime,
  locale: string | undefined,
  hourCycle: HourCycle,
  granularity: DateTimeGranularity,
): string {
  const date = formatDateLabel(toPlainDate(value), locale);
  if (granularity === "day") return date;
  const time = formatTime(toPlainTime(value), {
    locale,
    hourCycle,
    granularity: timeGranularityOf(granularity),
  });
  return `${date}, ${time}`;
}

/* -------------------------------------------------------------------------------------------------
 * Field
 * -----------------------------------------------------------------------------------------------*/

export type DateTimePickerFieldProps = Omit<React.ComponentProps<"div">, "children"> & {
  classNames?: SlotClassNames<"segment" | "literal" | "group">;
};

/**
 * The segmented field: one spinbutton per part of the date-time, in the locale's own order.
 *
 * Built from `@/lib/date-segments` + `@/lib/time-segments` directly rather than from the DateField
 * or TimeField families, which this file may not import. The two engines share a state shape
 * (`EditorState`), which is what lets one editor drive both halves.
 *
 * **Layout.** `"combined"` is one run of segments joined by the locale's own date/time separator
 * ("08/12/2026, 9:00 AM"); `"split"` puts the date and the time in two `role="group"` boxes, which
 * reads better in a form where the two have separate labels.
 *
 * **Tab behaviour**, as in DateField: Tab leaves the whole field, ←/→ move between segments. One
 * tab stop for one perceived control.
 */
export function DateTimePickerField({
  className,
  classNames,
  ...rest
}: DateTimePickerFieldProps) {
  const ctx = useDateTimePicker("DateTimePickerField");
  const {
    locale,
    hourCycle,
    granularity,
    layout,
    reading,
    setReading,
    disabled,
    readOnly,
    messages,
  } = ctx;

  const dateSegments = React.useMemo(() => buildSegments({ locale }), [locale]);
  const timeSegments = React.useMemo(
    () =>
      granularity === "day"
        ? []
        : buildTimeSegments({ locale, hourCycle, granularity: timeGranularityOf(granularity) }),
    [locale, hourCycle, granularity],
  );
  const separator = React.useMemo(
    () => getDateTimeSeparator(locale, hourCycle),
    [locale, hourCycle],
  );
  const dayPeriodNames = React.useMemo(() => getDayPeriodNames(locale), [locale]);

  const combined = React.useMemo<Segment[]>(() => {
    if (timeSegments.length === 0) return dateSegments;
    return [
      ...dateSegments,
      { type: "literal" as const, text: separator, editable: false, textual: false },
      ...timeSegments,
    ];
  }, [dateSegments, timeSegments, separator]);

  const order = React.useMemo(
    () => editableSegments(combined),
    [combined],
  );

  /** The in-progress contents, seeded from the value and resynced when it changes outside. */
  const [editor, setEditor] = React.useState<EditorState>(() => ({
    ...EMPTY_EDITOR,
    values: seedValues(reading),
  }));
  const lastSynced = React.useRef<PlainDateTime | null>(reading);

  if (!isEqualDateTime(lastSynced.current, reading)) {
    // A value arriving from outside (a calendar click, a slot, Now) replaces the segments. Done
    // during render so they never paint one frame stale.
    lastSynced.current = reading;
    setEditor((current) => ({ ...current, values: seedValues(reading, current.values) }));
  }

  const [focused, setFocused] = React.useState<SegmentType | null>(null);
  const refs = React.useRef(new Map<SegmentType, HTMLElement>());

  const commitEditor = React.useCallback(
    (next: EditorState) => {
      setEditor(next);
      const date = toPlainDateFromValues(next.values);
      if (!date) return;
      if (granularity === "day") {
        const value = toPlainDateTime(date, MIDNIGHT);
        if (isEqualDateTime(value, lastSynced.current)) return;
        lastSynced.current = value;
        setReading(value);
        return;
      }
      const time = timeFromSegments(next.values, timeGranularityOf(granularity));
      if (!time) return;
      const value = toPlainDateTime(date, time);
      if (isEqualDateTime(value, lastSynced.current)) return;
      lastSynced.current = value;
      setReading(value);
    },
    [granularity, setReading],
  );

  const moveFocus = React.useCallback(
    (from: SegmentType, delta: number) => {
      const index = order.indexOf(from);
      const next = order[index + delta];
      if (next) refs.current.get(next)?.focus();
    },
    [order],
  );

  const onSegmentKeyDown = React.useCallback(
    (event: React.KeyboardEvent, type: SegmentType) => {
      if (event.defaultPrevented || disabled) return;
      if (event.metaKey || event.ctrlKey || event.altKey) return;

      const rtl =
        typeof window !== "undefined" &&
        window.getComputedStyle(event.currentTarget).direction === "rtl";
      const forward = rtl ? -1 : 1;
      const isTime = type === "hour" || type === "minute" || type === "second" || type === "dayPeriod";

      switch (event.key) {
        case "ArrowRight":
          event.preventDefault();
          moveFocus(type, forward);
          return;
        case "ArrowLeft":
          event.preventDefault();
          moveFocus(type, -forward);
          return;
        case "ArrowUp":
        case "ArrowDown": {
          event.preventDefault();
          if (readOnly) return;
          const delta = event.key === "ArrowUp" ? 1 : -1;
          commitEditor(
            isTime
              ? stepTimeSegment(editor, type, delta, { hourCycle })
              : stepSegment(editor, type, delta, { currentYear: ctx.today.year }),
          );
          return;
        }
        case "PageUp":
        case "PageDown": {
          event.preventDefault();
          if (readOnly) return;
          const sign = event.key === "PageUp" ? 1 : -1;
          commitEditor(
            isTime
              ? stepTimeSegment(editor, type, sign * timePageStep(type), { hourCycle })
              : stepSegment(editor, type, sign * pageStep(type), { currentYear: ctx.today.year }),
          );
          return;
        }
        case "Home":
        case "End": {
          event.preventDefault();
          if (readOnly) return;
          const to = event.key === "Home" ? "min" : "max";
          commitEditor(
            isTime
              ? jumpTimeSegment(editor, type, to, hourCycle)
              : jumpSegment(editor, type, to),
          );
          return;
        }
        case "Backspace": {
          event.preventDefault();
          if (readOnly) return;
          const result = backspaceSegment(editor, type);
          commitEditor(result.state);
          if (result.moveBack) moveFocus(type, -1);
          return;
        }
        case "Delete":
          event.preventDefault();
          if (readOnly) return;
          commitEditor(clearSegment(editor, type));
          return;
        default:
          break;
      }

      if (SEPARATOR_KEYS.has(event.key)) {
        event.preventDefault();
        moveFocus(type, forward);
        return;
      }

      if (/^[0-9]$/.test(event.key)) {
        event.preventDefault();
        if (readOnly) return;
        const result = isTime
          ? typeTimeDigit(editor, type, event.key, hourCycle)
          : typeDigit(editor, type, event.key);
        if (!result.accepted) return;
        commitEditor(result.state);
        if (result.advance) moveFocus(type, forward);
        return;
      }

      if (type === "dayPeriod" && /^\p{L}$/u.test(event.key)) {
        event.preventDefault();
        if (readOnly) return;
        const result = typeDayPeriod(editor, event.key, locale, hourCycle);
        if (!result.accepted) return;
        commitEditor(result.state);
        if (result.advance) moveFocus(type, forward);
      }
    },
    [disabled, readOnly, editor, hourCycle, locale, commitEditor, moveFocus, ctx.today.year],
  );

  const renderSegments = (list: readonly Segment[], keyPrefix: string) =>
    list.map((segment, index) =>
      segment.editable ? (
        <DateTimeSegment
          key={`${keyPrefix}-${segment.type}-${index}`}
          segment={segment}
          editor={editor}
          locale={locale}
          hourCycle={hourCycle}
          dayPeriodNames={dayPeriodNames}
          messages={messages}
          disabled={disabled}
          readOnly={readOnly}
          focused={focused === segment.type}
          // Roving tabindex: one tab stop for the whole field.
          tabbable={segment.type === (focused ?? order[0])}
          className={classNames?.segment}
          register={(type, element) => {
            if (element) refs.current.set(type, element);
            else refs.current.delete(type);
          }}
          onSegmentFocus={setFocused}
          onKeyDown={(event) => onSegmentKeyDown(event, segment.type)}
        />
      ) : (
        <span
          key={`${keyPrefix}-literal-${index}`}
          data-slot="date-time-picker-literal"
          aria-hidden="true"
          className={cn("text-muted-foreground select-none", classNames?.literal)}
        >
          {segment.text}
        </span>
      ),
    );

  const boxClassName = cn(
    "flex min-w-0 items-center gap-px rounded-md border border-input bg-background px-2.5 py-2 text-sm text-foreground shadow-xs tabular-nums",
    "transition-[border-color,box-shadow] duration-motion-fast ease-motion-out",
    "has-[[data-slot=date-time-picker-segment]:focus]:border-ring has-[[data-slot=date-time-picker-segment]:focus]:ring-2 has-[[data-slot=date-time-picker-segment]:focus]:ring-ring has-[[data-slot=date-time-picker-segment]:focus]:ring-offset-2 has-[[data-slot=date-time-picker-segment]:focus]:ring-offset-background",
    "data-disabled:cursor-not-allowed data-disabled:opacity-50",
    "data-readonly:bg-muted/50",
    "data-invalid:border-destructive",
  );

  const shared = {
    "data-disabled": dataAttr(disabled),
    "data-readonly": dataAttr(readOnly),
    "data-invalid": dataAttr(ctx.validationError !== null),
    "aria-disabled": disabled || undefined,
    "aria-readonly": readOnly || undefined,
  } as const;

  if (layout === "split" && timeSegments.length > 0) {
    return (
      <div
        {...rest}
        data-slot="date-time-picker-field"
        data-layout="split"
        className={cn(
          "flex min-w-0 flex-1 items-center gap-2",
          ctx.classNames?.field,
          className,
        )}
      >
        <div
          {...shared}
          role="group"
          aria-label={messages.dateHeading}
          data-slot="date-time-picker-field-group"
          className={cn(boxClassName, classNames?.group)}
        >
          {renderSegments(dateSegments, "date")}
        </div>
        <div
          {...shared}
          role="group"
          aria-label={messages.timeHeading}
          data-slot="date-time-picker-field-group"
          className={cn(boxClassName, classNames?.group)}
        >
          {renderSegments(timeSegments, "time")}
        </div>
      </div>
    );
  }

  return (
    <div
      {...rest}
      {...shared}
      role="group"
      data-slot="date-time-picker-field"
      data-layout="combined"
      className={cn(boxClassName, "min-w-0 flex-1", ctx.classNames?.field, className)}
    >
      {renderSegments(combined, "all")}
    </div>
  );
}

/** Keys that mean "this segment is done". */
const SEPARATOR_KEYS = new Set(["/", ".", "-", ":", " ", ",", "،"]);

/** Seeds the editor's values from a date-time, keeping anything the value doesn't cover. */
function seedValues(value: PlainDateTime | null, base?: EditorState["values"]) {
  const withDate = fromPlainDate(value ? toPlainDate(value) : null, base);
  return fromPlainTime(value ? toPlainTime(value) : null, withDate);
}

/** The date half of the segment values, or null while incomplete. */
function toPlainDateFromValues(values: EditorState["values"]): PlainDate | null {
  const { year, month, day } = values;
  if (year === null || month === null || day === null) return null;
  const date = { year, month, day };
  // A day that does not exist in the month (31 February) is not a date.
  const range = getSegmentRange("day", values);
  return day >= 1 && day <= range.max ? date : null;
}

/* -------------------------------------------------------------------------------------------------
 * Segment
 * -----------------------------------------------------------------------------------------------*/

interface DateTimeSegmentProps {
  segment: Segment;
  editor: EditorState;
  locale: string | undefined;
  hourCycle: HourCycle;
  dayPeriodNames: { am: string; pm: string };
  messages: DateTimePickerMessages;
  disabled: boolean;
  readOnly: boolean;
  focused: boolean;
  tabbable: boolean;
  className?: string | undefined;
  register: (type: SegmentType, element: HTMLElement | null) => void;
  onSegmentFocus: (type: SegmentType) => void;
  onKeyDown: (event: React.KeyboardEvent) => void;
}

/**
 * One segment: a spinbutton that also raises the on-screen keyboard.
 *
 * `contentEditable="plaintext-only"` + `inputMode` is the same solution DateField reached (a
 * `role="spinbutton"` on a `<div>` never raises a mobile keyboard, so a touch user could focus a
 * segment and then had no way to type into it). Every keystroke is intercepted and
 * `preventDefault`ed, so the contentEditable region never edits itself — React owns the text.
 */
function DateTimeSegment({
  segment,
  editor,
  locale,
  hourCycle,
  dayPeriodNames,
  messages,
  disabled,
  readOnly,
  focused,
  tabbable,
  className,
  register,
  onSegmentFocus,
  onKeyDown,
}: DateTimeSegmentProps) {
  const { type } = segment;
  const isTime = type === "hour" || type === "minute" || type === "second" || type === "dayPeriod";

  const text = isTime
    ? formatTimeSegment(editor, type, {
        locale,
        hourCycle,
        placeholder: placeholderFor(type, messages),
        dayPeriodNames,
      })
    : formatSegment(editor, type, { locale, placeholder: placeholderFor(type, messages) });

  const range = isTime
    ? timeSegmentAriaRange(type, hourCycle)
    : getSegmentRange(type, editor.values);
  const valueNow = isTime
    ? timeSegmentAriaValue(editor.values, type, hourCycle)
    : (editor.values[type as keyof EditorState["values"]] ?? undefined);
  const valueText = isTime
    ? timeSegmentValueText(editor, type, hourCycle, dayPeriodNames, messages.empty)
    : segmentValueText(editor, type, locale, messages.empty);

  const empty = valueNow === undefined && !(editor.bufferSegment === type && editor.buffer !== "");

  const ref = React.useCallback(
    (element: HTMLElement | null) => register(type, element),
    [register, type],
  );

  return (
    <span
      ref={ref}
      role="spinbutton"
      tabIndex={disabled || !tabbable ? -1 : 0}
      contentEditable={disabled || readOnly ? false : "plaintext-only"}
      suppressContentEditableWarning
      inputMode={type === "dayPeriod" ? "text" : "numeric"}
      enterKeyHint="next"
      autoCorrect="off"
      autoCapitalize="none"
      spellCheck={false}
      data-slot="date-time-picker-segment"
      data-segment={type}
      data-placeholder={dataAttr(empty)}
      data-focused={dataAttr(focused)}
      aria-label={labelFor(type, messages)}
      aria-valuenow={valueNow}
      aria-valuemin={range.min}
      aria-valuemax={range.max}
      aria-valuetext={valueText}
      aria-disabled={disabled || undefined}
      aria-readonly={readOnly || undefined}
      onKeyDown={onKeyDown}
      onBeforeInput={(event: React.FormEvent<HTMLSpanElement>) => {
        // Android virtual keyboards report `key: "Unidentified"`; the character arrives here.
        event.preventDefault();
        const data = (event.nativeEvent as InputEvent).data;
        if (!data || readOnly || disabled) return;
        for (const character of data) {
          onKeyDown(syntheticKeyEvent(event.currentTarget, character));
        }
      }}
      onFocus={() => onSegmentFocus(type)}
      onPointerDown={(event) => {
        if (disabled) return;
        event.preventDefault();
        event.currentTarget.focus();
      }}
      className={cn(
        "inline-flex min-w-[1ch] cursor-default justify-center rounded-xs px-0.5",
        "caret-transparent outline-none select-none",
        "focus:bg-primary focus:text-primary-foreground",
        "data-placeholder:text-muted-foreground",
        className,
      )}
    >
      {text}
    </span>
  );
}

/** Wraps a `beforeinput` character so it can go through the same keyboard handler. */
function syntheticKeyEvent(target: HTMLElement, key: string): React.KeyboardEvent {
  let prevented = false;
  return {
    key,
    currentTarget: target,
    target,
    metaKey: false,
    ctrlKey: false,
    altKey: false,
    shiftKey: false,
    get defaultPrevented() {
      return prevented;
    },
    preventDefault() {
      prevented = true;
    },
    stopPropagation() {},
  } as unknown as React.KeyboardEvent;
}

function labelFor(type: SegmentType, messages: DateTimePickerMessages): string {
  switch (type) {
    case "year":
      return messages.year;
    case "month":
      return messages.month;
    case "day":
      return messages.day;
    case "hour":
      return messages.hour;
    case "minute":
      return messages.minute;
    case "second":
      return messages.second;
    default:
      return messages.dayPeriod;
  }
}

function placeholderFor(type: SegmentType, messages: DateTimePickerMessages): string {
  switch (type) {
    case "year":
      return messages.yearPlaceholder;
    case "month":
      return messages.monthPlaceholder;
    case "day":
      return messages.dayPlaceholder;
    case "hour":
      return messages.hourPlaceholder;
    case "minute":
      return messages.minutePlaceholder;
    case "second":
      return messages.secondPlaceholder;
    default:
      return messages.dayPeriodPlaceholder;
  }
}

/* -------------------------------------------------------------------------------------------------
 * Trigger
 * -----------------------------------------------------------------------------------------------*/

export type DateTimePickerTriggerProps = Omit<
  React.ComponentProps<"button">,
  "type" | "value"
> & {
  showLabel?: boolean;
  placeholder?: string;
};

/**
 * The button that opens the panel.
 *
 * Its accessible name carries the current value, for the same reason DatePicker's does: a button
 * that says only "Choose date and time" leaves a screen-reader user with no way to know what is
 * already chosen without hunting through the segments.
 */
export function DateTimePickerTrigger({
  showLabel = false,
  placeholder,
  className,
  children,
  onClick,
  ref,
  ...props
}: DateTimePickerTriggerProps) {
  const ctx = useDateTimePicker("DateTimePickerTrigger");
  const mergedRef = useMergedRefs<HTMLButtonElement>(ref, ctx.setTrigger);

  const spoken = ctx.reading
    ? formatFull(ctx.reading, ctx.locale, ctx.hourCycle, ctx.granularity)
    : null;
  const label = spoken
    ? ctx.messages.chooseDateTimeWithValue(spoken)
    : ctx.messages.chooseDateTime;

  return (
    <button
      {...props}
      ref={mergedRef}
      type="button"
      data-slot="date-time-picker-trigger"
      data-state={ctx.open ? "open" : "closed"}
      data-placeholder={ctx.reading ? undefined : ""}
      aria-label={label}
      aria-haspopup="dialog"
      aria-expanded={ctx.open}
      aria-controls={ctx.open ? ctx.contentId : undefined}
      disabled={props.disabled ?? ctx.disabled}
      onClick={composeEventHandlers(onClick, () => ctx.setOpen(!ctx.open))}
      className={cn(
        pickerTriggerClassName,
        showLabel
          ? "h-10 gap-2 px-3 text-sm font-medium data-[placeholder]:font-normal data-[placeholder]:text-muted-foreground"
          : "size-10 shrink-0",
        ctx.classNames?.trigger,
        className,
      )}
    >
      {children ?? (
        <>
          <CalendarClock aria-hidden="true" className="size-4 shrink-0" />
          {showLabel && (
            <span aria-hidden="true">{spoken ?? placeholder ?? ctx.messages.placeholder}</span>
          )}
        </>
      )}
    </button>
  );
}

/* -------------------------------------------------------------------------------------------------
 * Content
 * -----------------------------------------------------------------------------------------------*/

export type DateTimePickerContentProps = {
  container?: HTMLElement | null;
  dir?: "ltr" | "rtl";
  className?: string;
  classNames?: { panel?: string; backdrop?: string; dialog?: string };
  children?: React.ReactNode;
};

/**
 * The dialog: a floating panel on desktop, a modal bottom sheet on small / touch screens.
 *
 * **The mobile flow (decision).** On a sheet the calendar and a ninety-six-row time list do not fit
 * side by side, and stacking them means the time list is below the fold on every open. So the sheet
 * is a **two-step flow**: pick a date, then "Next" reveals the times with a "Back" to the calendar.
 * Each step is one screen with one job, and the already-chosen time is preserved across the step,
 * so going Back and changing the date does not lose it. On desktop both panes are visible at once
 * and there are no steps.
 */
export function DateTimePickerContent({
  container,
  dir,
  className,
  classNames,
  children,
}: DateTimePickerContentProps) {
  const ctx = useDateTimePicker("DateTimePickerContent");
  return (
    <PickerDialog
      open={ctx.open}
      onDismiss={ctx.dismiss}
      anchor={ctx.trigger}
      presentation={ctx.presentation}
      label={ctx.messages.dialogLabel}
      id={ctx.contentId}
      container={container}
      dir={dir}
      className={className}
      classNames={classNames}
    >
      {children}
    </PickerDialog>
  );
}

/* -------------------------------------------------------------------------------------------------
 * Panel layout
 * -----------------------------------------------------------------------------------------------*/

export type DateTimePickerPanesProps = React.ComponentProps<"div">;

/**
 * Side by side on desktop, one step at a time on a sheet.
 *
 * The non-visible step on a sheet is **not rendered** rather than hidden, so its contents are out
 * of the accessibility tree and out of the tab order entirely.
 */
export function DateTimePickerPanes({ className, children, ...rest }: DateTimePickerPanesProps) {
  const ctx = useDateTimePicker("DateTimePickerPanes");
  return (
    <div
      {...rest}
      data-slot="date-time-picker-panes"
      data-presentation={ctx.presentation}
      data-step={ctx.presentation === "sheet" ? ctx.step : undefined}
      className={cn("flex flex-col gap-3 sm:flex-row sm:items-start", className)}
    >
      {children}
    </div>
  );
}

/** True when this pane should render in the current presentation / step. */
function usePaneVisible(pane: "date" | "time"): boolean {
  const ctx = useDateTimePicker("DateTimePickerPane");
  if (ctx.presentation !== "sheet") return true;
  return ctx.step === pane;
}

/* -------------------------------------------------------------------------------------------------
 * Calendar
 * -----------------------------------------------------------------------------------------------*/

export interface DateTimePickerCalendarRenderProps {
  mode: "single";
  value: PlainDate | null;
  onValueChange: (value: PlainDate | null) => void;
  month: PlainDate;
  onMonthChange: (month: PlainDate) => void;
  locale: string | undefined;
  timeZone: string | undefined;
  minDate: PlainDate | null | undefined;
  maxDate: PlainDate | null | undefined;
  readOnly: boolean;
}

export interface DateTimePickerCalendarProps {
  /**
   * Renders the calendar. Spread the argument on a `<Calendar>`:
   * `<DateTimePickerCalendar>{(props) => <Calendar {...props} />}</DateTimePickerCalendar>`
   *
   * A render prop because Calendar is its own registry family and this one may not import it.
   */
  children: (props: DateTimePickerCalendarRenderProps) => React.ReactNode;
  className?: string;
}

/** The date pane. Picking a day keeps the chosen time. */
export function DateTimePickerCalendar({ children, className }: DateTimePickerCalendarProps) {
  const ctx = useDateTimePicker("DateTimePickerCalendar");
  const ref = React.useRef<HTMLDivElement>(null);
  const visible = usePaneVisible("date");
  useFocusCalendarDay(ctx.open && visible, ref);

  if (!visible) return null;

  return (
    <div
      ref={ref}
      data-slot="date-time-picker-calendar"
      className={cn(ctx.classNames?.calendar, className)}
    >
      {children({
        mode: "single",
        value: ctx.reading ? toPlainDate(ctx.reading) : null,
        onValueChange: (date) => {
          if (date) ctx.setDate(date);
          else ctx.clear();
        },
        month: ctx.month,
        onMonthChange: ctx.setMonth,
        locale: ctx.locale,
        timeZone: ctx.timeZone,
        minDate: ctx.minDateTime ? toPlainDate(ctx.minDateTime) : undefined,
        maxDate: ctx.maxDateTime ? toPlainDate(ctx.maxDateTime) : undefined,
        readOnly: ctx.readOnly,
      })}
    </div>
  );
}

/* -------------------------------------------------------------------------------------------------
 * Time list
 * -----------------------------------------------------------------------------------------------*/

export type DateTimePickerTimesProps = Omit<React.ComponentProps<"div">, "children"> & {
  /** The list's accessible name. Default the "Time" heading. */
  label?: string;
};

/**
 * The time pane: every slot of `step` on the chosen day, as a listbox.
 *
 * **In zoned mode the slots come from `generateDaySlots`**, which generates them from real
 * instants in the zone. That is the whole reason a DST day is correct here:
 *
 * - On 8 March 2026 in New York the 02:00-02:59 slots are **absent**, because those readings do not
 *   exist. A clock-stepping list would offer 2:30 and then book 1:30 or 3:30 behind the user's back.
 * - On 1 November 2026 the 01:00-01:59 slots appear **twice**, each labelled with its own
 *   abbreviation ("1:30 AM (EDT)" then "1:30 AM (EST)"), because they are two different instants an
 *   hour apart and a single "1:30 AM" row would silently pick one.
 *
 * In plain mode there is no zone and therefore no transition, so the slots are a plain clock walk.
 */
export function DateTimePickerTimes({ className, label, ...rest }: DateTimePickerTimesProps) {
  const ctx = useDateTimePicker("DateTimePickerTimes");
  const visible = usePaneVisible("time");
  const listRef = React.useRef<HTMLDivElement>(null);
  const baseId = ctx.baseId;

  const date = ctx.reading ? toPlainDate(ctx.reading) : ctx.today;

  const slots = React.useMemo<TimeSlotRow[]>(() => {
    if (ctx.zoned && ctx.timeZone !== undefined) {
      return generateDaySlots(date, ctx.timeZone, ctx.stepMs).map((slot, index) =>
        toRow(slot, index, ctx.timeZone as string),
      );
    }
    // Plain mode: a straight walk of the clock face, which cannot skip or repeat.
    const out: TimeSlotRow[] = [];
    const perDay = Math.floor((24 * MS_PER_HOUR) / ctx.stepMs);
    for (let index = 0; index < perDay; index++) {
      const ms = index * ctx.stepMs;
      out.push({
        key: `plain-${ms}`,
        time: {
          hour: Math.floor(ms / MS_PER_HOUR),
          minute: Math.floor((ms % MS_PER_HOUR) / MS_PER_MINUTE),
          second: 0,
          millisecond: 0,
        },
        epochMs: null,
        repeated: false,
        abbreviation: "",
        offsetMinutes: 0,
      });
    }
    return out;
  }, [ctx.zoned, ctx.timeZone, ctx.stepMs, date]);

  const selectedKey = React.useMemo(() => {
    if (!ctx.reading) return null;
    if (ctx.zoned && isZonedValue(ctx.displayValue)) {
      // In zoned mode the SELECTED slot is the one with the matching instant, not the matching
      // clock reading: during an overlap two rows read "1:30 AM" and only one of them is the
      // value. Comparing instants is what keeps the right row checked.
      const instant = toEpochMs(ctx.displayValue);
      return slots.find((slot) => slot.epochMs === instant)?.key ?? null;
    }
    const time = toPlainTime(ctx.reading);
    return (
      slots.find(
        (slot) =>
          slot.time.hour === time.hour &&
          slot.time.minute === time.minute &&
          slot.time.second === time.second,
      )?.key ?? null
    );
  }, [ctx.reading, ctx.displayValue, ctx.zoned, slots]);

  // Keep the selected slot in view when the pane appears: a 48-row list opened at midnight with the
  // value at 17:00 is otherwise a scroll hunt every time.
  React.useLayoutEffect(() => {
    if (!visible || !ctx.open || selectedKey === null) return;
    const frame = requestAnimationFrame(() => {
      listRef.current
        ?.querySelector(`[id="${CSS.escape(`${baseId}-slot-${selectedKey}`)}"]`)
        ?.scrollIntoView({ block: "center" });
    });
    return () => cancelAnimationFrame(frame);
  }, [visible, ctx.open, selectedKey, baseId]);

  if (!visible) return null;

  const granularity = timeGranularityOf(ctx.granularity);

  return (
    <div
      {...rest}
      ref={listRef}
      role="listbox"
      aria-label={label ?? ctx.messages.timeHeading}
      data-slot="date-time-picker-times"
      className={cn(
        "[--date-time-picker-times-width:9rem] [--date-time-picker-times-height:18rem]",
        "flex max-h-(--date-time-picker-times-height) w-full flex-col gap-0.5 overflow-y-auto overscroll-contain",
        "sm:w-(--date-time-picker-times-width) sm:border-s sm:border-border sm:ps-2",
        ctx.classNames?.times,
        className,
      )}
    >
      {slots.map((slot) => {
        const selected = slot.key === selectedKey;
        const reading = toPlainDateTime(date, slot.time);
        const blocked =
          (ctx.minDateTime !== undefined &&
            ctx.minDateTime !== null &&
            compareDateTime(reading, ctx.minDateTime) < 0) ||
          (ctx.maxDateTime !== undefined &&
            ctx.maxDateTime !== null &&
            compareDateTime(reading, ctx.maxDateTime) > 0) ||
          ctx.isDateTimeUnavailable?.(reading) === true;

        const text = formatTime(slot.time, {
          locale: ctx.locale,
          hourCycle: ctx.hourCycle,
          granularity,
        });
        // Only the repeats carry their abbreviation: labelling every row would be noise, and the
        // ambiguity is only real for the hour that happened twice.
        const visibleText = slot.repeated
          ? ctx.messages.repeatedSlot(text, slot.abbreviation)
          : text;

        return (
          <button
            key={slot.key}
            type="button"
            role="option"
            id={`${baseId}-slot-${slot.key}`}
            data-slot="date-time-picker-time"
            data-state={selected ? "selected" : "unselected"}
            data-repeated={dataAttr(slot.repeated)}
            aria-selected={selected}
            disabled={blocked || ctx.disabled || ctx.readOnly}
            onClick={() => {
              // An exact instant beats a wall clock whenever we have one: it pins which side of an
              // overlap the user clicked, which `setTime` alone could not express.
              if (slot.epochMs !== null) ctx.chooseInstant(slot.epochMs);
              else ctx.setTime(slot.time);
            }}
            className={cn(
              "w-full shrink-0 rounded-md px-3 py-1.5 text-start text-sm tabular-nums outline-none transition-colors duration-motion-fast ease-motion-out",
              "hover:bg-accent hover:text-accent-foreground",
              "focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
              "data-[state=selected]:bg-primary data-[state=selected]:text-primary-foreground data-[state=selected]:hover:bg-primary",
              "disabled:pointer-events-none disabled:opacity-40",
            )}
          >
            {visibleText}
          </button>
        );
      })}
    </div>
  );
}

interface TimeSlotRow {
  key: string;
  time: PlainTime;
  /** The exact instant, in zoned mode. Null in plain mode, where there is none. */
  epochMs: number | null;
  repeated: boolean;
  abbreviation: string;
  offsetMinutes: number;
}

function toRow(slot: DaySlot, index: number, timeZone: string): TimeSlotRow {
  return {
    key: `${slot.epochMs}-${index}`,
    time: toPlainTime(slot.dateTime),
    epochMs: slot.epochMs,
    repeated: slot.repeated,
    abbreviation: getTimeZoneName(slot.epochMs, timeZone, { style: "short" }),
    offsetMinutes: slot.offsetMinutes,
  };
}

/* -------------------------------------------------------------------------------------------------
 * DST notice / choice / error
 * -----------------------------------------------------------------------------------------------*/

export type DateTimePickerNoticeProps = React.ComponentProps<"div">;

/**
 * The inline report of what the zone engine had to do: the gap notice, the overlap choice, or the
 * validation error from `disambiguation: "reject"`.
 *
 * **This part is the hard requirement of the whole date/time block.** A DST transition must never
 * silently produce a wrong time, so whenever `ToInstantResult.ambiguity` is anything but `"none"`
 * something visible says so, right next to the field, in a polite live region that exists from the
 * first render (so it is announced when it appears, not re-announced on load).
 *
 * The error case is `role="alert"` rather than polite, because the value is `null` and the user
 * cannot proceed — that is a different urgency from "we used 3:30 instead".
 */
export function DateTimePickerNotice({ className, ...rest }: DateTimePickerNoticeProps) {
  const ctx = useDateTimePicker("DateTimePickerNotice");
  const { resolution, messages, locale, hourCycle, granularity, timeZone, validationError } = ctx;

  const isRejection =
    ctx.disambiguation === "reject" && resolution !== null && resolution.epochMs === null;

  // The reject error lives here as an alert, not in the polite region.
  if (isRejection && validationError) {
    return (
      <div
        {...rest}
        role="alert"
        data-slot="date-time-picker-notice"
        data-kind={resolution.ambiguity}
        data-state="error"
        className={cn("text-sm text-destructive", ctx.classNames?.notice, className)}
      >
        {validationError}
      </div>
    );
  }

  const zoneName = timeZone === undefined ? "" : zoneLabel(timeZone);
  const timeOptions = { locale, hourCycle, granularity: timeGranularityOf(granularity) } as const;

  let body: React.ReactNode = null;
  let kind: string | undefined;

  if (resolution?.ambiguity === "gap" && resolution.dateTime) {
    kind = "gap";
    // The reading the user ASKED for is the resolved one shifted back by the gap, which is what
    // `gapMs` is for. Showing only "using 3:30" without naming the 2:30 they typed would leave
    // them wondering whether they mis-clicked.
    const used = toPlainTime(resolution.dateTime);
    const asked = shiftTime(used, -resolution.gapMs);
    body = messages.gapNotice(
      formatTime(asked, timeOptions),
      formatDateLabel(toPlainDate(resolution.dateTime), locale),
      zoneName,
      formatTime(used, timeOptions),
    );
  } else if (resolution?.ambiguity === "overlap" && resolution.candidates.length > 1) {
    kind = "overlap";
    const current = isZonedValue(ctx.displayValue) ? toEpochMs(ctx.displayValue) : null;
    body = (
      <>
        <span data-slot="date-time-picker-notice-text">
          {messages.overlapPrompt(
            formatTime(
              toPlainTime(resolution.dateTime ?? { ...ctx.today, ...MIDNIGHT }),
              timeOptions,
            ),
          )}
        </span>
        <span className="mt-1 flex flex-wrap gap-2">
          {resolution.candidates.map((candidate) => {
            const zone = timeZone as string;
            const abbreviation = getTimeZoneName(candidate, zone, { locale, style: "short" });
            const offset = formatOffset(getOffset(candidate, zone), { utcPrefix: true });
            const time = formatTime(toPlainTime(fromInstant(candidate, zone).dateTime), timeOptions);
            return (
              <button
                key={candidate}
                type="button"
                data-slot="date-time-picker-overlap-choice"
                data-state={current === candidate ? "selected" : "unselected"}
                aria-pressed={current === candidate}
                onClick={() => ctx.chooseInstant(candidate)}
                className={cn(
                  pickerButtonClassName,
                  "h-7 text-xs",
                  current === candidate &&
                    "border-primary bg-primary text-primary-foreground hover:bg-primary/90 hover:text-primary-foreground",
                )}
              >
                {messages.overlapOption(time, abbreviation, offset)}
              </button>
            );
          })}
        </span>
      </>
    );
  }

  return (
    <div
      {...rest}
      role="status"
      aria-live="polite"
      data-slot="date-time-picker-notice"
      data-kind={kind}
      data-state={kind === undefined ? "idle" : kind}
      className={cn(
        body === null ? "sr-only" : "flex flex-col text-sm text-muted-foreground",
        ctx.classNames?.notice,
        className,
      )}
    >
      {body}
    </div>
  );
}

/** A clock reading shifted by a signed number of milliseconds, wrapping within the day. */
function shiftTime(time: PlainTime, ms: number): PlainTime {
  const DAY = 24 * MS_PER_HOUR;
  const total =
    ((time.hour * MS_PER_HOUR + time.minute * MS_PER_MINUTE + time.second * 1000 + ms) % DAY + DAY) %
    DAY;
  return {
    hour: Math.floor(total / MS_PER_HOUR),
    minute: Math.floor((total % MS_PER_HOUR) / MS_PER_MINUTE),
    second: Math.floor((total % MS_PER_MINUTE) / 1000),
    millisecond: total % 1000,
  };
}

/* -------------------------------------------------------------------------------------------------
 * Local-time preview
 * -----------------------------------------------------------------------------------------------*/

export type DateTimePickerLocalPreviewProps = React.ComponentProps<"p">;

/**
 * "= 7:30 PM your time", under the field, when the viewer's zone differs from the value's.
 *
 * The line that makes a cross-zone picker usable. "14:00 Asia/Kolkata" is correct and useless to
 * someone in London deciding whether they can make the meeting; the local equivalent is the number
 * they will actually act on. Rendered only in zoned mode and only when the zones genuinely differ,
 * so it never states the obvious.
 */
export function DateTimePickerLocalPreview({
  className,
  ...rest
}: DateTimePickerLocalPreviewProps) {
  const ctx = useDateTimePicker("DateTimePickerLocalPreview");
  const value = ctx.displayValue;
  if (!ctx.showLocalPreview || !ctx.zoned || !isZonedValue(value)) return null;

  const localZone = getLocalTimeZone();
  if (localZone === value.timeZone) return null;

  const local = withTimeZone(value, localZone);
  const text = formatFull(local.dateTime, ctx.locale, ctx.hourCycle, ctx.granularity);

  return (
    <p
      {...rest}
      data-slot="date-time-picker-preview"
      data-local-zone={localZone}
      className={cn("text-xs text-muted-foreground", ctx.classNames?.preview, className)}
    >
      {ctx.messages.localPreview(text)}
    </p>
  );
}

/* -------------------------------------------------------------------------------------------------
 * Footer
 * -----------------------------------------------------------------------------------------------*/

export type DateTimePickerFooterProps = React.ComponentProps<"div"> & {
  showNow?: boolean;
  showClear?: boolean;
};

/** Now / Clear, the sheet's Back / Next, and Apply / Cancel in draft mode. */
export function DateTimePickerFooter({
  showNow = true,
  showClear = true,
  className,
  children,
  ...rest
}: DateTimePickerFooterProps) {
  const ctx = useDateTimePicker("DateTimePickerFooter");
  const twoStep = ctx.presentation === "sheet" && ctx.granularity !== "day";

  return (
    <div
      {...rest}
      data-slot="date-time-picker-footer"
      className={cn(
        "mt-3 flex items-center justify-between gap-2 border-t border-border pt-3",
        ctx.classNames?.footer,
        className,
      )}
    >
      {children ?? (
        <>
          <div className="flex gap-2">
            {showNow && (
              <button
                type="button"
                data-slot="date-time-picker-now"
                disabled={ctx.disabled || ctx.readOnly}
                onClick={ctx.setNow}
                className={pickerButtonClassName}
              >
                {ctx.messages.now}
              </button>
            )}
            {showClear && (
              <button
                type="button"
                data-slot="date-time-picker-clear"
                disabled={ctx.disabled || ctx.readOnly}
                onClick={ctx.clear}
                className={pickerButtonClassName}
              >
                {ctx.messages.clear}
              </button>
            )}
          </div>

          <div className="flex gap-2">
            {twoStep && ctx.step === "time" && (
              <button
                type="button"
                data-slot="date-time-picker-back"
                onClick={() => ctx.setStep("date")}
                className={pickerButtonClassName}
              >
                {ctx.messages.back}
              </button>
            )}
            {twoStep && ctx.step === "date" && (
              <button
                type="button"
                data-slot="date-time-picker-next"
                onClick={() => ctx.setStep("time")}
                className={pickerPrimaryButtonClassName}
              >
                {ctx.messages.next}
              </button>
            )}
            {ctx.draft && (
              <>
                <button
                  type="button"
                  data-slot="date-time-picker-cancel"
                  onClick={ctx.cancelDraft}
                  className={pickerButtonClassName}
                >
                  {ctx.messages.cancel}
                </button>
                <button
                  type="button"
                  data-slot="date-time-picker-apply"
                  onClick={ctx.applyDraft}
                  className={pickerPrimaryButtonClassName}
                >
                  {ctx.messages.apply}
                </button>
              </>
            )}
          </div>
        </>
      )}
    </div>
  );
}

/* -------------------------------------------------------------------------------------------------
 * Shared helpers for the variants
 * -----------------------------------------------------------------------------------------------*/

export {
  clampDateTime,
  compareDateTime,
  formatFull as formatDateTimeLabel,
  parseISODateTime,
  parseRFC9557,
  toISODate,
  toPlainDateTime,
  timeGranularityOf,
};
export type { Disambiguation, PlainDateTime, PlainTime, ZonedDateTime };
