import * as React from "react";
import { X } from "lucide-react";
import { cn } from "@/lib/utils";
import { composeEventHandlers, dataAttr, type SlotClassNames } from "@/lib/compose";
import { useControllableState } from "@/lib/use-controllable-state";
import { useMergedRefs } from "@/lib/use-merged-refs";
import { useFieldControl } from "@/lib/use-field";
import { useLocale, useMessages } from "@/lib/locale";
import {
  EMPTY_EDITOR,
  backspaceSegment,
  buildSegments,
  clearSegment,
  editableSegments,
  expandTwoDigitYear,
  formatSegment,
  fromPlainDate,
  getSegmentRange,
  isDateComplete,
  jumpSegment,
  needsYearExpansion,
  pageStep,
  parsePastedDate,
  segmentValueText,
  stepSegment,
  toPlainDate as dateFromSegments,
  typeDigit,
  typeMonthName,
  type CenturyWindow,
  type EditorState,
  type Segment,
  type SegmentType,
} from "@/lib/date-segments";
import { today as todayIn } from "@/lib/date";
import {
  compareDateTime,
  isEqualDateTime,
  isOnStep,
  parseISODateTime,
  toISODateTime,
  toPlainDateTime,
  toPlainTime as timeOfDateTime,
  type PlainDateTime,
  type TimeGranularity,
} from "@/lib/datetime";
import {
  getDateTimeSeparator,
  getDayPeriodNames,
  getHourCycle,
  formatTime,
  type HourCycle,
} from "@/lib/time-locale";
import {
  formatTimeSegment,
  buildTimeSegments,
  fromPlainTime,
  isTimeComplete,
  isTimeSegment,
  joinSegments,
  jumpTimeSegment,
  parsePastedTime,
  stepToMs,
  stepTimeSegment,
  timePageStep,
  timeSegmentAriaRange,
  timeSegmentAriaValue,
  timeSegmentValueText,
  toPlainTime as timeFromSegments,
  typeDayPeriod,
  typeTimeDigit,
} from "@/lib/time-segments";
import { timeFieldVariants, type TimeFieldSize } from "./time-field";

/* -------------------------------------------------------------------------------------------------
 * Messages
 * -----------------------------------------------------------------------------------------------*/

export interface DateTimeFieldMessages {
  year: string;
  month: string;
  day: string;
  hour: string;
  minute: string;
  second: string;
  dayPeriod: string;
  yearPlaceholder: string;
  monthPlaceholder: string;
  dayPlaceholder: string;
  hourPlaceholder: string;
  minutePlaceholder: string;
  secondPlaceholder: string;
  dayPeriodPlaceholder: string;
  empty: string;
  clear: string;
  invalidDate: string;
  valueBeforeMin: (min: string) => string;
  valueAfterMax: (max: string) => string;
  valueOffStep: (minutes: number) => string;
  valueUnavailable: string;
  pasteNotUnderstood: string;
  pasteApplied: (value: string) => string;
}

export const DEFAULT_DATE_TIME_FIELD_MESSAGES: DateTimeFieldMessages = {
  year: "Year",
  month: "Month",
  day: "Day",
  hour: "Hour",
  minute: "Minute",
  second: "Second",
  dayPeriod: "AM/PM",
  yearPlaceholder: "yyyy",
  monthPlaceholder: "mm",
  dayPlaceholder: "dd",
  hourPlaceholder: "hh",
  minutePlaceholder: "mm",
  secondPlaceholder: "ss",
  dayPeriodPlaceholder: "--",
  empty: "Empty",
  clear: "Clear date and time",
  invalidDate: "That date does not exist.",
  valueBeforeMin: (min) => `Must be ${min} or later.`,
  valueAfterMax: (max) => `Must be ${max} or earlier.`,
  valueOffStep: (minutes) => `Choose a time in ${minutes}-minute steps.`,
  valueUnavailable: "That date and time is not available.",
  pasteNotUnderstood: "Could not read that date and time.",
  pasteApplied: (value) => `${value} entered.`,
};

