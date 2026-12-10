import * as React from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";
import { composeEventHandlers, dataAttr, type SlotClassNames } from "@/lib/compose";
import { useControllableState } from "@/lib/use-controllable-state";
import { useLocale } from "@/lib/locale";
import {
  addDays,
  addMonths,
  addYears,
  clamp,
  compare,
  dayOfWeek,
  differenceInDays,
  endOfMonth,
  getMonthGrid,
  isBetween,
  isEqual,
  isSameMonth,
  startOfMonth,
  startOfWeek,
  toISODate,
  today as todayIn,
  type MonthGridWeek,
  type PlainDate,
  type WeekDay,
} from "@/lib/date";
import {
  formatDayNumber,
  formatMonthYear,
  formatNumber,
  formatYear,
  formatDateLabel,
  getWeekStartsOn,
  getWeekdayName,
  getWeekdayNames,
  isWeekend as isWeekendDay,
} from "@/lib/date-locale";

/* -------------------------------------------------------------------------------------------------
 * Types
 * -----------------------------------------------------------------------------------------------*/

export type CalendarSlot =
  | "header"
  | "heading"
  | "nav"
  | "prev"
  | "next"
  | "months"
  | "month"
  | "grid"
  | "gridHead"
  | "headCell"
  | "gridBody"
  | "week"
  | "weekNumber"
  | "cell"
  | "day"
  | "presets";

/** A selected span. `end` is null while the user is picking the second date. */
export interface CalendarRange {
  start: PlainDate;
  end: PlainDate | null;
}

/** Everything a day knows about itself, for `renderDay` and `CalendarDay` children. */
export interface CalendarDayState {
  date: PlainDate;
  /** The month this grid is showing, so a renderer can dim neighbours itself. */
  displayMonth: PlainDate;
  outsideMonth: boolean;
  today: boolean;
  selected: boolean;
  rangeStart: boolean;
  rangeEnd: boolean;
  inRange: boolean;
  /** Inside the tentative range being previewed before the second click. */
  rangePreview: boolean;
  disabled: boolean;
  /** Exists but can't be chosen (booked, sold out). Styled and announced differently. */
  unavailable: boolean;
  weekend: boolean;
  focused: boolean;
  /** Per-day payload from `loadMonthData`, if any. */
  data: unknown;
}

export type CalendarMode = "single" | "multiple" | "range";

/** Extra text appended to a day's accessible name, e.g. "£120, 3 events". */
export type CalendarDayDescription = (state: CalendarDayState) => string | undefined;

interface CalendarBaseProps {
  /** BCP-47 tag. Drives names, digits, week start and direction. Defaults to the host locale. */
  locale?: string;
  /** Overrides the locale's week start. */
  weekStartsOn?: WeekDay;
  /** IANA zone used to decide which day is "today". Defaults to the host zone. */
  timeZone?: string;
  /** Controlled visible month (any day in it). Separate from the selection. */
  month?: PlainDate;
  defaultMonth?: PlainDate;
  onMonthChange?: (month: PlainDate) => void;
  /** Months shown side by side. */
  numberOfMonths?: number;
  /** Navigate by `numberOfMonths` instead of one month at a time. */
  pagedNavigation?: boolean;
  minDate?: PlainDate | null;
  maxDate?: PlainDate | null;
  /** Can't be selected, and dimmed. */
  isDateDisabled?: (date: PlainDate) => boolean;
  /** Exists but can't be chosen (booked). Announced as unavailable. */
  isDateUnavailable?: (date: PlainDate) => boolean;
  /** 0 = Sunday. Disables those weekdays everywhere. */
  disabledDaysOfWeek?: readonly WeekDay[];
  /** Render the neighbouring month's days. Default true. */
  showOutsideDays?: boolean;
  /** Let the user select a neighbouring month's day. Default false. */
  outsideDaysSelectable?: boolean;
  /** Always render 6 rows, so the grid never changes height. Default true. */
  fixedWeeks?: boolean;
  showWeekNumbers?: boolean;
  /** Which week numbering to show. Default "iso". */
  weekNumberType?: "iso" | "locale";
  disabled?: boolean;
  readOnly?: boolean;
  required?: boolean;
  /** Submits ISO values in hidden inputs so plain `<form>` + FormData works. */
  name?: string;
  form?: string;
  /** Per-day extra accessible text (prices, event counts). */
  dayDescription?: CalendarDayDescription;
  /**
   * Which header view the calendar opens in. Default "days".
   *
   * "years" is for pickers whose target is far from today (a date of birth), where paging the
   * day grid is not a realistic way to get there.
   */
  defaultView?: "days" | "months" | "years";
  /** Replaces a day button's contents. The state argument carries every flag above. */
  renderDay?: (state: CalendarDayState) => React.ReactNode;
  /** Per-day payload keyed by ISO date, usually from an async source. */
  dayData?: Readonly<Record<string, unknown>>;
  /** Shows a shimmer over the grid; the grid stays navigable. */
  loading?: boolean;
  classNames?: SlotClassNames<CalendarSlot>;
  className?: string;
  id?: string;
  "aria-label"?: string;
  "aria-labelledby"?: string;
  "aria-describedby"?: string;
  children?: React.ReactNode;
}

export interface CalendarSingleProps extends CalendarBaseProps {
  mode?: "single";
  value?: PlainDate | null;
  defaultValue?: PlainDate | null;
  onValueChange?: (value: PlainDate | null) => void;
  /** Clicking the selected day clears it. Default false. */
  deselectable?: boolean;
}

export interface CalendarMultipleProps extends CalendarBaseProps {
  mode: "multiple";
  value?: PlainDate[];
  defaultValue?: PlainDate[];
  onValueChange?: (value: PlainDate[]) => void;
  /** Stop accepting new days past this count. */
  max?: number;
}

export interface CalendarRangeProps extends CalendarBaseProps {
  mode: "range";
  value?: CalendarRange | null;
  defaultValue?: CalendarRange | null;
  onValueChange?: (value: CalendarRange | null) => void;
  /** Shortest allowed span, in days, counting both ends. */
  minRangeLength?: number;
  /** Longest allowed span, in days, counting both ends. */
  maxRangeLength?: number;
  /** Reject a range that would contain a disabled or unavailable day. Default true. */
  excludeDisabledFromRange?: boolean;
  /** Clicking the start day again makes a one-day range. Default true. */
  allowSingleDayRange?: boolean;
  /** Names for the hidden inputs. Default `${name}[start]` / `${name}[end]`. */
  startName?: string;
  endName?: string;
}

export type CalendarProps = CalendarSingleProps | CalendarMultipleProps | CalendarRangeProps;

/* -------------------------------------------------------------------------------------------------
 * Context
 * -----------------------------------------------------------------------------------------------*/

type HeaderView = "days" | "months" | "years";

