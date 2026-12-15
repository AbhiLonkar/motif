import * as React from "react";
import { Clock } from "lucide-react";
import { useReducedMotionConfig } from "motion/react";
import { cn } from "@/lib/utils";
import { composeEventHandlers, dataAttr } from "@/lib/compose";
import { useControllableState } from "@/lib/use-controllable-state";
import { useMergedRefs } from "@/lib/use-merged-refs";
import { useLocale, useMessages } from "@/lib/locale";
import {
  PickerDialog,
  pickerButtonClassName,
  pickerPrimaryButtonClassName,
  pickerTriggerClassName,
  usePresentation,
  type PickerPresentation,
} from "@/lib/date-picker-core";
import {
  MS_PER_DAY,
  MS_PER_MINUTE,
  addTime,
  compareTime,
  isEqualTime,
  msToTime,
  roundTime,
  timeToMs,
  type PlainTime,
  type TimeGranularity,
} from "@/lib/datetime";
import {
  displayHour,
  formatTime,
  getDayPeriodNames,
  getHourCycle,
  hourRange,
  storedHour,
  usesDayPeriod,
  type HourCycle,
} from "@/lib/time-locale";
import { stepToMs } from "@/lib/time-segments";
import { getTimeZoneName } from "@/lib/timezone";
import { useAsyncOptions, type LoadOptionsContext } from "@/lib/use-async-options";
import { useVirtualList } from "@/lib/use-virtual-list";

/* -------------------------------------------------------------------------------------------------
 * Messages
 * -----------------------------------------------------------------------------------------------*/

export interface TimePickerMessages {
  /** The clock button's accessible name while nothing is chosen. */
  chooseTime: string;
  /** …and once a time is chosen. */
  chooseTimeWithValue: (time: string) => string;
  /** The dialog's accessible name. */
  dialogLabel: string;
  /** The slot list's accessible name. */
  listLabel: string;
  hourColumn: string;
  minuteColumn: string;
  secondColumn: string;
  dayPeriodColumn: string;
  now: string;
  clear: string;
  apply: string;
  cancel: string;
  /** Shown on a button-style trigger while empty. */
  placeholder: string;
  loading: string;
  empty: string;
  error: string;
  retry: string;
  /** The polite count announced after the list changes. */
  slotCount: (count: number) => string;
}

export const DEFAULT_TIME_PICKER_MESSAGES: TimePickerMessages = {
  chooseTime: "Choose time",
  chooseTimeWithValue: (time) => `Choose time, selected time is ${time}`,
  dialogLabel: "Choose a time",
  listLabel: "Times",
  hourColumn: "Hour",
  minuteColumn: "Minute",
  secondColumn: "Second",
  dayPeriodColumn: "AM/PM",
  now: "Now",
  clear: "Clear",
  apply: "Apply",
  cancel: "Cancel",
  placeholder: "Pick a time",
  loading: "Loading times…",
  empty: "No times available.",
  error: "Couldn't load times.",
  retry: "Retry",
  slotCount: (count) => (count === 1 ? "1 time available" : `${count} times available`),
};

/* -------------------------------------------------------------------------------------------------
 * Slots
 * -----------------------------------------------------------------------------------------------*/

/** One offered time. Async loaders return these; the built-in grid generates them. */
export interface TimeSlot {
  time: PlainTime;
  /** Blocks selection. Out-of-range slots are disabled rather than hidden, so the grid is stable. */
  disabled?: boolean;
  /** Extra visible text ("3 left", "£40"). Announced as the option's description, not its name. */
  detail?: string;
  /** Overrides the formatted label. */
  label?: string;
}

/** The loader signature. `date` is whatever the consumer keyed availability on. */
export type LoadTimeSlots = (
  date: string | undefined,
  context: LoadOptionsContext,
) => Promise<readonly TimeSlot[]>;

/**
 * Every slot of `stepMs` in `[min, max]`, measured from midnight.
 *
 * Measuring from midnight rather than from `min` is what makes a 15-minute step land on
 * :00/:15/:30/:45 even when the window opens at 09:05 — the grid is a property of the day, not of
 * where the window happens to start.
 */
export function generateTimeSlots(
  stepMs: number,
  minTime?: PlainTime | null,
  maxTime?: PlainTime | null,
): TimeSlot[] {
  if (!Number.isFinite(stepMs) || stepMs <= 0) return [];
  const from = minTime ? Math.ceil(timeToMs(minTime) / stepMs) * stepMs : 0;
  const to = maxTime ? timeToMs(maxTime) : MS_PER_DAY - 1;
  const slots: TimeSlot[] = [];
  // A day is at most 24h of slots; the cap guards a pathological step.
  const limit = Math.ceil(MS_PER_DAY / stepMs) + 1;
  for (let ms = from, index = 0; ms <= to && index < limit; ms += stepMs, index++) {
    slots.push({ time: msToTime(ms) });
  }
  return slots;
}

/** Whether a time is outside the picker's bounds. */
function isOutOfRange(
  time: PlainTime,
  minTime?: PlainTime | null,
  maxTime?: PlainTime | null,
): boolean {
  if (minTime && compareTime(time, minTime) < 0) return true;
  return maxTime !== undefined && maxTime !== null && compareTime(time, maxTime) > 0;
}

/* -------------------------------------------------------------------------------------------------
 * Context
 * -----------------------------------------------------------------------------------------------*/

/** Which surface the times are chosen on. */
export type TimePickerPanel = "list" | "columns";

interface TimePickerContextValue {
  baseId: string;
  contentId: string;
  listId: string;
  open: boolean;
  setOpen: (open: boolean) => void;
  dismiss: () => void;
  value: PlainTime | null;
  displayValue: PlainTime | null;
  selectTime: (time: PlainTime | null) => void;
  draft: boolean;
  applyDraft: () => void;
  cancelDraft: () => void;
  locale: string | undefined;
  timeZone: string | undefined;
  hourCycle: HourCycle;
  granularity: TimeGranularity;
  stepMs: number;
  minTime: PlainTime | null | undefined;
  maxTime: PlainTime | null | undefined;
  disabled: boolean;
  readOnly: boolean;
  messages: TimePickerMessages;
  panel: TimePickerPanel;
  presentation: "popover" | "sheet";
  trigger: HTMLElement | null;
  setTrigger: (node: HTMLElement | null) => void;
  /** Async state, or null when the slots are generated locally. */
  async: {
    slots: readonly TimeSlot[];
    status: string;
    retry: () => void;
  } | null;
  /** The slots to show: async results, or the generated grid. */
  slots: readonly TimeSlot[];
  closeOnSelect: boolean;
}

