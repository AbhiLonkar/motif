import * as React from "react";
import { ArrowRight } from "lucide-react";
import { cn } from "@/lib/utils";
import { dataAttr, type SlotClassNames } from "@/lib/compose";
import { useControllableState } from "@/lib/use-controllable-state";
import { useFieldControl } from "@/lib/use-field";
import { useLocale, useMessages } from "@/lib/locale";
import {
  MS_PER_DAY,
  MS_PER_MINUTE,
  compareTime,
  durationUntil,
  isEqualTime,
  toISOTime,
  type PlainTime,
  type TimeGranularity,
} from "@/lib/datetime";
import { formatDuration, formatTime, type HourCycle } from "@/lib/time-locale";

/**
 * A start time and an end time, with the rules that only make sense when you have both.
 *
 * **Why this is its own family rather than two TimeFields.** Two independent fields cannot answer
 * the question the user is actually asking, which is "how long is this?". Four things only exist
 * once the pair is considered together:
 *
 * 1. **Order.** An end before a start is either an error or an overnight span, and which one it is
 *    is a property of the *form*, not of either field. A shift planner wants 22:00-02:00 to be four
 *    hours; a meeting scheduler wants it rejected.
 * 2. **Duration.** "2 hr 30 min" is the number the user is really choosing, and it has to be shown
 *    and validated against `minDuration` / `maxDuration`.
 * 3. **Auto-advance.** Setting a start should move focus to the end, because nobody sets one
 *    without the other.
 * 4. **Submission.** One logical value, two form fields.
 *
 * **The field is a render prop.** TimeField lives in its own family and a registry component may
 * not import another family (check:registry enforces it, and it is why `@/lib/menu` and
 * `@/lib/date-picker-core` exist). Rather than duplicate the segment engine here, the consumer
 * passes `renderField`, exactly as DateRangePicker does. The playground wires it to TimeField in
 * one line; a user copying this file wires it to whatever field they already have.
 */

/* -------------------------------------------------------------------------------------------------
 * Messages
 * -----------------------------------------------------------------------------------------------*/

export interface TimeRangePickerMessages {
  start: string;
  end: string;
  /** Separator read between the two fields. */
  to: string;
  /** Shown beside an overnight span. */
  nextDay: string;
  /** The duration line: "2 hr 30 min". */
  duration: (formatted: string) => string;
  /** The end is at or before the start and overnight spans are off. */
  endBeforeStart: string;
  tooShort: (minimum: string) => string;
  tooLong: (maximum: string) => string;
}

export const DEFAULT_TIME_RANGE_PICKER_MESSAGES: TimeRangePickerMessages = {
  start: "Start time",
  end: "End time",
  to: "to",
  nextDay: "+1 day",
  duration: (formatted) => formatted,
  endBeforeStart: "The end time must be after the start time.",
  tooShort: (minimum) => `This must last at least ${minimum}.`,
  tooLong: (maximum) => `This cannot last more than ${maximum}.`,
};

/* -------------------------------------------------------------------------------------------------
 * Value and validation
 * -----------------------------------------------------------------------------------------------*/

export interface TimeRangeValue {
  start: PlainTime | null;
  end: PlainTime | null;
}

export const EMPTY_TIME_RANGE: TimeRangeValue = { start: null, end: null };

export interface TimeRangeValidation {
  /** `null` when the range is valid (or still incomplete). */
  error: string | null;
  endBeforeStart: boolean;
  tooShort: boolean;
  tooLong: boolean;
  /** The span runs past midnight. Only possible when `allowOvernight` is set. */
  overnight: boolean;
  /** Milliseconds from start to end, or null while incomplete. */
  durationMs: number | null;
}

export const VALID_TIME_RANGE: TimeRangeValidation = {
  error: null,
  endBeforeStart: false,
  tooShort: false,
  tooLong: false,
  overnight: false,
  durationMs: null,
};

export interface ValidateTimeRangeOptions {
  allowOvernight?: boolean;
  /** Minimum span in minutes. */
  minDuration?: number;
  /** Maximum span in minutes. */
  maxDuration?: number;
  locale?: string;
  messages: TimeRangePickerMessages;
}

/**
 * The whole rule set, as a pure function.
 *
 * Exported because a form doing its own validation needs the same answer, and because the branch
 * table here is the part most worth testing directly.
 */