interface CalendarContextValue {
  baseId: string;
  locale: string | undefined;
  weekStartsOn: WeekDay;
  timeZone: string | undefined;
  today: PlainDate;
  /** First visible month (there may be several). */
  month: PlainDate;
  months: PlainDate[];
  setMonth: (month: PlainDate) => void;
  goToPreviousPage: () => void;
  goToNextPage: () => void;
  canGoPrevious: boolean;
  canGoNext: boolean;
  mode: CalendarMode;
  /** The day that owns the single tab stop. */
  focusedDate: PlainDate;
  setFocusedDate: (date: PlainDate, options?: { focusCell?: boolean }) => void;
  /** True while focus is inside the grid, so only then is a focus ring drawn. */
  gridHasFocus: boolean;
  setGridHasFocus: (value: boolean) => void;
  isSelected: (date: PlainDate) => boolean;
  isDisabled: (date: PlainDate) => boolean;
  isUnavailable: (date: PlainDate) => boolean;
  rangeFlags: (date: PlainDate) => { start: boolean; end: boolean; inside: boolean; preview: boolean };
  selectDate: (date: PlainDate) => void;
  setPreviewDate: (date: PlainDate | null) => void;
  showOutsideDays: boolean;
  outsideDaysSelectable: boolean;
  fixedWeeks: boolean;
  showWeekNumbers: boolean;
  weekNumberType: "iso" | "locale";
  disabled: boolean;
  readOnly: boolean;
  loading: boolean;
  classNames: SlotClassNames<CalendarSlot> | undefined;
  dayDescription: CalendarDayDescription | undefined;
  renderDay: ((state: CalendarDayState) => React.ReactNode) | undefined;
  dayData: Readonly<Record<string, unknown>> | undefined;
  headerView: HeaderView;
  setHeaderView: (view: HeaderView) => void;
  minDate: PlainDate | null | undefined;
  maxDate: PlainDate | null | undefined;
  /** Grid cells register here so keyboard navigation can focus them. */
  registerCell: (key: string, element: HTMLElement | null) => void;
  labelledBy: string | undefined;
  onGridKeyDown: (event: React.KeyboardEvent) => void;
}

const CalendarContext = React.createContext<CalendarContextValue | null>(null);

function useCalendar() {
  const context = React.useContext(CalendarContext);
  if (!context) throw new Error("Calendar parts must be rendered inside <Calendar>.");
  return context;
}

/** Public: build custom parts, or read the visible month / focused day. */
export function useCalendarContext() {
  return useCalendar();
}

/** The month a `<CalendarMonthView>` is rendering, so cells know which month they belong to. */
const DisplayMonthContext = React.createContext<PlainDate | null>(null);

/* -------------------------------------------------------------------------------------------------
 * Helpers
 * -----------------------------------------------------------------------------------------------*/

const ISO = toISODate;

/** Upper bound on the day-by-day scan for disabled days inside a range (~5 years). */
const MAX_RANGE_SCAN = 1830;

/** A non-finite or non-integer prop should fall back, not produce NaN months. */
function safeInt(value: number | undefined, fallback: number, min: number, max: number): number {
  if (value === undefined || !Number.isFinite(value)) return fallback;
  return Math.min(max, Math.max(min, Math.trunc(value)));
}

function normalizeRange(range: CalendarRange | null | undefined): CalendarRange | null {
  if (!range) return null;
  if (range.end && compare(range.start, range.end) > 0) {
    return { start: range.end, end: range.start };
  }
  return range;
}

/* -------------------------------------------------------------------------------------------------
 * Calendar (root)
 * -----------------------------------------------------------------------------------------------*/

/**
 * A date grid following the APG "date picker dialog" grid pattern.
 *
 * Focus model: unlike Combobox / Command / Select, this moves **real DOM focus** between days
 * with a roving tabindex, because each day is a real `<button>` the user activates. One day is
 * tabbable at a time (the selected one, else today, else the first enabled day).
 *
 * It does not use `useRovingFocus`: that helper walks a registered list by index, while a
 * calendar navigates by date arithmetic — ArrowDown is "+7 days", which may cross into a month
 * that is not rendered yet, and Jan 31 + 1 month must clamp to Feb 28. The navigation lives in
 * `onGridKeyDown` and is expressed entirely in `PlainDate` maths.
 */
