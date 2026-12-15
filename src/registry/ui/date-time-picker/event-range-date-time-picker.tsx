import * as React from "react";
import { cn } from "@/lib/utils";
import { dataAttr } from "@/lib/compose";
import { useControllableState } from "@/lib/use-controllable-state";
import { formatDuration } from "@/lib/time-locale";
import { addDays, compare, toISODate, type PlainDate } from "@/lib/date";
import {
  MIDNIGHT,
  MS_PER_HOUR,
  addDateTime,
  compareDateTime,
  differenceInMsDateTime,
  toISODateTime,
  toPlainDate,
  toPlainDateTime,
  type PlainDateTime,
} from "@/lib/datetime";
import {
  toEpochMs,
  toRFC9557,
  zonedFrom,
  type ZonedDateTime,
} from "@/lib/timezone";
import {
  isZonedValue,
  readingOf,
  type DateTimeValue,
} from "./date-time-picker";

/**
 * A start and an end, as an event has.
 *
 * Two behaviours make this different from two pickers side by side, and both exist because of how
 * people actually edit an event:
 *
 * 1. **Moving the start moves the end, keeping the duration.** Someone who booked 10:00-11:00 and
 *    then drags it to 14:00 wants 14:00-15:00. The alternative — leaving the end at 11:00 — produces
 *    a negative-length event on every single reschedule, which the user then has to fix by hand.
 *    Editing the **end** does not move the start: that is the user saying how long it runs.
 * 2. **The all-day toggle changes the semantics, not just the display.** An all-day event is a date
 *    range, not a 00:00-23:59 time range: it is "the 8th and the 9th", which is true in every zone,
 *    where "00:00 to 23:59:59 New York" is a different span from "00:00 to 23:59:59 Tokyo". So
 *    toggling it switches the submitted value from date-times to plain ISO dates.
 *
 * The duration is measured with `differenceInMsDateTime` on the **wall clocks** and re-applied with
 * `addDateTime`, so a one-hour meeting stays one hour on the clock face. In zoned mode the result is
 * then re-resolved against the zone, which is what makes a 10:00-11:00 meeting that is dragged onto
 * a spring-forward morning report its gap rather than quietly becoming zero minutes long.
 */

/* -------------------------------------------------------------------------------------------------
 * The range value
 * -----------------------------------------------------------------------------------------------*/

export interface DateTimeRange {
  start: DateTimeValue | null;
  end: DateTimeValue | null;
}

export const EMPTY_DATE_TIME_RANGE: DateTimeRange = { start: null, end: null };

/** An all-day range is a pair of dates, because that is what "all day" means in every zone. */
export interface AllDayRange {
  start: PlainDate | null;
  end: PlainDate | null;
}

export interface EventRangeValue {
  allDay: boolean;
  /** Set while `allDay` is false. */
  range: DateTimeRange;
  /** Set while `allDay` is true. */
  dates: AllDayRange;
}

export const EMPTY_EVENT_RANGE: EventRangeValue = {
  allDay: false,
  range: EMPTY_DATE_TIME_RANGE,
  dates: { start: null, end: null },
};

/* -------------------------------------------------------------------------------------------------
 * The hook
 * -----------------------------------------------------------------------------------------------*/

export interface UseEventRangeOptions {
  value?: EventRangeValue;
  defaultValue?: EventRangeValue;
  onValueChange?: (value: EventRangeValue) => void;
  /** Zoned mode: the zone both ends live in. Omit for wall-clock events. */
  timeZone?: string;
  /** The length a fresh event gets when only a start is chosen, in ms. Default 1 hour. */
  defaultDurationMs?: number;
  /** Keep the duration when the start moves. Default true — see the file header. */
  keepDuration?: boolean;
}

export interface EventRangeState {
  value: EventRangeValue;
  allDay: boolean;
  setAllDay: (allDay: boolean) => void;
  setStart: (start: DateTimeValue | null) => void;
  setEnd: (end: DateTimeValue | null) => void;
  setAllDayStart: (date: PlainDate | null) => void;
  setAllDayEnd: (date: PlainDate | null) => void;
  /** Milliseconds from start to end, or null while either end is missing. */
  durationMs: number | null;
  /** True when the end is at or before the start. */
  endBeforeStart: boolean;
}