export function validateTimeRange(
  value: TimeRangeValue,
  {
    allowOvernight = false,
    minDuration,
    maxDuration,
    locale,
    messages,
  }: ValidateTimeRangeOptions,
): TimeRangeValidation {
  const { start, end } = value;
  if (!start || !end) return VALID_TIME_RANGE;

  const sameOrEarlier = compareTime(end, start) <= 0;

  if (sameOrEarlier && !allowOvernight) {
    return { ...VALID_TIME_RANGE, error: messages.endBeforeStart, endBeforeStart: true };
  }

  // `durationUntil` already treats an end at or before the start as the next day, which is
  // exactly the overnight rule â€” so there is no second code path for it.
  const durationMs = durationUntil(start, end);
  const overnight = sameOrEarlier;

  if (minDuration !== undefined && durationMs < minDuration * MS_PER_MINUTE) {
    return {
      ...VALID_TIME_RANGE,
      error: messages.tooShort(formatDuration(minDuration * MS_PER_MINUTE, locale)),
      tooShort: true,
      overnight,
      durationMs,
    };
  }

  if (maxDuration !== undefined && durationMs > maxDuration * MS_PER_MINUTE) {
    return {
      ...VALID_TIME_RANGE,
      error: messages.tooLong(formatDuration(maxDuration * MS_PER_MINUTE, locale)),
      tooLong: true,
      overnight,
      durationMs,
    };
  }

  return { ...VALID_TIME_RANGE, overnight, durationMs };
}

/* -------------------------------------------------------------------------------------------------
 * Props
 * -----------------------------------------------------------------------------------------------*/

export type TimeRangePickerSlot =
  | "fields"
  | "field"
  | "separator"
  | "duration"
  | "nextDay"
  | "error";

/** What `renderField` receives. Spread the first three onto a TimeField. */
export interface TimeRangeFieldRenderProps {
  which: "start" | "end";
  value: PlainTime | null;
  onValueChange: (value: PlainTime | null) => void;
  /** The accessible label for this field. */
  "aria-label": string;
  granularity: TimeGranularity;
  hourCycle?: HourCycle;
  locale?: string;
  step?: number;
  disabled: boolean;
  readOnly: boolean;
  required: boolean;
  /** True when this field is the one the error is about. */
  invalid: boolean;
  /** Focused by auto-advance; wire it to the field's ref if the field exposes one. */
  ref: React.Ref<{ focus: () => void }>;
}

type TimeRangePickerOwnProps = {
  value?: TimeRangeValue;
  defaultValue?: TimeRangeValue;
  onValueChange?: (value: TimeRangeValue) => void;
  onValidationChange?: (validation: TimeRangeValidation) => void;

  /** Renders each of the two fields. See the family note on why this is a render prop. */
  renderField: (props: TimeRangeFieldRenderProps) => React.ReactNode;

  granularity?: TimeGranularity;
  hourCycle?: HourCycle;
  locale?: string;
  /** Minutes per arrow step, passed through to both fields. */
  step?: number;

  /**
   * Allow the end to be at or before the start, meaning the next day.
   *
   * **Default false.** Most ranges are within a day, and an accidental 17:00-09:00 silently
   * becoming a sixteen-hour span is a worse failure than an error message. Shift planners and
   * opening-hours editors set it.
   */
  allowOvernight?: boolean;
  /** Minimum and maximum span, in minutes. */
  minDuration?: number;
  maxDuration?: number;

  /** Show the computed duration under the fields. Default true. */
  showDuration?: boolean;
  /**
   * Move focus to the end field once a start is entered. Default true.
   *
   * Only fires on a *transition* from no start to a start, so correcting a start later does not
   * yank focus away mid-edit.
   */
  autoAdvance?: boolean;

  disabled?: boolean;
  readOnly?: boolean;
  required?: boolean;

  /** Submitted as "HH:mm[:ss]" under these names. `name` derives both when given. */
  name?: string;
  startName?: string;
  endName?: string;
  form?: string;

  messages?: Partial<TimeRangePickerMessages>;
  classNames?: SlotClassNames<TimeRangePickerSlot>;
};

export type TimeRangePickerProps = Omit<
  React.ComponentProps<"div">,
  "defaultValue" | "onChange" | "children"
