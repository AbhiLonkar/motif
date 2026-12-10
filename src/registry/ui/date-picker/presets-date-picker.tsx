import { addDays, addMonths, compare, endOfMonth, startOfMonth, startOfWeek, type PlainDate } from "@/lib/date";
import { DEFAULT_DATE_PRESETS, type DatePreset } from "./date-picker";

/**
 * Preset builders for a DatePicker's shortcut sidebar.
 *
 * The presets themselves are rendered by `<DatePickerPresets>`; this file is where the useful
 * sets live, so a consumer can pick one or compose their own without rewriting the date maths.
 *
 * Every builder takes the picker's zoned `today` and returns a `PlainDate`, so nothing here ever
 * touches a time zone or constructs a `Date`: a picker zoned to Asia/Tokyo gets Tokyo's tomorrow.
 */

/** The stock set: Today, Tomorrow, Next Monday, In 1 week, End of month. */
export { DEFAULT_DATE_PRESETS, type DatePreset };

/** Shortcuts for scheduling something ahead: tomorrow through next month. */
export const SCHEDULING_PRESETS: DatePreset[] = [
  { id: "tomorrow", label: "Tomorrow", getDate: (today) => addDays(today, 1) },
  {
    id: "next-monday",
    label: "Next Monday",
    getDate: (today) => nextWeekday(today, 1),
  },
  { id: "in-3-days", label: "In 3 days", getDate: (today) => addDays(today, 3) },
  { id: "in-a-week", label: "In 1 week", getDate: (today) => addDays(today, 7) },
  { id: "in-2-weeks", label: "In 2 weeks", getDate: (today) => addDays(today, 14) },
  { id: "next-month", label: "Next month", getDate: (today) => addMonths(today, 1) },
];

/** Shortcuts for a deadline: end of week / month / quarter. */
export const DEADLINE_PRESETS: DatePreset[] = [
  { id: "end-of-week", label: "End of week", getDate: (today) => addDays(startOfWeek(today, 1), 6) },
  { id: "end-of-month", label: "End of month", getDate: (today) => endOfMonth(today) },
  {
    id: "end-of-quarter",
    label: "End of quarter",
    getDate: (today) => {
      // Quarters end in March, June, September and December.
      const quarterEndMonth = Math.ceil(today.month / 3) * 3;
      return endOfMonth({ year: today.year, month: quarterEndMonth, day: 1 });
    },
  },
];

/**
 * The next occurrence of a weekday, strictly after `from`.
 *
 * "Strictly after" is what makes "Next Monday" mean the following week when today is a Monday —
 * the reading everyone expects, and the one a naive `startOfWeek` gets wrong.
 */
export function nextWeekday(from: PlainDate, weekday: 0 | 1 | 2 | 3 | 4 | 5 | 6): PlainDate {
  const candidate = startOfWeek(addDays(from, 1), weekday);
  return compare(candidate, from) > 0 ? candidate : addDays(candidate, 7);
}

/** Builds a preset that lands a fixed number of days out. */
export function daysFromToday(id: string, label: string, days: number): DatePreset {
  return { id, label, getDate: (today) => addDays(today, days) };
}

/** Builds a preset for the first day of a month `offset` months away. */
export function monthStart(id: string, label: string, offset: number): DatePreset {
  return { id, label, getDate: (today) => startOfMonth(addMonths(today, offset)) };
}
