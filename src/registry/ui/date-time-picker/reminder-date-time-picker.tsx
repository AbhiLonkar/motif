import * as React from "react";
import { cn } from "@/lib/utils";
import { dataAttr } from "@/lib/compose";
import { formatTime } from "@/lib/time-locale";
import { addDays, startOfMonth, startOfWeek, compare, type PlainDate } from "@/lib/date";
import {
  MS_PER_HOUR,
  MS_PER_MINUTE,
  addDateTime,
  compareDateTime,
  isEqualDateTime,
  roundTime,
  toPlainDate,
  toPlainDateTime,
  toPlainTime,
  type PlainDateTime,
  type PlainTime,
} from "@/lib/datetime";
import { fromInstant, getLocalTimeZone } from "@/lib/timezone";
import { pickerButtonClassName } from "@/lib/date-picker-core";
import { readingOf, useDateTimePicker } from "./date-time-picker";

/**
 * The reminder case: a **plain** picker (the value is a wall clock) with the shortcuts people
 * actually use.
 *
 * **Why a reminder is a wall clock and not an instant.** "Remind me tomorrow at 9" means 9am
 * wherever I am when tomorrow comes. Stored as an instant, a reminder set in London and read in
 * Tokyo fires at 17:00 — and a reminder set the week before a clock change fires an hour early,
 * which is precisely the behaviour that makes people stop trusting reminders. So this variant sets
 * no `timeZone` and the value stays a `PlainDateTime`.
 *
 * **Why presets rather than a time list.** Nobody picking a reminder scrolls to 09:00; they click
 * "Tomorrow 9 AM". The presets below are the four that cover most of it, all computed from the
 * picker's own `today` so they are correct in whatever zone the picker was configured with, and
 * all of them pure arithmetic on `PlainDate` / `PlainDateTime` — no `Date` in the maths.
 */

/* -------------------------------------------------------------------------------------------------
 * Presets
 * -----------------------------------------------------------------------------------------------*/

export interface ReminderPreset {
  id: string;
  label: string;
  /**
   * The reminder, from the picker's `today` and the current clock reading.
   *
   * `now` is the current wall clock in the picker's zone, so "in 1 hour" is an hour from the
   * picker's now, not the viewer's — the same rule DatePicker's presets follow for `today`.
   */
  getValue: (context: { today: PlainDate; now: PlainDateTime }) => PlainDateTime;
}

/** 9 AM, the hour every reminder product defaults to. */
const NINE_AM: PlainTime = { hour: 9, minute: 0, second: 0, millisecond: 0 };

/**
 * The stock reminder shortcuts.
 *
 * "In 1 hour" rounds to the next 5 minutes rather than landing on 14:37, because a reminder at a
 * ragged time reads like a bug and nobody means "exactly 3,600,000 milliseconds".
 */
export const DEFAULT_REMINDER_PRESETS: ReminderPreset[] = [
  {
    id: "in-an-hour",
    label: "In 1 hour",
    getValue: ({ now }) => {
      const shifted = addDateTime(now, MS_PER_HOUR);
      return toPlainDateTime(
        toPlainDate(shifted),
        roundTime(toPlainTime(shifted), 5 * MS_PER_MINUTE, "up"),
      );
    },
  },
  {
    id: "this-evening",
    label: "This evening",
    getValue: ({ today }) =>
      toPlainDateTime(today, { hour: 18, minute: 0, second: 0, millisecond: 0 }),
  },
  {
    id: "tomorrow-morning",
    label: "Tomorrow 9 AM",
    getValue: ({ today }) => toPlainDateTime(addDays(today, 1), NINE_AM),
  },
  {
    id: "next-monday",
    label: "Next Monday 9 AM",
    // The Monday strictly after today, so clicking it on a Monday means the following week.
    getValue: ({ today }) => {
      const monday = startOfWeek(addDays(today, 1), 1);
      const target = compare(monday, today) > 0 ? monday : addDays(monday, 7);
      return toPlainDateTime(target, NINE_AM);
    },
  },
];

/* -------------------------------------------------------------------------------------------------
 * The presets row
 * -----------------------------------------------------------------------------------------------*/

export type ReminderPresetsProps = Omit<React.ComponentProps<"div">, "children"> & {
  presets?: readonly ReminderPreset[];
  /** Show each preset's resolved time under its label. Default true. */
  showResolved?: boolean;
};

