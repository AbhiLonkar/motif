import * as React from "react";
import { cn } from "@/lib/utils";
import { nightsBetween, type DateRangeValue } from "@/lib/date-picker-core";

/**
 * Helpers for a hotel-style range picker: minimum and maximum stays, and a nights summary.
 *
 * It is the same engine as any other range picker with different constraints, which is the
 * point: `minRangeLength` / `maxRangeLength`, `isDateUnavailable` and `excludeUnavailable`
 * already express "at least 2 nights", "at most 14" and "these nights are booked".
 *
 * **Nights vs days.** A stay from the 3rd to the 5th is 2 nights but spans 3 days. The range
 * length props count days (both ends inclusive, like Calendar), so these converters exist to stop
 * every caller re-deriving the off-by-one.
 */

/** Converts a minimum/maximum number of nights into the range lengths the picker takes. */
export function nightsToRangeLength(nights: number): number {
  return nights + 1;
}

export interface BookingConstraints {
  minRangeLength?: number;
  maxRangeLength?: number;
}

/** Spread on `<DateRangePicker>` to express a stay in nights. */
export function bookingConstraints(
  minNights?: number,
  maxNights?: number,
): BookingConstraints {
  return {
    minRangeLength: minNights === undefined ? undefined : nightsToRangeLength(minNights),
    maxRangeLength: maxNights === undefined ? undefined : nightsToRangeLength(maxNights),
  };
}

export type BookingSummaryProps = React.ComponentProps<"p"> & {
  range: DateRangeValue;
  /** Price per night, formatted in the summary's locale. */
  nightlyRate?: number;
  currency?: string;
  locale?: string;
};

/**
 * "3 nights · £360".
 *
 * A separate part rather than something built into the footer, because the total belongs next to
 * the booking form — it must stay visible once the user has closed the dialog.
 */
export function BookingSummary({
  range,
  nightlyRate,
  currency = "GBP",
  locale,
  className,
  ...props
}: BookingSummaryProps) {
  if (!range.start || !range.end) return null;
  const nights = nightsBetween(range.start, range.end);
  if (nights === 0) return null;

  const total =
    nightlyRate === undefined
      ? null
      : new Intl.NumberFormat(locale, {
          style: "currency",
          currency,
          maximumFractionDigits: 0,
        }).format(nightlyRate * nights);

  return (
    <p
      data-slot="booking-summary"
      className={cn("text-sm text-muted-foreground", className)}
      {...props}
    >
      {nights === 1 ? "1 night" : `${nights} nights`}
      {total && <span className="text-foreground"> · {total}</span>}
    </p>
  );
}

export { nightsBetween };
