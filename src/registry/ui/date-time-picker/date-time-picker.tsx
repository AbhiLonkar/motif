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
import { fromInstant, getLocalTimeZone } from "@/lib/timezone";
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
 * A date **and** a time, as a wall-clock reading.
 *
 * ## The value is a `PlainDateTime`
 *
 * The value is a **wall clock** — "9am on the 8th", whatever 9am is where the reader is — with no
 * zone and no offset. That is the right shape for a reminder, a local alarm or a store's opening
 * hour. A wall clock is never ambiguous, so there is no DST gap or overlap to resolve here, and
 * the time list is a straight walk of the clock face.
 *
 * Something that happens at one exact moment for people in several places (a meeting, a deadline)
 * is an instant, not a reading: build that from `@/lib/timezone` (`zonedFrom`, `toInstant`), which
 * reports gaps and overlaps rather than guessing.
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
  /** Range validation. */
  beforeMin: (min: string) => string;
  afterMax: (max: string) => string;
  unavailable: string;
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
  beforeMin: (min) => `Must be ${min} or later.`,
  afterMax: (max) => `Must be ${max} or earlier.`,
  unavailable: "That time is not available.",
};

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
  value: PlainDateTime | null;
  /** The draft while editing, else the value: what the field and panel show. */
  displayValue: PlainDateTime | null;
  /** The same as `displayValue`: the wall-clock reading the field and panel show. */
  reading: PlainDateTime | null;
  setReading: (reading: PlainDateTime | null) => void;
  /** Keep the date, change the time (what a slot click does). */
  setTime: (time: PlainTime) => void;
  /** Keep the time, change the date (what a calendar click does). */
  setDate: (date: PlainDate) => void;
  clear: () => void;
  setNow: () => void;
  draft: boolean;
  applyDraft: () => void;
  cancelDraft: () => void;
  month: PlainDate;
  setMonth: (month: PlainDate) => void;
  today: PlainDate;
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
  value?: PlainDateTime | null;
  defaultValue?: PlainDateTime | null;
  onValueChange?: (value: PlainDateTime | null) => void;

  open?: boolean;
  defaultOpen?: boolean;
  onOpenChange?: (open: boolean) => void;

  locale?: string;
  hourCycle?: HourCycle;
  /** How many segments the field shows and how fine the time list is. Default "minute". */
  granularity?: DateTimeGranularity;
  /** Field layout: one run of segments, or separate date and time groups. Default "combined". */
  layout?: DateTimePickerLayout;
  /** Minutes between time slots. Default 30 at minute granularity, 60 at hour. */
  step?: number;

  /** Bounds, as wall clocks. */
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
  /** Submits the value in a hidden input as an ISO date-time ("2026-12-08T09:00"). */
  name?: string;
  form?: string;

  messages?: Partial<DateTimePickerMessages>;
  className?: string;
  classNames?: SlotClassNames<DateTimePickerSlot>;
  children?: React.ReactNode;
}

export type DateTimePickerSlot = "field" | "trigger" | "calendar" | "times" | "footer";

