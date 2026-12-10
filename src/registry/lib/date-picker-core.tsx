import * as React from "react";
import { AnimatePresence, motion, useReducedMotionConfig } from "motion/react";
import { cn } from "@/lib/utils";
import { dataAttr } from "@/lib/compose";
import { useControllableState } from "@/lib/use-controllable-state";
import { useIsTouch, useMediaQuery } from "@/lib/use-media-query";
import { duration, ease } from "@/lib/motion";
import { FloatingPanel, nestedZIndex, useFloatingLayer, useLayerDepth } from "@/lib/floating";
import { OverlayDepthProvider, OverlayPortal, useOverlay } from "@/lib/overlay";
import {
  addDays,
  clamp,
  compare,
  differenceInDays,
  startOfMonth,
  today as todayIn,
  type PlainDate,
} from "@/lib/date";

/**
 * The shared engine behind DatePicker and DateRangePicker.
 *
 * **Why this is a lib item rather than a base component.** A picker is a Calendar plus a
 * DateField plus a dialog, and `check:registry` allows a component file to import only
 * `./siblings`, `@/lib/*` and npm packages — never another family. The same constraint is why
 * `@/lib/menu` exists. So the parts that are genuinely shared (open / close, the draft
 * transaction, the visible month, range validation, and the popover-or-sheet surface) live here,
 * and each family supplies its own Calendar and DateField as children. Nothing in this file
 * imports a UI family, so both pickers stay installable on their own.
 *
 * It is deliberately headless apart from the dialog chrome: no calendar markup, no field markup,
 * no date formatting beyond what the dialog itself needs.
 */

/* -------------------------------------------------------------------------------------------------
 * Presentation
 * -----------------------------------------------------------------------------------------------*/

/** Which surface the calendar opens in. `"auto"` = a sheet below `sm` or on a coarse pointer. */
export type PickerPresentation = "popover" | "sheet" | "auto";

/**
 * Resolves `"auto"`.
 *
 * A sheet below `sm` or on a coarse pointer, where a popover anchored to a small trigger is
 * cramped and a full-width surface is easier to tap.
 */
export function usePresentation(presentation: PickerPresentation): "popover" | "sheet" {
  const isSmall = useMediaQuery("(max-width: 639px)");
  const isTouch = useIsTouch();
  if (presentation !== "auto") return presentation;
  return isSmall || isTouch ? "sheet" : "popover";
}

/* -------------------------------------------------------------------------------------------------
 * The open / draft transaction
 * -----------------------------------------------------------------------------------------------*/

export interface UsePickerStateOptions<T> {
  value: T;
  setValue: (value: T) => void;
  open?: boolean;
  defaultOpen?: boolean;
  onOpenChange?: (open: boolean) => void;
  /** Hold changes until Apply; Cancel and Escape revert. */
  draft: boolean;
  disabled: boolean;
  readOnly: boolean;
  /** The month to show when the dialog opens, derived from the value. */
  monthAnchor: (value: T) => PlainDate;
  minDate?: PlainDate | null;
  maxDate?: PlainDate | null;
  timeZone?: string;
}

export interface PickerState<T> {
  open: boolean;
  setOpen: (open: boolean) => void;
  /** What the calendar and field show: the draft while editing, else the committed value. */
  displayValue: T;
  /** Applies a change, into the draft when draft mode is on. */
  change: (value: T) => void;
  draft: boolean;
  applyDraft: () => void;
  cancelDraft: () => void;
  /** Escape / outside press: a cancel in draft mode, a plain close otherwise. */
  dismiss: () => void;
  month: PlainDate;
  setMonth: (month: PlainDate) => void;
  today: PlainDate;
}

/**
 * Open state, the draft transaction and the visible month, shared by both pickers.
 *
 * **Dismissal is a cancel.** Escape and outside presses go through `dismiss()`, which reverts the
 * draft rather than committing it: a user pressing Escape is abandoning the change, and applying
 * it would be the opposite of what they asked for.
 */