/**
 * Start / end as one value, with the duration rule and the all-day switch.
 *
 * **The all-day conversion keeps what the user already chose.** Turning it on takes the two dates
 * from whatever date-times were there; turning it off puts the times back at 09:00 and 10:00 on
 * those dates rather than at midnight, because a one-second-long midnight event is never what
 * anyone meant by un-ticking the box.
 */
export function useEventRange({
  value: valueProp,
  defaultValue,
  onValueChange,
  timeZone,
  defaultDurationMs = MS_PER_HOUR,
  keepDuration = true,
}: UseEventRangeOptions = {}): EventRangeState {
  const [value, setValue] = useControllableState<EventRangeValue>({
    value: valueProp,
    defaultValue: defaultValue ?? EMPTY_EVENT_RANGE,
    onChange: onValueChange,
  });

  /** Builds a value in whichever mode from a wall-clock reading. */
  const build = React.useCallback(
    (reading: PlainDateTime | null): DateTimeValue | null => {
      if (reading === null) return null;
      if (timeZone === undefined) return reading;
      return zonedFrom(reading, timeZone).value;
    },
    [timeZone],
  );

  const setStart = React.useCallback(
    (start: DateTimeValue | null) => {
      const previousStart = readingOf(value.range.start);
      const previousEnd = readingOf(value.range.end);
      const nextStart = readingOf(start);

      if (nextStart === null) {
        setValue({ ...value, range: { start: null, end: value.range.end } });
        return;
      }

      // The duration to preserve: the existing one, else the default for a fresh event.
      const duration =
        keepDuration && previousStart && previousEnd
          ? differenceInMsDateTime(previousStart, previousEnd)
          : previousEnd === null
            ? defaultDurationMs
            : null;

      if (duration === null) {
        setValue({ ...value, range: { start, end: value.range.end } });
        return;
      }

      // Wall-clock arithmetic, then re-resolved against the zone: a 1-hour meeting stays 1 hour on
      // the clock face, and if the new end lands in a gap the zone engine reports it.
      const end = build(addDateTime(nextStart, duration));
      setValue({ ...value, range: { start, end } });
    },
    [value, setValue, keepDuration, defaultDurationMs, build],
  );

  const setEnd = React.useCallback(
    (end: DateTimeValue | null) => {
      // Editing the end never moves the start: the user is saying how long it runs.
      setValue({ ...value, range: { start: value.range.start, end } });
    },
    [value, setValue],
  );

  const setAllDay = React.useCallback(
    (allDay: boolean) => {
      if (allDay === value.allDay) return;
      if (allDay) {
        const start = readingOf(value.range.start);
        const end = readingOf(value.range.end);
        setValue({
          ...value,
          allDay: true,
          dates: {
            start: start ? toPlainDate(start) : null,
            end: end ? toPlainDate(end) : null,
          },
        });
        return;
      }
      // Coming back from all-day: a sensible working hour, not midnight.
      const nine = { hour: 9, minute: 0, second: 0, millisecond: 0 };
      const ten = { hour: 10, minute: 0, second: 0, millisecond: 0 };
      setValue({
        ...value,
        allDay: false,
        range: {
          start: value.dates.start ? build(toPlainDateTime(value.dates.start, nine)) : null,
          end: value.dates.end ? build(toPlainDateTime(value.dates.end, ten)) : null,
        },
      });
    },
    [value, setValue, build],
  );

  const setAllDayStart = React.useCallback(
    (date: PlainDate | null) => {
      const { start, end } = value.dates;
      if (date === null) {
        setValue({ ...value, dates: { start: null, end } });
        return;
      }
      // All-day keeps its length in DAYS when the start moves, the same rule as the timed case.
      const lengthDays =
        keepDuration && start && end
          ? dayDistance(start, end)
          : end === null
            ? 0
            : null;
      setValue({
        ...value,
        dates: { start: date, end: lengthDays === null ? end : addDays(date, lengthDays) },
      });
    },
    [value, setValue, keepDuration],
  );

  const setAllDayEnd = React.useCallback(
    (date: PlainDate | null) => {
      setValue({ ...value, dates: { start: value.dates.start, end: date } });
    },
    [value, setValue],
  );

  const startReading = readingOf(value.range.start);
  const endReading = readingOf(value.range.end);

  const durationMs = React.useMemo(() => {
    if (value.allDay) {
      const { start, end } = value.dates;
      if (!start || !end) return null;
      // An all-day event covering 8-9 December is two days, not one: both days are included.
      return (dayDistance(start, end) + 1) * 24 * MS_PER_HOUR;
    }
    if (!value.range.start || !value.range.end) return null;
    // In zoned mode the duration is the EXACT elapsed time between the two instants, which is what
    // a calendar means by a 1-hour meeting that spans a clock change. In plain mode there is no
    // instant, so it is the wall-clock difference.
    if (isZonedValue(value.range.start) && isZonedValue(value.range.end)) {
      return toEpochMs(value.range.end) - toEpochMs(value.range.start);
    }
    if (!startReading || !endReading) return null;
    return differenceInMsDateTime(startReading, endReading);
  }, [value, startReading, endReading]);

  const endBeforeStart = React.useMemo(() => {
    if (value.allDay) {
      const { start, end } = value.dates;
      return !!start && !!end && compare(end, start) < 0;
    }
    if (!startReading || !endReading) return false;
    return compareDateTime(endReading, startReading) <= 0;
  }, [value, startReading, endReading]);

  return {
    value,
    allDay: value.allDay,
    setAllDay,
    setStart,
    setEnd,
    setAllDayStart,
    setAllDayEnd,
    durationMs,
    endBeforeStart,
  };
}