export function DateTimePicker({
  value: valueProp,
  defaultValue,
  onValueChange,
  open: openProp,
  defaultOpen,
  onOpenChange,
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
  messages: messagesProp,
  className,
  classNames,
  children,
}: DateTimePickerProps) {
  const localeConfig = useLocale();
  const locale = localeProp ?? localeConfig.locale;
  const messages = useMessages(DEFAULT_DATE_TIME_PICKER_MESSAGES, messagesProp);
  const baseId = React.useId();
  const resolvedPresentation = usePresentation(presentation);
  const hourCycle = hourCycleProp ?? localeConfig.hourCycle ?? getHourCycle(locale);

  const field = useFieldContext();
  const disabled = disabledProp || (field?.disabled ?? false);
  const readOnly = readOnlyProp || (field?.readOnly ?? false);

  const [value, setValueState] = useControllableState<PlainDateTime | null>({
    value: valueProp,
    defaultValue: defaultValue ?? null,
    onChange: onValueChange,
  });

  const stepMs = React.useMemo(() => {
    if (typeof step === "number" && Number.isFinite(step) && step > 0) {
      return Math.round(step) * MS_PER_MINUTE;
    }
    if (granularity === "hour") return MS_PER_HOUR;
    if (granularity === "second") return MS_PER_MINUTE;
    return 30 * MS_PER_MINUTE;
  }, [step, granularity]);

  const monthAnchor = React.useCallback(
    (current: PlainDateTime | null) =>
      current ? toPlainDate(current) : startOfMonth(todayOf()),
    [],
  );

  const state = usePickerState<PlainDateTime | null>({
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
  });

  const reading = state.displayValue;

  /**
   * The single funnel: the field, the calendar, the time list and the Now button all commit
   * through here.
   */
  const commit = React.useCallback(
    (next: PlainDateTime | null) => {
      if (readOnly || disabled) return;
      state.change(next);
    },
    [readOnly, disabled, state],
  );

  const setReading = React.useCallback((next: PlainDateTime | null) => commit(next), [commit]);

  const setTime = React.useCallback(
    (time: PlainTime) => {
      // Selecting a time KEEPS the chosen date; with no date yet, today's.
      const base = reading ? toPlainDate(reading) : todayOf();
      commit(toPlainDateTime(base, time));
    },
    [reading, commit],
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
    commit(fromInstant(Date.now(), getLocalTimeZone()).dateTime);
  }, [commit]);

  const clear = React.useCallback(() => {
    state.change(null);
  }, [state]);

  const [step_, setStep] = React.useState<"date" | "time">("date");
  React.useEffect(() => {
    if (!state.open) setStep("date");
  }, [state.open]);

  const [trigger, setTrigger] = React.useState<HTMLElement | null>(null);

  /* ---- validation ---- */

  const validationError = React.useMemo(() => {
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
    reading,
    minDateTime,
    maxDateTime,
    isDateTimeUnavailable,
    messages,
    locale,
    hourCycle,
    granularity,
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
    clear,
    setNow,
    draft,
    applyDraft: state.applyDraft,
    cancelDraft: state.cancelDraft,
    month: state.month,
    setMonth: state.setMonth,
    today: state.today,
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
    return toISODateTime(value, { precision: granularity === "second" ? "second" : "minute" });
  }, [value, granularity]);

  return (
    <DateTimePickerContext value={context}>
      <div
        data-slot="date-time-picker"
        data-state={state.open ? "open" : "closed"}
        data-disabled={dataAttr(disabled)}
        data-invalid={dataAttr(validationError !== null)}
        className={cn("relative flex w-full min-w-0 flex-col gap-1", className)}
      >
        <div className="flex w-full min-w-0 items-center gap-2">{children}</div>

        {name !== undefined && (
          <input
            type="hidden"
            data-slot="date-time-picker-input"
            name={name}
            form={form}
            value={primaryValue}
            disabled={disabled || undefined}
            required={requiredProp || undefined}
          />
        )}
      </div>
    </DateTimePickerContext>
  );
}

/** The host's `today`, for the initial month anchor and a time picked before any date. */
function todayOf(): PlainDate {
  return toPlainDate(fromInstant(Date.now(), getLocalTimeZone()).dateTime);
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
 * The value is a wall clock with no zone and therefore no transition, so the slots are a plain
 * clock walk.
 */
export function DateTimePickerTimes({ className, label, ...rest }: DateTimePickerTimesProps) {
  const ctx = useDateTimePicker("DateTimePickerTimes");
  const visible = usePaneVisible("time");
  const listRef = React.useRef<HTMLDivElement>(null);
  const baseId = ctx.baseId;

  const date = ctx.reading ? toPlainDate(ctx.reading) : ctx.today;

  const slots = React.useMemo<TimeSlotRow[]>(() => {
    // A straight walk of the clock face: a wall clock has no zone, so nothing is skipped or
    // repeated.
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
      });
    }
    return out;
  }, [ctx.stepMs]);

  const selectedKey = React.useMemo(() => {
    if (!ctx.reading) return null;
    const time = toPlainTime(ctx.reading);
    return (
      slots.find(
        (slot) =>
          slot.time.hour === time.hour &&
          slot.time.minute === time.minute &&
          slot.time.second === time.second,
      )?.key ?? null
    );
  }, [ctx.reading, slots]);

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

        return (
          <button
            key={slot.key}
            type="button"
            role="option"
            id={`${baseId}-slot-${slot.key}`}
            data-slot="date-time-picker-time"
            data-state={selected ? "selected" : "unselected"}
            aria-selected={selected}
            disabled={blocked || ctx.disabled || ctx.readOnly}
            onClick={() => ctx.setTime(slot.time)}
            className={cn(
              "w-full shrink-0 rounded-md px-3 py-1.5 text-start text-sm tabular-nums outline-none transition-colors duration-motion-fast ease-motion-out",
              "hover:bg-accent hover:text-accent-foreground",
              "focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
              "data-[state=selected]:bg-primary data-[state=selected]:text-primary-foreground data-[state=selected]:hover:bg-primary",
              "disabled:pointer-events-none disabled:opacity-40",
            )}
          >
            {text}
          </button>
        );
      })}
    </div>
  );
}

interface TimeSlotRow {
  key: string;
  time: PlainTime;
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
  toISODate,
  toPlainDateTime,
  timeGranularityOf,
};
export type { PlainDateTime, PlainTime };