export function Calendar(props: CalendarProps) {
  const {
    locale: localeProp,
    weekStartsOn: weekStartsOnProp,
    timeZone: timeZoneProp,
    month: monthProp,
    defaultMonth,
    onMonthChange,
    numberOfMonths: numberOfMonthsProp,
    pagedNavigation = false,
    minDate,
    maxDate,
    isDateDisabled,
    isDateUnavailable,
    disabledDaysOfWeek,
    showOutsideDays = true,
    outsideDaysSelectable = false,
    fixedWeeks = true,
    showWeekNumbers = false,
    weekNumberType = "iso",
    disabled = false,
    readOnly = false,
    required = false,
    name,
    form,
    dayDescription,
    defaultView = "days",
    renderDay,
    dayData,
    loading = false,
    classNames,
    className,
    id,
    children,
  } = props;

  const mode: CalendarMode = props.mode ?? "single";
  const reactId = React.useId();
  const baseId = id ?? reactId;
  const numberOfMonths = safeInt(numberOfMonthsProp, 1, 1, 12);

  // Locale defaults come from a surrounding <LocaleProvider>; an explicit prop always wins, so
  // this retro-fit cannot change the behaviour of any existing caller (none of which had a
  // provider). The week start still falls back to the locale's own when neither supplies one.
  const localeConfig = useLocale();
  const locale = localeProp ?? localeConfig.locale;
  const timeZone = timeZoneProp ?? localeConfig.timeZone;
  const weekStartsOn = weekStartsOnProp ?? localeConfig.weekStartsOn ?? getWeekStartsOn(locale);
  // Recomputed only when the zone changes: a calendar left open past midnight is an edge case
  // not worth a timer, and the value is read during render anyway.
  const today = React.useMemo(() => todayIn(timeZone), [timeZone]);

  /* ---- selection ---- */

  const singleProps = props as CalendarSingleProps;
  const multipleProps = props as CalendarMultipleProps;
  const rangeProps = props as CalendarRangeProps;

  const [singleValue, setSingleValue] = useControllableState<PlainDate | null>({
    value: mode === "single" ? singleProps.value : undefined,
    defaultValue: mode === "single" ? (singleProps.defaultValue ?? null) : null,
    onChange: mode === "single" ? singleProps.onValueChange : undefined,
  });
  const [multipleValue, setMultipleValue] = useControllableState<PlainDate[]>({
    value: mode === "multiple" ? multipleProps.value : undefined,
    defaultValue: mode === "multiple" ? (multipleProps.defaultValue ?? []) : [],
    onChange: mode === "multiple" ? multipleProps.onValueChange : undefined,
  });
  const [rangeValue, setRangeValue] = useControllableState<CalendarRange | null>({
    value: mode === "range" ? rangeProps.value : undefined,
    defaultValue: mode === "range" ? (rangeProps.defaultValue ?? null) : null,
    onChange: mode === "range" ? rangeProps.onValueChange : undefined,
  });

  const range = normalizeRange(mode === "range" ? rangeValue : null);
  /** The day under the pointer / keyboard while picking a range's second date. */
  const [previewDate, setPreviewDate] = React.useState<PlainDate | null>(null);

  /* ---- visible month ---- */

  const initialMonth = React.useMemo(() => {
    const anchor =
      defaultMonth ??
      (mode === "single" ? singleProps.defaultValue : null) ??
      (mode === "range" ? rangeProps.defaultValue?.start : null) ??
      (mode === "multiple" ? multipleProps.defaultValue?.[0] : null) ??
      today;
    return startOfMonth(clamp(anchor, minDate, maxDate));
    // Only the first render decides the initial month; later changes come through `month`.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const [month, setMonthState] = useControllableState<PlainDate>({
    value: monthProp ? startOfMonth(monthProp) : undefined,
    defaultValue: initialMonth,
    onChange: onMonthChange,
  });

  const months = React.useMemo(
    () => Array.from({ length: numberOfMonths }, (_, index) => addMonths(month, index)),
    [month, numberOfMonths],
  );

  const step = pagedNavigation ? numberOfMonths : 1;

  /**
   * Navigation limits. `minDate` blocks going back once the first visible month is the month of
   * `minDate`; `maxDate` blocks going forward once the LAST visible month is `maxDate`'s month,
   * so a two-month view can still show the final month on the right.
   */
  const canGoPrevious = !minDate || compare(startOfMonth(minDate), month) < 0;
  const lastMonth = months.at(-1) ?? month;
  const canGoNext = !maxDate || compare(startOfMonth(maxDate), startOfMonth(lastMonth)) > 0;

  const setMonth = React.useCallback(
    (next: PlainDate) => {
      setMonthState(startOfMonth(next));
    },
    [setMonthState],
  );

  const goToPreviousPage = React.useCallback(() => {
    if (!canGoPrevious) return;
    setMonth(addMonths(month, -step));
  }, [canGoPrevious, month, step, setMonth]);

  const goToNextPage = React.useCallback(() => {
    if (!canGoNext) return;
    setMonth(addMonths(month, step));
  }, [canGoNext, month, step, setMonth]);

  /* ---- availability ---- */

  const disabledWeekdays = React.useMemo(
    () => new Set(disabledDaysOfWeek ?? []),
    [disabledDaysOfWeek],
  );

  const isDisabled = React.useCallback(
    (date: PlainDate): boolean => {
      if (disabled) return true;
      if (minDate && compare(date, minDate) < 0) return true;
      if (maxDate && compare(date, maxDate) > 0) return true;
      if (disabledWeekdays.has(dayOfWeek(date))) return true;
      return isDateDisabled?.(date) === true;
    },
    [disabled, minDate, maxDate, disabledWeekdays, isDateDisabled],
  );

  const isUnavailable = React.useCallback(
    (date: PlainDate): boolean => isDateUnavailable?.(date) === true,
    [isDateUnavailable],
  );

  /* ---- selection predicates ---- */

  const isSelected = React.useCallback(
    (date: PlainDate): boolean => {
      if (mode === "single") return isEqual(singleValue, date);
      if (mode === "multiple") return multipleValue.some((value) => isEqual(value, date));
      if (!range) return false;
      return isEqual(range.start, date) || isEqual(range.end, date);
    },
    [mode, singleValue, multipleValue, range],
  );

  /**
   * The span to paint: the committed range, or — while only the start is chosen — the tentative
   * span from the start to whatever the pointer or keyboard is on.
   */
  const previewRange = React.useMemo((): { start: PlainDate; end: PlainDate } | null => {
    if (mode !== "range" || !range || range.end || !previewDate) return null;
    return compare(previewDate, range.start) < 0
      ? { start: previewDate, end: range.start }
      : { start: range.start, end: previewDate };
  }, [mode, range, previewDate]);

  const rangeFlags = React.useCallback(
    (date: PlainDate) => {
      if (mode !== "range" || !range) {
        return { start: false, end: false, inside: false, preview: false };
      }
      const start = isEqual(range.start, date);
      const end = range.end ? isEqual(range.end, date) : false;
      const inside =
        range.end !== null && isBetween(date, range.start, range.end, {
          inclusiveStart: false,
          inclusiveEnd: false,
        });
      const preview =
        previewRange !== null &&
        isBetween(date, previewRange.start, previewRange.end) &&
        !start;
      return { start, end, inside, preview };
    },
    [mode, range, previewRange],
  );

  /* ---- committing a selection ---- */

  const rangeSpanIsLegal = React.useCallback(
    (start: PlainDate, end: PlainDate): boolean => {
      const [from, to] = compare(start, end) <= 0 ? [start, end] : [end, start];
      const length = dayCount(from, to);
      const min = rangeProps.minRangeLength;
      const max = rangeProps.maxRangeLength;
      if (min !== undefined && length < min) return false;
      if (max !== undefined && length > max) return false;
      if (rangeProps.excludeDisabledFromRange !== false) {
        // Every day has to be checked, but the walk is bounded: a user who picks dates years
        // apart should not freeze the UI, and a consumer wanting that much freedom can turn
        // the check off. MAX_RANGE_SCAN is ~5 years of days.
        if (length > MAX_RANGE_SCAN) return true;
        for (let cursor = from; compare(cursor, to) <= 0; cursor = addDays(cursor, 1)) {
          if (isDisabled(cursor) || isUnavailable(cursor)) return false;
        }
      }
      return true;
    },
    [rangeProps.minRangeLength, rangeProps.maxRangeLength, rangeProps.excludeDisabledFromRange, isDisabled, isUnavailable],
  );

  const selectDate = React.useCallback(
    (date: PlainDate) => {
      if (disabled || readOnly) return;
      if (isDisabled(date) || isUnavailable(date)) return;

      if (mode === "single") {
        const same = isEqual(singleValue, date);
        setSingleValue(same && singleProps.deselectable === true ? null : date);
        return;
      }

      if (mode === "multiple") {
        const exists = multipleValue.some((value) => isEqual(value, date));
        if (exists) {
          setMultipleValue(multipleValue.filter((value) => !isEqual(value, date)));
          return;
        }
        const max = multipleProps.max;
        if (max !== undefined && multipleValue.length >= max) return;
        setMultipleValue([...multipleValue, date].sort(compare));
        return;
      }

      // Range.
      const current = normalizeRange(rangeValue);
      if (!current || current.end !== null) {
        // No range yet, or a complete one: this click starts a new range.
        setRangeValue({ start: date, end: null });
        setPreviewDate(null);
        return;
      }

      const sameDay = isEqual(current.start, date);
      if (sameDay && rangeProps.allowSingleDayRange === false) return;

      // DECISION: clicking before the start begins a NEW range from that day rather than
      // silently swapping the ends. Swapping surprises people who clicked an earlier date
      // meaning "actually, start here"; this way the next click always sets the end.
      if (compare(date, current.start) < 0) {
        setRangeValue({ start: date, end: null });
        setPreviewDate(null);
        return;
      }

      if (!rangeSpanIsLegal(current.start, date)) return;
      setRangeValue({ start: current.start, end: date });
      setPreviewDate(null);
    },
    [
      disabled,
      readOnly,
      isDisabled,
      isUnavailable,
      mode,
      singleValue,
      setSingleValue,
      singleProps.deselectable,
      multipleValue,
      setMultipleValue,
      multipleProps.max,
      rangeValue,
      setRangeValue,
      rangeProps.allowSingleDayRange,
      rangeSpanIsLegal,
    ],
  );

  /* ---- roving focus ---- */

  /**
   * The day that owns the tab stop: the selection, else today, else the first day of the
   * visible month. Stored as state so arrow keys can move it, but seeded from the selection.
   */
  const [focusedDate, setFocusedDateState] = React.useState<PlainDate>(() => {
    const anchor =
      (mode === "single" ? singleValue : null) ??
      (mode === "range" ? range?.start : null) ??
      (mode === "multiple" ? multipleValue[0] : null) ??
      (isSameMonth(today, initialMonth) ? today : initialMonth);
    return clamp(anchor, minDate, maxDate);
  });

  const [gridHasFocus, setGridHasFocus] = React.useState(false);
  const cells = React.useRef(new Map<string, HTMLElement>());
  /** Set when focus should follow the roving date to the DOM after the next commit. */
  const pendingFocus = React.useRef<string | null>(null);

  const registerCell = React.useCallback((key: string, element: HTMLElement | null) => {
    if (element) cells.current.set(key, element);
    else cells.current.delete(key);
  }, []);

  const setFocusedDate = React.useCallback(
    (date: PlainDate, { focusCell = true }: { focusCell?: boolean } = {}) => {
      const next = clamp(date, minDate, maxDate);
      setFocusedDateState(next);
      if (focusCell) pendingFocus.current = ISO(next);
      // Pull the visible months along so the focused day is always rendered.
      setMonthState((current) => {
        const visible = Array.from({ length: numberOfMonths }, (_, index) =>
          addMonths(current, index),
        );
        if (visible.some((visibleMonth) => isSameMonth(visibleMonth, next))) return current;
        return compare(next, current) < 0
          ? startOfMonth(next)
          : startOfMonth(addMonths(next, -(numberOfMonths - 1)));
      });
    },
    [minDate, maxDate, numberOfMonths, setMonthState],
  );

  // Move DOM focus after the cell for the new date exists. A layout effect so focus lands
  // before paint and the user never sees the old cell highlighted.
  React.useLayoutEffect(() => {
    const key = pendingFocus.current;
    if (key === null) return;
    const element = cells.current.get(key);
    if (!element) return;
    pendingFocus.current = null;
    element.focus();
  });

  /* ---- keyboard ---- */

  const [headerView, setHeaderView] = React.useState<HeaderView>(defaultView);

  const onGridKeyDown = React.useCallback(
    (event: React.KeyboardEvent) => {
      if (event.defaultPrevented) return;
      const rtl = isRTL(event.currentTarget);
      // Every case below either assigns `next` or returns, so no initial value is needed.
      let next: PlainDate;

      switch (event.key) {
        case "ArrowLeft":
          next = addDays(focusedDate, rtl ? 1 : -1);
          break;
        case "ArrowRight":
          next = addDays(focusedDate, rtl ? -1 : 1);
          break;
        case "ArrowUp":
          next = addDays(focusedDate, -7);
          break;
        case "ArrowDown":
          next = addDays(focusedDate, 7);
          break;
        case "Home":
          next = startOfWeek(focusedDate, weekStartsOn);
          break;
        case "End":
          next = addDays(startOfWeek(focusedDate, weekStartsOn), 6);
          break;
        case "PageUp":
          // Shift = a year. addMonths/addYears clamp, so 31 March → 28 February.
          next = event.shiftKey ? addYears(focusedDate, -1) : addMonths(focusedDate, -1);
          break;
        case "PageDown":
          next = event.shiftKey ? addYears(focusedDate, 1) : addMonths(focusedDate, 1);
          break;
        case "Enter":
        case " ":
          event.preventDefault();
          selectDate(focusedDate);
          return;
        default:
          return;
      }

      event.preventDefault();
      // `setFocusedDate` clamps to min/max, so navigation can never leave the allowed span.
      setFocusedDate(next);
      if (mode === "range") setPreviewDate(next);
    },
    [focusedDate, weekStartsOn, selectDate, setFocusedDate, mode],
  );

  /* ---- context ---- */

  const labelledBy = props["aria-labelledby"] ?? `${baseId}-heading`;

  const context: CalendarContextValue = {
    baseId,
    locale,
    weekStartsOn,
    timeZone,
    today,
    month,
    months,
    setMonth,
    goToPreviousPage,
    goToNextPage,
    canGoPrevious,
    canGoNext,
    mode,
    focusedDate,
    setFocusedDate,
    gridHasFocus,
    setGridHasFocus,
    isSelected,
    isDisabled,
    isUnavailable,
    rangeFlags,
    selectDate,
    setPreviewDate,
    showOutsideDays,
    outsideDaysSelectable,
    fixedWeeks,
    showWeekNumbers,
    weekNumberType,
    disabled,
    readOnly,
    loading,
    classNames,
    dayDescription,
    renderDay,
    dayData,
    headerView,
    setHeaderView,
    minDate,
    maxDate,
    registerCell,
    labelledBy,
    onGridKeyDown,
  };

  const hidden = hiddenInputs({ mode, name, form, required, disabled, singleValue, multipleValue, range, rangeProps });

  return (
    <CalendarContext value={context}>
      <div
        data-slot="calendar"
        data-mode={mode}
        data-disabled={dataAttr(disabled)}
        data-readonly={dataAttr(readOnly)}
        data-loading={dataAttr(loading)}
        className={cn(
          "[--calendar-day-size:2.5rem] [--calendar-gap:0.25rem] [--calendar-font-size:0.875rem]",
          "inline-flex max-w-full flex-col gap-3 text-(length:--calendar-font-size)",
          className,
        )}
        aria-label={props["aria-label"]}
        aria-describedby={props["aria-describedby"]}
        onKeyDown={(event) => {
          // Escape goes UP one header level, from anywhere in the calendar — focus is often on
          // the heading button rather than inside the picker, so this cannot live on the
          // picker itself. stopPropagation keeps it from reaching the layer stack, so Escape
          // inside a date picker's month view returns to the day grid instead of closing the
          // popover. On the day grid it is left alone, and bubbles as the user expects.
          if (event.key !== "Escape" || event.defaultPrevented) return;
          if (headerView === "days") return;
          event.preventDefault();
          event.stopPropagation();
          setHeaderView(headerView === "years" ? "months" : "days");
        }}
      >
        {children ?? <CalendarDefaultLayout />}
        {hidden}
      </div>
    </CalendarContext>
  );
}