export function usePickerState<T>({
  value,
  setValue,
  open: openProp,
  defaultOpen = false,
  onOpenChange,
  draft,
  disabled,
  readOnly,
  monthAnchor,
  minDate,
  maxDate,
  timeZone,
}: UsePickerStateOptions<T>): PickerState<T> {
  const today = React.useMemo(() => todayIn(timeZone), [timeZone]);

  const [open, setOpenState] = useControllableState({
    value: openProp,
    defaultValue: defaultOpen,
    onChange: onOpenChange,
  });

  const [draftValue, setDraftValue] = React.useState<T>(value);
  const [hasDraft, setHasDraft] = React.useState(false);
  const displayValue = draft && hasDraft ? draftValue : value;

  const [month, setMonthState] = useControllableState<PlainDate>({
    defaultValue: startOfMonth(clamp(monthAnchor(value), minDate, maxDate)),
  });

  const setOpen = React.useCallback(
    (next: boolean) => {
      if (next && (disabled || readOnly)) return;
      if (next) {
        // Opening always shows the month the value is in, so reopening after paging away in an
        // earlier session starts where the value is.
        setMonthState(startOfMonth(clamp(monthAnchor(value), minDate, maxDate)));
        setDraftValue(value);
        setHasDraft(false);
      }
      setOpenState(next);
    },
    [disabled, readOnly, setMonthState, monthAnchor, value, minDate, maxDate, setOpenState],
  );

  const change = React.useCallback(
    (next: T) => {
      if (readOnly || disabled) return;
      if (draft) {
        setDraftValue(next);
        setHasDraft(true);
        return;
      }
      setValue(next);
    },
    [readOnly, disabled, draft, setValue],
  );

  const applyDraft = React.useCallback(() => {
    setValue(draftValue);
    setHasDraft(false);
    setOpenState(false);
  }, [draftValue, setValue, setOpenState]);

  const cancelDraft = React.useCallback(() => {
    setDraftValue(value);
    setHasDraft(false);
    setOpenState(false);
  }, [value, setOpenState]);

  const dismiss = React.useCallback(() => {
    if (draft) cancelDraft();
    else setOpenState(false);
  }, [draft, cancelDraft, setOpenState]);

  const setMonth = React.useCallback(
    (next: PlainDate) => setMonthState(startOfMonth(next)),
    [setMonthState],
  );

  return {
    open,
    setOpen,
    displayValue,
    change,
    draft,
    applyDraft,
    cancelDraft,
    dismiss,
    month,
    setMonth,
    today,
  };
}

/* -------------------------------------------------------------------------------------------------
 * Focus on open
 * -----------------------------------------------------------------------------------------------*/

/**
 * Moves focus to the calendar's tabbable day once the dialog is open (the APG date-picker-dialog
 * rule: the selected day, else today, else the first enabled day).
 *
 * Calendar already puts its single tab stop on exactly that day, so this only has to focus the
 * cell that owns it — no date logic is repeated here. When the calendar opened on the month or
 * year view there is no day grid, so focus stays on the dialog and the first Tab reaches the
 * year buttons.
 */
export function useFocusCalendarDay(open: boolean, container: React.RefObject<HTMLElement | null>) {
  React.useEffect(() => {
    if (!open) return;
    const frame = requestAnimationFrame(() => {
      container.current
        ?.querySelector<HTMLElement>('[data-slot="calendar-day"][tabindex="0"]')
        ?.focus();
    });
    return () => cancelAnimationFrame(frame);
  }, [open, container]);
}

/* -------------------------------------------------------------------------------------------------
 * The dialog surface
 * -----------------------------------------------------------------------------------------------*/

export interface PickerDialogProps {
  open: boolean;
  /** Escape, outside press and focus-out all land here. */
  onDismiss: () => void;
  anchor: HTMLElement | null;
  presentation: "popover" | "sheet";
  /** The dialog's accessible name. */
  label: string;
  id: string;
  container?: HTMLElement | null;
  dir?: "ltr" | "rtl";
  className?: string;
  classNames?: { panel?: string; backdrop?: string; dialog?: string };
  children?: React.ReactNode;
}

/**
 * The dialog the calendar lives in: a floating panel on desktop, a modal bottom sheet on small
 * and touch screens.
 *
 * Both are real dialogs — labelled, registered in the shared layer stack (so Escape and outside
 * presses close exactly one layer, and a picker inside a Dialog never closes the Dialog too), and
 * returning focus to the trigger. The sheet is modal because it covers the page; the popover is
 * not, matching the Popover family's default.
 */
export function PickerDialog(props: PickerDialogProps) {
  if (props.presentation === "sheet") return <PickerSheet {...props} />;
  return <PickerPopover {...props} />;
}

const popoverPanelClassName =
  "w-max max-w-[calc(100vw-1rem)] rounded-lg border border-border bg-popover p-3 text-popover-foreground shadow-lg outline-none";