/* -------------------------------------------------------------------------------------------------
 * Props
 * -----------------------------------------------------------------------------------------------*/

export type DateTimeFieldSlot = "segment" | "literal" | "clear" | "segments";

export interface DateTimeFieldValidation {
  error: string | null;
  invalidDate: boolean;
  outOfRange: boolean;
  offStep: boolean;
  unavailable: boolean;
}

const VALID: DateTimeFieldValidation = {
  error: null,
  invalidDate: false,
  outOfRange: false,
  offStep: false,
  unavailable: false,
};

type DateTimeFieldOwnProps = {
  value?: PlainDateTime | null;
  defaultValue?: PlainDateTime | null;
  /** Fires only when a *complete, in-range* date-time is entered or cleared. */
  onValueChange?: (value: PlainDateTime | null) => void;
  onPartialChange?: (values: EditorState["values"]) => void;
  onValidationChange?: (validation: DateTimeFieldValidation) => void;

  /** How precise the time half is. "minute" (default) shows hour + minute. */
  granularity?: TimeGranularity;
  hourCycle?: HourCycle;
  locale?: string;
  timeZone?: string;
  /** Show the month as "December" / "Dec" instead of digits. Default "digits". */
  monthStyle?: "digits" | "short" | "long";

  minDateTime?: PlainDateTime | null;
  maxDateTime?: PlainDateTime | null;
  /** Minutes between allowed times, measured from midnight. */
  step?: number;
  isValueUnavailable?: (value: PlainDateTime) => boolean;
  validate?: (value: PlainDateTime) => string | null | undefined;

  /** See TimeField's `carry`. Default false, for the same reason. */
  carry?: boolean;
  /** How a 1-2 digit year expands on blur. Default 80 back / 20 forward. */
  centuryWindow?: CenturyWindow;

  size?: TimeFieldSize | null;
  disabled?: boolean;
  readOnly?: boolean;
  required?: boolean;
  invalid?: boolean;
  valid?: boolean;
  clearable?: boolean;

  /** Submits "YYYY-MM-DDTHH:mm" in a hidden input. */
  name?: string;
  form?: string;

  messages?: Partial<DateTimeFieldMessages>;
  classNames?: SlotClassNames<DateTimeFieldSlot>;
  ref?: React.Ref<DateTimeFieldHandle>;
};

export type DateTimeFieldProps = Omit<
  React.ComponentProps<"div">,
  "defaultValue" | "onChange" | "ref"
> &
  DateTimeFieldOwnProps;

export interface DateTimeFieldHandle {
  focus: () => void;
  blur: () => void;
  element: HTMLElement | null;
}

/* -------------------------------------------------------------------------------------------------
 * DateTimeField
 * -----------------------------------------------------------------------------------------------*/

/**
 * Date segments and time segments in **one** row of spinbuttons.
 *
 * Not two fields side by side: the whole point is that "8 December 2026, 2:30 PM" is one value,
 * so â†/â†’ run straight through from the year into the hour, Tab leaves the lot in one stop, and a
 * paste fills both halves at once. The segment list is literally the date list, the locale's own
 * date/time separator (`getDateTimeSeparator` â€” ", " in en-US, " " in de-DE), and the time list,
 * joined by `joinSegments`. Everything else â€” navigation, Backspace, the buffer, the ARIA â€” is the
 * same engine both halves already use, which is why this file is mostly dispatch.
 *
 * The one real decision is which engine a keystroke goes to, and that is `isTimeSegment(type)`.
 */