/** Whole days between two dates, counting both ends: 8th to 10th is 3. */
function dayCount(from: PlainDate, to: PlainDate): number {
  return Math.abs(differenceInDays(from, to)) + 1;
}

function isRTL(element: Element | null): boolean {
  if (!element || typeof window === "undefined") return false;
  return window.getComputedStyle(element).direction === "rtl";
}

/* -------------------------------------------------------------------------------------------------
 * Hidden form inputs
 * -----------------------------------------------------------------------------------------------*/

function hiddenInputs({
  mode,
  name,
  form,
  required,
  disabled,
  singleValue,
  multipleValue,
  range,
  rangeProps,
}: {
  mode: CalendarMode;
  name: string | undefined;
  form: string | undefined;
  required: boolean;
  disabled: boolean;
  singleValue: PlainDate | null;
  multipleValue: PlainDate[];
  range: CalendarRange | null;
  rangeProps: CalendarRangeProps;
}): React.ReactNode {
  if (name === undefined) return null;
  const shared = { type: "hidden" as const, form, disabled: disabled || undefined };

  if (mode === "single") {
    return (
      <input
        {...shared}
        name={name}
        value={singleValue ? ISO(singleValue) : ""}
        required={required || undefined}
        data-slot="calendar-input"
      />
    );
  }

  if (mode === "multiple") {
    // One input per value, so FormData.getAll(name) returns every date.
    if (multipleValue.length === 0) {
      return <input {...shared} name={name} value="" data-slot="calendar-input" />;
    }
    return multipleValue.map((date) => (
      <input {...shared} key={ISO(date)} name={name} value={ISO(date)} data-slot="calendar-input" />
    ));
  }

  const startName = rangeProps.startName ?? `${name}[start]`;
  const endName = rangeProps.endName ?? `${name}[end]`;
  return (
    <>
      <input
        {...shared}
        name={startName}
        value={range?.start ? ISO(range.start) : ""}
        data-slot="calendar-input"
      />
      <input
        {...shared}
        name={endName}
        value={range?.end ? ISO(range.end) : ""}
        data-slot="calendar-input"
      />
    </>
  );
}