const TimePickerContext = React.createContext<TimePickerContextValue | null>(null);

/**
 * The surrounding picker's state.
 *
 * Public, because the TimeField a consumer renders inside `<TimePicker>` is its own registry
 * family: this hook (through `<TimePickerField>`) is how it is wired up.
 */
export function useTimePicker(part = "useTimePicker") {
  const ctx = React.useContext(TimePickerContext);
  if (!ctx) throw new Error(`<${part}> must be used inside <TimePicker>.`);
  return ctx;
}

/* -------------------------------------------------------------------------------------------------
 * TimePicker (root)
 * -----------------------------------------------------------------------------------------------*/

export interface TimePickerProps {
  value?: PlainTime | null;
  defaultValue?: PlainTime | null;
  onValueChange?: (value: PlainTime | null) => void;

  open?: boolean;
  defaultOpen?: boolean;
  onOpenChange?: (open: boolean) => void;

  locale?: string;
  /** Shown as an abbreviation beside the list ("EST"), so a slot is never ambiguous. */
  timeZone?: string;
  hourCycle?: HourCycle;
  granularity?: TimeGranularity;
  minTime?: PlainTime | null;
  maxTime?: PlainTime | null;
  /** Minutes between offered slots. Default 30 for a list, 1 for columns. */
  step?: number;

  /** "list" (default): one scrollable column of times. "columns": iOS-style wheels. */
  panel?: TimePickerPanel;

  /**
   * Load the offered slots instead of generating them.
   *
   * Called on open and whenever `slotsKey` changes. The previous request is aborted, a stale
   * response is dropped (run ids inside `useAsyncOptions`), and failures show Retry.
   */
  loadSlots?: LoadTimeSlots;
  /** What availability is keyed on — usually an ISO date. Changing it reloads. */
  slotsKey?: string;

  /** Close the dialog as soon as a slot is picked. Default true. */
  closeOnSelect?: boolean;
  /**
   * Hold changes until Apply; Cancel and Escape revert.
   *
   * Default **false**, like DatePicker: one tap is the whole interaction for a list, so Apply
   * would add a second step to every use. Turn it on for a columns panel, where the user is
   * composing a value out of several wheels.
   */
  draft?: boolean;
  presentation?: PickerPresentation;

  disabled?: boolean;
  readOnly?: boolean;
  /** Submits "HH:mm" in a hidden input, so plain `<form>` + FormData works. */
  name?: string;
  form?: string;
  messages?: Partial<TimePickerMessages>;
  className?: string;
  children?: React.ReactNode;
}

/**
 * A time picker: a segmented field plus a clock button that opens a list or a set of wheels.
 *
 * **Composition, not inheritance.** TimeField is a separate registry family, and a registry
 * component may not import another family (`check:registry`). So this root owns the state and the
 * dialog, and the consumer renders the field inside it through `<TimePickerField>`, which takes
 * the real component as a render prop — exactly the arrangement DatePicker uses for Calendar.
 *
 * **Focus model: virtual, like Select.** While the list is open, DOM focus stays on the list
 * container and `aria-activedescendant` points at the highlighted option. Options are plain
 * `role="option"` elements that are **never** focused, so the highlight is `data-active:` styling
 * rather than `focus:`. That is what lets typeahead work ("9" → 9:00, "14" → 2 PM): the
 * keystrokes have to keep reaching one element while the highlight moves. Menus do the opposite
 * (real focus per item) and the two models are never mixed in one widget.
 */