> &
  TimeRangePickerOwnProps;

/* -------------------------------------------------------------------------------------------------
 * TimeRangePicker
 * -----------------------------------------------------------------------------------------------*/

export function TimeRangePicker({
  value: valueProp,
  defaultValue,
  onValueChange,
  onValidationChange,
  renderField,
  granularity = "minute",
  hourCycle,
  locale: localeProp,
  step,
  allowOvernight = false,
  minDuration,
  maxDuration,
  showDuration = true,
  autoAdvance = true,
  disabled: disabledProp,
  readOnly: readOnlyProp,
  required: requiredProp,
  name,
  startName,
  endName,
  form,
  messages: messagesProp,
  classNames,
  className,
  ...rest
}: TimeRangePickerProps) {
  const localeConfig = useLocale();
  const locale = localeProp ?? localeConfig.locale;
  const messages = useMessages(DEFAULT_TIME_RANGE_PICKER_MESSAGES, messagesProp);

  const [value, setValue] = useControllableState<TimeRangeValue>({
    value: valueProp,
    defaultValue: defaultValue ?? EMPTY_TIME_RANGE,
    onChange: onValueChange,
  });

  const { props: fieldProps } = useFieldControl({
    ...rest,
    disabled: disabledProp,
    readOnly: readOnlyProp,
    required: requiredProp,
  });
  const disabled = fieldProps.disabled ?? false;
  const readOnly = fieldProps.readOnly ?? false;
  const required = fieldProps.required ?? false;

  const endRef = React.useRef<{ focus: () => void } | null>(null);
  const startRef = React.useRef<{ focus: () => void } | null>(null);

  const validation = React.useMemo(
    () =>
      validateTimeRange(value, {
        allowOvernight,
        minDuration,
        maxDuration,
        locale,
        messages,
      }),
    [value, allowOvernight, minDuration, maxDuration, locale, messages],
  );

  const lastValidation = React.useRef<TimeRangeValidation | null>(null);
  React.useEffect(() => {
    if (lastValidation.current?.error === validation.error) return;
    lastValidation.current = validation;
    onValidationChange?.(validation);
  }, [validation, onValidationChange]);

  const setStart = React.useCallback(
    (start: PlainTime | null) => {
      if (isEqualTime(start, value.start)) return;
      const hadNoStart = value.start === null;
      setValue({ ...value, start });
      // Auto-advance only on the transition into having a start, so editing it later does not
      // steal focus mid-keystroke.
      if (autoAdvance && start && hadNoStart && value.end === null) {
        endRef.current?.focus();
      }
    },
    [value, setValue, autoAdvance],
  );

  const setEnd = React.useCallback(
    (end: PlainTime | null) => {
      if (isEqualTime(end, value.end)) return;
      setValue({ ...value, end });
    },
    [value, setValue],
  );

  const resolvedStartName = startName ?? (name ? `${name}.start` : undefined);
  const resolvedEndName = endName ?? (name ? `${name}.end` : undefined);

  const durationText =
    validation.durationMs === null ? null : formatDuration(validation.durationMs, locale);

  // The spoken summary. Built from the formatted times rather than the raw numbers so a screen
  // reader hears the same thing the sighted user reads.
  const summary =
    value.start && value.end
      ? `${formatTime(value.start, { locale, hourCycle, granularity })} ${messages.to} ${formatTime(
          value.end,
          { locale, hourCycle, granularity },
        )}${validation.overnight ? ` (${messages.nextDay})` : ""}${
          durationText ? `, ${durationText}` : ""
        }`
      : undefined;

  const groupProps: Record<string, unknown> = { ...fieldProps };
  delete groupProps.name;

  return (
    <div
      {...(groupProps as React.ComponentProps<"div">)}
      role="group"
      data-slot="time-range-picker"
      data-disabled={dataAttr(disabled)}
      data-readonly={dataAttr(readOnly)}
      data-invalid={dataAttr(validation.error !== null)}
      data-overnight={dataAttr(validation.overnight)}
      aria-invalid={validation.error !== null || undefined}
      aria-disabled={disabled || undefined}
      aria-required={required || undefined}
      className={cn("[--time-range-gap:0.5rem] flex w-full min-w-0 flex-col", className)}
    >
      <div
        data-slot="time-range-picker-fields"
        className={cn(
          "flex w-full min-w-0 flex-wrap items-center gap-(--time-range-gap)",
          classNames?.fields,
        )}
      >
        <div
          data-slot="time-range-picker-field"
          data-which="start"
          className={cn("min-w-0 flex-1", classNames?.field)}
        >
          {renderField({
            which: "start",
            value: value.start,
            onValueChange: setStart,
            "aria-label": messages.start,
            granularity,
            hourCycle,
            locale,
            step,
            disabled,
            readOnly,
            required,
            // The error is about the pair; it is shown on the END field, which is the one the
            // user can act on â€” telling someone their start is wrong when the end is what came
            // out of order sends them to the wrong control.
            invalid: false,
            ref: startRef,
          })}
        </div>

        <span
          data-slot="time-range-picker-separator"
          aria-hidden="true"
          className={cn("shrink-0 text-muted-foreground", classNames?.separator)}
        >
          <ArrowRight className="size-4 rtl:-scale-x-100" />
        </span>

        <div
          data-slot="time-range-picker-field"
          data-which="end"
          className={cn("min-w-0 flex-1", classNames?.field)}
        >
          {renderField({
            which: "end",
            value: value.end,
            onValueChange: setEnd,
            "aria-label": messages.end,
            granularity,
            hourCycle,
            locale,
            step,
            disabled,
            readOnly,
            required,
            invalid: validation.error !== null,
            ref: endRef,
          })}
        </div>

        {validation.overnight && (
          <span
            data-slot="time-range-picker-next-day"
            className={cn(
              "shrink-0 rounded-sm bg-muted px-1.5 py-0.5 text-xs text-muted-foreground",
              classNames?.nextDay,
            )}
          >
            {messages.nextDay}
          </span>
        )}
      </div>

      {showDuration && durationText && validation.error === null && (
        <span
          data-slot="time-range-picker-duration"
          className={cn("mt-1 text-xs text-muted-foreground", classNames?.duration)}
        >
          {messages.duration(durationText)}
        </span>
      )}

      {/*
        The error lives in a polite live region that exists from the first render, so it is
        announced when it appears rather than on load (the Field convention).
      */}
      <span role="status" aria-live="polite" className="sr-only">
        {validation.error ?? ""}
      </span>

      {validation.error && (
        <span
          data-slot="time-range-picker-error"
          className={cn("mt-1 text-xs text-destructive", classNames?.error)}
        >
          {validation.error}
        </span>
      )}

      {/* The whole range, for a screen reader entering the group. */}
      {summary && <span className="sr-only">{summary}</span>}

      {/*
        Hidden inputs, so an uncontrolled picker inside a plain <form> submits both ends and
        FormData just works.
      */}
      {resolvedStartName !== undefined && (
        <input
          type="hidden"
          data-slot="time-range-picker-input"
          name={resolvedStartName}
          form={form}
          value={value.start ? toISOTime(value.start) : ""}
          disabled={disabled || undefined}
        />
      )}
      {resolvedEndName !== undefined && (
        <input
          type="hidden"
          data-slot="time-range-picker-input"
          name={resolvedEndName}
          form={form}
          value={value.end ? toISOTime(value.end) : ""}
          disabled={disabled || undefined}
        />
      )}
    </div>
  );
}

/* -------------------------------------------------------------------------------------------------
 * Helpers
 * -----------------------------------------------------------------------------------------------*/

/**
 * The span in milliseconds, honouring the overnight rule.
 *
 * Exported for summary lines and totals ("38 hr this week") that need the same number the picker
 * shows, without re-deriving the overnight case and getting it wrong.
 */
export function timeRangeDuration(
  value: TimeRangeValue,
  { allowOvernight = false }: { allowOvernight?: boolean } = {},
): number | null {
  const { start, end } = value;
  if (!start || !end) return null;
  if (compareTime(end, start) <= 0 && !allowOvernight) return null;
  return durationUntil(start, end);
}

/** True when the span crosses midnight. */
export function isOvernight(value: TimeRangeValue): boolean {
  const { start, end } = value;
  if (!start || !end) return false;
  return compareTime(end, start) <= 0;
}

/** A whole day in milliseconds, for callers comparing against `timeRangeDuration`. */
export const FULL_DAY_MS = MS_PER_DAY;