/* -------------------------------------------------------------------------------------------------
 * Default layout
 * -----------------------------------------------------------------------------------------------*/

/** What `<Calendar />` renders when given no children. */
function CalendarDefaultLayout() {
  const context = useCalendar();
  if (context.headerView === "months") {
    return (
      <>
        <CalendarHeader />
        <CalendarMonthPicker />
      </>
    );
  }
  if (context.headerView === "years") {
    return (
      <>
        <CalendarHeader />
        <CalendarYearPicker />
      </>
    );
  }
  return (
    <>
      <CalendarHeader />
      <CalendarMonths />
    </>
  );
}

/* -------------------------------------------------------------------------------------------------
 * Header
 * -----------------------------------------------------------------------------------------------*/

export type CalendarHeaderProps = React.ComponentProps<"div">;

export function CalendarHeader({ className, children, ...rest }: CalendarHeaderProps) {
  const context = useCalendar();
  return (
    <div
      {...rest}
      data-slot="calendar-header"
      className={cn(
        "flex items-center justify-between gap-2",
        context.classNames?.header,
        className,
      )}
    >
      {children ?? (
        <>
          <CalendarPrev />
          <CalendarHeading />
          <CalendarNext />
        </>
      )}
    </div>
  );
}

export type CalendarHeadingProps = React.ComponentProps<"div"> & {
  /** Clicking the heading opens the month picker. Default true. */
  interactive?: boolean;
};

/**
 * The "December 2026" label.
 *
 * It is a polite live region so a month change is announced once. The region wraps only the
 * text, never the grid: announcing 42 day buttons on every navigation would be unusable.
 */
export function CalendarHeading({
  className,
  children,
  interactive = true,
  ...rest
}: CalendarHeadingProps) {
  const context = useCalendar();
  const label =
    context.headerView === "years"
      ? yearPageLabel(context.month.year, context.locale)
      : context.headerView === "months"
        ? String(context.month.year)
        : context.months
            .map((month) => formatMonthYear(month, context.locale))
            .join(" – ");

  const content = (
    <span id={`${context.baseId}-heading`} data-slot="calendar-heading-label">
      {label}
    </span>
  );

  return (
    <div
      {...rest}
      data-slot="calendar-heading"
      aria-live="polite"
      className={cn("min-w-0 flex-1 text-center", context.classNames?.heading, className)}
    >
      {children ??
        (interactive ? (
          <button
            type="button"
            data-slot="calendar-heading-trigger"
            aria-label={`${label}, change ${context.headerView === "days" ? "month" : "year"}`}
            onClick={() =>
              context.setHeaderView(context.headerView === "days" ? "months" : "years")
            }
            className="rounded-md px-2 py-1 text-sm font-medium outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring"
          >
            {content}
          </button>
        ) : (
          <span className="px-2 py-1 text-sm font-medium">{content}</span>
        ))}
    </div>
  );
}

/** Label for a 12-year page, e.g. "2020 – 2031". */
function yearPageLabel(year: number, locale: string | undefined): string {
  const start = yearPageStart(year);
  // formatYear, not formatNumber: a year must never carry grouping separators ("2,026").
  return `${formatYear(start, locale)} – ${formatYear(start + 11, locale)}`;
}

function yearPageStart(year: number): number {
  return Math.floor(year / 12) * 12;
}

type NavButtonProps = Omit<React.ComponentProps<"button">, "type"> & { label?: string };

export function CalendarPrev({ className, label, onClick, ...rest }: NavButtonProps) {
  const context = useCalendar();
  const isYearView = context.headerView === "years";
  const isMonthView = context.headerView === "months";
  return (
    <button
      {...rest}
      type="button"
      data-slot="calendar-prev"
      aria-label={label ?? (isYearView ? "Previous years" : isMonthView ? "Previous year" : "Previous month")}
      disabled={rest.disabled ?? (!context.canGoPrevious && !isYearView && !isMonthView)}
      // Deliberately does NOT move focus: the button keeps it, so repeated clicks work and a
      // screen reader hears the heading's live region rather than being thrown into the grid.
      onClick={composeEventHandlers(onClick, () => {
        if (isYearView) context.setMonth(addYears(context.month, -12));
        else if (isMonthView) context.setMonth(addYears(context.month, -1));
        else context.goToPreviousPage();
      })}
      className={cn(navButtonClasses, context.classNames?.prev, className)}
    >
      <ChevronLeft aria-hidden="true" className="size-4 rtl:-scale-x-100" />
    </button>
  );
}

