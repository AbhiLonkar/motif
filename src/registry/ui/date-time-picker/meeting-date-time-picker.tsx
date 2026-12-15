import * as React from "react";
import { cn } from "@/lib/utils";
import { useLocale } from "@/lib/locale";
import { formatTime } from "@/lib/time-locale";
import { toPlainTime } from "@/lib/datetime";
import {
  formatOffset,
  getLocalTimeZone,
  getOffset,
  getTimeZoneName,
  toEpochMs,
  withTimeZone,
  zonedFrom,
  type ZonedDateTime,
} from "@/lib/timezone";
import { isZonedValue, useDateTimePicker } from "./date-time-picker";

/**
 * The meeting case: a **zoned** picker (the value is an instant) plus the two things scheduling
 * across zones actually needs — a way to say which zone the meeting is *in*, and a preview of what
 * each attendee will see.
 *
 * **Why the organiser's zone is a first-class control, not a setting.** A meeting has a host zone:
 * "10:00 New York" is the meeting, and 15:00 London is a consequence of it. If the picker silently
 * used the organiser's browser zone, then an assistant in Mumbai booking for a New York executive
 * would type 10:00 and book 10:00 IST — a nine-and-a-half-hour mistake with no visible symptom.
 * `<MeetingTimeZoneField>` makes the choice explicit, which is why it renders the current zone's
 * full name and offset rather than just an id.
 *
 * **Why attendee previews are a list, not one line.** `DateTimePickerLocalPreview` shows the
 * viewer's own time, which answers "can I make it?". An organiser needs "can *they* make it?", for
 * several people at once, including the day rolling over — which is the failure that books a
 * Tuesday morning call into someone's Monday night.
 */

/* -------------------------------------------------------------------------------------------------
 * Attendee previews
 * -----------------------------------------------------------------------------------------------*/

export interface MeetingAttendee {
  /** A person, a team, or just a city — whatever the organiser recognises. */
  label: string;
  timeZone: string;
}

export type MeetingAttendeeTimesProps = Omit<React.ComponentProps<"ul">, "children"> & {
  attendees: readonly MeetingAttendee[];
  /** Mark a row when the local date differs from the meeting's date. Default true. */
  flagDayShift?: boolean;
  /** How a shifted day reads. */
  dayShiftLabel?: (offsetDays: number) => string;
};

/**
 * What each attendee's clock will say.
 *
 * Every row is computed with `withTimeZone`, which keeps the **instant** and re-reads the wall
 * clock — never by adding an offset to the displayed time, which is the arithmetic that goes wrong
 * exactly twice a year.
 *
 * The day-shift flag is the detail that matters most in practice: an 08:00 New York call is 21:30
 * **the same day** in Mumbai but 22:00 in Sydney *tomorrow*, and a row reading "22:00" with no "+1
 * day" is a meeting someone will miss.
 */
export function MeetingAttendeeTimes({
  attendees,
  flagDayShift = true,
  dayShiftLabel = (offset) => (offset > 0 ? `+${offset} day` : `${offset} day`),
  className,
  ...rest
}: MeetingAttendeeTimesProps) {
  const ctx = useDateTimePicker("MeetingAttendeeTimes");
  const value = ctx.displayValue;
  if (!isZonedValue(value) || attendees.length === 0) return null;

  const base = value.dateTime;

  return (
    <ul
      {...rest}
      data-slot="meeting-attendee-times"
      className={cn("flex flex-col gap-1 text-xs", className)}
    >
      {attendees.map((attendee) => {
        const local = withTimeZone(value, attendee.timeZone);
        const time = formatTime(toPlainTime(local.dateTime), {
          locale: ctx.locale,
          hourCycle: ctx.hourCycle,
          granularity: ctx.granularity === "second" ? "second" : "minute",
        });
        // Day shift is a calendar-day comparison, not an hours one: a value can be 23 hours away
        // and still be "the same day" nowhere.
        const offsetDays = dayDelta(base, local.dateTime);
        const abbreviation = getTimeZoneName(toEpochMs(local), attendee.timeZone, {
          locale: ctx.locale,
          style: "short",
        });

        return (
          <li
            key={`${attendee.label}-${attendee.timeZone}`}
            data-slot="meeting-attendee-time"
            data-day-shift={offsetDays === 0 ? undefined : String(offsetDays)}
            className="flex items-baseline justify-between gap-3"
          >
            <span className="min-w-0 truncate text-muted-foreground">{attendee.label}</span>
            <span className="shrink-0 tabular-nums">
              {time} <span className="text-muted-foreground">{abbreviation}</span>
              {flagDayShift && offsetDays !== 0 && (
                <span
                  data-slot="meeting-attendee-day-shift"
                  className="ms-1 rounded-xs bg-warning px-1 text-warning-foreground"
                >
                  {dayShiftLabel(offsetDays)}
                </span>
              )}
            </span>
          </li>
        );
      })}
    </ul>
  );
}

