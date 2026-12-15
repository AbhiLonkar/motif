import { useMemo, useState } from "react";
import { Calendar } from "@/registry/ui/calendar";
import { TimeZoneSelect } from "@/registry/ui/time-zone-select";
import {
  DateTimePicker,
  DateTimePickerCalendar,
  DateTimePickerContent,
  DateTimePickerField,
  DateTimePickerFooter,
  DateTimePickerLocalPreview,
  DateTimePickerNotice,
  DateTimePickerPanes,
  DateTimePickerTimes,
  DateTimePickerTrigger,
  MeetingAttendeeTimes,
  MeetingTimeZoneField,
  isZonedValue,
  useMeetingPicker,
  type DateTimeValue,
  type MeetingAttendee,
} from "@/registry/ui/date-time-picker";
import { toRFC9557, toEpochMs, getOffset, formatOffset } from "@/lib/timezone";
import { toISODateTime } from "@/lib/datetime";
import { PreviewFrame } from "@/playground/components/PreviewFrame";
import { DebugValue } from "./DebugValue";

/** The people a meeting is being scheduled for, each in their own zone. */
const ATTENDEES: readonly MeetingAttendee[] = [
  { label: "Priya (Mumbai)", timeZone: "Asia/Kolkata" },
  { label: "Sam (New York)", timeZone: "America/New_York" },
  { label: "Lena (Berlin)", timeZone: "Europe/Berlin" },
  { label: "Kenji (Tokyo)", timeZone: "Asia/Tokyo" },
  { label: "Ana (São Paulo)", timeZone: "America/Sao_Paulo" },
  { label: "Mel (Auckland)", timeZone: "Pacific/Auckland" },
];

/**
 * The meeting scheduler: one instant, read in every attendee's zone.
 *
 * This is the demo the Day 14 spec asks for — organiser zone against viewer zone, side by side.
 * It is also the clearest argument for a **zoned** value: the organiser picks "10:00 in Mumbai",
 * and every other row is that same instant, not that same reading. Change the meeting's zone and
 * the reading stays put while every attendee's clock moves, which is what an organiser means
 * when they realise the meeting is actually in New York.
 */
export function MeetingSchedulerDemo() {
  const meeting = useMeetingPicker({ defaultTimeZone: "Asia/Kolkata" });
  const [value, setValue] = useState<DateTimeValue | null>(null);

  const serialized = useMemo(() => {
    if (!value) return null;
    if (!isZonedValue(value)) {
      return {
        rfc: "—",
        utc: "—",
        epoch: "—",
        plain: toISODateTime(value, { precision: "minute" }),
      };
    }
    const epoch = toEpochMs(value);
    return {
      rfc: toRFC9557(value, { precision: "minute" }),
      utc: new Date(epoch).toISOString(),
      epoch: String(epoch),
      plain: toISODateTime(value.dateTime, { precision: "minute" }),
    };
  }, [value]);

  return (
    <PreviewFrame
      title="Meeting scheduler"
      description="One instant in six zones. The organiser's zone sets the reading; every attendee row is the same moment on their own clock, with a day-shift flag when their calendar date differs."
    >
      <div className="flex w-full max-w-3xl flex-col gap-5">
        <DateTimePicker
          {...meeting.pickerProps}
          value={value}
          onValueChange={setValue}
          locale="en-US"
          name="meeting"
          alsoSubmit="epoch"
        >
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="flex min-w-0 flex-col gap-2">
              <span className="text-xs font-medium text-muted-foreground">When</span>
              <div className="flex items-center gap-2">
                {/*
                  Unlike the Calendar, the field is NOT a render prop: this family builds its own
                  segments from the date + time segment engines, so there is nothing to hand over.
                */}
                <DateTimePickerField aria-label="Meeting date and time" />
                <DateTimePickerTrigger />
              </div>
              <DateTimePickerLocalPreview />
              <DateTimePickerNotice />
            </div>

            {/*
              The render prop hands over `referenceDate` — the MEETING's instant, not now — so a
              December picker for a July meeting offers July's offsets. Spreading it is the point;
              `aria-label` comes through it too, and the root is a <div>, so the accessible name
              has to reach the real combobox input.
            */}
            <MeetingTimeZoneField
              value={meeting.timeZone}
              onValueChange={meeting.setTimeZone}
            >
              {({ "aria-label": ariaLabel, ...props }) => (
                <TimeZoneSelect {...props} inputProps={{ "aria-label": ariaLabel }} />
              )}
            </MeetingTimeZoneField>
          </div>

          <DateTimePickerContent>
            <DateTimePickerPanes>
              <DateTimePickerCalendar>
                {(props) => <Calendar {...props} />}
              </DateTimePickerCalendar>
              <DateTimePickerTimes />
            </DateTimePickerPanes>
            <DateTimePickerFooter />
          </DateTimePickerContent>

          <div className="rounded-md border border-border bg-muted/40 p-3">
            <p className="mb-2 text-xs font-medium text-foreground">Attendees</p>
            {value ? (
              <MeetingAttendeeTimes attendees={ATTENDEES} />
            ) : (
              <p className="text-xs text-muted-foreground">
                Pick a date and time to see each attendee&rsquo;s local clock.
              </p>
            )}
          </div>
        </DateTimePicker>

        <div className="rounded-md border border-border p-3">
          <p className="mb-2 text-xs font-medium text-foreground">
            What the form submits
          </p>
          {serialized ? (
            <>
              <DebugValue label="RFC 9557" value={serialized.rfc} />
              <DebugValue label="UTC ISO" value={serialized.utc} />
              <DebugValue label="epoch ms" value={serialized.epoch} />
              <DebugValue label="wall clock" value={serialized.plain} />
            </>
          ) : (
            <p className="text-xs text-muted-foreground">No value yet.</p>
          )}
        </div>
      </div>
    </PreviewFrame>
  );
}