function PickerPopover({
  open,
  onDismiss,
  anchor,
  label,
  id,
  container,
  dir,
  className,
  classNames,
  children,
}: PickerDialogProps) {
  return (
    <FloatingPanel
      open={open}
      anchor={anchor}
      onOpenChange={(next) => {
        if (!next) onDismiss();
      }}
      side="bottom"
      align="start"
      offset={8}
      dir={dir}
      container={container}
      focusOutDismiss
      // Focus return is handled by the dialog below, so it can name the trigger explicitly.
      returnFocus={false}
      insideElements={[anchor]}
      className={classNames?.panel}
    >
      <PopoverDialogBody
        open={open}
        onDismiss={onDismiss}
        anchor={anchor}
        label={label}
        id={id}
        className={cn(popoverPanelClassName, classNames?.dialog, className)}
      >
        {children}
      </PopoverDialogBody>
    </FloatingPanel>
  );
}

function PopoverDialogBody({
  open,
  onDismiss,
  anchor,
  label,
  id,
  className,
  children,
}: {
  open: boolean;
  onDismiss: () => void;
  anchor: HTMLElement | null;
  label: string;
  id: string;
  className?: string;
  children?: React.ReactNode;
}) {
  const layer = useFloatingLayer();
  const [element, setElement] = React.useState<HTMLDivElement | null>(null);

  useOverlay({
    // Only once positioned: before that the panel is `visibility: hidden` and nothing inside
    // can take focus.
    open: open && (layer?.isPositioned ?? true),
    onClose: onDismiss,
    element,
    modal: false,
    scrollLock: false,
    // The calendar grabs focus itself; "container" keeps focus inside the dialog until it does.
    initialFocus: "container",
    fallbackFocus: anchor,
    getInsideElements: () => [anchor],
  });

  return (
    <div
      ref={setElement}
      role="dialog"
      aria-label={label}
      id={id}
      tabIndex={-1}
      data-slot="picker-dialog"
      data-presentation="popover"
      data-state={open ? "open" : "closed"}
      className={className}
    >
      <OverlayDepthProvider>{children}</OverlayDepthProvider>
    </div>
  );
}

function PickerSheet({
  open,
  onDismiss,
  anchor,
  label,
  id,
  container,
  className,
  classNames,
  children,
}: PickerDialogProps) {
  // useReducedMotionConfig is null until the preference is known; treat that as "animate".
  const reduceMotion = useReducedMotionConfig() === true;
  const depth = useLayerDepth();

  return (
    <OverlayPortal container={container}>
      <AnimatePresence>
        {open && (
          <SheetBody
            key="sheet"
            onDismiss={onDismiss}
            anchor={anchor}
            label={label}
            id={id}
            reduceMotion={reduceMotion}
            depth={depth}
            className={className}
            classNames={classNames}
          >
            {children}
          </SheetBody>
        )}
      </AnimatePresence>
    </OverlayPortal>
  );
}

function SheetBody({
  onDismiss,
  anchor,
  label,
  id,
  reduceMotion,
  depth,
  className,
  classNames,
  children,
}: {
  onDismiss: () => void;
  anchor: HTMLElement | null;
  label: string;
  id: string;
  reduceMotion: boolean;
  depth: number;
  className?: string;
  classNames?: PickerDialogProps["classNames"];
  children?: React.ReactNode;
}) {
  const [content, setContent] = React.useState<HTMLDivElement | null>(null);
  const [root, setRoot] = React.useState<HTMLDivElement | null>(null);

  useOverlay({
    open: true,
    onClose: onDismiss,
    element: content,
    root,
    modal: true,
    initialFocus: "container",
    fallbackFocus: anchor,
    getInsideElements: () => [anchor],
  });

  return (
    <div
      ref={setRoot}
      data-slot="picker-sheet-root"
      className="fixed inset-0"
      style={{ zIndex: nestedZIndex("modal", depth) }}
    >
      <motion.div
        data-slot="picker-backdrop"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration: duration.fast, ease: ease.out }}
        className={cn("absolute inset-0 bg-foreground/40", classNames?.backdrop)}
      />
      <motion.div
        ref={setContent}
        role="dialog"
        aria-modal="true"
        aria-label={label}
        id={id}
        tabIndex={-1}
        data-slot="picker-dialog"
        data-presentation="sheet"
        initial={reduceMotion ? { opacity: 0 } : { y: "100%" }}
        animate={reduceMotion ? { opacity: 1 } : { y: 0 }}
        exit={reduceMotion ? { opacity: 0 } : { y: "100%" }}
        transition={{ duration: duration.base, ease: ease.out }}
        className={cn(
          "absolute inset-x-0 bottom-0 max-h-[85vh] overflow-auto rounded-t-xl border-t border-border bg-popover p-4 text-popover-foreground shadow-lg outline-none",
          "pb-[max(1rem,env(safe-area-inset-bottom))]",
          classNames?.dialog,
          className,
        )}
      >
        <OverlayDepthProvider>{children}</OverlayDepthProvider>
      </motion.div>
    </div>
  );
}