/** Whole days from `a` to `b`, closed-form and `Date`-free (Hinnant's days_from_civil). */
function dayDistance(a: PlainDate, b: PlainDate): number {
  const toDays = (value: PlainDate) => {
    const year = value.month <= 2 ? value.year - 1 : value.year;
    const era = Math.floor(year / 400);
    const yoe = year - era * 400;
    const doy =
      Math.floor((153 * (value.month + (value.month > 2 ? -3 : 9)) + 2) / 5) + value.day - 1;
    const doe = yoe * 365 + Math.floor(yoe / 4) - Math.floor(yoe / 100) + doy;
    return era * 146097 + doe - 719468;
  };
  return toDays(b) - toDays(a);
}

/* -------------------------------------------------------------------------------------------------
 * The all-day toggle
 * -----------------------------------------------------------------------------------------------*/

export type AllDayToggleProps = Omit<
  React.ComponentProps<"button">,
  "type" | "value" | "onChange"
> & {
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
  label?: string;
};

/**
 * A real `role="switch"` button for the all-day flag.
 *
 * A button rather than the Switch family, because a registry component may not import another
 * family. It is a genuine switch for assistive tech (`role="switch"` + `aria-checked`), not a
 * styled div, so Space and Enter both toggle it for free.
 */
export function AllDayToggle({
  checked,
  onCheckedChange,
  label = "All day",
  className,
  onClick,
  ...rest
}: AllDayToggleProps) {
  return (
    <button
      {...rest}
      type="button"
      role="switch"
      aria-checked={checked}
      data-slot="event-range-all-day"
      data-state={checked ? "checked" : "unchecked"}
      onClick={(event) => {
        onClick?.(event);
        if (!event.defaultPrevented) onCheckedChange(!checked);
      }}
      className={cn(
        "inline-flex items-center gap-2 rounded-md px-2 py-1.5 text-sm outline-none transition-colors duration-motion-fast ease-motion-out",
        "hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
        className,
      )}
    >
      <span
        aria-hidden="true"
        data-slot="event-range-all-day-track"
        data-checked={dataAttr(checked)}
        className={cn(
          "relative inline-flex h-5 w-9 shrink-0 items-center rounded-full border border-input bg-muted transition-colors duration-motion-fast ease-motion-out",
          "data-checked:border-primary data-checked:bg-primary",
        )}
      >
        <span
          className={cn(
            "absolute size-4 rounded-full bg-background shadow-xs transition-[translate] duration-motion-fast ease-motion-out",
            // Logical, so the knob slides the right way in RTL.
            checked ? "start-4" : "start-0.5",
          )}
        />
      </span>
      {label}
    </button>
  );
}

