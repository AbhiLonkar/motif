import * as React from "react";
import { CalendarDays } from "lucide-react";
import { cn } from "@/lib/utils";
import { composeEventHandlers, dataAttr } from "@/lib/compose";
import { useControllableState } from "@/lib/use-controllable-state";
import { useMergedRefs } from "@/lib/use-merged-refs";
import { useLocale, useMessages } from "@/lib/locale";
import { useMediaQuery } from "@/lib/use-media-query";
import { addDays, endOfMonth, isEqual, startOfMonth, toISODate, type PlainDate } from "@/lib/date";
import { formatDateLabel } from "@/lib/date-locale";
import {
  EMPTY_RANGE,
  PickerDialog,
  formatRange,
  isDateBlocked,
  nightsBetween,
  normalizeRangeEnds,
  pickerButtonClassName,
  pickerPrimaryButtonClassName,
  pickerTriggerClassName,
  useFocusCalendarDay,
  usePickerState,
  usePresentation,
  validateRange,
  type DateRangeValidation,
  type DateRangeValue,
  type EndBeforeStartBehaviour,
  type PickerPresentation,
} from "@/lib/date-picker-core";

export { EMPTY_RANGE, formatRange, nightsBetween, previousPeriod } from "@/lib/date-picker-core";
export type {
  DateRangeValidation,
  DateRangeValue,
  EndBeforeStartBehaviour,
} from "@/lib/date-picker-core";

/* -------------------------------------------------------------------------------------------------
 * Messages
 * -----------------------------------------------------------------------------------------------*/

export interface DateRangePickerMessages {
  startLabel: string;
  endLabel: string;
  /** Between the two fields: an en dash, not a hyphen. */
  separator: string;
  chooseRange: string;
  chooseRangeWithValue: (range: string) => string;
  dialogLabel: string;
  apply: string;
  cancel: string;
  clear: string;
  placeholder: string;
  endBeforeStart: string;
  rangeTooShort: (minimum: number) => string;
  rangeTooLong: (maximum: number) => string;
  rangeCrossesUnavailable: string;
  nights: (count: number) => string;
}

export const DEFAULT_DATE_RANGE_PICKER_MESSAGES: DateRangePickerMessages = {
  startLabel: "Start date",
  endLabel: "End date",
  separator: "–",
  chooseRange: "Choose date range",
  chooseRangeWithValue: (range) => `Choose date range, selected range is ${range}`,
  dialogLabel: "Choose a date range",
  apply: "Apply",
  cancel: "Cancel",
  clear: "Clear",
  placeholder: "Pick a date range",
  endBeforeStart: "The end date must be on or after the start date.",
  rangeTooShort: (minimum) => `Select at least ${minimum} days.`,
  rangeTooLong: (maximum) => `Select at most ${maximum} days.`,
  rangeCrossesUnavailable: "That range includes a date that is not available.",
  nights: (count) => (count === 1 ? "1 night" : `${count} nights`),
};

/* -------------------------------------------------------------------------------------------------
 * Context
 * -----------------------------------------------------------------------------------------------*/

interface RangeContextValue {
  baseId: string;
  contentId: string;
  open: boolean;
  setOpen: (open: boolean) => void;
  dismiss: () => void;
  value: DateRangeValue;
  displayValue: DateRangeValue;
  setRange: (range: DateRangeValue) => void;
  draft: boolean;
  applyDraft: () => void;
  cancelDraft: () => void;
  month: PlainDate;
  setMonth: (month: PlainDate) => void;
  today: PlainDate;
  locale: string | undefined;
  timeZone: string | undefined;
  minDate: PlainDate | null | undefined;
  maxDate: PlainDate | null | undefined;
  isDateUnavailable: ((date: PlainDate) => boolean) | undefined;
  disabled: boolean;
  readOnly: boolean;
  messages: DateRangePickerMessages;
  validation: DateRangeValidation;
  numberOfMonths: number;
  presentation: "popover" | "sheet";
  trigger: HTMLElement | null;
  setTrigger: (node: HTMLElement | null) => void;
  autoAdvance: boolean;
  /** Set by the end field so the start field can hand focus over. */
  focusEnd: React.RefObject<(() => void) | null>;
}

const RangeContext = React.createContext<RangeContextValue | null>(null);

