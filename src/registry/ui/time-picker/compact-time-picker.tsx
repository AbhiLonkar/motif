import { cn } from "@/lib/utils";
import {
  TimePicker,
  TimePickerContent,
  TimePickerFooter,
  TimePickerList,
  TimePickerTrigger,
  type TimePickerProps,
} from "./time-picker";

/**
 * A button-style picker: "9:30 AM" on the button, the list in a popover, no field at all.
 *
 * **When to use it.** Toolbars, table cells, filter bars and anywhere a full segmented field
 * would be three times too wide for the space. The trade is real and worth stating: there is no
 * typing, so a user who knows they want 14:37 has to find it in the list rather than type it.
 * Use the field-plus-trigger arrangement wherever the value is arbitrary; use this where it is
 * one of a handful of sensible options.
 *
 * The button still carries the whole value in its accessible name ("Choose time, selected time is
 * 9:30 AM") while the visible text is `aria-hidden`, so the time is announced once, not twice.
 */
export type CompactTimePickerProps = Omit<TimePickerProps, "children" | "panel"> & {
  /** Text shown while nothing is chosen. */
  placeholder?: string;
  container?: HTMLElement | null;
  dir?: "ltr" | "rtl";
  contentClassName?: string;
  /** Class on the button itself. */
  triggerClassName?: string;
};

export function CompactTimePicker({
  placeholder,
  container,
  dir,
  contentClassName,
  triggerClassName,
  className,
  ...props
}: CompactTimePickerProps) {
  return (
    <TimePicker
      {...props}
      panel="list"
      // The root is inline-width rather than full-width: a compact control sits in a row of
      // other controls, so stretching would be wrong everywhere it is used.
      className={cn("w-auto", className)}
    >
      <TimePickerTrigger
        showLabel
        placeholder={placeholder}
        className={cn("w-auto min-w-24 justify-between", triggerClassName)}
      />
      <TimePickerContent container={container} dir={dir} className={cn(contentClassName)}>
        <TimePickerList />
        <TimePickerFooter />
      </TimePickerContent>
    </TimePicker>
  );
}