export function TimePicker({
  value: valueProp,
  defaultValue,
  onValueChange,
  open: openProp,
  defaultOpen = false,
  onOpenChange,
  locale: localeProp,
  timeZone: timeZoneProp,
  hourCycle: hourCycleProp,
  granularity = "minute",
  minTime,
  maxTime,
  step,
  panel = "list",
  loadSlots,
  slotsKey,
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
}: TimePickerProps) {
  const localeConfig = useLocale();
  const locale = localeProp ?? localeConfig.locale;
  const timeZone = timeZoneProp ?? localeConfig.timeZone;
  const messages = useMessages(DEFAULT_TIME_PICKER_MESSAGES, messagesProp);
  const baseId = React.useId();
  const resolvedPresentation = usePresentation(presentation);

  const hourCycle = React.useMemo<HourCycle>(
    () => hourCycleProp ?? localeConfig.hourCycle ?? getHourCycle(locale),
    [hourCycleProp, localeConfig.hourCycle, locale],
  );

  // A list of 1,440 one-minute slots is not a list anyone scrolls, so a list defaults to 30
  // minutes while columns (which have a minute wheel of their own) default to 1.
  const stepMs = React.useMemo(
    () => stepToMs(step ?? (panel === "list" ? 30 : undefined), granularity),
    [step, panel, granularity],
  );

  const [value, setValue] = useControllableState<PlainTime | null>({
    value: valueProp,
    defaultValue: defaultValue ?? null,
    onChange: onValueChange,
  });

  const [open, setOpenState] = useControllableState({
    value: openProp,
    defaultValue: defaultOpen,
    onChange: onOpenChange,
  });

  /* ---- the draft transaction (same rule as the date pickers: a dismissal is a cancel) ---- */

  const [draftValue, setDraftValue] = React.useState<PlainTime | null>(value);
  const [hasDraft, setHasDraft] = React.useState(false);
  const displayValue = draft && hasDraft ? draftValue : value;

  const setOpen = React.useCallback(
    (next: boolean) => {
      if (next && (disabled || readOnly)) return;
      if (next) {
        setDraftValue(value);
        setHasDraft(false);
      }
      setOpenState(next);
    },
    [disabled, readOnly, value, setOpenState],
  );

  const change = React.useCallback(
    (next: PlainTime | null) => {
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

  const selectTime = React.useCallback(
    (time: PlainTime | null) => {
      change(time);
      if (time && closeOnSelect && !draft) setOpenState(false);
    },
    [change, closeOnSelect, draft, setOpenState],
  );

  /* ---- slots ---- */

  // The loader only runs while the dialog is open: a closed picker must do no work at all.
  //
  // The adapter has to be STABLE. `useAsyncOptions` keeps it in its reload effect's dependency
  // list, so a fresh arrow on every render would re-fire the request on every render — four
  // loads for one open, and a re-render of the surrounding component would restart the request
  // rather than letting the key change drive it. The key travels as the hook's query instead,
  // which is what actually identifies the request; `loadSlots` and `slotsKey` are read through a
  // ref so a consumer may pass an inline function without any of this coming back.
  const slotLoader = React.useRef({ loadSlots, slotsKey });
  React.useEffect(() => {
    slotLoader.current = { loadSlots, slotsKey };
  });

  const loadAdapter = React.useMemo(
    () =>
      loadSlots
        ? (_query: string, context: LoadOptionsContext): Promise<readonly TimeSlot[]> => {
            const current = slotLoader.current;
            // `loadSlots` is non-undefined here: the memo only builds an adapter when one was
            // passed, and a consumer removing it mid-flight is handled by `enabled` below.
            return current.loadSlots
              ? current.loadSlots(current.slotsKey, context)
              : Promise.resolve([]);
          }
        : undefined,
    // Only whether a loader EXISTS may change the adapter's identity, never which one it is.
    [loadSlots === undefined],
  );

  const asyncOptions = useAsyncOptions<TimeSlot>(loadAdapter, slotsKey ?? "", {
    enabled: open && loadSlots !== undefined,
    debounceMs: 0,
  });

  const generated = React.useMemo(
    () => (loadSlots ? [] : generateTimeSlots(stepMs, minTime, maxTime)),
    [loadSlots, stepMs, minTime, maxTime],
  );

  // Out-of-range slots are disabled rather than dropped, so an async list keeps the shape the
  // server sent and the user can see that 08:00 exists but is too early.
  const slots = React.useMemo<readonly TimeSlot[]>(() => {
    const source = loadSlots ? asyncOptions.items : generated;
    if (!minTime && !maxTime) return source;
    return source.map((slot) =>
      slot.disabled || !isOutOfRange(slot.time, minTime, maxTime)
        ? slot
        : { ...slot, disabled: true },
    );
  }, [loadSlots, asyncOptions.items, generated, minTime, maxTime]);

  const [trigger, setTrigger] = React.useState<HTMLElement | null>(null);

  const context: TimePickerContextValue = {
    baseId,
    contentId: `${baseId}-dialog`,
    listId: `${baseId}-list`,
    open,
    setOpen,
    dismiss,
    value,
    displayValue,
    selectTime,
    draft,
    applyDraft,
    cancelDraft,
    locale,
    timeZone,
    hourCycle,
    granularity,
    stepMs,
    minTime,
    maxTime,
    disabled,
    readOnly,
    messages,
    panel,
    presentation: resolvedPresentation,
    trigger,
    setTrigger,
    async: loadSlots
      ? { slots: asyncOptions.items, status: asyncOptions.status, retry: asyncOptions.retry }
      : null,
    slots,
    closeOnSelect,
  };

  return (
    <TimePickerContext value={context}>
      <div
        data-slot="time-picker"
        data-state={open ? "open" : "closed"}
        data-disabled={dataAttr(disabled)}
        className={cn("relative flex w-full min-w-0 items-center gap-2", className)}
      >
        {children}
        {name !== undefined && (
          <input
            type="hidden"
            data-slot="time-picker-input"
            name={name}
            form={form}
            value={value ? formatISO(value, granularity) : ""}
            disabled={disabled || undefined}
          />
        )}
      </div>
    </TimePickerContext>
  );
}

/** "HH:mm" / "HH:mm:ss", the string `<input type="time">` submits. */
function formatISO(time: PlainTime, granularity: TimeGranularity): string {
  const pad = (value: number) => String(value).padStart(2, "0");
  const base = `${pad(time.hour)}:${pad(time.minute)}`;
  return granularity === "second" ? `${base}:${pad(time.second)}` : base;
}

/* -------------------------------------------------------------------------------------------------
 * Field
 * -----------------------------------------------------------------------------------------------*/

/** Everything a TimeField needs to be driven by the picker. */
export interface TimePickerFieldRenderProps {
  value: PlainTime | null;
  onValueChange: (value: PlainTime | null) => void;
  locale: string | undefined;
  timeZone: string | undefined;
  hourCycle: HourCycle;
  granularity: TimeGranularity;
  minTime: PlainTime | null | undefined;
  maxTime: PlainTime | null | undefined;
  disabled: boolean;
  readOnly: boolean;
}

export interface TimePickerFieldProps {
  /**
   * Renders the field. Spread the argument on a `<TimeField>`:
   * `<TimePickerField>{(props) => <TimeField {...props} aria-label="Time" />}</TimePickerField>`
   *
   * A render prop rather than a wrapper component, because TimeField is its own registry family
   * and this one may not import it.
   */
  children: (props: TimePickerFieldRenderProps) => React.ReactNode;
}

/** Connects a TimeField to the picker. */
export function TimePickerField({ children }: TimePickerFieldProps) {
  const ctx = useTimePicker("TimePickerField");
  return (
    <div data-slot="time-picker-field" className="min-w-0 flex-1">
      {children({
        value: ctx.displayValue,
        onValueChange: (time) => ctx.selectTime(time),
        locale: ctx.locale,
        timeZone: ctx.timeZone,
        hourCycle: ctx.hourCycle,
        granularity: ctx.granularity,
        minTime: ctx.minTime,
        maxTime: ctx.maxTime,
        disabled: ctx.disabled,
        readOnly: ctx.readOnly,
      })}
    </div>
  );
}

/* -------------------------------------------------------------------------------------------------
 * Trigger
 * -----------------------------------------------------------------------------------------------*/

export type TimePickerTriggerProps = Omit<React.ComponentProps<"button">, "type" | "value"> & {
  /** Show the formatted time on the button instead of only an icon. */
  showLabel?: boolean;
  placeholder?: string;
};

/**
 * The clock button.
 *
 * Its accessible name carries the current value ("Choose time, selected time is 9:30 AM"): a
 * button that says only "Choose time" gives a screen-reader user no way to know what is already
 * selected. With `showLabel` the visible text is the formatted time and is `aria-hidden`, so the
 * name is what gets announced rather than being read twice.
 */
export function TimePickerTrigger({
  showLabel = false,
  placeholder,
  className,
  children,
  onClick,
  ref,
  ...props
}: TimePickerTriggerProps) {
  const ctx = useTimePicker("TimePickerTrigger");
  const mergedRef = useMergedRefs<HTMLButtonElement>(ref, ctx.setTrigger);
  const formatted = ctx.value
    ? formatTime(ctx.value, {
        locale: ctx.locale,
        hourCycle: ctx.hourCycle,
        granularity: ctx.granularity,
      })
    : null;
  const label = formatted
    ? ctx.messages.chooseTimeWithValue(formatted)
    : ctx.messages.chooseTime;

  return (
    <button
      {...props}
      ref={mergedRef}
      type="button"
      data-slot="time-picker-trigger"
      data-state={ctx.open ? "open" : "closed"}
      data-placeholder={formatted ? undefined : ""}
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
          <Clock aria-hidden="true" className="size-4 shrink-0" />
          {showLabel && <span aria-hidden="true">{formatted ?? placeholder ?? ctx.messages.placeholder}</span>}
        </>
      )}
    </button>
  );
}

