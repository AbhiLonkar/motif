import { cn } from "@/lib/utils";
import { Calendar, type CalendarProps } from "./calendar";

export type MiniCalendarProps = CalendarProps;

/**
 * A compact calendar for sidebars and popovers.
 *
 * Everything is driven by the component's CSS variables rather than a parallel set of styles,
 * so it stays in sync with the base and a consumer can tune it further with one class.
 *
 * On coarse pointers the day size is NOT shrunk below the 40px touch target: the sidebar on a
 * phone is still tapped with a finger. The reduction applies from `sm` up, where a mouse is
 * the likely input.
 */
export function MiniCalendar({ className, ...rest }: MiniCalendarProps) {
  return (
    <Calendar
      {...rest}
      className={cn(
        "[--calendar-font-size:0.8125rem] [--calendar-gap:0.125rem]",
        "sm:[--calendar-day-size:2rem]",
        className,
      )}
    />
  );
}
