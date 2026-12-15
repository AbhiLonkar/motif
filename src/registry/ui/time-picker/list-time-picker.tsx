import * as React from "react";
import { cn } from "@/lib/utils";
import {
  TimePickerContent,
  TimePickerField,
  TimePickerFooter,
  TimePickerList,
  TimePicker,
  TimePickerTrigger,
  type TimePickerFieldRenderProps,
  type TimePickerProps,
} from "./time-picker";

/**
 * The whole list picker in one component: field, clock button, slot list and footer.
 *
 * The compound parts exist so a consumer can rearrange or drop any of them; this is the
 * arrangement nine uses in ten want, assembled once so they do not have to. Everything it does is
 * `<TimePicker>` plus the four parts, and every prop is passed through.
 *
 * The field is still a render prop, because TimeField is its own registry family and a registry
 * component may not import another one.
 */
export type ListTimePickerProps = Omit<TimePickerProps, "panel" | "children"> & {
  /** Spread the argument on a `<TimeField>`. Omit to show only the clock button. */
  children?: (props: TimePickerFieldRenderProps) => React.ReactNode;
  /** Show the formatted time on the button, for a field-less toolbar control. */
  showTriggerLabel?: boolean;
  /** Show the zone abbreviation in the footer. Needs `timeZone`. */
  showTimeZone?: boolean;
  /** Portal target for the dialog. */
  container?: HTMLElement | null;
  dir?: "ltr" | "rtl";
  /** Class on the dialog's content box. */
  contentClassName?: string;
};

export function ListTimePicker({
  children,
  showTriggerLabel,
  showTimeZone = false,
  container,
  dir,
  contentClassName,
  className,
  ...props
}: ListTimePickerProps) {
  return (
    <TimePicker {...props} panel="list" className={className}>
      {children && <TimePickerField>{children}</TimePickerField>}
      <TimePickerTrigger showLabel={showTriggerLabel ?? children === undefined} />
      <TimePickerContent container={container} dir={dir} className={cn(contentClassName)}>
        <TimePickerList />
        <TimePickerFooter showTimeZone={showTimeZone} />
      </TimePickerContent>
    </TimePicker>
  );
}
