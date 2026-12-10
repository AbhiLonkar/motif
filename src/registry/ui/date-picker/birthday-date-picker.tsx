import * as React from "react";
import { addYears, startOfMonth, type PlainDate } from "@/lib/date";
import { useLocale } from "@/lib/locale";
import type { CenturyWindow } from "@/lib/date-segments";
import { DatePicker, type DatePickerProps } from "./date-picker";

/**
 * The constraints that make a picker suit a date of birth.
 *
 * A birth date is decades in the past, so every default that helps with "next Tuesday" hurts
 * here. This hook returns the props that fix that, for spreading onto `<DatePicker>` plus the
 * field and calendar the consumer renders:
 *
 *  - **No future dates** (`maxDate` = today), so the grid cannot offer an impossible birth date.
 *  - **Opens at a plausible year**, not this month: paging back 30 years one month at a time is
 *    not a real interaction. `defaultAge` decides where it starts.
 *  - **Opens on the year grid** (`defaultView: "years"`), the fast path to 1991. Pass it to the
 *    Calendar.
 *  - **A backwards century window** for the field, so typing "91" means 1991, never 2091.
 *
 * It is a hook rather than a wrapper component because the field and the calendar are separate
 * registry families that this one may not import; see `DatePicker`'s note on composition.
 */
export interface UseBirthdayPickerOptions {
  /** The age the calendar opens at when nothing is chosen. Default 25. */
  defaultAge?: number;
  /** Oldest age offered, used as `minDate`. Default 120. */
  maxAge?: number;
  timeZone?: string;
}

export interface BirthdayPickerProps {
  /** Spread on `<DatePicker>`. */
  pickerProps: Pick<DatePickerProps, "minDate" | "maxDate">;
  /** Spread on the `<DateField>` rendered inside. */
  fieldProps: { centuryWindow: CenturyWindow; autoComplete: "bday" };
  /** Spread on the `<Calendar>` rendered inside. */
  calendarProps: { defaultView: "years"; defaultMonth: PlainDate };
  /** Today in the configured zone, for a consumer's own validation messages. */
  today: PlainDate;
}

export function useBirthdayPicker({
  defaultAge = 25,
  maxAge = 120,
  timeZone: timeZoneProp,
}: UseBirthdayPickerOptions = {}): BirthdayPickerProps {
  const localeConfig = useLocale();
  const timeZone = timeZoneProp ?? localeConfig.timeZone;

  return React.useMemo(() => {
    const today = todayIn(timeZone);
    return {
      pickerProps: { minDate: addYears(today, -maxAge), maxDate: today },
      // A birth year is always in the past, so a 2-digit year expands backwards.
      fieldProps: { centuryWindow: { back: 100, forward: 0 }, autoComplete: "bday" as const },
      calendarProps: {
        defaultView: "years" as const,
        defaultMonth: startOfMonth(addYears(today, -defaultAge)),
      },
      today,
    };
  }, [timeZone, maxAge, defaultAge]);
}

/**
 * Today in a zone.
 *
 * Duplicated from `@/lib/date`'s `today()` rather than imported so this variant's only registry
 * dependencies stay `date` and `locale`; it is three lines and uses the same `Intl` route, so the
 * host's zone is a default and never an assumption.
 */
function todayIn(timeZone: string | undefined): PlainDate {
  const parts = new Intl.DateTimeFormat("en-US-u-ca-gregory", {
    timeZone,
    year: "numeric",
    month: "numeric",
    day: "numeric",
  }).formatToParts(new Date());
  const read = (type: string) => Number(parts.find((part) => part.type === type)?.value ?? "1");
  return { year: read("year"), month: read("month"), day: read("day") };
}

/** The date someone born on `birthDate` turns `age`, for validation messages. */
export function birthdayFor(birthDate: PlainDate, age: number): PlainDate {
  return addYears(birthDate, age);
}

export { DatePicker };