export function useDateRangePicker(part = "useDateRangePicker") {
  const ctx = React.useContext(RangeContext);
  if (!ctx) throw new Error(`<${part}> must be used inside <DateRangePicker>.`);
  return ctx;
}

/* -------------------------------------------------------------------------------------------------
 * DateRangePicker (root)
 * -----------------------------------------------------------------------------------------------*/

export interface DateRangePickerProps {
  value?: DateRangeValue;
  defaultValue?: DateRangeValue;
  /** Fires only when **both** ends are set and the range is valid. */
  onValueChange?: (value: DateRangeValue) => void;
  /** Fires on every change, including a half-finished range. */
  onPartialChange?: (value: DateRangeValue) => void;
  onValidationChange?: (validation: DateRangeValidation) => void;

  open?: boolean;
  defaultOpen?: boolean;
  onOpenChange?: (open: boolean) => void;

  locale?: string;
  timeZone?: string;
  minDate?: PlainDate | null;
  maxDate?: PlainDate | null;
  isDateUnavailable?: (date: PlainDate) => boolean;

  /** Shortest allowed span in days, counting both ends. */
  minRangeLength?: number;
  maxRangeLength?: number;
  /** Reject a range containing an unavailable day. Default true. */
  excludeUnavailable?: boolean;
  /** What an end-before-start range does. Default "error". */
  onEndBeforeStart?: EndBeforeStartBehaviour;

  /**
   * Hold changes until Apply. **Default true** for a range, unlike DatePicker.
   *
   * A range is two interactions, and the half-finished state between them is not a value anyone
   * wants committed: without a draft, picking a new start would momentarily clear the end and
   * fire a change for a range the user never chose. Apply / Cancel makes the boundary explicit.
   */
  draft?: boolean;

  /** Months shown side by side. Default 2 on desktop, 1 below sm. */
  numberOfMonths?: number;
  /** Move focus to the end field once a complete start date is entered. Default true. */
  autoAdvance?: boolean;
  presentation?: PickerPresentation;

  disabled?: boolean;
  readOnly?: boolean;
  /** Hidden inputs: `${name}.start` / `${name}.end` unless overridden. */
  name?: string;
  startName?: string;
  endName?: string;
  form?: string;

  messages?: Partial<DateRangePickerMessages>;
  className?: string;
  children?: React.ReactNode;
}

/**
 * A range picker: two segmented fields plus a two-month calendar in a dialog.
 *
 * Completing the start date moves focus to the end field, so a range can be typed straight
 * through. Validation (order, length, unavailable days) is reported through `onValidationChange`
 * and announced politely, and Apply is blocked while the range is invalid.
 *
 * Like DatePicker, the Calendar and DateFields are rendered by the consumer through render
 * props — a registry component may not import another family.
 */