export function DateTimeField({
  value: valueProp,
  defaultValue,
  onValueChange,
  onPartialChange,
  onValidationChange,
  granularity = "minute",
  hourCycle: hourCycleProp,
  locale: localeProp,
  timeZone: timeZoneProp,
  monthStyle = "digits",
  minDateTime,
  maxDateTime,
  step,
  isValueUnavailable,
  validate,
  carry = false,
  centuryWindow,
  size,
  disabled: disabledProp,
  readOnly: readOnlyProp,
  required: requiredProp,
  invalid: invalidProp,
  valid: validProp,
  clearable = false,
  name,
  form,
  messages: messagesProp,
  classNames,
  className,
  ref,
  ...rest
}: DateTimeFieldProps) {
  const localeConfig = useLocale();
  const locale = localeProp ?? localeConfig.locale;
  const timeZone = timeZoneProp ?? localeConfig.timeZone;
  const messages = useMessages(DEFAULT_DATE_TIME_FIELD_MESSAGES, messagesProp);

  const hourCycle = React.useMemo<HourCycle>(
    () => hourCycleProp ?? localeConfig.hourCycle ?? getHourCycle(locale),
    [hourCycleProp, localeConfig.hourCycle, locale],
  );
  const dayPeriodNames = React.useMemo(() => getDayPeriodNames(locale), [locale]);

  const [value, setValue] = useControllableState<PlainDateTime | null>({
    value: valueProp,
    defaultValue: defaultValue ?? null,
    onChange: onValueChange,
  });

  const { field, props: fieldProps } = useFieldControl({
    ...rest,
    name,
    disabled: disabledProp,
    readOnly: readOnlyProp,
    required: requiredProp,
    "aria-invalid": rest["aria-invalid"] ?? (invalidProp ? true : undefined),
  });
  const resolvedName = fieldProps.name;
  const disabled = fieldProps.disabled ?? false;
  const readOnly = fieldProps.readOnly ?? false;
  const required = fieldProps.required ?? false;

  const control = field?.control;
  const bound =
    control && valueProp === undefined && onValueChange === undefined && defaultValue === undefined
      ? control
      : null;
  const effectiveValue = bound ? readBoundDateTime(bound.value) : value;

  const segments = React.useMemo(
    () =>
      joinSegments(
        buildSegments({ locale, monthStyle }),
        buildTimeSegments({ locale, hourCycle, granularity }),
        getDateTimeSeparator(locale, hourCycle),
      ),
    [locale, monthStyle, hourCycle, granularity],
  );
  const order = React.useMemo(() => editableSegments(segments), [segments]);

  const [editor, setEditor] = React.useState<EditorState>(() => ({
    ...EMPTY_EDITOR,
    values: loadDateTime(effectiveValue ?? null),
  }));
  const lastSyncedValue = React.useRef<PlainDateTime | null>(effectiveValue ?? null);

  if (!isEqualDateTime(lastSyncedValue.current, effectiveValue ?? null)) {
    lastSyncedValue.current = effectiveValue ?? null;
    setEditor((current) => ({ ...current, values: loadDateTime(effectiveValue ?? null, current.values) }));
  }

  const [focusedSegment, setFocusedSegment] = React.useState<SegmentType | null>(null);
  const [announcement, setAnnouncement] = React.useState("");
  const segmentRefs = React.useRef(new Map<SegmentType, HTMLElement>());
  const groupRef = React.useRef<HTMLDivElement>(null);

  const today = React.useMemo(() => todayIn(timeZone), [timeZone]);
  const stepMs = React.useMemo(() => stepToMs(step, granularity), [step, granularity]);
  const minuteStep = step !== undefined && Number.isFinite(step) && step > 0 ? Math.round(step) : 1;

  /* ---- validation ---- */

  const validation = React.useMemo<DateTimeFieldValidation>(() => {
    const complete = isDateComplete(editor.values) && isTimeComplete(editor.values, granularity);
    if (!complete) return VALID;
    const current = readEditor(editor, granularity);
    if (!current) return { ...VALID, invalidDate: true, error: messages.invalidDate };

    if (minDateTime && compareDateTime(current, minDateTime) < 0) {
      return {
        ...VALID,
        outOfRange: true,
        error: messages.valueBeforeMin(formatDateTime(minDateTime, locale, hourCycle, granularity)),
      };
    }
    if (maxDateTime && compareDateTime(current, maxDateTime) > 0) {
      return {
        ...VALID,
        outOfRange: true,
        error: messages.valueAfterMax(formatDateTime(maxDateTime, locale, hourCycle, granularity)),
      };
    }
    if (step !== undefined && !isOnStep(timeOfDateTime(current), stepMs)) {
      return { ...VALID, offStep: true, error: messages.valueOffStep(minuteStep) };
    }
    if (isValueUnavailable?.(current)) {
      return { ...VALID, unavailable: true, error: messages.valueUnavailable };
    }
    const custom = validate?.(current);
    if (custom) return { ...VALID, error: custom };
    return VALID;
  }, [
    editor,
    granularity,
    messages,
    minDateTime,
    maxDateTime,
    step,
    stepMs,
    minuteStep,
    isValueUnavailable,
    validate,
    locale,
    hourCycle,
  ]);

  const lastValidation = React.useRef<DateTimeFieldValidation | null>(null);
  React.useEffect(() => {
    const previous = lastValidation.current;
    if (previous && previous.error === validation.error) return;
    lastValidation.current = validation;
    onValidationChange?.(validation);
  }, [validation, onValidationChange]);

  /* ---- committing ---- */

  const commit = React.useCallback(
    (next: EditorState) => {
      setEditor(next);
      onPartialChange?.(next.values);
      const current = readEditor(next, granularity);
      const settled =
        current &&
        !(minDateTime && compareDateTime(current, minDateTime) < 0) &&
        !(maxDateTime && compareDateTime(current, maxDateTime) > 0)
          ? current
          : null;
      if (isEqualDateTime(settled, lastSyncedValue.current)) return;
      lastSyncedValue.current = settled;
      if (bound) {
        bound.setValue(
          settled ? toISODateTime(settled, { precision: granularity === "second" ? "second" : "minute" }) : "",
        );
      } else {
        setValue(settled);
      }
    },
    [onPartialChange, granularity, minDateTime, maxDateTime, bound, setValue],
  );

  /* ---- focus movement ---- */

  // `moveFocus` runs *during* a keystroke that has already produced a newer editor, so it reads
  // the latest state and committer through refs rather than closing over the render's copies.
  const editorRef = React.useRef(editor);
  const commitRef = React.useRef(commit);
  React.useEffect(() => {
    editorRef.current = editor;
    commitRef.current = commit;
  });

  const focusSegment = React.useCallback((type: SegmentType) => {
    segmentRefs.current.get(type)?.focus();
  }, []);

  /**
   * The current editor, with a 1-2 digit year expanded against the century window.
   *
   * DateField can do this on blur alone, because in every locale the year is the last date
   * segment and its buffer therefore survives until focus leaves the field. Here the year sits in
   * the MIDDLE of the row, so typing on into the hour would replace the buffer and the expansion
   * would never run â€” hence it also happens the moment focus leaves the year.
   */
  const expandYear = React.useCallback(
    (state: EditorState): EditorState => {
      if (!needsYearExpansion(state.buffer, state.bufferSegment) || state.values.year === null) {
        return state;
      }
      return {
        ...state,
        values: {
          ...state.values,
          year: expandTwoDigitYear(state.values.year, today.year, centuryWindow),
        },
      };
    },
    [today.year, centuryWindow],
  );

  const moveFocus = React.useCallback(
    (from: SegmentType, delta: number) => {
      const index = order.indexOf(from);
      const next = order[index + delta];
      if (!next) return;
      if (from === "year") {
        const expanded = expandYear(editorRef.current);
        if (expanded !== editorRef.current) {
          commitRef.current({ ...expanded, buffer: "", bufferSegment: null });
        }
      }
      focusSegment(next);
    },
    [order, focusSegment, expandYear],
  );

  const registerSegment = React.useCallback((type: SegmentType, element: HTMLElement | null) => {
    if (element) segmentRefs.current.set(type, element);
    else segmentRefs.current.delete(type);
  }, []);

  const handle = React.useMemo<DateTimeFieldHandle>(
    () => ({
      focus: () => {
        const first = order[0];
        if (first) segmentRefs.current.get(first)?.focus();
      },
      blur: () => {
        const active = document.activeElement;
        if (active instanceof HTMLElement && groupRef.current?.contains(active)) active.blur();
      },
      get element() {
        const first = order[0];
        return (first ? segmentRefs.current.get(first) : null) ?? groupRef.current;
      },
    }),
    [order],
  );

  React.useImperativeHandle(ref, () => handle, [handle]);

  const boundRefCallback = React.useCallback(
    (node: HTMLElement | null) => {
      bound?.ref(node);
    },
    [bound],
  );
  const mergedGroupRef = useMergedRefs<HTMLDivElement>(groupRef, boundRefCallback);

  /* ---- keyboard: dispatched to the date or the time engine by segment type ---- */

  const handleSegmentKeyDown = React.useCallback(
    (event: React.KeyboardEvent, type: SegmentType) => {
      if (event.defaultPrevented || disabled) return;
      if (event.metaKey || event.ctrlKey || event.altKey) return;

      const rtl = isRTL(event.currentTarget);
      const forward = rtl ? -1 : 1;
      const time = isTimeSegment(type);
      const stepOptions = { hourCycle, step: minuteStep, carry };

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
          commit(
            time
              ? stepTimeSegment(editor, type, delta, stepOptions)
              : stepSegment(editor, type, delta, { currentYear: today.year }),
          );
          return;
        }
        case "PageUp":
        case "PageDown": {
          event.preventDefault();
          if (readOnly) return;
          const sign = event.key === "PageUp" ? 1 : -1;
          commit(
            time
              ? stepTimeSegment(editor, type, sign * timePageStep(type, minuteStep), stepOptions)
              : stepSegment(editor, type, sign * pageStep(type), { currentYear: today.year }),
          );
          return;
        }
        case "Home":
        case "End": {
          event.preventDefault();
          if (readOnly) return;
          const to = event.key === "Home" ? "min" : "max";
          commit(
            time ? jumpTimeSegment(editor, type, to, hourCycle) : jumpSegment(editor, type, to),
          );
          return;
        }
        case "Backspace": {
          event.preventDefault();
          if (readOnly) return;
          const result = backspaceSegment(editor, type);
          commit(result.state);
          if (result.moveBack) moveFocus(type, -1);
          return;
        }
        case "Delete":
          event.preventDefault();
          if (readOnly) return;
          commit(clearSegment(editor, type));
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
        if (readOnly || type === "dayPeriod") return;
        const result = time
          ? typeTimeDigit(editor, type, event.key, hourCycle)
          : typeDigit(editor, type, event.key);
        if (!result.accepted) return;
        commit(result.state);
        if (result.advance) moveFocus(type, forward);
        return;
      }

      if (/^\p{L}$/u.test(event.key)) {
        if (type === "dayPeriod") {
          event.preventDefault();
          if (readOnly) return;
          const result = typeDayPeriod(editor, event.key, locale, hourCycle);
          if (!result.accepted) return;
          commit(result.state);
          if (result.advance) moveFocus(type, forward);
          return;
        }
        if (type === "month") {
          const segment = segments.find((item) => item.type === "month");
          if (!segment?.textual) return;
          event.preventDefault();
          if (readOnly) return;
          const result = typeMonthName(editor, event.key, locale);
          if (!result.accepted) return;
          commit(result.state);
          if (result.advance) moveFocus(type, forward);
        }
      }
    },
    [
      disabled,
      readOnly,
      editor,
      commit,
      moveFocus,
      hourCycle,
      minuteStep,
      carry,
      today.year,
      locale,
      segments,
    ],
  );

  /* ---- blur: expand a 2-digit year, drop the buffer ---- */

  const handleGroupBlur = React.useCallback(
    (event: React.FocusEvent<HTMLDivElement>) => {
      if (event.currentTarget.contains(event.relatedTarget as Node | null)) return;
      setFocusedSegment(null);
      if (readOnly || disabled) return;

      let next = editor;
      if (needsYearExpansion(next.buffer, next.bufferSegment) && next.values.year !== null) {
        next = {
          ...next,
          values: {
            ...next.values,
            year: expandTwoDigitYear(next.values.year, today.year, centuryWindow),
          },
        };
      }
      next = { ...next, buffer: "", bufferSegment: null };
      if (next !== editor) commit(next);
    },
    [editor, readOnly, disabled, today.year, centuryWindow, commit],
  );

  /* ---- paste: tries the whole date-time first, then each half ---- */

  const handlePaste = React.useCallback(
    (event: React.ClipboardEvent) => {
      if (readOnly || disabled) return;
      event.preventDefault();
      const text = event.clipboardData.getData("text/plain");

      const iso = parseISODateTime(text.trim());
      let values = editor.values;
      let applied = false;

      if (iso) {
        values = loadDateTime(iso, values);
        applied = true;
      } else {
        // Not one ISO string: let each engine find what it understands in the text, so
        // "Dec 8, 2026 2:30 PM" fills both halves and "2:30 PM" fills only the time.
        //
        // The time is taken from a clock-shaped substring ("2:30", "14:30:05") plus whatever day
        // period follows it, NOT from the whole string: `parsePastedTime` reads the first number
        // it finds, which in "Dec 8, 2026 2:30 PM" is the day. Isolating the clock first is what
        // keeps the two halves from stealing each other's digits.
        const clock = CLOCK_IN_TEXT.exec(text);
        const date = parsePastedDate(
          clock ? text.replace(clock[0], " ") : text,
          { locale, segments },
        );
        const time = parsePastedTime(clock ? clock[0] : text, { locale, hourCycle });
        if (date) {
          values = fromPlainDate(date, values);
          applied = true;
        }
        if (time) {
          values = fromPlainTime(time, values);
          applied = true;
        }
      }

      if (!applied) {
        setAnnouncement(messages.pasteNotUnderstood);
        return;
      }
      const next: EditorState = { values, buffer: "", bufferSegment: null };
      commit(next);
      const parsed = readEditor(next, granularity);
      setAnnouncement(
        parsed
          ? messages.pasteApplied(formatDateTime(parsed, locale, hourCycle, granularity))
          : messages.pasteNotUnderstood,
      );
    },
    [
      readOnly,
      disabled,
      locale,
      segments,
      hourCycle,
      granularity,
      messages,
      commit,
      editor.values,
    ],
  );

  const clear = React.useCallback(() => {
    commit({ values: loadDateTime(null, editor.values), buffer: "", bufferSegment: null });
    const first = order[0];
    if (first) focusSegment(first);
  }, [commit, editor.values, order, focusSegment]);

  /* ---- render ---- */

  const invalid = (fieldProps["aria-invalid"] ?? undefined) === true || validation.error !== null;
  const hasValue = Object.values(editor.values).some((entry) => entry !== null);
  const showClear = clearable && hasValue && !disabled && !readOnly;
  const isoValue = effectiveValue
    ? toISODateTime(effectiveValue, { precision: granularity === "second" ? "second" : "minute" })
    : "";
  const valueLabel = effectiveValue
    ? formatDateTime(effectiveValue, locale, hourCycle, granularity)
    : undefined;

  const groupProps: Record<string, unknown> = { ...fieldProps };
  delete groupProps.name;

  return (
    <div
      {...(groupProps as React.ComponentProps<"div">)}
      ref={mergedGroupRef}
      role="group"
      data-slot="date-time-field"
      data-disabled={dataAttr(disabled)}
      data-readonly={dataAttr(readOnly)}
      data-valid={dataAttr((validProp ?? field?.valid ?? false) && !invalid)}
      data-invalid={dataAttr(invalid)}
      aria-invalid={invalid || undefined}
      aria-disabled={disabled || undefined}
      aria-readonly={readOnly || undefined}
      aria-required={required || undefined}
      aria-describedby={fieldProps["aria-describedby"]}
      className={cn(timeFieldVariants({ size }), className)}
      onBlur={composeEventHandlers(
        fieldProps.onBlur as React.FocusEventHandler<HTMLDivElement> | undefined,
        handleGroupBlur,
      )}
      onPaste={handlePaste}
      onPointerDown={(event) => {
        const target = event.target as HTMLElement;
        if (target.closest("[data-slot=time-field-segment], button")) return;
        event.preventDefault();
        const first = order[0];
        if (first && !disabled) focusSegment(first);
      }}
    >
      <div
        data-slot="date-time-field-segments"
        className={cn(
          "flex flex-1 items-center gap-(--time-field-gap) tabular-nums",
          classNames?.segments,
        )}
      >
        {segments.map((segment, index) =>
          segment.editable ? (
            <DateTimeSegment
              key={`${segment.type}-${index}`}
              segment={segment}
              editor={editor}
              locale={locale}
              hourCycle={hourCycle}
              dayPeriodNames={dayPeriodNames}
              messages={messages}
              disabled={disabled}
              readOnly={readOnly}
              focused={focusedSegment === segment.type}
              tabbable={segment.type === (focusedSegment ?? order[0])}
              className={classNames?.segment}
              register={registerSegment}
              onSegmentFocus={setFocusedSegment}
              onKeyDown={(event) => handleSegmentKeyDown(event, segment.type)}
            />
          ) : (
            <span
              key={`literal-${index}`}
              data-slot="date-time-field-literal"
              aria-hidden="true"
              className={cn(
                "whitespace-pre text-muted-foreground select-none",
                classNames?.literal,
              )}
            >
              {segment.text}
            </span>
          ),
        )}
      </div>

      {showClear && (
        <button
          type="button"
          data-slot="date-time-field-clear"
          aria-label={messages.clear}
          onClick={clear}
          className={cn(
            "ms-1 inline-flex size-6 shrink-0 items-center justify-center rounded-sm text-muted-foreground",
            "transition-colors duration-motion-fast ease-motion-out hover:bg-accent hover:text-accent-foreground",
            "outline-none focus-visible:ring-2 focus-visible:ring-ring",
            classNames?.clear,
          )}
        >
          <X aria-hidden="true" className="size-3.5" />
        </button>
      )}

      {resolvedName !== undefined && (
        <input
          type="hidden"
          data-slot="date-time-field-input"
          name={resolvedName}
          form={form}
          value={isoValue}
          disabled={disabled || undefined}
        />
      )}

      {valueLabel && <span className="sr-only">{valueLabel}</span>}

      <span role="status" aria-live="polite" className="sr-only">
        {announcement}
      </span>
    </div>
  );
}