export function CalendarNext({ className, label, onClick, ...rest }: NavButtonProps) {
  const context = useCalendar();
  const isYearView = context.headerView === "years";
  const isMonthView = context.headerView === "months";
  return (
    <button
      {...rest}
      type="button"
      data-slot="calendar-next"
      aria-label={label ?? (isYearView ? "Next years" : isMonthView ? "Next year" : "Next month")}
      disabled={rest.disabled ?? (!context.canGoNext && !isYearView && !isMonthView)}
      onClick={composeEventHandlers(onClick, () => {
        if (isYearView) context.setMonth(addYears(context.month, 12));
        else if (isMonthView) context.setMonth(addYears(context.month, 1));
        else context.goToNextPage();
      })}
      className={cn(navButtonClasses, context.classNames?.next, className)}
    >
      <ChevronRight aria-hidden="true" className="size-4 rtl:-scale-x-100" />
    </button>
  );
}

const navButtonClasses =
  "inline-flex size-8 shrink-0 items-center justify-center rounded-md border border-border bg-background text-foreground outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background disabled:pointer-events-none disabled:opacity-40";

/* -------------------------------------------------------------------------------------------------
 * Months
 * -----------------------------------------------------------------------------------------------*/

export type CalendarMonthsProps = React.ComponentProps<"div">;

/** Lays out one grid per visible month. */
export function CalendarMonths({ className, children, ...rest }: CalendarMonthsProps) {
  const context = useCalendar();
  return (
    <div
      {...rest}
      data-slot="calendar-months"
      className={cn(
        "flex flex-col gap-4 sm:flex-row sm:items-start",
        context.classNames?.months,
        className,
      )}
    >
      {children ??
        context.months.map((month) => (
          <CalendarMonthView key={`${month.year}-${month.month}`} month={month} />
        ))}
    </div>
  );
}

export type CalendarMonthViewProps = React.ComponentProps<"div"> & { month: PlainDate };

/** One month: an optional caption plus the grid. */
export function CalendarMonthView({ month, className, children, ...rest }: CalendarMonthViewProps) {
  const context = useCalendar();
  return (
    <DisplayMonthContext value={month}>
      <div
        {...rest}
        data-slot="calendar-month"
        className={cn("flex flex-col gap-2", context.classNames?.month, className)}
      >
        {children ?? (
          <>
            {context.months.length > 1 && (
              <div
                data-slot="calendar-month-caption"
                className="text-center text-sm font-medium"
                aria-hidden="true"
              >
                {formatMonthYear(month, context.locale)}
              </div>
            )}
            <CalendarGrid />
          </>
        )}
      </div>
    </DisplayMonthContext>
  );
}

/* -------------------------------------------------------------------------------------------------
 * Grid
 * -----------------------------------------------------------------------------------------------*/

export type CalendarGridProps = React.ComponentProps<"table">;

export function CalendarGrid({ className, children, ...rest }: CalendarGridProps) {
  const context = useCalendar();
  const displayMonth = React.useContext(DisplayMonthContext) ?? context.month;

  return (
    <table
      {...rest}
      role="grid"
      data-slot="calendar-grid"
      aria-labelledby={context.labelledBy}
      aria-readonly={context.readOnly || undefined}
      aria-disabled={context.disabled || undefined}
      aria-busy={context.loading || undefined}
      aria-multiselectable={context.mode === "multiple" || undefined}
      onKeyDown={composeEventHandlers(rest.onKeyDown, context.onGridKeyDown)}
      onFocus={composeEventHandlers(rest.onFocus, () => context.setGridHasFocus(true))}
      onBlur={composeEventHandlers(rest.onBlur, (event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
          context.setGridHasFocus(false);
          context.setPreviewDate(null);
        }
      })}
      onPointerLeave={composeEventHandlers(rest.onPointerLeave, () => {
        if (!context.gridHasFocus) context.setPreviewDate(null);
      })}
      className={cn(
        "border-collapse select-none",
        context.loading && "animate-pulse",
        context.classNames?.grid,
        className,
      )}
      data-month={`${displayMonth.year}-${String(displayMonth.month).padStart(2, "0")}`}
    >
      {children ?? (
        <>
          <CalendarGridHead />
          <CalendarGridBody />
        </>
      )}
    </table>
  );
}

export type CalendarGridHeadProps = React.ComponentProps<"thead">;

/** The weekday header row. Short names are shown; full names are the accessible text. */
export function CalendarGridHead({ className, ...rest }: CalendarGridHeadProps) {
  const context = useCalendar();
  const short = getWeekdayNames(context.locale, "short", context.weekStartsOn);

  return (
    <thead {...rest} data-slot="calendar-grid-head" className={cn(context.classNames?.gridHead, className)}>
      <tr>
        {context.showWeekNumbers && (
          <th scope="col" data-slot="calendar-head-cell" className="w-8">
            <span className="sr-only">Week</span>
          </th>
        )}
        {short.map((name, index) => {
          const weekday = ((index + context.weekStartsOn) % 7) as WeekDay;
          return (
            <th
              key={weekday}
              scope="col"
              data-slot="calendar-head-cell"
              className={cn(
                "size-(--calendar-day-size) p-0 text-xs font-normal text-muted-foreground",
                context.classNames?.headCell,
              )}
            >
              {/* The abbreviation is shown; the full name is what gets announced. */}
              <abbr title={getWeekdayName(weekday, context.locale)} className="no-underline">
                {name}
              </abbr>
            </th>
          );
        })}
      </tr>
    </thead>
  );
}

export type CalendarGridBodyProps = React.ComponentProps<"tbody">;

export function CalendarGridBody({ className, children, ...rest }: CalendarGridBodyProps) {
  const context = useCalendar();
  const displayMonth = React.useContext(DisplayMonthContext) ?? context.month;
  const weeks = React.useMemo(
    () =>
      getMonthGrid(displayMonth.year, displayMonth.month, {
        weekStartsOn: context.weekStartsOn,
        fixedWeeks: context.fixedWeeks,
      }),
    [displayMonth.year, displayMonth.month, context.weekStartsOn, context.fixedWeeks],
  );

  return (
    <tbody {...rest} data-slot="calendar-grid-body" className={cn(context.classNames?.gridBody, className)}>
      {children ??
        weeks.map((week) => (
          <CalendarWeek key={ISO(weekKey(week))} week={week} displayMonth={displayMonth} />
        ))}
    </tbody>
  );
}

function weekKey(week: MonthGridWeek): PlainDate {
  return week.days[0]?.date ?? { year: 1970, month: 1, day: 1 };
}

function CalendarWeek({ week, displayMonth }: { week: MonthGridWeek; displayMonth: PlainDate }) {
  const context = useCalendar();
  return (
    <tr data-slot="calendar-week" className={cn(context.classNames?.week)}>
      {context.showWeekNumbers && <CalendarWeekNumber week={week} />}
      {week.days.map((day) => (
        <CalendarCell key={ISO(day.date)} date={day.date} displayMonth={displayMonth} />
      ))}
    </tr>
  );
}

export type CalendarWeekNumberProps = React.ComponentProps<"th"> & { week: MonthGridWeek };

/**
 * The week number cell. A `<th scope="row">`, so a screen reader names the row, and never
 * focusable — it is a label, not a control.
 */
