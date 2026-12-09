import * as React from "react";
import { cn } from "@/lib/utils";
import {
  addDays,
  addMonths,
  compare,
  endOfMonth,
  endOfYear,
  isEqual,
  startOfMonth,
  startOfYear,
  subMonths,
  today as todayIn,
  type PlainDate,
} from "@/lib/date";
import {
  Calendar,
  CalendarHeader,
  CalendarMonths,
  CalendarPreset,
  CalendarPresets,
  type CalendarRange,
  type CalendarRangeProps,
} from "./calendar";

export interface DateRangePreset {
  /** Stable key, also used as the button's label when `label` is omitted. */
  id: string;
  label: string;
  /** Built fresh on each render so "today" is always current, in the configured zone. */
  getRange: (today: PlainDate) => CalendarRange;
}

/**
 * The standard report-style shortcuts.
 *
 * Every one is computed from the `today` the calendar was given, so a dashboard pinned to a
 * particular time zone gets that zone's "last 7 days", not the viewer's.
 */
export const DEFAULT_RANGE_PRESETS: readonly DateRangePreset[] = [
  { id: "today", label: "Today", getRange: (today) => ({ start: today, end: today }) },
  {
    id: "yesterday",
    label: "Yesterday",
    getRange: (today) => ({ start: addDays(today, -1), end: addDays(today, -1) }),
  },
  {
    id: "last-7",
    label: "Last 7 days",
    // Inclusive of today, so the span is 7 days, not 8.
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
      const previous = subMonths(today, 1);
      return { start: startOfMonth(previous), end: endOfMonth(previous) };
    },
  },
  {
    id: "this-year",
    label: "This year",
    getRange: (today) => ({ start: startOfYear(today), end: endOfYear(today) }),
  },
];

export interface RangeCalendarProps extends Omit<CalendarRangeProps, "mode" | "children"> {
  /** Replaces the default shortcut list. Pass `[]` to hide the sidebar. */
  presets?: readonly DateRangePreset[];
  /** Hide the preset sidebar entirely. */
  showPresets?: boolean;
  className?: string;
}

/**
 * A two-month range picker with a preset sidebar.
 *
 * Below `sm` the sidebar becomes a horizontally scrollable chip row and the months stack, so
 * the whole thing still fits a 360px screen without side-scrolling the page.
 */
export function RangeCalendar({
  presets = DEFAULT_RANGE_PRESETS,
  showPresets = true,
  numberOfMonths = 2,
  className,
  ...rest
}: RangeCalendarProps) {
  const today = React.useMemo(() => todayIn(rest.timeZone), [rest.timeZone]);

  // Controlled here so a preset can set both the value and the visible month at once.
  const [internalValue, setInternalValue] = React.useState<CalendarRange | null>(
    rest.defaultValue ?? null,
  );
  const value = rest.value !== undefined ? rest.value : internalValue;

  const [internalMonth, setInternalMonth] = React.useState<PlainDate>(() =>
    startOfMonth(rest.defaultMonth ?? value?.start ?? today),
  );
  const month = rest.month ?? internalMonth;

  const commit = (next: CalendarRange | null) => {
    if (rest.value === undefined) setInternalValue(next);
    rest.onValueChange?.(next);
  };

  const setMonth = (next: PlainDate) => {
    if (rest.month === undefined) setInternalMonth(next);
    rest.onMonthChange?.(next);
  };

  /** A preset is unusable when either end falls outside min/max. */
  const presetDisabled = (preset: DateRangePreset) => {
    const range = preset.getRange(today);
    if (rest.minDate && compare(range.start, rest.minDate) < 0) return true;
    if (rest.maxDate && range.end && compare(range.end, rest.maxDate) > 0) return true;
    return false;
  };

  const activePreset = (preset: DateRangePreset) => {
    if (!value?.end) return false;
    const range = preset.getRange(today);
    return isEqual(range.start, value.start) && isEqual(range.end, value.end);
  };

  return (
    <Calendar
      {...rest}
      mode="range"
      value={value}
      onValueChange={commit}
      month={month}
      onMonthChange={setMonth}
      numberOfMonths={numberOfMonths}
      className={cn("sm:flex-row sm:items-start sm:gap-4", className)}
    >
      {showPresets && presets.length > 0 && (
        <CalendarPresets>
          {presets.map((preset) => (
            <CalendarPreset
              key={preset.id}
              active={activePreset(preset)}
              disabled={presetDisabled(preset)}
              onClick={() => {
                const range = preset.getRange(today);
                commit(range);
                // Show the END month: for "Last 30 days" the interesting edge is the recent
                // one, and with two months the start still lands on the left.
                const anchor = range.end ?? range.start;
                setMonth(startOfMonth(numberOfMonths > 1 ? addMonths(anchor, -(numberOfMonths - 1)) : anchor));
              }}
            >
              {preset.label}
            </CalendarPreset>
          ))}
        </CalendarPresets>
      )}
      <div className="flex min-w-0 flex-col gap-3">
        <CalendarHeader />
        <CalendarMonths />
      </div>
    </Calendar>
  );
}
