import * as React from "react";
import { CalendarDays } from "lucide-react";
import { cn } from "@/lib/utils";
import { composeEventHandlers, dataAttr } from "@/lib/compose";
import { useControllableState } from "@/lib/use-controllable-state";
import { useMergedRefs } from "@/lib/use-merged-refs";
import { useLocale, useMessages } from "@/lib/locale";
import { addDays, compare, endOfMonth, isEqual, startOfMonth, startOfWeek, toISODate, type PlainDate } from "@/lib/date";
import { formatDateLabel } from "@/lib/date-locale";
import {
  PickerDialog,
  formatDate,
  isDateBlocked,
  pickerButtonClassName,
  pickerPrimaryButtonClassName,
  pickerTriggerClassName,
  useFocusCalendarDay,
  usePickerState,
  usePresentation,
  type PickerPresentation,
} from "@/lib/date-picker-core";

/* -------------------------------------------------------------------------------------------------
 * Messages
 * -----------------------------------------------------------------------------------------------*/

export interface DatePickerMessages {
  /** The calendar button's accessible name while nothing is chosen. */
  chooseDate: string;
  /** …and once a date is chosen. */
  chooseDateWithValue: (date: string) => string;
  /** The dialog's accessible name. */
  dialogLabel: string;
  today: string;
  clear: string;
  apply: string;
  cancel: string;
  /** Shown on a button-style trigger while empty. */
  placeholder: string;
}

export const DEFAULT_DATE_PICKER_MESSAGES: DatePickerMessages = {
  chooseDate: "Choose date",
  chooseDateWithValue: (date) => `Choose date, selected date is ${date}`,
  dialogLabel: "Choose a date",
  today: "Today",
  clear: "Clear",
  apply: "Apply",
  cancel: "Cancel",
  placeholder: "Pick a date",
};

/* -------------------------------------------------------------------------------------------------
 * Context
 * -----------------------------------------------------------------------------------------------*/

interface DatePickerContextValue {
  baseId: string;
  contentId: string;
  open: boolean;
  setOpen: (open: boolean) => void;
  dismiss: () => void;
  value: PlainDate | null;
  /** What the field and calendar show: the draft while editing, else the value. */
  displayValue: PlainDate | null;
  selectDate: (date: PlainDate | null) => void;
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
  isDateDisabled: ((date: PlainDate) => boolean) | undefined;
  isDateUnavailable: ((date: PlainDate) => boolean) | undefined;
  disabled: boolean;
  readOnly: boolean;
  messages: DatePickerMessages;
  presentation: "popover" | "sheet";
  trigger: HTMLElement | null;
  setTrigger: (node: HTMLElement | null) => void;
}

const DatePickerContext = React.createContext<DatePickerContextValue | null>(null);

/**
 * The surrounding picker's state.
 *
 * Public, because the Calendar and DateField a consumer renders inside `<DatePicker>` are their
 * own families: this hook is how they are wired up (see `DatePickerCalendarProps`).
 */
export function useDatePicker(part = "useDatePicker") {
  const ctx = React.useContext(DatePickerContext);
  if (!ctx) throw new Error(`<${part}> must be used inside <DatePicker>.`);
  return ctx;
}

/* -------------------------------------------------------------------------------------------------
 * DatePicker (root)
 * -----------------------------------------------------------------------------------------------*/

export interface DatePickerProps {
  value?: PlainDate | null;
  defaultValue?: PlainDate | null;
  onValueChange?: (value: PlainDate | null) => void;

  open?: boolean;
  defaultOpen?: boolean;
  onOpenChange?: (open: boolean) => void;

  locale?: string;
  timeZone?: string;
  minDate?: PlainDate | null;
  maxDate?: PlainDate | null;
  isDateDisabled?: (date: PlainDate) => boolean;
  isDateUnavailable?: (date: PlainDate) => boolean;