export function DateRangePicker({
  value: valueProp,
  defaultValue,
  onValueChange,
  onPartialChange,
  onValidationChange,
  open: openProp,
  defaultOpen,
  onOpenChange,
  locale: localeProp,
  timeZone: timeZoneProp,
  minDate,
  maxDate,
  isDateUnavailable,
  minRangeLength,
  maxRangeLength,
  excludeUnavailable = true,
  onEndBeforeStart = "error",
  draft = true,
  numberOfMonths,
  autoAdvance = true,
  presentation = "auto",
  disabled = false,
  readOnly = false,
  name,
  startName,
  endName,
  form,
  messages: messagesProp,
  className,
  children,
}: DateRangePickerProps) {
  const localeConfig = useLocale();
  const locale = localeProp ?? localeConfig.locale;
  const timeZone = timeZoneProp ?? localeConfig.timeZone;
  const messages = useMessages(DEFAULT_DATE_RANGE_PICKER_MESSAGES, messagesProp);
  const baseId = React.useId();
  const focusEnd = React.useRef<(() => void) | null>(null);
  const resolvedPresentation = usePresentation(presentation);

  const [value, setValue] = useControllableState<DateRangeValue>({
    value: valueProp,
    defaultValue: defaultValue ?? EMPTY_RANGE,
    onChange: onValueChange,
  });

  const monthAnchor = React.useCallback(
    (current: DateRangeValue) => current.start ?? startOfMonth(todayOf(timeZone)),
    [timeZone],
  );

  const state = usePickerState<DateRangeValue>({
    value,
    setValue,
    open: openProp,
    defaultOpen,
    onOpenChange,
    draft,
    disabled,
    readOnly,
    monthAnchor,
    minDate,
    maxDate,
    timeZone,
  });

  const isSmall = useMediaQuery("(max-width: 639px)");
  const months = numberOfMonths ?? (isSmall ? 1 : 2);

  const validation = React.useMemo(
    () =>
      validateRange(state.displayValue, {
        endBeforeStartMessage: messages.endBeforeStart,
        tooShortMessage: messages.rangeTooShort,
        tooLongMessage: messages.rangeTooLong,
        crossesUnavailableMessage: messages.rangeCrossesUnavailable,
        minRangeLength,
        maxRangeLength,
        isDateUnavailable,
        excludeUnavailable,
        onEndBeforeStart,
      }),
    [
      state.displayValue,
      messages,
      minRangeLength,
      maxRangeLength,
      isDateUnavailable,
      excludeUnavailable,
      onEndBeforeStart,
    ],
  );

  const lastValidation = React.useRef<string | null>(null);
  React.useEffect(() => {
    if (lastValidation.current === validation.error) return;
    lastValidation.current = validation.error;
    onValidationChange?.(validation);
  }, [validation, onValidationChange]);

  const setRange = React.useCallback(
    (next: DateRangeValue) => {
      if (readOnly || disabled) return;
      // "swap" normalizes here, before anything downstream sees the range, so the calendar and
      // the hidden inputs never show a backwards one. "error" keeps what the user entered so the
      // message can point at it.
      const settled = normalizeRangeEnds(next, onEndBeforeStart);
      onPartialChange?.(settled);
      state.change(settled);
    },
    [readOnly, disabled, onEndBeforeStart, onPartialChange, state],
  );

  const [trigger, setTrigger] = React.useState<HTMLElement | null>(null);

  const context: RangeContextValue = {
    baseId,
    contentId: `${baseId}-dialog`,
    open: state.open,
    setOpen: state.setOpen,
    dismiss: state.dismiss,
    value,
    displayValue: state.displayValue,
    setRange,
    draft,
    applyDraft: state.applyDraft,
    cancelDraft: state.cancelDraft,
    month: state.month,
    setMonth: state.setMonth,
    today: state.today,
    locale,
    timeZone,
    minDate,
    maxDate,
    isDateUnavailable,
    disabled,
    readOnly,
    messages,
    validation,
    numberOfMonths: months,
    presentation: resolvedPresentation,
    trigger,
    setTrigger,
    autoAdvance,
    focusEnd,
  };

  const resolvedStartName = startName ?? (name ? `${name}.start` : undefined);
  const resolvedEndName = endName ?? (name ? `${name}.end` : undefined);

  return (
    <RangeContext value={context}>
      <div
        data-slot="date-range-picker"
        data-state={state.open ? "open" : "closed"}
        data-disabled={dataAttr(disabled)}
        data-invalid={dataAttr(validation.error !== null)}
        className={cn("relative flex w-full min-w-0 flex-col gap-1", className)}
      >
        {children}

        {resolvedStartName && (
          <input
            type="hidden"
            data-slot="date-range-picker-input"
            name={resolvedStartName}
            form={form}
            value={value.start ? toISODate(value.start) : ""}
            disabled={disabled || undefined}
          />
        )}
        {resolvedEndName && (
          <input
            type="hidden"
            data-slot="date-range-picker-input"
            name={resolvedEndName}
            form={form}
            value={value.end ? toISODate(value.end) : ""}
            disabled={disabled || undefined}
          />
        )}
      </div>
    </RangeContext>
  );
}

function todayOf(timeZone: string | undefined): PlainDate {
  const parts = new Intl.DateTimeFormat("en-US-u-ca-gregory", {
    timeZone,
    year: "numeric",
    month: "numeric",
    day: "numeric",
  }).formatToParts(new Date());
  const read = (type: string) => Number(parts.find((part) => part.type === type)?.value ?? "1");
  return { year: read("year"), month: read("month"), day: read("day") };
}

/* -------------------------------------------------------------------------------------------------
 * Fields
 * -----------------------------------------------------------------------------------------------*/