/* -------------------------------------------------------------------------------------------------
 * Content
 * -----------------------------------------------------------------------------------------------*/

export type TimePickerContentProps = {
  container?: HTMLElement | null;
  dir?: "ltr" | "rtl";
  className?: string;
  classNames?: { panel?: string; backdrop?: string; dialog?: string };
  children?: React.ReactNode;
};

/**
 * The dialog holding the list or the wheels: a floating panel on desktop, a bottom sheet on small
 * and touch screens.
 *
 * With no children it renders the panel the `panel` prop names, plus the footer — which is what
 * almost every use wants. Pass children to compose something else.
 */
export function TimePickerContent({
  container,
  dir,
  className,
  classNames,
  children,
}: TimePickerContentProps) {
  const ctx = useTimePicker("TimePickerContent");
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
      {children ?? (
        <>
          {ctx.panel === "columns" ? <TimePickerColumns /> : <TimePickerList />}
          <TimePickerFooter />
        </>
      )}
    </PickerDialog>
  );
}

/* -------------------------------------------------------------------------------------------------
 * Zone label
 * -----------------------------------------------------------------------------------------------*/

/**
 * The zone's abbreviation ("EST", "GMT+5:30"), shown beside the times.
 *
 * Renders nothing without a `timeZone`: inventing one would be the exact error the whole date /
 * time block exists to avoid. The name is read at *now*, because the same zone is "EST" in
 * January and "EDT" in July.
 */
export function TimePickerTimeZone({ className, ...props }: React.ComponentProps<"span">) {
  const ctx = useTimePicker("TimePickerTimeZone");
  const zone = ctx.timeZone;
  const name = React.useMemo(
    () => (zone ? getTimeZoneName(Date.now(), zone, { locale: ctx.locale }) : null),
    [zone, ctx.locale],
  );
  if (!name) return null;
  return (
    <span
      data-slot="time-picker-timezone"
      className={cn("shrink-0 text-xs font-medium text-muted-foreground", className)}
      {...props}
    >
      {name}
    </span>
  );
}

/* -------------------------------------------------------------------------------------------------
 * List panel
 * -----------------------------------------------------------------------------------------------*/

const TYPEAHEAD_RESET_MS = 500;
const ROW_HEIGHT = 36;
const VIRTUALIZE_ABOVE = 200;
const PAGE_STEP = 5;

export type TimePickerListProps = Omit<React.ComponentProps<"div">, "children">;

/**
 * A scrollable list of times.
 *
 * **Focus model (see the note on `TimePicker`): virtual.** DOM focus stays on this container; the
 * highlighted option is pointed at by `aria-activedescendant` and styled with `data-active:`.
 * `.focus()` is never called on an option — it is scrolled into view instead.
 *
 * The selected slot is scrolled to the **centre** on open rather than to the top: a user
 * reopening a picker set to 17:00 wants to see the times either side of it, and a top-aligned
 * scroll hides every earlier slot behind the scroll position.
 *
 * Typeahead reads the digits the way a person says a time: "9" jumps to 9:00, and "14" to 2 PM
 * (the matching is on the 24-hour hour, so it works in an h12 field too).
 */