/* -------------------------------------------------------------------------------------------------
 * Summary
 * -----------------------------------------------------------------------------------------------*/

export type EventRangeSummaryProps = Omit<React.ComponentProps<"p">, "children"> & {
  state: EventRangeState;
  locale?: string;
  /** Shown when the end is at or before the start. */
  invalidMessage?: string;
};

/**
 * "1 hr 30 min", or the error when the range is backwards.
 *
 * The error is `role="alert"`: an end before its start is a state the user must fix before the
 * event can be saved, which is a different urgency from the polite DST notice.
 */
export function EventRangeSummary({
  state,
  locale,
  invalidMessage = "The end must be after the start.",
  className,
  ...rest
}: EventRangeSummaryProps) {
  if (state.endBeforeStart) {
    return (
      <p
        {...rest}
        role="alert"
        data-slot="event-range-summary"
        data-state="error"
        className={cn("text-sm text-destructive", className)}
      >
        {invalidMessage}
      </p>
    );
  }
  if (state.durationMs === null) return null;
  return (
    <p
      {...rest}
      data-slot="event-range-summary"
      data-state="valid"
      className={cn("text-xs text-muted-foreground", className)}
    >
      {formatDuration(state.durationMs, locale)}
    </p>
  );
}

/* -------------------------------------------------------------------------------------------------
 * Serialization
 * -----------------------------------------------------------------------------------------------*/

export interface EventRangeFields {
  start: string;
  end: string;
  allDay: string;
}

/**
 * The three strings a form submits for an event.
 *
 * All-day submits plain ISO **dates**, timed submits ISO date-times (plain mode) or RFC 9557
 * (zoned mode) — the shape follows the semantics, so a backend can tell an all-day event from a
 * midnight-to-midnight one, which it otherwise could not.
 */
export function toEventRangeFields(value: EventRangeValue): EventRangeFields {
  if (value.allDay) {
    return {
      start: value.dates.start ? toISODate(value.dates.start) : "",
      end: value.dates.end ? toISODate(value.dates.end) : "",
      allDay: "true",
    };
  }
  const write = (entry: DateTimeValue | null) => {
    if (!entry) return "";
    return isZonedValue(entry)
      ? toRFC9557(entry)
      : toISODateTime(entry, { precision: "minute" });
  };
  return {
    start: write(value.range.start),
    end: write(value.range.end),
    allDay: "false",
  };
}

export type EventRangeInputsProps = {
  state: EventRangeState;
  /** Submitted as `<name>-start`, `<name>-end` and `<name>-all-day`. */
  name: string;
  form?: string;
  disabled?: boolean;
};

/** The hidden inputs, so a plain `<form>` + FormData works. */
export function EventRangeInputs({ state, name, form, disabled }: EventRangeInputsProps) {
  const fields = toEventRangeFields(state.value);
  return (
    <>
      <input
        type="hidden"
        data-slot="event-range-input"
        name={`${name}-start`}
        form={form}
        value={fields.start}
        disabled={disabled || undefined}
      />
      <input
        type="hidden"
        data-slot="event-range-input"
        name={`${name}-end`}
        form={form}
        value={fields.end}
        disabled={disabled || undefined}
      />
      <input
        type="hidden"
        data-slot="event-range-input"
        name={`${name}-all-day`}
        form={form}
        value={fields.allDay}
        disabled={disabled || undefined}
      />
    </>
  );
}

/** Midnight, re-exported so a consumer building their own all-day conversion matches ours. */
export { MIDNIGHT as EVENT_RANGE_MIDNIGHT };
export type { DateTimeValue, PlainDateTime, ZonedDateTime };
