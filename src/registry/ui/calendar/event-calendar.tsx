import * as React from "react";
import { cn } from "@/lib/utils";
import { isEqual, toISODate, type PlainDate } from "@/lib/date";
import { formatDateLabel, formatDayNumber } from "@/lib/date-locale";
import { Calendar, type CalendarDayState, type CalendarSingleProps } from "./calendar";
import { useMonthData, type LoadMonthData } from "./use-month-data";

export interface CalendarEvent {
  id: string;
  title: string;
  /** Already formatted ("09:00", "All day"): the component does no time maths today. */
  time?: string;
}

/** A day's payload: the events on it. */
export type EventDay = readonly CalendarEvent[];

export interface EventCalendarProps
  extends Omit<CalendarSingleProps, "mode" | "children" | "dayData" | "loading"> {
  loadMonth?: LoadMonthData;
  /** Cap the dots drawn under a day. Default 3. */
  maxDots?: number;
  /** Shown when the selected day has no events. */
  emptyMessage?: React.ReactNode;
  className?: string;
}

/**
 * A month grid with event dots, beside a list of the selected day's events.
 *
 * The dots are decorative (`aria-hidden`); the count reaches assistive tech through the day's
 * accessible name instead, because a screen reader cannot see three circles.
 */
export function EventCalendar({
  loadMonth,
  maxDots = 3,
  emptyMessage = "No events on this day.",
  className,
  ...rest
}: EventCalendarProps) {
  const [month, setMonth] = React.useState<PlainDate>(
    () => rest.defaultMonth ?? rest.value ?? rest.defaultValue ?? { year: 1970, month: 1, day: 1 },
  );
  const visibleMonth = rest.month ?? month;

  const [selected, setSelected] = React.useState<PlainDate | null>(rest.defaultValue ?? null);
  const value = rest.value !== undefined ? rest.value : selected;

  const visibleMonths = React.useMemo(() => [visibleMonth], [visibleMonth]);
  const { data, loading, error, retry } = useMonthData(visibleMonths, loadMonth);

  const eventsOn = React.useCallback(
    (date: PlainDate | null): EventDay =>
      date ? ((data[toISODate(date)] as EventDay | undefined) ?? []) : [],
    [data],
  );

  const renderDay = React.useCallback(
    (state: CalendarDayState) => {
      const events = (state.data as EventDay | undefined) ?? [];
      const dots = Math.min(events.length, Math.max(1, maxDots));
      return (
        <span className="flex flex-col items-center justify-center leading-none">
          <span aria-hidden="true">{formatDayNumber(state.date, rest.locale)}</span>
          <span aria-hidden="true" className="mt-0.5 flex h-1 items-center gap-0.5">
            {Array.from({ length: dots }, (_, index) => (
              <span
                key={index}
                className="size-1 rounded-full bg-primary group-data-[selected]:bg-primary-foreground"
              />
            ))}
          </span>
        </span>
      );
    },
    [maxDots, rest.locale],
  );

  const dayDescription = React.useCallback((state: CalendarDayState) => {
    const events = (state.data as EventDay | undefined) ?? [];
    if (events.length === 0) return undefined;
    return events.length === 1 ? "1 event" : `${events.length} events`;
  }, []);

  const selectedEvents = eventsOn(value);

  return (
    <div className={cn("flex flex-col gap-4 sm:flex-row sm:items-start", className)}>
      <Calendar
        {...rest}
        mode="single"
        value={value}
        onValueChange={(next) => {
          if (rest.value === undefined) setSelected(next);
          rest.onValueChange?.(next);
        }}
        month={visibleMonth}
        onMonthChange={(next) => {
          if (rest.month === undefined) setMonth(next);
          rest.onMonthChange?.(next);
        }}
        dayData={data}
        loading={loading}
        renderDay={renderDay}
        dayDescription={dayDescription}
        classNames={{ ...rest.classNames, day: cn("group", rest.classNames?.day) }}
      />

      <div
        data-slot="calendar-event-list"
        className="min-w-0 flex-1 sm:max-w-xs"
        // Changing the day swaps the whole list, so announce it politely rather than letting
        // a screen reader discover it only by wandering there.
        aria-live="polite"
      >
        <h3 className="mb-2 text-sm font-medium">
          {value ? formatDateLabel(value, rest.locale) : "Select a day"}
        </h3>

        {error ? (
          <div role="alert" className="rounded-md border border-border bg-card p-3 text-sm">
            <p className="mb-2">{error.message}</p>
            <button
              type="button"
              onClick={retry}
              className="rounded-sm px-2 py-1 font-medium underline-offset-4 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring"
            >
              Retry
            </button>
          </div>
        ) : loading ? (
          <p className="text-sm text-muted-foreground">Loading events…</p>
        ) : selectedEvents.length === 0 ? (
          <p data-slot="calendar-event-empty" className="text-sm text-muted-foreground">
            {emptyMessage}
          </p>
        ) : (
          <ul className="flex flex-col gap-2">
            {selectedEvents.map((event) => (
              <li
                key={event.id}
                data-slot="calendar-event"
                className="rounded-md border border-border bg-card px-3 py-2 text-sm"
              >
                <span className="font-medium">{event.title}</span>
                {event.time && (
                  <span className="ms-2 text-xs text-muted-foreground">{event.time}</span>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

/** True when two optional dates are the same day (handy for highlighting in a list). */
export function isSameDay(a: PlainDate | null | undefined, b: PlainDate | null | undefined) {
  return isEqual(a, b);
}