/** Calendar days between two readings. Not a duration: 23:30 → 00:30 is one day, not one hour. */
function dayDelta(
  a: { year: number; month: number; day: number },
  b: { year: number; month: number; day: number },
): number {
  const toDays = (value: { year: number; month: number; day: number }) => {
    // Hinnant's days_from_civil, the same closed form `@/lib/date` uses: no Date, no zone.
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
 * The meeting's zone
 * -----------------------------------------------------------------------------------------------*/

export type MeetingTimeZoneFieldProps = Omit<React.ComponentProps<"div">, "children"> & {
  /**
   * Renders the zone picker. Spread the argument on a `<TimeZoneSelect>`:
   * `<MeetingTimeZoneField>{(props) => <TimeZoneSelect {...props} />}</MeetingTimeZoneField>`
   *
   * A render prop because TimeZoneSelect is its own registry family and this one may not import
   * it — the same rule that makes the Calendar a render prop in the base picker.
   */
  children?: (props: MeetingTimeZoneRenderProps) => React.ReactNode;
  /** The zone the organiser is scheduling in. */
  value: string;
  onValueChange: (timeZone: string) => void;
  label?: string;
};

export interface MeetingTimeZoneRenderProps {
  value: string;
  onValueChange: (value: string | null) => void;
  /** The instant the picker's offsets should be computed at: the meeting's own. */
  referenceDate: number;
  locale: string | undefined;
  disabled: boolean;
  "aria-label": string;
}

/**
 * The meeting's zone, with its current name and offset spelled out.
 *
 * `referenceDate` is the **meeting's** instant, not now, so a January picker for a July meeting
 * offers July's offsets. The visible summary beside it ("Eastern Daylight Time, UTC-04:00") is
 * what catches the "I picked the right city but the wrong half of the year" class of mistake.
 */
export function MeetingTimeZoneField({
  children,
  value,
  onValueChange,
  label = "Meeting time zone",
  className,
  ...rest
}: MeetingTimeZoneFieldProps) {
  const ctx = useDateTimePicker("MeetingTimeZoneField");
  const localeConfig = useLocale();
  const locale = ctx.locale ?? localeConfig.locale;

  const current = ctx.displayValue;
  const referenceDate = isZonedValue(current) ? toEpochMs(current) : Date.now();

  const name = getTimeZoneName(referenceDate, value, { locale, style: "long" });
  const offset = formatOffset(getOffset(referenceDate, value), { utcPrefix: true });

  return (
    <div
      {...rest}
      data-slot="meeting-time-zone-field"
      className={cn("flex min-w-0 flex-col gap-1", className)}
    >
      {children?.({
        value,
        onValueChange: (next) => {
          if (next) onValueChange(next);
        },
        referenceDate,
        locale,
        disabled: ctx.disabled,
        "aria-label": label,
      })}
      <p data-slot="meeting-time-zone-summary" className="text-xs text-muted-foreground">
        {name} · {offset}
      </p>
    </div>
  );
}

/* -------------------------------------------------------------------------------------------------
 * The hook
 * -----------------------------------------------------------------------------------------------*/

export interface UseMeetingPickerOptions {
  /** The organiser's zone. Defaults to the browser's. */
  defaultTimeZone?: string;
  /** Called when the meeting moves to another zone. */
  onTimeZoneChange?: (timeZone: string) => void;
}

export interface MeetingPickerState {
  timeZone: string;
  setTimeZone: (timeZone: string) => void;
  /** Spread on `<DateTimePicker>`. */
  pickerProps: { timeZone: string; showLocalPreview: true };
}

/**
 * The meeting's zone as state, with the picker props to spread.
 *
 * Changing the zone **keeps the wall-clock reading**, not the instant: an organiser who typed
 * "10:00" and then realises the meeting is in New York means 10:00 New York, not 10:00 Mumbai
 * converted. The picker re-resolves the reading against the new zone, which also means the gap /
 * overlap report fires if the new zone makes that reading ambiguous — exactly as it should.
 */
export function useMeetingPicker({
  defaultTimeZone,
  onTimeZoneChange,
}: UseMeetingPickerOptions = {}): MeetingPickerState {
  const [timeZone, setTimeZoneState] = React.useState(
    () => defaultTimeZone ?? getLocalTimeZone(),
  );

  const setTimeZone = React.useCallback(
    (next: string) => {
      setTimeZoneState(next);
      onTimeZoneChange?.(next);
    },
    [onTimeZoneChange],
  );

  return {
    timeZone,
    setTimeZone,
    pickerProps: { timeZone, showLocalPreview: true },
  };
}

/**
 * Re-reads a zoned value in another zone **keeping the wall clock**, not the instant.
 *
 * The companion to `withTimeZone` (which keeps the instant), and the one the zone picker needs:
 * "10:00, but in New York" rather than "whatever 10:00 Mumbai is in New York". Returns null when
 * the reading does not exist in the new zone under `compatible`, which cannot normally happen but
 * is not worth asserting away.
 */
export function rezone(value: ZonedDateTime, timeZone: string): ZonedDateTime | null {
  if (value.timeZone === timeZone) return value;
  return zonedFrom(value.dateTime, timeZone).value;
}