  /** Close the dialog as soon as a day is picked. Default true. */
  closeOnSelect?: boolean;
  /**
   * Hold changes until Apply; Cancel and Escape revert.
   *
   * Default **false** for a single date: one click is the whole interaction, so Apply would add
   * a second step to every use. DateRangePicker defaults it to true, where a range only means
   * something once both ends are chosen.
   */
  draft?: boolean;
  /** Which surface the calendar opens in. Default "auto". */
  presentation?: PickerPresentation;

  disabled?: boolean;
  readOnly?: boolean;
  /** Submits the ISO date in a hidden input, so plain `<form>` + FormData works. */
  name?: string;
  form?: string;
  messages?: Partial<DatePickerMessages>;
  className?: string;
  children?: React.ReactNode;
}

/**
 * A date picker following the APG "date picker dialog" pattern: a text field plus a button that
 * opens a calendar in a dialog.
 *
 * **Composition, not inheritance.** The Calendar and the DateField are separate registry
 * families, and a registry component may not import another family (`check:registry`). So this
 * root owns the state and the dialog, and the consumer renders the field and calendar inside it,
 * wired with `<DatePickerCalendar>` / `<DatePickerField>`, which take the real components as a
 * prop. The shared engine lives in `@/lib/date-picker-core`, the same way the menu families
 * share `@/lib/menu`.
 *
 * Field and calendar stay in sync both ways: typing a complete date moves the visible month, and
 * picking a day fills the segments. Focus follows the APG flow — opening moves focus to the
 * selected day (else today, else the first enabled day), and Escape returns it to the trigger.
 */