/** What one of the two DateFields needs. */
export interface RangeFieldRenderProps {
  value: PlainDate | null;
  onValueChange: (value: PlainDate | null) => void;
  "aria-label": string;
  locale: string | undefined;
  timeZone: string | undefined;
  minDate: PlainDate | null | undefined;
  maxDate: PlainDate | null | undefined;
  disabled: boolean;
  readOnly: boolean;
  /** Only on the end field: register its focus() so the start field can hand over. */
  ref?: (handle: { focus: () => void } | null) => void;
}

export interface DateRangePickerFieldProps {
  /**
   * Renders both fields. Called once per end:
   * ```tsx
   * <DateRangePickerField>
   *   {(props) => <DateField {...props} />}
   * </DateRangePickerField>
   * ```
   */
  children: (props: RangeFieldRenderProps, end: "start" | "end") => React.ReactNode;
  className?: string;
}

/**
 * The two segmented fields with a separator between them.
 *
 * They are one labelled group, so a screen reader announces "Start date" and "End date" as parts
 * of one control rather than two unrelated date inputs. Completing the start date hands focus to
 * the end field, which is the point of typing a range rather than clicking one.
 */
export function DateRangePickerField({ children, className }: DateRangePickerFieldProps) {
  const ctx = useDateRangePicker("DateRangePickerField");

  return (
    <div
      role="group"
      aria-label={ctx.messages.dialogLabel}
      aria-invalid={ctx.validation.error !== null || undefined}
      data-slot="date-range-picker-field"
      className={cn("flex min-w-0 flex-1 items-center gap-2", className)}
    >
      {children(
        {
          value: ctx.displayValue.start,
          onValueChange: (date) => {
            ctx.setRange({ ...ctx.displayValue, start: date });
            if (date) {
              ctx.setMonth(startOfMonth(date));
              if (ctx.autoAdvance) ctx.focusEnd.current?.();
            }
          },
          "aria-label": ctx.messages.startLabel,
          locale: ctx.locale,
          timeZone: ctx.timeZone,
          minDate: ctx.minDate,
          maxDate: ctx.maxDate,
          disabled: ctx.disabled,
          readOnly: ctx.readOnly,
        },
        "start",
      )}

      <span
        aria-hidden="true"
        data-slot="date-range-picker-separator"
        className="shrink-0 text-muted-foreground"
      >
        {ctx.messages.separator}
      </span>

      {children(
        {
          value: ctx.displayValue.end,
          onValueChange: (date) => ctx.setRange({ ...ctx.displayValue, end: date }),
          "aria-label": ctx.messages.endLabel,
          locale: ctx.locale,
          timeZone: ctx.timeZone,
          // The end can never precede the start, so the field enforces it where it can.
          minDate: ctx.displayValue.start ?? ctx.minDate,
          maxDate: ctx.maxDate,
          disabled: ctx.disabled,
          readOnly: ctx.readOnly,
          ref: (handle) => {
            ctx.focusEnd.current = handle ? () => handle.focus() : null;
          },
        },
        "end",
      )}
    </div>
  );
}

/* -------------------------------------------------------------------------------------------------
 * Trigger
 * -----------------------------------------------------------------------------------------------*/

export type DateRangePickerTriggerProps = Omit<React.ComponentProps<"button">, "type" | "value"> & {
  /** Show the formatted range on the button ("1 – 8 Dec 2026") instead of only an icon. */
  showLabel?: boolean;
  placeholder?: string;
  formatOptions?: Intl.DateTimeFormatOptions;
};

/**
 * The calendar button, optionally showing the whole range.
 *
 * With `showLabel` the text comes from `Intl.DateTimeFormat#formatRange`, which collapses
 * whatever the two dates share (one month when both are in December) using the locale's own
 * separator. The visible text is `aria-hidden`; the accessible name carries the long spoken form.
 */
