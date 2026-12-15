import * as React from "react";
import { cn } from "@/lib/utils";
import {
  TimePicker,
  TimePickerColumns,
  TimePickerContent,
  TimePickerField,
  TimePickerFooter,
  TimePickerTrigger,
  type TimePickerFieldRenderProps,
  type TimePickerProps,
} from "./time-picker";

/**
 * The wheel picker: hour / minute / (second) / period columns instead of a flat list.
 *
 * **When to use it over the list.** A list is better when the offered times are few and
 * meaningful (booking slots, opening hours): the user is picking one of *these*, and seeing them
 * all is the point. Wheels are better when the time is an arbitrary quantity with a fine step —
 * an alarm, a duration, a reminder — where a list would be 1,440 rows nobody scrolls.
 *
 * **Draft by default.** Unlike the list, a wheel panel is composed from several columns, so the
 * value is half-made between the hour and the minute. Apply / Cancel makes that boundary
 * explicit, and Escape reverts rather than committing a time the user was still assembling. Pass
 * `draft={false}` for live updates.
 */
export type WheelTimePickerProps = Omit<TimePickerProps, "panel" | "children"> & {
  /** Spread the argument on a `<TimeField>`. Omit to show only the clock button. */
  children?: (props: TimePickerFieldRenderProps) => React.ReactNode;
  showTriggerLabel?: boolean;
  showTimeZone?: boolean;
  container?: HTMLElement | null;
  dir?: "ltr" | "rtl";
  contentClassName?: string;
};

export function WheelTimePicker({
  children,
  showTriggerLabel,
  showTimeZone = false,
  container,
  dir,
  contentClassName,
  className,
  draft = true,
  // A wheel has its own minute column, so the default one-minute step is right here — unlike the
  // list, where it would mean 1,440 rows.
  step = 1,
  closeOnSelect = false,
  ...props
}: WheelTimePickerProps) {
  return (
    <TimePicker
      {...props}
      panel="columns"
      draft={draft}
      step={step}
      closeOnSelect={closeOnSelect}
      className={className}
    >
      {children && <TimePickerField>{children}</TimePickerField>}
      <TimePickerTrigger showLabel={showTriggerLabel ?? children === undefined} />
      <TimePickerContent container={container} dir={dir} className={cn(contentClassName)}>
        <TimePickerColumns />
        <TimePickerFooter showTimeZone={showTimeZone} />
      </TimePickerContent>
    </TimePicker>
  );
}