/**
 * The shortcut buttons.
 *
 * A preset whose value falls outside the picker's bounds renders **disabled** rather than silently
 * doing nothing — the same rule DatePicker's presets follow, and for the same reason: a button that
 * looks clickable and isn't is worse than one that says so. On phones the row scrolls horizontally
 * so it never pushes the calendar off a 375px screen.
 */
export function ReminderPresets({
  presets = DEFAULT_REMINDER_PRESETS,
  showResolved = true,
  className,
  ...rest
}: ReminderPresetsProps) {
  const ctx = useDateTimePicker("ReminderPresets");

  // The current wall clock in the picker's zone. Read once per render rather than per preset, so
  // every button in one render agrees about what "now" is.
  const now = React.useMemo(
    () => fromInstant(Date.now(), ctx.timeZone ?? getLocalTimeZone()).dateTime,
    // `ctx.today` changes at most once a day and is what makes this re-read; a per-render
    // Date.now() would otherwise keep every preset's label churning.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [ctx.timeZone, ctx.today.year, ctx.today.month, ctx.today.day],
  );

  const current = readingOf(ctx.displayValue);

  return (
    <div
      {...rest}
      data-slot="reminder-presets"
      className={cn(
        "flex gap-2 overflow-x-auto pb-1 sm:w-44 sm:flex-col sm:overflow-visible sm:border-e sm:border-border sm:pe-3",
        className,
      )}
    >
      {presets.map((preset) => {
        const value = preset.getValue({ today: ctx.today, now });
        const blocked =
          (ctx.minDateTime != null && compareDateTime(value, ctx.minDateTime) < 0) ||
          (ctx.maxDateTime != null && compareDateTime(value, ctx.maxDateTime) > 0) ||
          ctx.isDateTimeUnavailable?.(value) === true;
        const active = isEqualDateTime(current, value);

        return (
          <button
            key={preset.id}
            type="button"
            data-slot="reminder-preset"
            data-active={dataAttr(active)}
            disabled={blocked || ctx.disabled || ctx.readOnly}
            onClick={() => {
              ctx.setReading(value);
              ctx.setMonth(startOfMonth(toPlainDate(value)));
            }}
            className={cn(
              "shrink-0 rounded-md px-3 py-1.5 text-start text-sm whitespace-nowrap outline-none transition-colors duration-motion-fast ease-motion-out",
              "hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
              "data-active:bg-primary data-active:text-primary-foreground data-active:hover:bg-primary",
              "disabled:pointer-events-none disabled:opacity-40",
            )}
          >
            <span className="block">{preset.label}</span>
            {showResolved && (
              <span
                data-slot="reminder-preset-resolved"
                // aria-hidden: the button's own label already says what it does, and reading
                // "Tomorrow 9 AM, 9:00 AM" twice adds nothing.
                aria-hidden="true"
                className="block text-xs opacity-70"
              >
                {formatTime(toPlainTime(value), {
                  locale: ctx.locale,
                  hourCycle: ctx.hourCycle,
                  granularity: "minute",
                })}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}

/* -------------------------------------------------------------------------------------------------
 * The hook
 * -----------------------------------------------------------------------------------------------*/

export interface UseReminderPickerOptions {
  /** Refuse anything in the past. Default true: a reminder for yesterday never fires. */
  disallowPast?: boolean;
  /** The step the time list offers, in minutes. Default 15. */
  step?: number;
}

/**
 * The constraints that make a picker suit a reminder: no past times, a 15-minute grid, and no
 * `timeZone` (so the value stays a wall clock).
 *
 * Returns props to spread on `<DateTimePicker>`.
 */
export function useReminderPicker({
  disallowPast = true,
  step = 15,
}: UseReminderPickerOptions = {}) {
  const minDateTime = React.useMemo<PlainDateTime | undefined>(() => {
    if (!disallowPast) return undefined;
    // The host's own clock, as a wall clock — which is the right reference for a wall-clock value.
    return fromInstant(Date.now(), getLocalTimeZone()).dateTime;
    // Computed once per mount: re-deriving it on every render would move the bound under the
    // user's cursor while they are choosing.
  }, [disallowPast]);

  return {
    pickerProps: {
      step,
      ...(minDateTime ? { minDateTime } : {}),
    },
    minDateTime,
  };
}

/** The footer button style, re-exported so a consumer's custom footer matches. */
export { pickerButtonClassName as reminderButtonClassName };