export function CalendarWeekNumber({ week, className, ...rest }: CalendarWeekNumberProps) {
  const context = useCalendar();
  const number = week.isoWeek.week;
  return (
    <th
      {...rest}
      scope="row"
      data-slot="calendar-week-number"
      className={cn(
        "size-(--calendar-day-size) p-0 text-xs font-normal text-muted-foreground",
        context.classNames?.weekNumber,
        className,
      )}
    >
      <span className="sr-only">Week </span>
      {formatNumber(number, context.locale)}
    </th>
  );
}

/* -------------------------------------------------------------------------------------------------
 * Day cells
 * -----------------------------------------------------------------------------------------------*/

export type CalendarCellProps = Omit<React.ComponentProps<"td">, "children"> & {
  date: PlainDate;
  displayMonth: PlainDate;
  children?: React.ReactNode;
};

export function CalendarCell({ date, displayMonth, className, children, ...rest }: CalendarCellProps) {
  const context = useCalendar();
  const outsideMonth = !isSameMonth(date, displayMonth);
  const selected = context.isSelected(date);
  const flags = context.rangeFlags(date);

  if (outsideMonth && !context.showOutsideDays) {
    return <td data-slot="calendar-cell" aria-hidden="true" className="p-0" />;
  }

  return (
    <td
      {...rest}
      role="gridcell"
      data-slot="calendar-cell"
      aria-selected={selected || undefined}
      className={cn(
        "p-0",
        // The range band is painted on the cell so it joins up between days with no gaps.
        flags.inside && "bg-accent",
        flags.preview && "bg-accent/50",
        flags.start && flags.end === false && "rounded-s-md bg-accent",
        flags.end && "rounded-e-md bg-accent",
        context.classNames?.cell,
        className,
      )}
    >
      {children ?? <CalendarDay date={date} displayMonth={displayMonth} />}
    </td>
  );
}

export type CalendarDayProps = Omit<React.ComponentProps<"button">, "children" | "type"> & {
  date: PlainDate;
  displayMonth?: PlainDate;
  children?: React.ReactNode | ((state: CalendarDayState) => React.ReactNode);
};

/**
 * One day button.
 *
 * It is a real `<button>`: days are activated with Enter and Space, and the whole cell is the
 * hit area. Disabled and unavailable days stay focusable (`aria-disabled`, not the native
 * attribute) so a keyboard user can read why a day can't be chosen instead of silently
 * skipping over it.
 */
export function CalendarDay({
  date,
  displayMonth: displayMonthProp,
  className,
  children,
  onClick,
  onPointerEnter,
  ...rest
}: CalendarDayProps) {
  const context = useCalendar();
  const contextMonth = React.useContext(DisplayMonthContext);
  const displayMonth = displayMonthProp ?? contextMonth ?? context.month;

  const key = ISO(date);
  const outsideMonth = !isSameMonth(date, displayMonth);
  const isToday = isEqual(date, context.today);
  const selected = context.isSelected(date);
  const flags = context.rangeFlags(date);
  const unavailable = context.isUnavailable(date);
  const blockedByOutside = outsideMonth && !context.outsideDaysSelectable;
  const disabled = context.isDisabled(date) || blockedByOutside;
  const focused = isEqual(context.focusedDate, date) && !outsideMonth;
  const weekend = isWeekendDay(dayOfWeek(date), context.locale);

  const state: CalendarDayState = {
    date,
    displayMonth,
    outsideMonth,
    today: isToday,
    selected,
    rangeStart: flags.start,
    rangeEnd: flags.end,
    inRange: flags.inside,
    rangePreview: flags.preview,
    disabled,
    unavailable,
    weekend,
    focused,
    data: context.dayData?.[key],
  };

  // Only one day in the whole calendar is tabbable. A day from a neighbouring month never
  // owns the tab stop, so two visible months can't both offer one for the same date.
  const tabbable = focused;

  const ref = React.useCallback(
    (element: HTMLButtonElement | null) => {
      if (!outsideMonth) context.registerCell(key, element);
    },
    [context, key, outsideMonth],
  );

  const label = buildDayLabel(state, context);

  const content =
    typeof children === "function"
      ? children(state)
      : (children ??
        context.renderDay?.(state) ?? <span aria-hidden="true">{formatDayNumber(date, context.locale)}</span>);

  return (
    <button
      {...rest}
      ref={ref}
      type="button"
      data-slot="calendar-day"
      data-today={dataAttr(isToday)}
      data-selected={dataAttr(selected)}
      data-range-start={dataAttr(flags.start)}
      data-range-end={dataAttr(flags.end)}
      data-in-range={dataAttr(flags.inside)}
      data-range-preview={dataAttr(flags.preview)}
      data-outside-month={dataAttr(outsideMonth)}
      data-disabled={dataAttr(disabled)}
      data-unavailable={dataAttr(unavailable)}
      data-weekend={dataAttr(weekend)}
      data-focused={dataAttr(focused && context.gridHasFocus)}
      tabIndex={tabbable ? 0 : -1}
      aria-label={label}
      aria-current={isToday ? "date" : undefined}
      // No aria-selected here: it is not a supported attribute on role="button". The owning
      // <td role="gridcell"> carries it, which is where the grid pattern expects it; the
      // button's own selected state reaches assistive tech through its label suffix.
      // aria-disabled, not `disabled`: the day stays focusable so its reason can be read.
      aria-disabled={disabled || unavailable || undefined}
      onClick={composeEventHandlers(onClick, () => {
        if (disabled || unavailable) return;
        context.setFocusedDate(date, { focusCell: false });
        context.selectDate(date);
      })}
      onPointerEnter={composeEventHandlers(onPointerEnter, () => {
        if (context.mode === "range" && !disabled) context.setPreviewDate(date);
      })}
      className={cn(
        "relative inline-flex size-(--calendar-day-size) items-center justify-center rounded-md",
        "text-sm outline-none transition-colors duration-motion-fast ease-motion-out",
        "hover:bg-accent hover:text-accent-foreground",
        "focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
        "data-[outside-month]:text-muted-foreground/60",
        "data-[today]:font-semibold data-[today]:ring-1 data-[today]:ring-border",
        "data-[selected]:bg-primary data-[selected]:text-primary-foreground data-[selected]:hover:bg-primary",
        "data-[range-start]:bg-primary data-[range-start]:text-primary-foreground",
        "data-[range-end]:bg-primary data-[range-end]:text-primary-foreground",
        "data-[disabled]:pointer-events-none data-[disabled]:opacity-40",
        "data-[unavailable]:line-through data-[unavailable]:opacity-60",
        context.classNames?.day,
        className,
      )}
    >
      {content}
    </button>
  );
}

/**
 * A day's accessible name: the full localized date, then the states that matter.
 *
 * The suffixes are what make a grid usable without sight: "Tuesday, 8 December 2026, today,
 * selected" tells you where you are and what is chosen, which a bare "8" cannot.
 */