/* -------------------------------------------------------------------------------------------------
 * Shared chrome
 * -----------------------------------------------------------------------------------------------*/

/** The button look shared by both pickers' footers and triggers (no cross-family imports). */
export const pickerButtonClassName =
  "inline-flex h-8 items-center justify-center rounded-md border border-border bg-background px-3 text-sm font-medium text-foreground outline-none transition-colors duration-motion-fast ease-motion-out hover:bg-accent hover:text-accent-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background disabled:pointer-events-none disabled:opacity-50";

/** The primary (Apply) variant of the same button. */
export const pickerPrimaryButtonClassName = cn(
  pickerButtonClassName,
  "border-primary bg-primary text-primary-foreground hover:bg-primary/90 hover:text-primary-foreground",
);

/** The trigger box shared by the icon and button-style triggers. */
export const pickerTriggerClassName =
  "inline-flex items-center justify-center rounded-md border border-input bg-background text-foreground transition-colors duration-motion-fast ease-motion-out hover:bg-accent hover:text-accent-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background disabled:pointer-events-none disabled:opacity-50";

/* -------------------------------------------------------------------------------------------------
 * Range model and validation
 * -----------------------------------------------------------------------------------------------*/

/** Either end may be null while the user is still choosing. */
export interface DateRangeValue {
  start: PlainDate | null;
  end: PlainDate | null;
}

export const EMPTY_RANGE: DateRangeValue = { start: null, end: null };

/** What to do when the end date lands before the start date. */
export type EndBeforeStartBehaviour = "error" | "swap";

export interface DateRangeValidation {
  error: string | null;
  endBeforeStart: boolean;
  tooShort: boolean;
  tooLong: boolean;
  crossesUnavailable: boolean;
}

export const VALID_RANGE: DateRangeValidation = {
  error: null,
  endBeforeStart: false,
  tooShort: false,
  tooLong: false,
  crossesUnavailable: false,
};

export interface ValidateRangeOptions {
  endBeforeStartMessage: string;
  tooShortMessage: (minimum: number) => string;
  tooLongMessage: (maximum: number) => string;
  crossesUnavailableMessage: string;
  minRangeLength?: number;
  maxRangeLength?: number;
  isDateUnavailable?: (date: PlainDate) => boolean;
  excludeUnavailable: boolean;
  onEndBeforeStart: EndBeforeStartBehaviour;
}

/** Upper bound on the day-by-day unavailable scan, mirroring Calendar's own limit (~5 years). */
const MAX_RANGE_SCAN = 1830;

/**
 * Checks order, length and unavailable days.
 *
 * A half-finished range is never invalid: the user has not said anything wrong yet, and showing
 * an error between the two clicks is noise. Only a complete range is judged.
 */
export function validateRange(
  range: DateRangeValue,
  options: ValidateRangeOptions,
): DateRangeValidation {
  const { start, end } = range;
  if (!start || !end) return VALID_RANGE;

  if (compare(end, start) < 0) {
    // In "swap" mode the ends are normalized before they reach here, so this only fires when
    // the component was told to report it.
    if (options.onEndBeforeStart === "error") {
      return { ...VALID_RANGE, endBeforeStart: true, error: options.endBeforeStartMessage };
    }
    return VALID_RANGE;
  }

  const length = differenceInDays(start, end) + 1;
  if (options.minRangeLength !== undefined && length < options.minRangeLength) {
    return { ...VALID_RANGE, tooShort: true, error: options.tooShortMessage(options.minRangeLength) };
  }
  if (options.maxRangeLength !== undefined && length > options.maxRangeLength) {
    return { ...VALID_RANGE, tooLong: true, error: options.tooLongMessage(options.maxRangeLength) };
  }

  if (options.excludeUnavailable && options.isDateUnavailable && length <= MAX_RANGE_SCAN) {
    for (let cursor = start; compare(cursor, end) <= 0; cursor = addDays(cursor, 1)) {
      if (options.isDateUnavailable(cursor)) {
        return {
          ...VALID_RANGE,
          crossesUnavailable: true,
          error: options.crossesUnavailableMessage,
        };
      }
    }
  }

  return VALID_RANGE;
}