export function DatePicker({
  value: valueProp,
  defaultValue,
  onValueChange,
  open: openProp,
  defaultOpen,
  onOpenChange,
  locale: localeProp,
  timeZone: timeZoneProp,
  minDate,
  maxDate,
  isDateDisabled,
  isDateUnavailable,
  closeOnSelect = true,
  draft = false,
  presentation = "auto",
  disabled = false,
  readOnly = false,
  name,
  form,
  messages: messagesProp,
  className,
  children,
}: DatePickerProps) {
  const localeConfig = useLocale();
  const locale = localeProp ?? localeConfig.locale;
  const timeZone = timeZoneProp ?? localeConfig.timeZone;
  const messages = useMessages(DEFAULT_DATE_PICKER_MESSAGES, messagesProp);
  const baseId = React.useId();
  const resolvedPresentation = usePresentation(presentation);

  const [value, setValue] = useControllableState<PlainDate | null>({
    value: valueProp,
    defaultValue: defaultValue ?? null,
    onChange: onValueChange,
  });

  const monthAnchor = React.useCallback(
    (current: PlainDate | null) => current ?? startOfMonth(todayOf(timeZone)),
    [timeZone],
  );

  const state = usePickerState<PlainDate | null>({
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

  const selectDate = React.useCallback(
    (date: PlainDate | null) => {
      state.change(date);
      // Only a plain (non-draft) pick closes: in draft mode Apply is what commits.
      if (date && closeOnSelect && !draft) state.setOpen(false);
    },
    [state, closeOnSelect, draft],
  );

  const [trigger, setTrigger] = React.useState<HTMLElement | null>(null);

  const context: DatePickerContextValue = {
    baseId,
    contentId: `${baseId}-dialog`,
    open: state.open,
    setOpen: state.setOpen,
    dismiss: state.dismiss,
    value,
    displayValue: state.displayValue,
    selectDate,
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
    isDateDisabled,
    isDateUnavailable,
    disabled,
    readOnly,
    messages,
    presentation: resolvedPresentation,
    trigger,
    setTrigger,
  };

  return (
    <DatePickerContext value={context}>
      <div
        data-slot="date-picker"
        data-state={state.open ? "open" : "closed"}
        data-disabled={dataAttr(disabled)}
        className={cn("relative flex w-full min-w-0 items-center gap-2", className)}
      >
        {children}
        {name !== undefined && (
          <input
            type="hidden"
            data-slot="date-picker-input"
            name={name}
            form={form}
            value={value ? toISODate(value) : ""}
            disabled={disabled || undefined}
          />
        )}
      </div>
    </DatePickerContext>
  );
}

/** `today()` without importing it at module scope in every file that needs a fallback month. */
function todayOf(timeZone: string | undefined): PlainDate {
  // The engine computes the real `today`; this is only the initial month anchor before it runs.
  const now = new Date();
  const parts = new Intl.DateTimeFormat("en-US-u-ca-gregory", {
    timeZone,
    year: "numeric",
    month: "numeric",
    day: "numeric",
  }).formatToParts(now);
  const read = (type: string) => Number(parts.find((part) => part.type === type)?.value ?? "1");
  return { year: read("year"), month: read("month"), day: read("day") };
}

/* -------------------------------------------------------------------------------------------------
 * Field
 * -----------------------------------------------------------------------------------------------*/

/** Everything a DateField needs to be driven by the picker. */
export interface DatePickerFieldRenderProps {
  value: PlainDate | null;
  onValueChange: (value: PlainDate | null) => void;
  locale: string | undefined;
  timeZone: string | undefined;
  minDate: PlainDate | null | undefined;
  maxDate: PlainDate | null | undefined;
  isDateUnavailable: ((date: PlainDate) => boolean) | undefined;
  disabled: boolean;
  readOnly: boolean;
}

export interface DatePickerFieldProps {
  /**
   * Renders the field. Spread the argument on a `<DateField>`:
   * `<DatePickerField>{(props) => <DateField {...props} aria-label="Date" />}</DatePickerField>`
   *
   * A render prop rather than a wrapper component, because DateField is its own registry family
   * and this one may not import it.
   */
  children: (props: DatePickerFieldRenderProps) => React.ReactNode;
}

/**
 * Connects a DateField to the picker.
 *
 * Typing a complete date here also moves the calendar's visible month, so opening the dialog
 * after typing shows the month that was typed.
 */
export function DatePickerField({ children }: DatePickerFieldProps) {
  const ctx = useDatePicker("DatePickerField");
  return (
    <div data-slot="date-picker-field" className="min-w-0 flex-1">
      {children({
        value: ctx.displayValue,
        onValueChange: (date) => {
          ctx.selectDate(date);
          if (date) ctx.setMonth(startOfMonth(date));
        },
        locale: ctx.locale,
        timeZone: ctx.timeZone,
        minDate: ctx.minDate,
        maxDate: ctx.maxDate,
        isDateUnavailable: ctx.isDateUnavailable,
        disabled: ctx.disabled,
        readOnly: ctx.readOnly,
      })}
    </div>
  );
}

/* -------------------------------------------------------------------------------------------------
 * Trigger
 * -----------------------------------------------------------------------------------------------*/

export type DatePickerTriggerProps = Omit<React.ComponentProps<"button">, "type" | "value"> & {
  /** Show the formatted date on the button instead of only an icon (the button-style variant). */
  showLabel?: boolean;
  /** Shown while nothing is chosen, with `showLabel`. */
  placeholder?: string;
  /** How the date is formatted on the button. Default "Tue, 8 Dec". */
  formatOptions?: Intl.DateTimeFormatOptions;
};

/**
 * The calendar button.
 *
 * Its accessible name carries the current value ("Choose date, selected date is Tuesday, 8
 * December 2026"): a button that says only "Choose date" gives a screen-reader user no way to
 * know what is already selected without hunting through the field. With `showLabel` the visible
 * text is the abbreviated date and is `aria-hidden`, so the long form is what gets announced.
 */
export function DatePickerTrigger({
  showLabel = false,
  placeholder,
  formatOptions,
  className,
  children,
  onClick,
  ref,
  ...props
}: DatePickerTriggerProps) {
  const ctx = useDatePicker("DatePickerTrigger");
  const mergedRef = useMergedRefs<HTMLButtonElement>(ref, ctx.setTrigger);
  const label = ctx.value
    ? ctx.messages.chooseDateWithValue(formatDateLabel(ctx.value, ctx.locale))
    : ctx.messages.chooseDate;
  const text = ctx.value
    ? formatDate(ctx.value, ctx.locale, formatOptions)
    : (placeholder ?? ctx.messages.placeholder);

  return (
    <button
      {...props}
      ref={mergedRef}
      type="button"
      data-slot="date-picker-trigger"
      data-state={ctx.open ? "open" : "closed"}
      data-placeholder={ctx.value ? undefined : ""}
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

export type DatePickerContentProps = {
  container?: HTMLElement | null;
  dir?: "ltr" | "rtl";
  className?: string;
  classNames?: { panel?: string; backdrop?: string; dialog?: string };
  children?: React.ReactNode;
};

/** The dialog holding the calendar: a floating panel on desktop, a bottom sheet on small screens. */
export function DatePickerContent({
  container,
  dir,
  className,
  classNames,
  children,
}: DatePickerContentProps) {
  const ctx = useDatePicker("DatePickerContent");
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

/** Everything a Calendar needs to be driven by the picker. */
export interface DatePickerCalendarRenderProps {
  mode: "single";
  value: PlainDate | null;
  onValueChange: (value: PlainDate | null) => void;
  month: PlainDate;
  onMonthChange: (month: PlainDate) => void;
  locale: string | undefined;
  timeZone: string | undefined;
  minDate: PlainDate | null | undefined;
  maxDate: PlainDate | null | undefined;
  isDateDisabled: ((date: PlainDate) => boolean) | undefined;
  isDateUnavailable: ((date: PlainDate) => boolean) | undefined;
  readOnly: boolean;
}

export interface DatePickerCalendarProps {
  /**
   * Renders the calendar. Spread the argument on a `<Calendar>`:
   * `<DatePickerCalendar>{(props) => <Calendar {...props} />}</DatePickerCalendar>`
   */
  children: (props: DatePickerCalendarRenderProps) => React.ReactNode;
  className?: string;
}

/**
 * Connects a Calendar to the picker and handles focus on open.
 *
 * Calendar already puts its single tab stop on the selected day (else today, else the first
 * enabled day), so moving focus there is a `querySelector` for the tabbable cell — no date logic
 * is repeated.
 */
export function DatePickerCalendar({ children, className }: DatePickerCalendarProps) {
  const ctx = useDatePicker("DatePickerCalendar");
  const ref = React.useRef<HTMLDivElement>(null);
  useFocusCalendarDay(ctx.open, ref);

  return (
    <div ref={ref} data-slot="date-picker-calendar" className={className}>
      {children({
        mode: "single",
        value: ctx.displayValue,
        onValueChange: (date) => ctx.selectDate(date),
        month: ctx.month,
        onMonthChange: ctx.setMonth,
        locale: ctx.locale,
        timeZone: ctx.timeZone,
        minDate: ctx.minDate,
        maxDate: ctx.maxDate,
        isDateDisabled: ctx.isDateDisabled,
        isDateUnavailable: ctx.isDateUnavailable,
        readOnly: ctx.readOnly,
      })}
    </div>
  );
}

/* -------------------------------------------------------------------------------------------------
 * Presets
 * -----------------------------------------------------------------------------------------------*/

export interface DatePreset {
  id: string;
  label: string;
  /** Computed from the picker's zoned `today`. */
  getDate: (today: PlainDate) => PlainDate;
}

/**
 * The stock shortcuts, all derived from the picker's `today`.
 *
 * Because `today` comes from the configured time zone, a picker zoned to Asia/Tokyo offers
 * Tokyo's tomorrow even when the viewer is in London and it is still yesterday there.
 */
export const DEFAULT_DATE_PRESETS: DatePreset[] = [
  { id: "today", label: "Today", getDate: (today) => today },
  { id: "tomorrow", label: "Tomorrow", getDate: (today) => addDays(today, 1) },
  {
    id: "next-monday",
    label: "Next Monday",
    // The Monday strictly after today, so on a Monday it means the following week.
    getDate: (today) => {
      const monday = startOfWeek(addDays(today, 1), 1);
      return compare(monday, today) > 0 ? monday : addDays(monday, 7);
    },
  },
  { id: "in-a-week", label: "In 1 week", getDate: (today) => addDays(today, 7) },
  { id: "end-of-month", label: "End of month", getDate: (today) => endOfMonth(today) },
];

export type DatePickerPresetsProps = React.ComponentProps<"div"> & {
  presets?: DatePreset[];
};

/**
 * Shortcut buttons beside the grid.
 *
 * A preset whose date is out of range, disabled or unavailable renders disabled rather than
 * silently doing nothing. On phones the row scrolls horizontally, so it never pushes the grid
 * off a 375px screen.
 */
export function DatePickerPresets({
  presets = DEFAULT_DATE_PRESETS,
  className,
  ...props
}: DatePickerPresetsProps) {
  const ctx = useDatePicker("DatePickerPresets");
  return (
    <div
      data-slot="date-picker-presets"
      className={cn(
        "flex gap-2 overflow-x-auto pb-1 sm:w-40 sm:flex-col sm:overflow-visible sm:border-e sm:border-border sm:pe-3",
        className,
      )}
      {...props}
    >
      {presets.map((preset) => {
        const date = preset.getDate(ctx.today);
        const blocked = isDateBlocked(date, {
          minDate: ctx.minDate,
          maxDate: ctx.maxDate,
          isDateDisabled: ctx.isDateDisabled,
          isDateUnavailable: ctx.isDateUnavailable,
        });
        return (
          <button
            key={preset.id}
            type="button"
            data-slot="date-picker-preset"
            data-active={dataAttr(isEqual(ctx.displayValue, date))}
            disabled={blocked}
            onClick={() => {
              ctx.selectDate(date);
              ctx.setMonth(startOfMonth(date));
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

export type DatePickerFooterProps = React.ComponentProps<"div"> & {
  showToday?: boolean;
  showClear?: boolean;
};

/**
 * Today / Clear, plus Apply / Cancel in draft mode.
 *
 * Today is disabled when today itself is out of range or unavailable, rather than selecting the
 * nearest allowed day: a button labelled "Today" that picks a different day is a lie, and the
 * user can still navigate there.
 */
export function DatePickerFooter({
  showToday = true,
  showClear = true,
  className,
  children,
  ...props
}: DatePickerFooterProps) {
  const ctx = useDatePicker("DatePickerFooter");
  const todayBlocked = isDateBlocked(ctx.today, {
    minDate: ctx.minDate,
    maxDate: ctx.maxDate,
    isDateDisabled: ctx.isDateDisabled,
    isDateUnavailable: ctx.isDateUnavailable,
  });

  return (
    <div
      data-slot="date-picker-footer"
      className={cn(
        "mt-3 flex items-center justify-between gap-2 border-t border-border pt-3",
        className,
      )}
      {...props}
    >
      {children ?? (
        <>
          <div className="flex gap-2">
            {showToday && (
              <button
                type="button"
                data-slot="date-picker-today"
                disabled={todayBlocked}
                onClick={() => {
                  ctx.selectDate(ctx.today);
                  ctx.setMonth(startOfMonth(ctx.today));
                }}
                className={pickerButtonClassName}
              >
                {ctx.messages.today}
              </button>
            )}
            {showClear && (
              <button
                type="button"
                data-slot="date-picker-clear"
                onClick={() => ctx.selectDate(null)}
                className={pickerButtonClassName}
              >
                {ctx.messages.clear}
              </button>
            )}
          </div>
          {ctx.draft && (
            <div className="flex gap-2">
              <button
                type="button"
                data-slot="date-picker-cancel"
                onClick={ctx.cancelDraft}
                className={pickerButtonClassName}
              >
                {ctx.messages.cancel}
              </button>
              <button
                type="button"
                data-slot="date-picker-apply"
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
