import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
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
  clearSegment,
  editableSegments,
  type EditorState,
  type Segment,
  type SegmentType,
} from "@/lib/date-segments";
import {
  compareTime,
  isEqualTime,
  isOnStep,
  parseISOTime,
  toISOTime,
  type PlainTime,
  type TimeGranularity,
} from "@/lib/datetime";
import {
  getDayPeriodNames,
  getHourCycle,
  formatTime,
  type HourCycle,
} from "@/lib/time-locale";
import {
  buildTimeSegments,
  formatTimeSegment,
  fromPlainTime,
  isTimeComplete,
  jumpTimeSegment,
  parsePastedTime,
  stepToMs,
  stepTimeSegment,
  timePageStep,
  timeSegmentAriaRange,
  timeSegmentAriaValue,
  timeSegmentValueText,
  toPlainTime,
  typeDayPeriod,
  typeTimeDigit,
} from "@/lib/time-segments";

/* -------------------------------------------------------------------------------------------------
 * Messages
 * -----------------------------------------------------------------------------------------------*/

/**
 * Every built-in string, overridable through the `messages` prop (see the i18n section of
 * CLAUDE.md). Functions are used wherever a sentence interpolates a value, so a translation can
 * reorder the parts rather than filling fixed slots.
 */
export interface TimeFieldMessages {
  hour: string;
  minute: string;
  second: string;
  dayPeriod: string;
  /** Placeholders shown in the empty segments. */
  hourPlaceholder: string;
  minutePlaceholder: string;
  secondPlaceholder: string;
  dayPeriodPlaceholder: string;
  /** Spoken for a segment with no value yet. */
  empty: string;
  clear: string;
  /** Announced when `minTime` / `maxTime` reject the entered time. */
  timeBeforeMin: (min: string) => string;
  timeAfterMax: (max: string) => string;
  /** Announced when the time is not on the `step` grid. */
  timeOffStep: (minutes: number) => string;
  /** Announced when `isTimeUnavailable` rejects it. */
  timeUnavailable: string;
  pasteNotUnderstood: string;
  pasteApplied: (time: string) => string;
}

export const DEFAULT_TIME_FIELD_MESSAGES: TimeFieldMessages = {
  hour: "Hour",
  minute: "Minute",
  second: "Second",
  dayPeriod: "AM/PM",
  hourPlaceholder: "hh",
  minutePlaceholder: "mm",
  secondPlaceholder: "ss",
  dayPeriodPlaceholder: "--",
  empty: "Empty",
  clear: "Clear time",
  timeBeforeMin: (min) => `Time must be ${min} or later.`,
  timeAfterMax: (max) => `Time must be ${max} or earlier.`,
  timeOffStep: (minutes) => `Choose a time in ${minutes}-minute steps.`,
  timeUnavailable: "That time is not available.",
  pasteNotUnderstood: "Could not read that time.",
  pasteApplied: (time) => `${time} entered.`,
};

/* -------------------------------------------------------------------------------------------------
 * Variants
 * -----------------------------------------------------------------------------------------------*/

/**
 * The field box. Deliberately mirrors `dateFieldVariants` rather than importing it (no
 * cross-family imports), so a TimeField sits beside a DateField or an Input at the same height
 * with the same border, ring and invalid styling.
 */
export const timeFieldVariants = cva(
  [
    "[--time-field-font-size:0.875rem] [--time-field-gap:0.0625rem] [--time-field-segment-radius:0.1875rem]",
    "flex w-full min-w-0 items-center rounded-md border border-input bg-background text-base text-foreground shadow-xs md:text-(length:--time-field-font-size)",
    "transition-[border-color,box-shadow,background-color] duration-motion-fast ease-motion-out",
    "hover:border-ring/60",
    // The ring is on the group, not the segment: a roaming ring per segment would flicker as
    // focus moves across the field, and the group is what the user perceives as one control.
    "has-[[data-slot=time-field-segment]:focus]:border-ring has-[[data-slot=time-field-segment]:focus]:ring-2 has-[[data-slot=time-field-segment]:focus]:ring-ring has-[[data-slot=time-field-segment]:focus]:ring-offset-2 has-[[data-slot=time-field-segment]:focus]:ring-offset-background",
    "data-disabled:cursor-not-allowed data-disabled:opacity-50 data-disabled:hover:border-input",
    "data-readonly:bg-muted/50",
    "aria-invalid:border-destructive has-[[data-slot=time-field-segment]:focus]:aria-invalid:ring-destructive",
    "data-valid:border-success",
  ],
  {
    variants: {
      size: {
        sm: "h-8 px-2 [--time-field-font-size:0.8125rem]",
        md: "h-10 px-2.5",
        lg: "h-12 px-3.5 [--time-field-font-size:1rem]",
      },
    },
    defaultVariants: { size: "md" },
  },
);