/** Normalizes a backwards range when the component is in "swap" mode. */
export function normalizeRangeEnds(
  range: DateRangeValue,
  behaviour: EndBeforeStartBehaviour,
): DateRangeValue {
  if (behaviour !== "swap" || !range.start || !range.end) return range;
  return compare(range.end, range.start) < 0 ? { start: range.end, end: range.start } : range;
}

/** Nights between two dates (3 Dec → 5 Dec is 2 nights). */
export function nightsBetween(start: PlainDate, end: PlainDate): number {
  return Math.abs(differenceInDays(start, end));
}

/**
 * The equal-length span ending the day before `range` begins.
 *
 * 1-7 December compares against 24-30 November: the same seven days, immediately before. The
 * only definition that keeps two periods comparable, and the reason the comparison range is
 * derived rather than picked.
 */
export function previousPeriod(range: DateRangeValue): DateRangeValue | null {
  if (!range.start || !range.end) return null;
  const length = differenceInDays(range.start, range.end) + 1;
  const end = addDays(range.start, -1);
  return { start: addDays(end, -(length - 1)), end };
}

/* -------------------------------------------------------------------------------------------------
 * Formatting
 * -----------------------------------------------------------------------------------------------*/

const formatters = new Map<string, Intl.DateTimeFormat>();

function formatter(locale: string | undefined, options: Intl.DateTimeFormatOptions) {
  const key = `${locale ?? ""}|${JSON.stringify(options)}`;
  const cached = formatters.get(key);
  if (cached) return cached;
  const made = new Intl.DateTimeFormat(locale, { ...options, timeZone: "UTC" });
  formatters.set(key, made);
  return made;
}

function utc(date: PlainDate): number {
  return Date.UTC(date.year, date.month - 1, date.day);
}

/**
 * Formats a PlainDate with arbitrary Intl options.
 *
 * The date is converted to a UTC instant and formatted in UTC, so the formatter can never shift
 * it into a neighbouring day — the same rule `@/lib/date-locale` follows.
 */
export function formatDate(
  date: PlainDate,
  locale: string | undefined,
  options: Intl.DateTimeFormatOptions = { weekday: "short", day: "numeric", month: "short" },
): string {
  return formatter(locale, options).format(utc(date));
}

/**
 * "1 – 8 Dec 2026", via `Intl.DateTimeFormat#formatRange`.
 *
 * `formatRange` collapses whatever the two dates share — one month when both fall in December,
 * one year when both fall in 2026 — using the locale's own separator. Writing that by hand means
 * reimplementing the rules per locale and getting them wrong.
 */
export function formatRange(
  start: PlainDate,
  end: PlainDate,
  locale: string | undefined,
  options: Intl.DateTimeFormatOptions = { day: "numeric", month: "short", year: "numeric" },
): string {
  const intl = formatter(locale, options);
  try {
    return intl.formatRange(utc(start), utc(end));
  } catch {
    // formatRange is widely supported but not universal.
    return `${intl.format(utc(start))} – ${intl.format(utc(end))}`;
  }
}

/* -------------------------------------------------------------------------------------------------
 * Presets
 * -----------------------------------------------------------------------------------------------*/

/** Whether a preset's date can be chosen, so it renders disabled rather than doing nothing. */
export function isDateBlocked(
  date: PlainDate,
  options: {
    minDate?: PlainDate | null;
    maxDate?: PlainDate | null;
    isDateDisabled?: (date: PlainDate) => boolean;
    isDateUnavailable?: (date: PlainDate) => boolean;
  },
): boolean {
  if (options.minDate && compare(date, options.minDate) < 0) return true;
  if (options.maxDate && compare(date, options.maxDate) > 0) return true;
  if (options.isDateDisabled?.(date) === true) return true;
  return options.isDateUnavailable?.(date) === true;
}

/** Marks a wrapper so state can be styled without props. */
export { dataAttr };