export function DateRangePickerTrigger({
  showLabel = false,
  placeholder,
  formatOptions,
  className,
  children,
  onClick,
  ref,
  ...props
}: DateRangePickerTriggerProps) {
  const ctx = useDateRangePicker("DateRangePickerTrigger");
  const mergedRef = useMergedRefs<HTMLButtonElement>(ref, ctx.setTrigger);
  const { start, end } = ctx.value;
  const complete = start !== null && end !== null;

  const label = complete
    ? ctx.messages.chooseRangeWithValue(
        `${formatDateLabel(start, ctx.locale)} – ${formatDateLabel(end, ctx.locale)}`,
      )
    : ctx.messages.chooseRange;
  const text = complete
    ? formatRange(start, end, ctx.locale, formatOptions)
    : (placeholder ?? ctx.messages.placeholder);

  return (
    <button
      {...props}
      ref={mergedRef}
      type="button"
      data-slot="date-range-picker-trigger"
      data-state={ctx.open ? "open" : "closed"}
      data-placeholder={complete ? undefined : ""}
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
        className,
      )}
    >
      {children ?? (
        <>
          <CalendarDays aria-hidden="true" className="size-4 shrink-0" />
          {showLabel && <span aria-hidden="true">{text}</span>}
        </>
      )}
    </button>
  );
}

/* -------------------------------------------------------------------------------------------------
 * Content
 * -----------------------------------------------------------------------------------------------*/

export type DateRangePickerContentProps = {
  container?: HTMLElement | null;
  dir?: "ltr" | "rtl";
  className?: string;
  classNames?: { panel?: string; backdrop?: string; dialog?: string };
  children?: React.ReactNode;
};