export type TimeFieldSize = NonNullable<VariantProps<typeof timeFieldVariants>["size"]>;

export type TimeFieldSlot = "segment" | "literal" | "clear" | "segments";

/* -------------------------------------------------------------------------------------------------
 * Props
 * -----------------------------------------------------------------------------------------------*/

export interface TimeFieldValidation {
  /** `null` when the field is valid. */
  error: string | null;
  outOfRange: boolean;
  offStep: boolean;
  unavailable: boolean;
}

export const VALID_TIME: TimeFieldValidation = {
  error: null,
  outOfRange: false,
  offStep: false,
  unavailable: false,
};

type TimeFieldOwnProps = {
  value?: PlainTime | null;
  defaultValue?: PlainTime | null;
  /** Fires only when a *complete, in-range* time is entered or cleared. */
  onValueChange?: (value: PlainTime | null) => void;
  /** Fires on every segment change, including partial input. For advanced use. */
  onPartialChange?: (values: EditorState["values"]) => void;
  /** Reported whenever the validity changes (so a form can show its own message). */
  onValidationChange?: (validation: TimeFieldValidation) => void;

  /** How precise the field is. "minute" (default) shows hour + minute. */
  granularity?: TimeGranularity;
  /**
   * Overrides the clock. Defaults to the LocaleProvider's `hourCycle`, then the locale's own
   * (`getHourCycle`), so an en-US field shows "9:00 AM" and an en-GB one "09:00" without a prop.
   */
  hourCycle?: HourCycle;

  /** BCP-47 tag. Defaults to the surrounding LocaleProvider, then the host locale. */
  locale?: string;
  /**
   * IANA zone the time is *about*. It never shifts the value (a PlainTime has no zone); it is
   * carried so a picker built on this field can resolve the same zone, and so a zone
   * abbreviation can be shown beside the field.
   */
  timeZone?: string;

  minTime?: PlainTime | null;
  maxTime?: PlainTime | null;
  /** Minutes between allowed times, measured from midnight. 15 allows :00/:15/:30/:45. */
  step?: number;
  isTimeUnavailable?: (time: PlainTime) => boolean;
  /** Extra validation on a complete time; return a message to reject it. */
  validate?: (time: PlainTime) => string | null | undefined;

  /**
   * Whether stepping a minute past 59 carries into the hour. **Default false.**
   *
   * A segmented field is a row of **spinbuttons**, and the APG spinbutton pattern is that a
   * control's arrows change that control. A user nudging the minutes of 09:59 expects 09:00, not
   * 10:00 — and a user who has not yet noticed the hour is wrong certainly does not want it
   * changed underneath them. Every desktop browser's native `<input type="time">` wraps without
   * carrying, which is the behaviour users have been trained on for a decade. Turn it on for
   * fields that are really editing a single quantity (a duration, a countdown), where carrying is
   * what the number means.
   */
  carry?: boolean;

  size?: TimeFieldSize | null;
  disabled?: boolean;
  readOnly?: boolean;
  required?: boolean;
  invalid?: boolean;
  valid?: boolean;
  /** Show a clear button once a value is present. */
  clearable?: boolean;

  /**
   * Render a native `<input type="time">` instead of the segments.
   *
   * Default **false**: the segmented field is better on desktop (per-segment arrows, the locale's
   * own clock) and works on touch too (see the contentEditable note on `TimeFieldSegment`). Set it
   * explicitly for flows where the OS picker is preferable.
   */
  native?: boolean;

  /** Submits "HH:mm" (or "HH:mm:ss") in a hidden input, so plain `<form>` + FormData works. */
  name?: string;
  form?: string;

  messages?: Partial<TimeFieldMessages>;
  classNames?: SlotClassNames<TimeFieldSlot>;
  /** Focuses the first segment. */
  ref?: React.Ref<TimeFieldHandle>;
};