/** Both halves' separators, so one key finishes whichever segment is focused. */
const SEPARATOR_KEYS = new Set(["/", ".", "-", ":", " ", ",", "ï¼š", "ØŒ"]);

/**
 * A clock reading inside a longer string: "2:30", "14:30:05", "2:30 PM", "ì˜¤í›„ 2:30".
 *
 * The optional letter runs on either side pick up the day period wherever the locale puts it â€”
 * ko-KR writes it first â€” so the matched slice is everything `parsePastedTime` needs and nothing
 * it would misread.
 */
const CLOCK_IN_TEXT = /(?:\p{L}+[\s.]*)?\d{1,2}[:ï¼š]\d{2}(?:[:ï¼š]\d{2})?(?:[\s.]*\p{L}+)?/u;

function isRTL(element: Element | null): boolean {
  if (!element || typeof window === "undefined") return false;
  return window.getComputedStyle(element).direction === "rtl";
}

/** Loads both halves into the segments at once. */
function loadDateTime(
  value: PlainDateTime | null,
  base?: EditorState["values"],
): EditorState["values"] {
  const withDate = fromPlainDate(value, base);
  return fromPlainTime(value ? timeOfDateTime(value) : null, withDate);
}

/** The date-time the segments describe, or null while incomplete or impossible. */
function readEditor(state: EditorState, granularity: TimeGranularity): PlainDateTime | null {
  const date = dateFromSegments(state.values);
  const time = timeFromSegments(state.values, granularity);
  if (!date || !time) return null;
  return toPlainDateTime(date, time);
}