function buildDayLabel(state: CalendarDayState, context: CalendarContextValue): string {
  const parts = [formatDateLabel(state.date, context.locale)];
  if (state.today) parts.push("today");
  if (context.mode === "range") {
    if (state.rangeStart) parts.push("range start");
    if (state.rangeEnd) parts.push("range end");
    else if (state.inRange) parts.push("in range");
  } else if (state.selected) {
    parts.push("selected");
  }
  if (state.unavailable) parts.push("unavailable");
  else if (state.disabled) parts.push("unavailable");
  const extra = context.dayDescription?.(state);
  if (extra) parts.push(extra);
  return parts.join(", ");
}

/* -------------------------------------------------------------------------------------------------
 * Month and year pickers
 * -----------------------------------------------------------------------------------------------*/

const pickerCellClasses =
  "inline-flex h-10 w-full items-center justify-center rounded-md text-sm outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background data-[selected]:bg-primary data-[selected]:text-primary-foreground disabled:pointer-events-none disabled:opacity-40";

export type CalendarMonthPickerProps = React.ComponentProps<"div">;

/** The 12-month grid, reached by clicking the heading. */
export function CalendarMonthPicker({ className, ...rest }: CalendarMonthPickerProps) {
  const context = useCalendar();
  const names = getMonthNamesShort(context.locale);

  return (
    <div
      {...rest}
      // A labelled group of toggle buttons, not role="grid": a grid requires rows, and these
      // twelve cells are laid out by CSS. Arrow keys still work (see handlePickerKeys).
      role="group"
      aria-labelledby={context.labelledBy}
      data-slot="calendar-month-picker"
      onKeyDown={composeEventHandlers(rest.onKeyDown, (event) =>
        handlePickerKeys(event, 3, (delta) => {
          context.setMonth(addMonths({ ...context.month, day: 1 }, delta));
        }),
      )}
      className={cn("grid grid-cols-3 gap-2", className)}
    >
      {names.map((name, index) => {
        const monthNumber = index + 1;
        const selected = context.month.month === monthNumber;
        const target = { year: context.month.year, month: monthNumber, day: 1 };
        const outOfBounds =
          (context.minDate && compare(endOfMonth(target), context.minDate) < 0) ||
          (context.maxDate && compare(target, startOfMonth(context.maxDate)) > 0);
        return (
          <button
            key={monthNumber}
            type="button"
            data-slot="calendar-month-option"
            data-selected={dataAttr(selected)}
            aria-pressed={selected}
            disabled={outOfBounds === true}
            onClick={() => {
              context.setMonth(target);
              context.setHeaderView("days");
            }}
            className={pickerCellClasses}
          >
            {name}
          </button>
        );
      })}
    </div>
  );
}

export type CalendarYearPickerProps = React.ComponentProps<"div">;

/** A 12-year page, reached from the month picker's heading. */
export function CalendarYearPicker({ className, ...rest }: CalendarYearPickerProps) {
  const context = useCalendar();
  const start = yearPageStart(context.month.year);
  const years = Array.from({ length: 12 }, (_, index) => start + index);

  return (
    <div
      {...rest}
      role="group"
      aria-labelledby={context.labelledBy}
      data-slot="calendar-year-picker"
      onKeyDown={composeEventHandlers(rest.onKeyDown, (event) =>
        handlePickerKeys(event, 3, (delta) => {
          context.setMonth(addYears(context.month, delta));
        }),
      )}
      className={cn("grid grid-cols-3 gap-2", className)}
    >
      {years.map((year) => {
        const selected = context.month.year === year;
        const outOfBounds =
          (context.minDate && year < context.minDate.year) ||
          (context.maxDate && year > context.maxDate.year);
        return (
          <button
            key={year}
            type="button"
            data-slot="calendar-year-option"
            data-selected={dataAttr(selected)}
            aria-pressed={selected}
            disabled={outOfBounds === true}
            onClick={() => {
              context.setMonth({ ...context.month, year });
              context.setHeaderView("months");
            }}
            className={pickerCellClasses}
          >
            {formatYear(year, context.locale)}
          </button>
        );
      })}
    </div>
  );
}

/**
 * Arrow handling shared by the month and year pickers. Escape is handled at the calendar root
 * instead, because focus is usually on the heading button rather than inside the picker.
 */
function handlePickerKeys(
  event: React.KeyboardEvent,
  columns: number,
  move: (delta: number) => void,
) {
  if (event.defaultPrevented) return;
  switch (event.key) {
    case "ArrowLeft":
      move(isRTL(event.currentTarget) ? 1 : -1);
      break;
    case "ArrowRight":
      move(isRTL(event.currentTarget) ? -1 : 1);
      break;
    case "ArrowUp":
      move(-columns);
      break;
    case "ArrowDown":
      move(columns);
      break;
    default:
      return;
  }
  event.preventDefault();
}

const monthNameCache = new Map<string, string[]>();

function getMonthNamesShort(locale: string | undefined): string[] {
  const key = locale ?? "";
  const cached = monthNameCache.get(key);
  if (cached) return cached;
  const names = Array.from({ length: 12 }, (_, index) =>
    formatMonthYear({ year: 2021, month: index + 1, day: 1 }, locale).replace(/\s*\d{4}\s*/, "").trim(),
  );
  monthNameCache.set(key, names);
  return names;
}

/* -------------------------------------------------------------------------------------------------
 * Presets
 * -----------------------------------------------------------------------------------------------*/

export type CalendarPresetsProps = React.ComponentProps<"div">;

/**
 * Slot for quick choices beside the grid.
 *
 * On phones it becomes a horizontally scrollable chip row: a vertical sidebar would push the
 * grid off a 360px screen.
 */
export function CalendarPresets({ className, children, ...rest }: CalendarPresetsProps) {
  const context = useCalendar();
  return (
    <div
      {...rest}
      data-slot="calendar-presets"
      className={cn(
        "flex gap-2 overflow-x-auto pb-1 sm:w-40 sm:flex-col sm:overflow-visible sm:border-e sm:border-border sm:pe-3",
        context.classNames?.presets,
        className,
      )}
    >
      {children}
    </div>
  );
}

export const calendarPresetVariants = cva(
  "shrink-0 whitespace-nowrap rounded-md px-3 py-1.5 text-start text-sm outline-none transition-colors hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background disabled:pointer-events-none disabled:opacity-40",
  {
    variants: {
      active: {
        true: "bg-primary text-primary-foreground hover:bg-primary",
        false: "",
      },
    },
    defaultVariants: { active: false },
  },
);

export type CalendarPresetProps = Omit<React.ComponentProps<"button">, "type"> &
  VariantProps<typeof calendarPresetVariants>;

export function CalendarPreset({ className, active, ...rest }: CalendarPresetProps) {
  return (
    <button
      {...rest}
      type="button"
      data-slot="calendar-preset"
      data-active={dataAttr(active === true)}
      className={cn(calendarPresetVariants({ active }), className)}
    />
  );
}