export type TimeFieldProps = Omit<
  React.ComponentProps<"div">,
  "defaultValue" | "onChange" | "ref"
> &
  TimeFieldOwnProps;

/** What the `ref` exposes. */
export interface TimeFieldHandle {
  focus: () => void;
  blur: () => void;
  /** The real focusable element, for form libraries that scroll to the first invalid field. */
  element: HTMLElement | null;
}

/* -------------------------------------------------------------------------------------------------
 * TimeField
 * -----------------------------------------------------------------------------------------------*/

/**
 * A segmented time input: one spinbutton per part of the time, on the locale's own clock.
 *
 * **Why segments rather than a text box.** A free-text time input has to guess whether "2:30"
 * means 02:30 or 14:30, whether "0930" is a time at all, and what to do with "2:30 p". Segments
 * remove the guess: the clock (and therefore whether there is an AM/PM segment at all) comes from
 * `Intl`, each part has its own range and arrows, and the day period is a real segment the user
 * can type a letter into rather than a suffix to be parsed out of a string.
 *
 * **Focus model.** Real DOM focus moves between segments (like a menu and like DateField, unlike
 * Combobox): each segment is a separate control the user types into, so `aria-activedescendant`
 * would leave the actual keystrokes with nowhere to go.
 *
 * **Tab behaviour.** Tab leaves the whole field; ←/→ move between segments. One tab stop per
 * time, matching DateField and the native `<input type="time">`.
 *
 * **12 AM / 12 PM.** The model is always a 0-23 hour. The conversion in both directions lives in
 * `@/lib/time-locale` (`displayHour` / `storedHour`), so midnight is 12 AM = hour 0 and noon is
 * 12 PM = hour 12 in exactly one place.
 */