export function TimePickerList({ className, ...rest }: TimePickerListProps) {
  const ctx = useTimePicker("TimePickerList");
  const { slots, messages } = ctx;
  const listRef = React.useRef<HTMLDivElement>(null);

  const enabled = React.useMemo(() => slots.filter((slot) => !slot.disabled), [slots]);

  /**
   * The highlight, derived during render from a time rather than stored as an index: when the
   * loaded slots change under it, a stale index would point at a different time, while a time
   * that is simply no longer offered resolves to "nothing highlighted".
   */
  const [highlightedMs, setHighlightedMs] = React.useState<number | null>(null);
  const selectedMs = ctx.displayValue ? timeToMs(ctx.displayValue) : null;
  const storedIndex =
    highlightedMs === null
      ? -1
      : slots.findIndex((slot) => !slot.disabled && timeToMs(slot.time) === highlightedMs);
  const selectedIndex =
    selectedMs === null
      ? -1
      : slots.findIndex((slot) => !slot.disabled && timeToMs(slot.time) === selectedMs);
  const fallbackIndex =
    selectedIndex >= 0 ? selectedIndex : slots.findIndex((slot) => !slot.disabled);
  const activeIndex = storedIndex >= 0 ? storedIndex : fallbackIndex;
  const activeSlot = activeIndex >= 0 ? slots[activeIndex] : undefined;
  const activeId = activeSlot ? optionId(ctx.listId, activeSlot.time) : undefined;

  const virtualized = slots.length > VIRTUALIZE_ABOVE;
  const virtual = useVirtualList({
    count: slots.length,
    rowHeight: ROW_HEIGHT,
    overscan: 8,
    enabled: virtualized,
  });
  const { scrollToIndex } = virtual;

  // Where the keyboard last moved the highlight, so a list scrolling under a stationary pointer
  // cannot steal it (the same rule `usePointerMoveHighlight` enforces for Combobox).
  const source = React.useRef<"keyboard" | "pointer">("keyboard");
  const pointerAt = React.useRef<{ x: number; y: number } | null>(null);

  const highlight = React.useCallback((time: PlainTime, from: "keyboard" | "pointer") => {
    source.current = from;
    setHighlightedMs(timeToMs(time));
  }, []);

  /* ---- scroll: centre the selection on open, keep the keyboard's highlight in view ---- */

  const centred = React.useRef(false);
  React.useLayoutEffect(() => {
    if (centred.current || slots.length === 0) return;
    centred.current = true;
    const index = selectedIndex >= 0 ? selectedIndex : fallbackIndex;
    if (index < 0) return;
    if (virtualized) {
      scrollToIndex(index, "center");
      return;
    }
    listRef.current
      ?.querySelector<HTMLElement>(`[data-index="${index}"]`)
      ?.scrollIntoView({ block: "center" });
    // Only once per open: the panel is unmounted while closed, so a mount IS an open.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [slots.length]);

  React.useLayoutEffect(() => {
    if (activeIndex < 0 || source.current !== "keyboard") return;
    if (virtualized) {
      scrollToIndex(activeIndex, "nearest");
      return;
    }
    listRef.current
      ?.querySelector<HTMLElement>(`[data-index="${activeIndex}"]`)
      ?.scrollIntoView({ block: "nearest" });
  }, [activeIndex, virtualized, scrollToIndex]);

  /* ---- keyboard ---- */

  const typeahead = React.useRef({ buffer: "", timer: 0 });
  React.useEffect(() => {
    const state = typeahead.current;
    return () => window.clearTimeout(state.timer);
  }, []);

  const moveTo = React.useCallback(
    (to: number | "first" | "last") => {
      if (enabled.length === 0) return;
      const current = activeSlot
        ? enabled.findIndex((slot) => timeToMs(slot.time) === timeToMs(activeSlot.time))
        : -1;
      let next: number;
      if (to === "first") next = 0;
      else if (to === "last") next = enabled.length - 1;
      else if (current === -1) next = to > 0 ? 0 : enabled.length - 1;
      // Clamped rather than looping: a time list is an ordered quantity, and wrapping from
      // 23:30 to 00:00 on one Down press is never what a user scanning an evening wants.
      else next = Math.min(enabled.length - 1, Math.max(0, current + to));
      const slot = enabled[next];
      if (slot) highlight(slot.time, "keyboard");
    },
    [enabled, activeSlot, highlight],
  );

  const handleKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (event.defaultPrevented) return;
    switch (event.key) {
      case "ArrowDown":
        event.preventDefault();
        moveTo(1);
        return;
      case "ArrowUp":
        event.preventDefault();
        moveTo(-1);
        return;
      case "Home":
        event.preventDefault();
        moveTo("first");
        return;
      case "End":
        event.preventDefault();
        moveTo("last");
        return;
      case "PageDown":
        event.preventDefault();
        moveTo(PAGE_STEP);
        return;
      case "PageUp":
        event.preventDefault();
        moveTo(-PAGE_STEP);
        return;
      case "Enter":
      case " ":
        event.preventDefault();
        if (activeSlot) ctx.selectTime(activeSlot.time);
        return;
      default:
        break;
    }

    if (/^[0-9]$/.test(event.key)) {
      event.preventDefault();
      const state = typeahead.current;
      window.clearTimeout(state.timer);
      state.buffer = (state.buffer + event.key).slice(-2);
      state.timer = window.setTimeout(() => {
        state.buffer = "";
      }, TYPEAHEAD_RESET_MS);
      const match = findByHour(enabled, state.buffer);
      if (match) highlight(match.time, "keyboard");
    }
  };

  /* ---- async states ---- */

  // Hooks must run before the early returns below: the loading / error / empty branches render a
  // different tree, and a hook called inside the main branch's JSX would change the hook count
  // between renders ("Rendered more hooks than during the previous render") the moment slots
  // finish loading.
  const mergedListRef = useMergedRefs<HTMLDivElement>(listRef, virtual.ref);

  /**
   * Focus the list itself once it exists.
   *
   * The dialog opens with `initialFocus: "container"`, which puts focus on the panel wrapper. With
   * virtual focus that is not enough: `aria-activedescendant` is only announced from the element
   * that HAS focus, and the arrow keys, typeahead and Enter are all handled here — so without
   * this a keyboard user would have to press Tab before the list responded at all. It runs when
   * the real list first mounts, which with async slots is after the skeleton goes away.
   */
  const focused = React.useRef(false);
  React.useEffect(() => {
    if (focused.current) return;
    const list = listRef.current;
    if (!list) return;

    // The overlay moves focus to the dialog container itself (`initialFocus: "container"`) once
    // the panel is positioned, which happens after this list first mounts. Taking focus here
    // immediately would simply be undone, so wait until the container actually has it, then take
    // it over — the same hand-off Calendar makes inside this dialog.
    const take = () => {
      const active = document.activeElement;
      // Only from the dialog itself: never steal focus the user has moved elsewhere.
      if (active !== list.parentElement && active !== document.body) return false;
      focused.current = true;
      list.focus({ preventScroll: true });
      return true;
    };

    if (take()) return;
    const frame = requestAnimationFrame(() => {
      take();
    });
    return () => cancelAnimationFrame(frame);
  });

  const status = ctx.async?.status;
  if (status === "loading") return <ListSkeleton className={className} />;
  if (status === "error") {
    return (
      <div
        role="alert"
        data-slot="time-picker-status"
        data-state="error"
        className={cn("flex items-center gap-2 px-3 py-6 text-sm text-muted-foreground", className)}
      >
        <span className="min-w-0 flex-1 text-foreground">{messages.error}</span>
        <button
          type="button"
          data-slot="time-picker-retry"
          onClick={() => ctx.async?.retry()}
          className="shrink-0 rounded-sm px-2 py-1 text-sm font-medium text-foreground underline-offset-4 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring"
        >
          {messages.retry}
        </button>
      </div>
    );
  }
  if (slots.length === 0) {
    return (
      <div
        role="status"
        data-slot="time-picker-status"
        data-state="empty"
        className={cn("px-3 py-6 text-center text-sm text-muted-foreground", className)}
      >
        {messages.empty}
      </div>
    );
  }

  /* ---- rows ---- */

  const renderRow = (index: number, style?: React.CSSProperties) => {
    const slot = slots[index];
    if (!slot) return null;
    return (
      <TimeSlotOption
        key={timeToMs(slot.time)}
        slot={slot}
        index={index}
        total={slots.length}
        active={activeIndex === index}
        selected={selectedMs !== null && timeToMs(slot.time) === selectedMs}
        style={style}
        onPointerMove={(event) => {
          // Only a real pointer MOVE highlights: the list scrolling under a stationary pointer
          // fires pointer events that would otherwise yank the highlight off the keyboard's row.
          const previous = pointerAt.current;
          const point = { x: event.screenX, y: event.screenY };
          if (previous && previous.x === point.x && previous.y === point.y) return;
          pointerAt.current = point;
          if (!slot.disabled) highlight(slot.time, "pointer");
        }}
        onSelect={() => ctx.selectTime(slot.time)}
      />
    );
  };

  let body: React.ReactNode;
  if (virtualized) {
    const { start, end, totalHeight } = virtual.range;
    const rows: React.ReactNode[] = [];
    const push = (index: number) =>
      rows.push(
        renderRow(index, {
          position: "absolute",
          insetInline: 0,
          top: index * ROW_HEIGHT,
          height: ROW_HEIGHT,
        }),
      );
    for (let index = start; index < end; index++) push(index);
    // The active option must stay mounted even when scrolled out of the window, or
    // `aria-activedescendant` points at an id that is not in the DOM.
    if (activeIndex >= 0 && (activeIndex < start || activeIndex >= end)) push(activeIndex);
    body = (
      <div style={{ height: totalHeight, position: "relative" }} data-slot="time-picker-spacer">
        {rows}
      </div>
    );
  } else {
    body = slots.map((_, index) => renderRow(index));
  }

  return (
    <>
      <div
        {...rest}
        ref={mergedListRef}
        onScroll={virtual.onScroll}
        id={ctx.listId}
        role="listbox"
        tabIndex={0}
        aria-label={messages.listLabel}
        aria-activedescendant={activeId}
        data-slot="time-picker-list"
        onKeyDown={handleKeyDown}
        className={cn(
          "[--time-picker-list-height:16rem] [--time-picker-list-width:11rem]",
          "max-h-[min(var(--time-picker-list-height),var(--floating-available-height,var(--time-picker-list-height)))]",
          "w-(--time-picker-list-width) overflow-y-auto overscroll-contain p-1 outline-none",
          "focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
          className,
        )}
      >
        {body}
      </div>
      {/* The count exists from the first render, so a changed list is announced once. */}
      <span role="status" aria-live="polite" className="sr-only">
        {messages.slotCount(enabled.length)}
      </span>
    </>
  );
}

function ListSkeleton({ className }: { className?: string }) {
  const ctx = useTimePicker("TimePickerList");
  return (
    <div
      role="status"
      aria-busy="true"
      data-slot="time-picker-status"
      data-state="loading"
      className={cn(
        "[--time-picker-list-width:11rem]",
        "grid w-(--time-picker-list-width) gap-1.5 p-2",
        className,
      )}
    >
      <span className="sr-only">{ctx.messages.loading}</span>
      {Array.from({ length: 6 }, (_, index) => (
        <div
          key={index}
          aria-hidden="true"
          className="h-8 rounded-sm bg-muted motion-safe:animate-pulse"
          style={{ width: `${100 - ((index * 13) % 30)}%` }}
        />
      ))}
    </div>
  );
}

/** A stable per-list id for a slot. The time is the identity, not the index. */
function optionId(listId: string, time: PlainTime): string {
  return `${listId}-slot-${timeToMs(time)}`;
}

/**
 * The slot a typed hour names: "9" → 09:00, "14" → 14:00 (shown as 2 PM in an h12 picker).
 *
 * Matched on the **stored** 24-hour hour, so the same keystrokes work whatever clock is on
 * screen; a single digit prefers the earliest slot in that hour.
 */
function findByHour(slots: readonly TimeSlot[], buffer: string): TimeSlot | undefined {
  const wanted = Number(buffer);
  if (!Number.isInteger(wanted)) return undefined;
  const exact = slots.find((slot) => slot.time.hour === wanted);
  if (exact) return exact;
  // A one-digit buffer in an h12 picker may mean the afternoon slot ("2" with no 02:00 offered).
  if (buffer.length === 1 && wanted >= 1 && wanted <= 11) {
    return slots.find((slot) => slot.time.hour === wanted + 12);
  }
  return undefined;
}

interface TimeSlotOptionProps {
  slot: TimeSlot;
  index: number;
  total: number;
  active: boolean;
  selected: boolean;
  style?: React.CSSProperties;
  onPointerMove: (event: React.PointerEvent) => void;
  onSelect: () => void;
}

/**
 * One option.
 *
 * Never focused (see the focus-model note): the highlight is `data-active:` styling and the row
 * is a plain `role="option"`. `detail` is linked with `aria-describedby` rather than folded into
 * the name, so a screen reader reads "9:30 AM" as the option and "3 left" as its description —
 * announcing "9:30 AM 3 left" as one name would make every row's name unique nonsense.
 */
function TimeSlotOption({
  slot,
  index,
  total,
  active,
  selected,
  style,
  onPointerMove,
  onSelect,
}: TimeSlotOptionProps) {
  const ctx = useTimePicker("TimePickerList");
  const id = optionId(ctx.listId, slot.time);
  const label =
    slot.label ??
    formatTime(slot.time, {
      locale: ctx.locale,
      hourCycle: ctx.hourCycle,
      granularity: ctx.granularity,
    });

  return (
    <div
      id={id}
      role="option"
      data-slot="time-picker-slot"
      data-index={index}
      data-state={selected ? "selected" : "unselected"}
      data-active={dataAttr(active)}
      data-disabled={dataAttr(slot.disabled === true)}
      aria-selected={selected}
      aria-disabled={slot.disabled || undefined}
      aria-describedby={slot.detail ? `${id}-detail` : undefined}
      aria-posinset={index + 1}
      aria-setsize={total}
      style={style}
      onClick={() => {
        if (!slot.disabled) onSelect();
      }}
      onPointerMove={onPointerMove}
      className={cn(
        "group/slot flex cursor-default items-center justify-between gap-2 rounded-sm px-3 py-1.5 text-sm outline-none select-none",
        "data-active:bg-accent data-active:text-accent-foreground",
        "data-[state=selected]:bg-primary data-[state=selected]:font-medium data-[state=selected]:text-primary-foreground",
        "data-disabled:pointer-events-none data-disabled:opacity-40",
      )}
    >
      <span className="min-w-0 truncate tabular-nums">{label}</span>
      {slot.detail && (
        <span
          id={`${id}-detail`}
          data-slot="time-picker-slot-detail"
          className="shrink-0 text-xs text-muted-foreground group-data-[state=selected]/slot:text-primary-foreground"
        >
          {slot.detail}
        </span>
      )}
    </div>
  );
}

/* -------------------------------------------------------------------------------------------------
 * Columns panel
 * -----------------------------------------------------------------------------------------------*/

export type TimePickerColumnsProps = Omit<React.ComponentProps<"div">, "children">;

/**
 * Hour / minute / (second) / period wheels, iOS-style.
 *
 * **Each column is its own listbox** with its own `aria-activedescendant`, arrows, Home / End and
 * typeahead — not one widget with a two-dimensional highlight. That is the honest mapping: the
 * user is choosing an hour *and* a minute, which is two selections, and a screen reader reading
 * "Hour, listbox, 9 of 12" then "Minute, listbox, 30 of 60" describes the thing on screen. A
 * single composite would have to invent a name for the pair.
 *
 * Selection commits **per column**: changing the hour keeps the chosen minute. With no value yet,
 * the first change seeds the others from midnight (or from `minTime`), because a picker that
 * refuses to produce a value until all three wheels are touched is a picker users abandon.
 *
 * Scroll snapping gives the wheel feel. Under reduced motion the smooth scroll is dropped, so
 * nothing glides.
 */
export function TimePickerColumns({ className, ...rest }: TimePickerColumnsProps) {
  const ctx = useTimePicker("TimePickerColumns");
  const { hourCycle, granularity, messages } = ctx;

  const minuteStep = Math.max(1, Math.round(ctx.stepMs / MS_PER_MINUTE));
  const period = usesDayPeriod(hourCycle);
  const current = ctx.displayValue;

  // The value a column change starts from: the current one, else the window's start, else
  // midnight. Producing a value from the first wheel the user touches is the point.
  const base = current ?? ctx.minTime ?? { hour: 0, minute: 0, second: 0, millisecond: 0 };

  const commit = (next: PlainTime) => {
    ctx.selectTime(next);
  };

  const range = hourRange(hourCycle);
  const hours: number[] = [];
  for (let value = range.min; value <= range.max; value++) hours.push(value);

  const minutes: number[] = [];
  for (let value = 0; value < 60; value += minuteStep) minutes.push(value);

  const seconds: number[] = [];
  if (granularity === "second") for (let value = 0; value < 60; value++) seconds.push(value);

  const dayPeriodNames = getDayPeriodNames(ctx.locale);
  const currentPeriod: 0 | 1 = base.hour >= 12 ? 1 : 0;

  return (
    <div
      {...rest}
      data-slot="time-picker-columns"
      className={cn(
        "[--time-picker-column-height:12rem] [--time-picker-column-width:4rem]",
        "flex gap-1",
        className,
      )}
    >
      <TimeColumn
        name="hour"
        label={messages.hourColumn}
        values={hours}
        value={displayHour(base.hour, hourCycle)}
        format={(value) => String(value).padStart(period ? 1 : 2, "0")}
        isDisabled={(value) =>
          isOutOfRange(
            { ...base, hour: storedHour(value, hourCycle, currentPeriod) },
            ctx.minTime,
            ctx.maxTime,
          )
        }
        onChange={(value) =>
          commit({ ...base, hour: storedHour(value, hourCycle, currentPeriod) })
        }
      />
      <TimeColumn
        name="minute"
        label={messages.minuteColumn}
        values={minutes}
        value={base.minute}
        format={(value) => String(value).padStart(2, "0")}
        isDisabled={(value) => isOutOfRange({ ...base, minute: value }, ctx.minTime, ctx.maxTime)}
        onChange={(value) => commit({ ...base, minute: value })}
      />
      {granularity === "second" && (
        <TimeColumn
          name="second"
          label={messages.secondColumn}
          values={seconds}
          value={base.second}
          format={(value) => String(value).padStart(2, "0")}
          isDisabled={(value) => isOutOfRange({ ...base, second: value }, ctx.minTime, ctx.maxTime)}
          onChange={(value) => commit({ ...base, second: value })}
        />
      )}
      {period && (
        <TimeColumn
          name="dayPeriod"
          label={messages.dayPeriodColumn}
          values={[0, 1]}
          value={currentPeriod}
          format={(value) => (value === 0 ? dayPeriodNames.am : dayPeriodNames.pm)}
          isDisabled={(value) =>
            isOutOfRange(
              {
                ...base,
                hour: storedHour(displayHour(base.hour, hourCycle), hourCycle, value as 0 | 1),
              },
              ctx.minTime,
              ctx.maxTime,
            )
          }
          onChange={(value) =>
            commit({
              ...base,
              hour: storedHour(displayHour(base.hour, hourCycle), hourCycle, value as 0 | 1),
            })
          }
        />
      )}
    </div>
  );
}

interface TimeColumnProps {
  name: string;
  label: string;
  values: readonly number[];
  value: number;
  format: (value: number) => string;
  isDisabled: (value: number) => boolean;
  onChange: (value: number) => void;
}

/** One wheel: a listbox with its own activedescendant highlight and keyboard map. */
function TimeColumn({
  name,
  label,
  values,
  value,
  format,
  isDisabled,
  onChange,
}: TimeColumnProps) {
  const ctx = useTimePicker("TimePickerColumns");
  const reduceMotion = useReducedMotionConfig() === true;
  const listRef = React.useRef<HTMLDivElement>(null);
  const columnId = `${ctx.baseId}-${name}`;

  const [highlighted, setHighlighted] = React.useState<number | null>(null);
  const enabled = React.useMemo(
    () => values.filter((entry) => !isDisabled(entry)),
    // `isDisabled` closes over the current value and changes every render by design; the list of
    // values is what actually decides the set.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [values],
  );
  // Derived during render: a highlight that is no longer offered simply falls back to the
  // selected value, so a stale one can never survive a change of bounds.
  const active =
    highlighted !== null && values.includes(highlighted) ? highlighted : value;

  const typeahead = React.useRef({ buffer: "", timer: 0 });
  React.useEffect(() => {
    const state = typeahead.current;
    return () => window.clearTimeout(state.timer);
  }, []);

  const scrollTo = React.useCallback(
    (entry: number) => {
      listRef.current
        ?.querySelector<HTMLElement>(`[data-value="${entry}"]`)
        ?.scrollIntoView({ block: "center", behavior: reduceMotion ? "auto" : "smooth" });
    },
    [reduceMotion],
  );

  // Centre the selection when the column mounts (the panel is unmounted while closed).
  React.useLayoutEffect(() => {
    listRef.current
      ?.querySelector<HTMLElement>(`[data-value="${value}"]`)
      ?.scrollIntoView({ block: "center" });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const move = (delta: number | "first" | "last") => {
    if (enabled.length === 0) return;
    const current = enabled.indexOf(active);
    let next: number;
    if (delta === "first") next = 0;
    else if (delta === "last") next = enabled.length - 1;
    else if (current === -1) next = 0;
    else next = Math.min(enabled.length - 1, Math.max(0, current + delta));
    const entry = enabled[next];
    if (entry === undefined) return;
    setHighlighted(entry);
    scrollTo(entry);
  };

  const handleKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (event.defaultPrevented) return;
    switch (event.key) {
      case "ArrowDown":
        event.preventDefault();
        move(1);
        return;
      case "ArrowUp":
        event.preventDefault();
        move(-1);
        return;
      case "Home":
        event.preventDefault();
        move("first");
        return;
      case "End":
        event.preventDefault();
        move("last");
        return;
      case "Enter":
      case " ":
        event.preventDefault();
        if (!isDisabled(active)) onChange(active);
        return;
      default:
        break;
    }

    if (/^[0-9]$/.test(event.key)) {
      event.preventDefault();
      const state = typeahead.current;
      window.clearTimeout(state.timer);
      state.buffer = (state.buffer + event.key).slice(-2);
      state.timer = window.setTimeout(() => {
        state.buffer = "";
      }, TYPEAHEAD_RESET_MS);
      const wanted = Number(state.buffer);
      const match = enabled.find((entry) => entry === wanted);
      if (match !== undefined) {
        setHighlighted(match);
        scrollTo(match);
      }
    }
  };

  return (
    <div
      ref={listRef}
      role="listbox"
      tabIndex={0}
      id={columnId}
      aria-label={label}
      aria-activedescendant={`${columnId}-${active}`}
      data-slot="time-picker-column"
      data-column={name}
      onKeyDown={handleKeyDown}
      className={cn(
        "h-(--time-picker-column-height) w-(--time-picker-column-width) snap-y snap-mandatory overflow-y-auto overscroll-contain rounded-md outline-none",
        // Half a column of padding either end, so the first and last entries can reach the middle.
        "py-[calc(var(--time-picker-column-height)/2-1rem)]",
        "focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
      )}
    >
      {values.map((entry, index) => {
        const disabled = isDisabled(entry);
        const selected = entry === value;
        return (
          <div
            key={entry}
            id={`${columnId}-${entry}`}
            role="option"
            data-slot="time-picker-column-option"
            data-value={entry}
            data-state={selected ? "selected" : "unselected"}
            data-active={dataAttr(entry === active)}
            data-disabled={dataAttr(disabled)}
            aria-selected={selected}
            aria-disabled={disabled || undefined}
            aria-posinset={index + 1}
            aria-setsize={values.length}
            onClick={() => {
              if (disabled) return;
              setHighlighted(entry);
              onChange(entry);
            }}
            className={cn(
              "flex h-8 cursor-default snap-center items-center justify-center rounded-sm text-sm tabular-nums outline-none select-none",
              "data-active:bg-accent data-active:text-accent-foreground",
              "data-[state=selected]:bg-primary data-[state=selected]:font-medium data-[state=selected]:text-primary-foreground",
              "data-disabled:pointer-events-none data-disabled:opacity-40",
            )}
          >
            {format(entry)}
          </div>
        );
      })}
    </div>
  );
}

/* -------------------------------------------------------------------------------------------------
 * Footer
 * -----------------------------------------------------------------------------------------------*/

export type TimePickerFooterProps = React.ComponentProps<"div"> & {
  showNow?: boolean;
  showClear?: boolean;
  /** Show the zone abbreviation beside the buttons. Needs the picker's `timeZone`. */
  showTimeZone?: boolean;
};

/**
 * Now / Clear, plus Apply / Cancel in draft mode.
 *
 * **Now rounds UP**, never to the nearest: at 09:07 with a 15-minute step it offers 09:15, not
 * 09:00 — a slot in the past is not a slot anyone can book, and rounding down would quietly offer
 * one. If the rounded time is past `maxTime` the button is disabled rather than clamping, because
 * a button labelled "Now" that picks 17:00 is a lie.
 */
export function TimePickerFooter({
  showNow = true,
  showClear = true,
  showTimeZone = false,
  className,
  children,
  ...props
}: TimePickerFooterProps) {
  const ctx = useTimePicker("TimePickerFooter");
  const now = nextSlotFromNow(ctx);

  return (
    <div
      data-slot="time-picker-footer"
      className={cn(
        "mt-3 flex items-center justify-between gap-2 border-t border-border pt-3",
        className,
      )}
      {...props}
    >
      {children ?? (
        <>
          <div className="flex items-center gap-2">
            {showNow && (
              <button
                type="button"
                data-slot="time-picker-now"
                disabled={now === null}
                onClick={() => {
                  if (now) ctx.selectTime(now);
                }}
                className={pickerButtonClassName}
              >
                {ctx.messages.now}
              </button>
            )}
            {showClear && (
              <button
                type="button"
                data-slot="time-picker-clear"
                onClick={() => ctx.selectTime(null)}
                className={pickerButtonClassName}
              >
                {ctx.messages.clear}
              </button>
            )}
            {showTimeZone && <TimePickerTimeZone />}
          </div>

          {ctx.draft && (
            <div className="flex gap-2">
              <button
                type="button"
                data-slot="time-picker-cancel"
                onClick={ctx.cancelDraft}
                className={pickerButtonClassName}
              >
                {ctx.messages.cancel}
              </button>
              <button
                type="button"
                data-slot="time-picker-apply"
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

/**
 * The next offered slot at or after the current clock reading, or null when there is none.
 *
 * Reads the clock through the picker's zone, so a picker zoned to Asia/Tokyo offers Tokyo's next
 * slot even when the viewer is in London.
 */
function nextSlotFromNow(ctx: TimePickerContextValue): PlainTime | null {
  const parts = new Intl.DateTimeFormat("en-US-u-ca-gregory", {
    timeZone: ctx.timeZone,
    hour: "numeric",
    minute: "numeric",
    second: "numeric",
    hourCycle: "h23",
  }).formatToParts(new Date());
  const read = (type: string) => Number(parts.find((part) => part.type === type)?.value ?? "0");
  const reading: PlainTime = {
    hour: read("hour") % 24,
    minute: read("minute"),
    second: ctx.granularity === "second" ? read("second") : 0,
    millisecond: 0,
  };

  // Round UP to the step grid, so "Now" is never a moment that has already gone.
  let candidate = roundTime(reading, ctx.stepMs, "up");
  // Rounding up from 23:50 with a 30-minute step wraps to 00:00; that is a different day, so
  // there is no slot left today.
  if (compareTime(candidate, reading) < 0) return null;

  if (ctx.minTime && compareTime(candidate, ctx.minTime) < 0) {
    candidate = roundTime(ctx.minTime, ctx.stepMs, "up");
  }
  if (ctx.maxTime && compareTime(candidate, ctx.maxTime) > 0) return null;

  // With an async list, "Now" may only offer a slot the server actually has.
  if (ctx.async) {
    const offered = ctx.slots.find(
      (slot) => !slot.disabled && compareTime(slot.time, candidate) >= 0,
    );
    return offered?.time ?? null;
  }
  return candidate;
}

/* -------------------------------------------------------------------------------------------------
 * Helpers shared with the variants
 * -----------------------------------------------------------------------------------------------*/

/** Adds minutes to a time, wrapping within the day. Re-exported so variants need no extra import. */
export function addMinutesToTime(time: PlainTime, minutes: number): PlainTime {
  return addTime(time, minutes * MS_PER_MINUTE);
}

export { isEqualTime, formatTime };