function readBoundDateTime(value: unknown): PlainDateTime | null {
  if (typeof value === "string") return parseISODateTime(value);
  if (value && typeof value === "object" && "hour" in value && "year" in value) {
    return value as PlainDateTime;
  }
  return null;
}

/** "8 Dec 2026, 2:30 PM" â€” the date half from Intl, the time half from the shared formatter. */
function formatDateTime(
  value: PlainDateTime,
  locale: string | undefined,
  hourCycle: HourCycle,
  granularity: TimeGranularity,
): string {
  const date = new Intl.DateTimeFormat(locale, {
    timeZone: "UTC",
    year: "numeric",
    month: "long",
    day: "numeric",
  }).format(Date.UTC(value.year, value.month - 1, value.day));
  return `${date}${getDateTimeSeparator(locale, hourCycle)}${formatTime(value, { locale, hourCycle, granularity })}`;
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
  messages: DateTimeFieldMessages;
  disabled: boolean;
  readOnly: boolean;
  focused: boolean;
  tabbable: boolean;
  className?: string;
  register: (type: SegmentType, element: HTMLElement | null) => void;
  onSegmentFocus: (type: SegmentType) => void;
  onKeyDown: (event: React.KeyboardEvent) => void;
}

/**
 * One segment of either half.
 *
 * The same contentEditable spinbutton TimeField uses (see its note on the mobile keyboard); the
 * only difference is that the text, range and spoken value come from whichever engine owns the
 * segment type.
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
  const time = isTimeSegment(type);
  const placeholder = placeholderFor(type, messages);

  const text = time
    ? formatTimeSegment(editor, type, { locale, hourCycle, placeholder, dayPeriodNames })
    : formatSegment(editor, type, { locale, placeholder });
  const range = time
    ? timeSegmentAriaRange(type, hourCycle)
    : getSegmentRange(type, editor.values);
  const ariaValue = time
    ? timeSegmentAriaValue(editor.values, type, hourCycle)
    : (editor.values[type as keyof EditorState["values"]] ?? undefined);
  const valueText = time
    ? timeSegmentValueText(editor, type, hourCycle, dayPeriodNames, messages.empty)
    : segmentValueText(editor, type, locale, messages.empty);
  const isEmpty =
    ariaValue === undefined && !(editor.bufferSegment === type && editor.buffer !== "");

  const ref = React.useCallback(
    (element: HTMLElement | null) => {
      register(type, element);
    },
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
      data-slot="time-field-segment"
      data-segment={type}
      data-placeholder={dataAttr(isEmpty)}
      data-focused={dataAttr(focused)}
      aria-label={labelFor(type, messages)}
      aria-valuenow={ariaValue}
      aria-valuemin={range.min}
      aria-valuemax={range.max}
      aria-valuetext={valueText}
      aria-disabled={disabled || undefined}
      aria-readonly={readOnly || undefined}
      onKeyDown={onKeyDown}
      onBeforeInput={(event: React.FormEvent<HTMLSpanElement>) => {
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
        "inline-flex min-w-[1ch] cursor-default justify-center rounded-(--time-field-segment-radius) px-0.5",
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

function labelFor(type: SegmentType, messages: DateTimeFieldMessages): string {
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
    case "dayPeriod":
      return messages.dayPeriod;
    default:
      return messages.day;
  }
}

function placeholderFor(type: SegmentType, messages: DateTimeFieldMessages): string {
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
    case "dayPeriod":
      return messages.dayPeriodPlaceholder;
    default:
      return messages.dayPlaceholder;
  }
}