export function TimeField({
  value: valueProp,
  defaultValue,
  onValueChange,
  onPartialChange,
  onValidationChange,
  granularity = "minute",
  hourCycle: hourCycleProp,
  locale: localeProp,
  timeZone: timeZoneProp,
  minTime,
  maxTime,
  step,
  isTimeUnavailable,
  validate,
  carry = false,
  size,
  disabled: disabledProp,
  readOnly: readOnlyProp,
  required: requiredProp,
  invalid: invalidProp,
  valid: validProp,
  clearable = false,
  native = false,
  name,
  form,
  messages: messagesProp,
  classNames,
  className,
  ref,
  ...rest
}: TimeFieldProps) {
  const localeConfig = useLocale();
  const locale = localeProp ?? localeConfig.locale;
  const messages = useMessages(DEFAULT_TIME_FIELD_MESSAGES, messagesProp);
  // The zone never shifts a PlainTime; it is carried for pickers and zone labels built on top.
  void (timeZoneProp ?? localeConfig.timeZone);

  const hourCycle = React.useMemo<HourCycle>(
    () => hourCycleProp ?? localeConfig.hourCycle ?? getHourCycle(locale),
    [hourCycleProp, localeConfig.hourCycle, locale],
  );
  const dayPeriodNames = React.useMemo(() => getDayPeriodNames(locale), [locale]);

  const [value, setValue] = useControllableState<PlainTime | null>({
    value: valueProp,
    defaultValue: defaultValue ?? null,
    onChange: onValueChange,
  });

  // Field wiring. The props go on the group, because that is the element the label names and the
  // element `aria-describedby` / `aria-invalid` belong on for a composite widget.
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

  // Bind to form state only when the consumer doesn't control the value themselves.
  const control = field?.control;
  const bound =
    control && valueProp === undefined && onValueChange === undefined && defaultValue === undefined
      ? control
      : null;
  const boundValue = bound ? readBoundTime(bound.value) : null;
  const effectiveValue = bound ? boundValue : value;

  const segments = React.useMemo(
    () => buildTimeSegments({ locale, hourCycle, granularity }),
    [locale, hourCycle, granularity],
  );
  const order = React.useMemo(() => editableSegments(segments), [segments]);

  /**
   * The in-progress contents. Seeded from the value and resynced whenever the value changes from
   * the outside, but NOT on every render: a partially typed time (minute blank) has no value, and
   * resyncing would erase what the user is typing.
   */
  const [editor, setEditor] = React.useState<EditorState>(() => ({
    ...EMPTY_EDITOR,
    values: fromPlainTime(effectiveValue ?? null),
  }));
  const lastSyncedValue = React.useRef<PlainTime | null>(effectiveValue ?? null);

  if (!isEqualTime(lastSyncedValue.current, effectiveValue ?? null)) {
    // A value arriving from outside (a slot click, form reset) replaces the segments. Done during
    // render rather than in an effect so the segments never paint one frame stale.
    lastSyncedValue.current = effectiveValue ?? null;
    setEditor((current) => ({
      ...current,
      values: fromPlainTime(effectiveValue ?? null, current.values),
    }));
  }

  const [focusedSegment, setFocusedSegment] = React.useState<SegmentType | null>(null);
  const [announcement, setAnnouncement] = React.useState("");
  const segmentRefs = React.useRef(new Map<SegmentType, HTMLElement>());
  const groupRef = React.useRef<HTMLDivElement>(null);
  const nativeRef = React.useRef<HTMLInputElement>(null);

  const stepMs = React.useMemo(() => stepToMs(step, granularity), [step, granularity]);
  const minuteStep = step !== undefined && Number.isFinite(step) && step > 0 ? Math.round(step) : 1;

  /* ---- validation ---- */

  const validation = React.useMemo<TimeFieldValidation>(() => {
    if (!isTimeComplete(editor.values, granularity)) return VALID_TIME;
    const time = toPlainTime(editor.values, granularity);
    if (!time) return VALID_TIME;

    if (minTime && compareTime(time, minTime) < 0) {
      return {
        ...VALID_TIME,
        outOfRange: true,
        error: messages.timeBeforeMin(formatTime(minTime, { locale, hourCycle, granularity })),
      };
    }
    if (maxTime && compareTime(time, maxTime) > 0) {
      return {
        ...VALID_TIME,
        outOfRange: true,
        error: messages.timeAfterMax(formatTime(maxTime, { locale, hourCycle, granularity })),
      };
    }
    // Only an explicit `step` is a constraint. The implicit one-minute grid every time already
    // sits on would otherwise reject nothing and report everything.
    if (step !== undefined && !isOnStep(time, stepMs)) {
      return { ...VALID_TIME, offStep: true, error: messages.timeOffStep(minuteStep) };
    }
    if (isTimeUnavailable?.(time)) {
      return { ...VALID_TIME, unavailable: true, error: messages.timeUnavailable };
    }
    const custom = validate?.(time);
    if (custom) return { ...VALID_TIME, error: custom };
    return VALID_TIME;
  }, [
    editor.values,
    granularity,
    messages,
    minTime,
    maxTime,
    step,
    stepMs,
    minuteStep,
    isTimeUnavailable,
    validate,
    locale,
    hourCycle,
  ]);

  const lastValidation = React.useRef<TimeFieldValidation | null>(null);
  React.useEffect(() => {
    const previous = lastValidation.current;
    if (previous && previous.error === validation.error) return;
    lastValidation.current = validation;
    onValidationChange?.(validation);
  }, [validation, onValidationChange]);

  /* ---- committing ---- */

  /**
   * Pushes the editor's contents out as a value.
   *
   * Only a complete, in-range time becomes a value; anything else is `null`, which is what makes
   * "partially filled = null" true from the consumer's side while the segments keep what was
   * typed. `onPartialChange` is the escape hatch for code that needs the in-progress state.
   */
  const commit = React.useCallback(
    (next: EditorState) => {
      setEditor(next);
      onPartialChange?.(next.values);
      const time = toPlainTime(next.values, granularity);
      const settled =
        time &&
        !(minTime && compareTime(time, minTime) < 0) &&
        !(maxTime && compareTime(time, maxTime) > 0)
          ? time
          : null;
      if (isEqualTime(settled, lastSyncedValue.current)) return;
      lastSyncedValue.current = settled;
      if (bound) bound.setValue(settled ? toISOTime(settled, { precision: isoPrecision(granularity) }) : "");
      else setValue(settled);
    },
    [onPartialChange, granularity, minTime, maxTime, bound, setValue],
  );

  /* ---- focus movement ---- */

  const focusSegment = React.useCallback((type: SegmentType) => {
    segmentRefs.current.get(type)?.focus();
  }, []);

  const moveFocus = React.useCallback(
    (from: SegmentType, delta: number) => {
      const index = order.indexOf(from);
      const next = order[index + delta];
      if (next) focusSegment(next);
    },
    [order, focusSegment],
  );

  const registerSegment = React.useCallback((type: SegmentType, element: HTMLElement | null) => {
    if (element) segmentRefs.current.set(type, element);
    else segmentRefs.current.delete(type);
  }, []);

  /* ---- the ref handle ---- */

  const handle = React.useMemo<TimeFieldHandle>(
    () => ({
      focus: () => {
        if (native) nativeRef.current?.focus();
        else {
          const first = order[0];
          if (first) segmentRefs.current.get(first)?.focus();
        }
      },
      blur: () => {
        if (native) nativeRef.current?.blur();
        else {
          const active = document.activeElement;
          if (active instanceof HTMLElement && groupRef.current?.contains(active)) active.blur();
        }
      },
      get element() {
        if (native) return nativeRef.current;
        const first = order[0];
        return (first ? segmentRefs.current.get(first) : null) ?? groupRef.current;
      },
    }),
    [native, order],
  );

  React.useImperativeHandle(ref, () => handle, [handle]);

  const boundRefCallback = React.useCallback(
    (node: HTMLElement | null) => {
      bound?.ref(node);
    },
    [bound],
  );
  const mergedGroupRef = useMergedRefs<HTMLDivElement>(groupRef, boundRefCallback);

  /* ---- keyboard ---- */

  const handleSegmentKeyDown = React.useCallback(
    (event: React.KeyboardEvent, type: SegmentType) => {
      if (event.defaultPrevented || disabled) return;
      // Let the browser's own shortcuts through (copy, paste, select-all, devtools).
      if (event.metaKey || event.ctrlKey || event.altKey) return;

      const rtl = isRTL(event.currentTarget);
      const forward = rtl ? -1 : 1;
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
          event.preventDefault();
          if (readOnly) return;
          commit(stepTimeSegment(editor, type, 1, stepOptions));
          return;
        case "ArrowDown":
          event.preventDefault();
          if (readOnly) return;
          commit(stepTimeSegment(editor, type, -1, stepOptions));
          return;
        case "PageUp":
          event.preventDefault();
          if (readOnly) return;
          commit(stepTimeSegment(editor, type, timePageStep(type, minuteStep), stepOptions));
          return;
        case "PageDown":
          event.preventDefault();
          if (readOnly) return;
          commit(stepTimeSegment(editor, type, -timePageStep(type, minuteStep), stepOptions));
          return;
        case "Home":
          event.preventDefault();
          if (readOnly) return;
          commit(jumpTimeSegment(editor, type, "min", hourCycle));
          return;
        case "End":
          event.preventDefault();
          if (readOnly) return;
          commit(jumpTimeSegment(editor, type, "max", hourCycle));
          return;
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

      // A separator character finishes the segment and moves on, the way typing a time feels on
      // paper: "9:" means "that was the hour".
      if (SEPARATOR_KEYS.has(event.key)) {
        event.preventDefault();
        moveFocus(type, forward);
        return;
      }

      if (/^[0-9]$/.test(event.key)) {
        event.preventDefault();
        if (readOnly) return;
        if (type === "dayPeriod") return;
        const result = typeTimeDigit(editor, type, event.key, hourCycle);
        if (!result.accepted) return;
        commit(result.state);
        if (result.advance) moveFocus(type, forward);
        return;
      }

      // Day-period letters: the locale's own first letter ("오"), plus the ASCII a/p fallback, so
      // a US keyboard still works in a Korean field.
      if (type === "dayPeriod" && /^\p{L}$/u.test(event.key)) {
        event.preventDefault();
        if (readOnly) return;
        const result = typeDayPeriod(editor, event.key, locale, hourCycle);
        if (!result.accepted) return;
        commit(result.state);
        if (result.advance) moveFocus(type, forward);
      }
    },
    [disabled, readOnly, editor, commit, moveFocus, hourCycle, minuteStep, carry, locale],
  );

  /* ---- blur ---- */

  const handleGroupBlur = React.useCallback(
    (event: React.FocusEvent<HTMLDivElement>) => {
      if (event.currentTarget.contains(event.relatedTarget as Node | null)) return;
      setFocusedSegment(null);
      if (readOnly || disabled) return;
      if (editor.buffer === "" && editor.bufferSegment === null) return;
      // The buffer never survives a blur: returning to a segment starts a fresh value.
      commit({ ...editor, buffer: "", bufferSegment: null });
    },
    [editor, readOnly, disabled, commit],
  );

  /* ---- paste ---- */

  const handlePaste = React.useCallback(
    (event: React.ClipboardEvent) => {
      if (readOnly || disabled) return;
      event.preventDefault();
      const text = event.clipboardData.getData("text/plain");
      const parsed = parsePastedTime(text, { locale, hourCycle });
      if (!parsed) {
        setAnnouncement(messages.pasteNotUnderstood);
        return;
      }
      commit({ values: fromPlainTime(parsed, editor.values), buffer: "", bufferSegment: null });
      setAnnouncement(
        messages.pasteApplied(formatTime(parsed, { locale, hourCycle, granularity })),
      );
    },
    [readOnly, disabled, locale, hourCycle, granularity, messages, commit, editor.values],
  );

  const clear = React.useCallback(() => {
    commit({ values: fromPlainTime(null, editor.values), buffer: "", bufferSegment: null });
    const first = order[0];
    if (first) focusSegment(first);
  }, [commit, editor.values, order, focusSegment]);

  /* ---- native mode ---- */

  const isoValue = effectiveValue
    ? toISOTime(effectiveValue, { precision: isoPrecision(granularity) })
    : "";

  // Hoisted above the `if (native)` return: a hook called inside conditionally returned JSX runs
  // only on that branch, so toggling `native` on a mounted field would change the hook count.
  const mergedNativeRef = useMergedRefs<HTMLInputElement>(nativeRef, boundRefCallback);

  if (native) {
    return (
      <div
        data-slot="time-field-root"
        className={cn("relative flex w-full min-w-0 items-center", className)}
      >
        <input
          {...(fieldProps as React.ComponentProps<"input">)}
          ref={mergedNativeRef}
          type="time"
          data-slot="time-field-native"
          data-valid={dataAttr(validProp ?? field?.valid ?? false)}
          name={resolvedName}
          form={form}
          value={isoValue}
          min={minTime ? toISOTime(minTime) : undefined}
          max={maxTime ? toISOTime(maxTime) : undefined}
          // The native control's step is in SECONDS, unlike this component's minutes.
          step={step === undefined ? undefined : Math.round(stepMs / 1000)}
          onChange={(event) => {
            const parsed = parseISOTime(event.target.value);
            commit({
              values: fromPlainTime(parsed, editor.values),
              buffer: "",
              bufferSegment: null,
            });
          }}
          className={cn(timeFieldVariants({ size }), "block")}
        />
      </div>
    );
  }

  /* ---- segmented mode ---- */

  const invalid = (fieldProps["aria-invalid"] ?? undefined) === true || validation.error !== null;
  const hasValue = Object.values(editor.values).some((entry) => entry !== null);
  const showClear = clearable && hasValue && !disabled && !readOnly;

  // The group's accessible name: whatever the Field / consumer gave it, plus the value, so a
  // screen reader hears the whole time on entering the group rather than loose numbers.
  const valueLabel = effectiveValue
    ? formatTime(effectiveValue, { locale, hourCycle, granularity })
    : undefined;

  // `name` is consumed by the hidden input below; a <div> has no name attribute, and React would
  // warn about it. Built by copy-and-delete rather than a rest destructure, because an unused
  // `_name` binding is an eslint error under the strict config.
  const groupProps: Record<string, unknown> = { ...fieldProps };
  delete groupProps.name;

  return (
    <div
      {...(groupProps as React.ComponentProps<"div">)}
      ref={mergedGroupRef}
      role="group"
      data-slot="time-field"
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
        // Clicking the padding or a separator focuses the nearest segment rather than doing
        // nothing, so the whole box behaves like one input.
        const target = event.target as HTMLElement;
        if (target.closest("[data-slot=time-field-segment], button")) return;
        event.preventDefault();
        const first = order[0];
        if (first && !disabled) focusSegment(first);
      }}
    >
      <div
        data-slot="time-field-segments"
        className={cn(
          "flex flex-1 items-center gap-(--time-field-gap) tabular-nums",
          classNames?.segments,
        )}
      >
        {segments.map((segment, index) =>
          segment.editable ? (
            <TimeFieldSegment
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
              // Roving tabindex: exactly one segment is tabbable, so Tab moves past the whole
              // field instead of stopping on each part. Which one is the focused segment, else
              // the first — so Tab back into the field returns where the user left off.
              tabbable={segment.type === (focusedSegment ?? order[0])}
              className={classNames?.segment}
              register={registerSegment}
              onSegmentFocus={setFocusedSegment}
              onKeyDown={(event) => handleSegmentKeyDown(event, segment.type)}
            />
          ) : (
            <span
              key={`literal-${index}`}
              data-slot="time-field-literal"
              aria-hidden="true"
              className={cn("text-muted-foreground select-none", classNames?.literal)}
            >
              {segment.text}
            </span>
          ),
        )}
      </div>

      {showClear && (
        <button
          type="button"
          data-slot="time-field-clear"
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

      {/*
        Hidden input, so an uncontrolled TimeField inside a plain <form> submits "HH:mm" under
        `name` and FormData just works — the same string <input type="time"> submits.
      */}
      {resolvedName !== undefined && (
        <input
          type="hidden"
          data-slot="time-field-input"
          name={resolvedName}
          form={form}
          value={isoValue}
          disabled={disabled || undefined}
        />
      )}

      {/* The whole time, for a screen reader entering the group. */}
      {valueLabel && <span className="sr-only">{valueLabel}</span>}

      {/*
        Paste results are announced politely. The region exists from the first render so the
        message is read when it appears, and is cleared by the next paste.
      */}
      <span role="status" aria-live="polite" className="sr-only">
        {announcement}
      </span>
    </div>
  );
}