export function DateRangePickerContent({
  container,
  dir,
  className,
  classNames,
  children,
}: DateRangePickerContentProps) {
  const ctx = useDateRangePicker("DateRangePickerContent");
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
 * Calendar
 * -----------------------------------------------------------------------------------------------*/

/** What the Calendar needs to be driven as a range picker. */
export interface RangeCalendarRenderProps {
  mode: "range";
  value: { start: PlainDate; end: PlainDate | null } | null;
  onValueChange: (value: { start: PlainDate; end: PlainDate | null } | null) => void;
  month: PlainDate;
  onMonthChange: (month: PlainDate) => void;
  numberOfMonths: number;
  locale: string | undefined;
  timeZone: string | undefined;
  minDate: PlainDate | null | undefined;
  maxDate: PlainDate | null | undefined;
  isDateUnavailable: ((date: PlainDate) => boolean) | undefined;
  readOnly: boolean;
}

export interface DateRangePickerCalendarProps {
  children: (props: RangeCalendarRenderProps) => React.ReactNode;
  className?: string;
}

/**
 * Connects a Calendar in range mode.
 *
 * Calendar's range value uses `end: null` for a half-finished range — the same shape under a
 * different name — so the conversion is one line each way.
 */
export function DateRangePickerCalendar({ children, className }: DateRangePickerCalendarProps) {
  const ctx = useDateRangePicker("DateRangePickerCalendar");
  const ref = React.useRef<HTMLDivElement>(null);
  useFocusCalendarDay(ctx.open, ref);

  return (
    <div ref={ref} data-slot="date-range-picker-calendar" className={className}>
      {children({
        mode: "range",
        value: ctx.displayValue.start
          ? { start: ctx.displayValue.start, end: ctx.displayValue.end }
          : null,
        onValueChange: (range) =>
          ctx.setRange({ start: range?.start ?? null, end: range?.end ?? null }),
        month: ctx.month,
        onMonthChange: ctx.setMonth,
        numberOfMonths: ctx.numberOfMonths,
        locale: ctx.locale,
        timeZone: ctx.timeZone,
        minDate: ctx.minDate,
        maxDate: ctx.maxDate,
        isDateUnavailable: ctx.isDateUnavailable,
        readOnly: ctx.readOnly,
      })}
    </div>
  );
}

/* -------------------------------------------------------------------------------------------------
 * Presets
 * -----------------------------------------------------------------------------------------------*/

export interface DateRangePreset {
  id: string;
  label: string;
  getRange: (today: PlainDate) => { start: PlainDate; end: PlainDate };
}

/** Stock analytics ranges, all computed from the picker's zoned `today`. */
export const DEFAULT_RANGE_PRESETS: DateRangePreset[] = [
  { id: "today", label: "Today", getRange: (today) => ({ start: today, end: today }) },
  {
    id: "last-7",
    label: "Last 7 days",
    getRange: (today) => ({ start: addDays(today, -6), end: today }),
  },
  {
    id: "last-30",
    label: "Last 30 days",
    getRange: (today) => ({ start: addDays(today, -29), end: today }),
  },
  {
    id: "this-month",
    label: "This month",
    getRange: (today) => ({ start: startOfMonth(today), end: endOfMonth(today) }),
  },
  {
    id: "last-month",
    label: "Last month",
    getRange: (today) => {
      const lastMonth = addDays(startOfMonth(today), -1);
      return { start: startOfMonth(lastMonth), end: endOfMonth(lastMonth) };
    },
  },
];

export type DateRangePickerPresetsProps = React.ComponentProps<"div"> & {
  presets?: DateRangePreset[];
};

export function DateRangePickerPresets({
  presets = DEFAULT_RANGE_PRESETS,
  className,
  ...props
}: DateRangePickerPresetsProps) {
  const ctx = useDateRangePicker("DateRangePickerPresets");
  return (
    <div
      data-slot="date-range-picker-presets"
      className={cn(
        "flex gap-2 overflow-x-auto pb-1 sm:w-40 sm:flex-col sm:overflow-visible sm:border-e sm:border-border sm:pe-3",
        className,
      )}
      {...props}
    >
      {presets.map((preset) => {
        const range = preset.getRange(ctx.today);
        const blocked =
          isDateBlocked(range.start, { minDate: ctx.minDate, maxDate: ctx.maxDate }) ||
          isDateBlocked(range.end, { minDate: ctx.minDate, maxDate: ctx.maxDate });
        const active =
          isEqual(ctx.displayValue.start, range.start) && isEqual(ctx.displayValue.end, range.end);
        return (
          <button
            key={preset.id}
            type="button"
            data-slot="date-range-picker-preset"
            data-active={dataAttr(active)}
            disabled={blocked}
            onClick={() => {
              ctx.setRange(range);
              ctx.setMonth(startOfMonth(range.start));
            }}
            className={cn(
              "shrink-0 rounded-md px-3 py-1.5 text-start text-sm whitespace-nowrap outline-none transition-colors",
              "hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
              "data-active:bg-primary data-active:text-primary-foreground data-active:hover:bg-primary",
              "disabled:pointer-events-none disabled:opacity-40",
            )}
          >
            {preset.label}
          </button>
        );
      })}
    </div>
  );
}

/* -------------------------------------------------------------------------------------------------
 * Footer
 * -----------------------------------------------------------------------------------------------*/

export type DateRangePickerFooterProps = React.ComponentProps<"div"> & {
  /** Show "N nights" beside the buttons. */
  showNights?: boolean;
};

/**
 * Clear plus Apply / Cancel.
 *
 * Apply is disabled while the range is incomplete or invalid, so the dialog cannot commit a range
 * the validation has rejected. The reason is announced politely rather than only disabling the
 * button, so it is never invisible.
 */
export function DateRangePickerFooter({
  showNights = false,
  className,
  children,
  ...props
}: DateRangePickerFooterProps) {
  const ctx = useDateRangePicker("DateRangePickerFooter");
  const { start, end } = ctx.displayValue;
  const complete = start !== null && end !== null;
  const nights = complete ? nightsBetween(start, end) : 0;

  return (
    <div
      data-slot="date-range-picker-footer"
      className={cn(
        "mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3",
        className,
      )}
      {...props}
    >
      {children ?? (
        <>
          <div className="flex items-center gap-3">
            <button
              type="button"
              data-slot="date-range-picker-clear"
              onClick={() => ctx.setRange(EMPTY_RANGE)}
              className={pickerButtonClassName}
            >
              {ctx.messages.clear}
            </button>
            {showNights && complete && (
              <span data-slot="date-range-picker-nights" className="text-sm text-muted-foreground">
                {ctx.messages.nights(nights)}
              </span>
            )}
          </div>

          {/* A polite region that exists from the first render, so the error is announced once. */}
          <span role="status" aria-live="polite" className="sr-only">
            {ctx.validation.error ?? ""}
          </span>

          {ctx.draft && (
            <div className="flex gap-2">
              <button
                type="button"
                data-slot="date-range-picker-cancel"
                onClick={ctx.cancelDraft}
                className={pickerButtonClassName}
              >
                {ctx.messages.cancel}
              </button>
              <button
                type="button"
                data-slot="date-range-picker-apply"
                disabled={!complete || ctx.validation.error !== null}
                onClick={ctx.applyDraft}
                className={pickerPrimaryButtonClassName}
              >
                {ctx.messages.apply}
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
