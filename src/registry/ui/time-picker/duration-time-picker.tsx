import * as React from "react";
import { cn } from "@/lib/utils";
import { MS_PER_MINUTE, durationUntil, msToTime, timeToMs, type PlainTime } from "@/lib/datetime";
import { formatDuration } from "@/lib/time-locale";
import {
  TimePicker,
  TimePickerContent,
  TimePickerField,
  TimePickerFooter,
  TimePickerList,
  TimePickerTrigger,
  formatTime,
  type TimePickerFieldRenderProps,
  type TimePickerProps,
  type TimeSlot,
} from "./time-picker";

/**
 * An **end**-time picker that labels every slot with how long the meeting would be:
 * "10:00 AM (30 min)", "10:30 AM (1 hr)".
 *
 * This is the one place a time list is not really about the time. A user setting a meeting's end
 * is thinking in *length* — "make it an hour" — and a bare list of clock readings makes them do
 * the subtraction in their head for every row. Showing both is the whole variant.
 *
 * **Overnight is supported, because midnight is not a wall.** `durationUntil` treats an end at or
 * before the start as the next day, so a shift from 22:00 to 02:00 reads as 4 hr rather than
 * minus twenty (the same rule `addTimeWithOverflow` in `@/lib/datetime` reports as `dayOffset`). Slots stop at
 * `maxDuration` (default 12 hours), so the list is a sensible length rather than a full day of
 * five-minute steps.
 *
 * The duration is part of each option's **visible text and its accessible name**, unlike the
 * booking picker's `detail`: here it is not extra information about the slot, it is the thing the
 * user is choosing by.
 */
export type DurationTimePickerProps = Omit<
  TimePickerProps,
  "children" | "panel" | "minTime" | "loadSlots" | "slotsKey"
> & {
  /** The start the durations are measured from. Required: there is nothing to measure without it. */
  startTime: PlainTime;
  /** Shortest offered duration, in minutes. Default = one `step`. */
  minDuration?: number;
  /** Longest offered duration, in minutes. Default 720 (12 hours). */
  maxDuration?: number;
  /** Spread the argument on a `<TimeField>`. Omit to show only the clock button. */
  children?: (props: TimePickerFieldRenderProps) => React.ReactNode;
  showTriggerLabel?: boolean;
  container?: HTMLElement | null;
  dir?: "ltr" | "rtl";
  contentClassName?: string;
};

const DEFAULT_MAX_DURATION = 12 * 60;

/**
 * The end-time slots after `startTime`, each labelled with its duration.
 *
 * Exported because it is the useful half: a consumer rendering their own list (a radio group of
 * "30 min / 1 hr / 2 hr") wants the slots without the picker around them.
 */
export function durationSlots(
  startTime: PlainTime,
  {
    stepMinutes = 15,
    minDuration,
    maxDuration = DEFAULT_MAX_DURATION,
    locale,
    hourCycle,
  }: {
    stepMinutes?: number;
    minDuration?: number;
    maxDuration?: number;
    locale?: string;
    hourCycle?: "h11" | "h12" | "h23" | "h24";
  } = {},
): TimeSlot[] {
  const step = Math.max(1, Math.round(stepMinutes));
  const from = Math.max(step, Math.round(minDuration ?? step));
  const to = Math.max(from, Math.round(maxDuration));

  const slots: TimeSlot[] = [];
  for (let minutes = from; minutes <= to; minutes += step) {
    // Wrapping within the day is what makes an overnight end (02:00 after a 22:00 start) a real
    // slot rather than an impossible 26:00.
    const end = msToTime(timeToMs(startTime) + minutes * MS_PER_MINUTE);
    slots.push({
      time: end,
      // The duration is part of the NAME here, not a description: it is what the user is
      // choosing by, so it must be in the option's accessible name.
      label: `${formatTime(end, { locale, hourCycle })} (${formatDuration(minutes * MS_PER_MINUTE, locale)})`,
    });
  }
  return slots;
}

export function DurationTimePicker({
  startTime,
  minDuration,
  maxDuration = DEFAULT_MAX_DURATION,
  children,
  showTriggerLabel,
  container,
  dir,
  contentClassName,
  className,
  step = 15,
  locale,
  hourCycle,
  ...props
}: DurationTimePickerProps) {
  const stepMinutes = Math.max(1, Math.round(step));

  // A stable loader identity per set of inputs, so the base's async machinery reloads exactly
  // when the start, the step or the bounds change — and not on every render.
  const slots = React.useMemo(
    () =>
      durationSlots(startTime, {
        stepMinutes,
        minDuration,
        maxDuration,
        locale,
        hourCycle,
      }),
    [startTime, stepMinutes, minDuration, maxDuration, locale, hourCycle],
  );

  const loadSlots = React.useCallback(() => Promise.resolve(slots), [slots]);

  return (
    <TimePicker
      {...props}
      panel="list"
      step={stepMinutes}
      locale={locale}
      hourCycle={hourCycle}
      // The slots are generated rather than a plain grid, so they go through `loadSlots`. It
      // resolves synchronously, so there is no loading state to flash.
      loadSlots={loadSlots}
      slotsKey={slotsKeyOf(startTime, stepMinutes, minDuration, maxDuration)}
      className={className}
    >
      {children && <TimePickerField>{children}</TimePickerField>}
      <TimePickerTrigger showLabel={showTriggerLabel ?? children === undefined} />
      <TimePickerContent
        container={container}
        dir={dir}
        className={cn(contentClassName)}
      >
        {/* Wider than the default list: every row carries a duration as well as a time. */}
        <TimePickerList className="[--time-picker-list-width:14rem]" />
        {/* "Now" means nothing for a duration: the choice is relative to the start. */}
        <TimePickerFooter showNow={false} />
      </TimePickerContent>
    </TimePicker>
  );
}

/** A key that changes exactly when the offered slots would. */
function slotsKeyOf(
  startTime: PlainTime,
  step: number,
  minDuration: number | undefined,
  maxDuration: number,
): string {
  return `${timeToMs(startTime)}|${step}|${minDuration ?? ""}|${maxDuration}`;
}

/**
 * How long a meeting from `start` to `end` is, as localized text ("1 hr 30 min").
 *
 * Exported for the summary line a consumer usually wants beside the two pickers. Uses
 * `durationUntil`, so an end at or before the start is read as the next day.
 */
export function formatSpan(start: PlainTime, end: PlainTime, locale?: string): string {
  return formatDuration(durationUntil(start, end), locale);
}