/**
 * The same instant shown to a viewer in a different zone.
 *
 * Two pickers, one value: the left is the organiser's zone, the right the viewer's. They never
 * disagree about the moment, only about how it reads — which is the whole reason a meeting is
 * stored as an instant and a birthday is not.
 */
export function OrganiserVersusViewerDemo() {
  const [value, setValue] = useState<DateTimeValue | null>(null);
  const [viewerZone, setViewerZone] = useState("America/New_York");
  const organiserZone = "Asia/Kolkata";

  const reading = (zone: string) => {
    if (!value || !isZonedValue(value)) return "—";
    const epoch = toEpochMs(value);
    const offset = formatOffset(getOffset(epoch, zone), { utcPrefix: true });
    return `${new Intl.DateTimeFormat("en-US", {
      timeZone: zone,
      dateStyle: "medium",
      timeStyle: "short",
    }).format(new Date(epoch))}  (${offset})`;
  };

  return (
    <PreviewFrame
      title="Organiser zone vs viewer zone"
      description="One stored instant, two readings. Change the viewer's zone and the organiser's reading never moves."
    >
      <div className="flex w-full max-w-2xl flex-col gap-4">
        <DateTimePicker
          timeZone={organiserZone}
          showLocalPreview={false}
          value={value}
          onValueChange={setValue}
          locale="en-US"
        >
          <div className="flex items-center gap-2">
            <DateTimePickerField aria-label="Meeting time" />
            <DateTimePickerTrigger />
          </div>
          <DateTimePickerNotice />
          <DateTimePickerContent>
            <DateTimePickerPanes>
              <DateTimePickerCalendar>
                {(props) => <Calendar {...props} />}
              </DateTimePickerCalendar>
              <DateTimePickerTimes />
            </DateTimePickerPanes>
            <DateTimePickerFooter />
          </DateTimePickerContent>
        </DateTimePicker>

        <div className="grid gap-3 sm:grid-cols-2">
          <div className="rounded-md border border-border p-3">
            <p className="text-xs font-medium text-foreground">Organiser</p>
            <p className="text-xs text-muted-foreground">{organiserZone}</p>
            <p className="mt-2 font-mono text-xs tabular-nums">{reading(organiserZone)}</p>
          </div>
          <div className="rounded-md border border-border p-3">
            <p className="text-xs font-medium text-foreground">Viewer</p>
            <TimeZoneSelect
              value={viewerZone}
              onValueChange={(zone) => {
                if (zone) setViewerZone(zone);
              }}
              inputProps={{ "aria-label": "Viewer time zone" }}
            />
            <p className="mt-2 font-mono text-xs tabular-nums">{reading(viewerZone)}</p>
          </div>
        </div>
      </div>
    </PreviewFrame>
  );
}