/** Keys that mean "this segment is done": every common time separator, plus space. */
const SEPARATOR_KEYS = new Set([":", ".", " ", ",", "時", "分", "：", "،"]);

/** "HH:mm" for minute granularity, "HH:mm:ss" once seconds are shown. */
function isoPrecision(granularity: TimeGranularity): "minute" | "second" {
  return granularity === "second" ? "second" : "minute";
}

function isRTL(element: Element | null): boolean {
  if (!element || typeof window === "undefined") return false;
  return window.getComputedStyle(element).direction === "rtl";
}

/** The form binding stores an ISO string; anything else means the form holds a different shape. */
function readBoundTime(value: unknown): PlainTime | null {
  if (typeof value === "string") return parseISOTime(value);
  if (value && typeof value === "object" && "hour" in value) return value as PlainTime;
  return null;
}

/* -------------------------------------------------------------------------------------------------
 * Segment
 * -----------------------------------------------------------------------------------------------*/

interface TimeFieldSegmentProps {
  segment: Segment;
  editor: EditorState;
  locale: string | undefined;
  hourCycle: HourCycle;
  dayPeriodNames: { am: string; pm: string };
  messages: TimeFieldMessages;
  disabled: boolean;
  readOnly: boolean;
  focused: boolean;
  /** This segment owns the field's single tab stop (see the roving tabindex note). */
  tabbable: boolean;
  className?: string;
  register: (type: SegmentType, element: HTMLElement | null) => void;
  onSegmentFocus: (type: SegmentType) => void;
  onKeyDown: (event: React.KeyboardEvent) => void;
}

