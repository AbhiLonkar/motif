import * as React from "react";
import { cn } from "@/lib/utils";
import { compare, type PlainDate } from "@/lib/date";
import { formatDateLabel } from "@/lib/date-locale";
import { Calendar, type CalendarMultipleProps } from "./calendar";

export interface MultipleCalendarProps extends Omit<CalendarMultipleProps, "mode" | "children"> {
  /** Show the "n of max selected" line and the Clear button. Default true. */
  showSummary?: boolean;
  clearLabel?: string;
  className?: string;
}

/**
 * Multi-date selection with a count and a clear-all control.
 *
 * The count is a polite live region: reaching the maximum silently stops further clicks from
 * doing anything, which is baffling without an announcement.
 */
export function MultipleCalendar({
  showSummary = true,
  clearLabel = "Clear all",
  max,
  className,
  ...rest
}: MultipleCalendarProps) {
  const [internal, setInternal] = React.useState<PlainDate[]>(rest.defaultValue ?? []);
  const value = rest.value !== undefined ? rest.value : internal;

  const commit = (next: PlainDate[]) => {
    if (rest.value === undefined) setInternal(next);
    rest.onValueChange?.(next);
  };

  const atMax = max !== undefined && value.length >= max;
  const sorted = React.useMemo(() => [...value].sort(compare), [value]);

  return (
    <div className={cn("flex flex-col gap-3", className)}>
      <Calendar {...rest} mode="multiple" max={max} value={value} onValueChange={commit} />

      {showSummary && (
        <div className="flex items-center justify-between gap-3 text-sm">
          <p data-slot="calendar-count" aria-live="polite" className="text-muted-foreground">
            {value.length === 0
              ? "No dates selected"
              : max === undefined
                ? `${value.length} selected`
                : `${value.length} of ${max} selected${atMax ? " (maximum reached)" : ""}`}
          </p>
          <button
            type="button"
            data-slot="calendar-clear"
            onClick={() => commit([])}
            disabled={value.length === 0}
            className="shrink-0 rounded-md px-2 py-1 font-medium underline-offset-4 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background disabled:pointer-events-none disabled:opacity-40"
          >
            {clearLabel}
          </button>
        </div>
      )}

      {/* A readable list of what is chosen: 12 highlighted squares are hard to read back. */}
      {showSummary && sorted.length > 0 && (
        <ul className="flex flex-wrap gap-1" data-slot="calendar-selected-list">
          {sorted.map((date) => (
            <li
              key={`${date.year}-${date.month}-${date.day}`}
              className="rounded-sm bg-secondary px-2 py-0.5 text-xs text-secondary-foreground"
            >
              {formatDateLabel(date, rest.locale)}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
