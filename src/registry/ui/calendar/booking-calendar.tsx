import * as React from "react";
import { cn } from "@/lib/utils";
import { differenceInDays, toISODate, type PlainDate } from "@/lib/date";
import { formatDayNumber } from "@/lib/date-locale";
import {
  Calendar,
  type CalendarDayState,
  type CalendarRange,
  type CalendarRangeProps,
} from "./calendar";
import { useMonthData, type LoadMonthData } from "./use-month-data";

/** What a booking source returns for one day. */
export interface BookingDay {
  /** Already formatted for display ("£120"); the component never does currency maths. */
  price?: string;
  /** Booked / sold out: shown struck through and announced as unavailable. */
  unavailable?: boolean;
}

export interface BookingCalendarProps
  extends Omit<CalendarRangeProps, "mode" | "children" | "dayData" | "loading" | "isDateUnavailable"> {
  /** Per-month availability and prices. Aborted on navigation; stale results are dropped. */
  loadMonth?: LoadMonthData;
  /** Shortest stay, in nights. A 2-night minimum means a 3-day span. */
  minNights?: number;
  maxNights?: number;
  className?: string;
}

/**
 * A hotel-style range picker: per-month prices, unavailable days, and a minimum stay.
 *
 * `excludeDisabledFromRange` stays on, so a span that would cross a booked night is simply not
 * selectable — the alternative (accepting it and failing on submit) wastes the guest's time.
 */
export function BookingCalendar({
  loadMonth,
  minNights = 1,
  maxNights,
  numberOfMonths = 2,
  className,
  ...rest
}: BookingCalendarProps) {
  const [month, setMonth] = React.useState<PlainDate>(
    () => rest.defaultMonth ?? rest.value?.start ?? rest.defaultValue?.start ?? { year: 1970, month: 1, day: 1 },
  );
  const visibleMonth = rest.month ?? month;

  const visibleMonths = React.useMemo(
    () =>
      Array.from({ length: numberOfMonths }, (_, index) => ({
        year: visibleMonth.year + Math.floor((visibleMonth.month - 1 + index) / 12),
        month: ((visibleMonth.month - 1 + index) % 12) + 1,
        day: 1,
      })),
    [visibleMonth, numberOfMonths],
  );

  const { data, loading, error, retry } = useMonthData(visibleMonths, loadMonth);

  const isDateUnavailable = React.useCallback(
    (date: PlainDate) => (data[toISODate(date)] as BookingDay | undefined)?.unavailable === true,
    [data],
  );

  const renderDay = React.useCallback(
    (state: CalendarDayState) => {
      const day = state.data as BookingDay | undefined;
      return (
        <span className="flex flex-col items-center justify-center leading-none">
          <span aria-hidden="true">{formatDayNumber(state.date, rest.locale)}</span>
          {day?.price && (
            <span
              aria-hidden="true"
              className="mt-0.5 text-[0.625rem] font-normal text-muted-foreground group-data-[selected]:text-primary-foreground"
            >
              {day.price}
            </span>
          )}
        </span>
      );
    },
    [rest.locale],
  );

  const dayDescription = React.useCallback((state: CalendarDayState) => {
    const day = state.data as BookingDay | undefined;
    return day?.price ? `${day.price} per night` : undefined;
  }, []);

  return (
    <div className={cn("flex flex-col gap-2", className)}>
      <Calendar
        {...rest}
        mode="range"
        numberOfMonths={numberOfMonths}
        month={visibleMonth}
        onMonthChange={(next) => {
          if (rest.month === undefined) setMonth(next);
          rest.onMonthChange?.(next);
        }}
        dayData={data}
        loading={loading}
        isDateUnavailable={isDateUnavailable}
        // Nights are one fewer than days: a 2-night stay spans 3 calendar days.
        minRangeLength={minNights + 1}
        maxRangeLength={maxNights === undefined ? undefined : maxNights + 1}
        excludeDisabledFromRange
        renderDay={renderDay}
        dayDescription={dayDescription}
        classNames={{ ...rest.classNames, day: cn("group", rest.classNames?.day) }}
      />
      {error && (
        <div
          role="alert"
          data-slot="calendar-error"
          className="flex items-center gap-2 rounded-md border border-border bg-card px-3 py-2 text-sm"
        >
          <span className="min-w-0 flex-1">{error.message}</span>
          <button
            type="button"
            onClick={retry}
            className="shrink-0 rounded-sm px-2 py-1 font-medium underline-offset-4 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring"
          >
            Retry
          </button>
        </div>
      )}
    </div>
  );
}

/** Nights between the ends of a range (0 when it isn't complete). */
export function nightsInRange(range: CalendarRange | null | undefined): number {
  if (!range?.end) return 0;
  return differenceInDays(range.start, range.end);
}