/**
 * One segment: a spinbutton that also opens the on-screen keyboard.
 *
 * **The mobile keyboard problem.** `role="spinbutton"` on a `<div>` is correct ARIA and completely
 * unusable on a phone: a non-editable element never raises the on-screen keyboard, so a touch user
 * can focus the segment and then has no way to type into it. Each segment is therefore
 * `contentEditable="plaintext-only"` with `inputMode="numeric"` (`"text"` for the day period,
 * which takes letters), so iOS and Android raise a keyboard on focus while the element keeps
 * `role="spinbutton"` and its own ARIA. Every keystroke is handled in `onKeyDown` and
 * `preventDefault`ed, so the contentEditable region never actually edits itself — React owns the
 * text. `onBeforeInput` catches what key events miss: Android's virtual keyboards famously report
 * `key: "Unidentified"`, so the inserted character is read from the input event instead and routed
 * through the same engine.
 */
function TimeFieldSegment({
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
}: TimeFieldSegmentProps) {
  const { type } = segment;
  const placeholder = placeholderFor(type, messages);
  const text = formatTimeSegment(editor, type, {
    locale,
    hourCycle,
    placeholder,
    dayPeriodNames,
  });
  const range = timeSegmentAriaRange(type, hourCycle);
  const ariaValue = timeSegmentAriaValue(editor.values, type, hourCycle);
  const isEmpty = ariaValue === undefined && !(editor.bufferSegment === type && editor.buffer !== "");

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
      // The day period takes letters, so a numeric keypad would leave a touch user stuck.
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
      aria-valuetext={timeSegmentValueText(editor, type, hourCycle, dayPeriodNames, messages.empty)}
      aria-disabled={disabled || undefined}
      aria-readonly={readOnly || undefined}
      onKeyDown={onKeyDown}
      onBeforeInput={(event: React.FormEvent<HTMLSpanElement>) => {
        // Android / IME virtual keyboards don't always produce usable key events. The character
        // arrives here instead; `onKeyDown` already handled real key presses, so anything reaching
        // this point is synthesised input that must not edit the DOM.
        event.preventDefault();
        const data = (event.nativeEvent as InputEvent).data;
        if (!data || readOnly || disabled) return;
        for (const character of data) {
          onKeyDown(syntheticKeyEvent(event.currentTarget, character));
        }
      }}
      onFocus={() => onSegmentFocus(type)}
      onPointerDown={(event) => {
        // Keep the caret out of it: focus the segment as a whole, never a character offset.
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

/**
 * Wraps a character from `beforeinput` so it can go through the same keyboard handler.
 *
 * Only the fields the handler reads are populated; everything else is a no-op. This is the one
 * place the component fabricates an event, and it exists because Android's virtual keyboards
 * report `key: "Unidentified"` for ordinary digits.
 */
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

function labelFor(type: SegmentType, messages: TimeFieldMessages): string {
  switch (type) {
    case "hour":
      return messages.hour;
    case "minute":
      return messages.minute;
    case "second":
      return messages.second;
    case "dayPeriod":
      return messages.dayPeriod;
    default:
      return messages.hour;
  }
}

function placeholderFor(type: SegmentType, messages: TimeFieldMessages): string {
  switch (type) {
    case "hour":
      return messages.hourPlaceholder;
    case "minute":
      return messages.minutePlaceholder;
    case "second":
      return messages.secondPlaceholder;
    case "dayPeriod":
      return messages.dayPeriodPlaceholder;
    default:
      return messages.hourPlaceholder;
  }
}

/* -------------------------------------------------------------------------------------------------
 * Helpers for the picker families
 * -----------------------------------------------------------------------------------------------*/

/** Clamps a time into `[minTime, maxTime]`, used by Now / preset actions. */
export function clampTimeToRange(
  time: PlainTime,
  minTime?: PlainTime | null,
  maxTime?: PlainTime | null,
): PlainTime {
  if (minTime && compareTime(time, minTime) < 0) return minTime;
  if (maxTime && compareTime(time, maxTime) > 0) return maxTime;
  return time;
}
