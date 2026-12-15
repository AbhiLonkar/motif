import type { RegistryItemMeta } from "@/registry/types";

export const meta = {
  name: "date-time-picker",
  title: "Date and time picker",
  description:
    "A date AND a time, with the DST problem taken seriously. Setting `timeZone` switches the value from a PlainDateTime (a wall clock: \"remind me at 9am\") to a ZonedDateTime (an exact instant: a meeting) — the two are different value types because collapsing them is the bug that puts a 9am meeting at 4am. A gap or an overlap NEVER silently produces a wrong time: gaps show an inline notice naming what was asked for and what was used, overlaps show a choice between the two real instants with their offsets, and disambiguation \"reject\" shows a validation error and leaves the value null.",
  category: "ui",
  variants: [
    {
      name: "default",
      title: "DateTimePicker",
      description:
        "DateTimePicker, DateTimePickerField, DateTimePickerTrigger, DateTimePickerContent, DateTimePickerPanes, DateTimePickerCalendar, DateTimePickerTimes, DateTimePickerNotice, DateTimePickerLocalPreview and DateTimePickerFooter. The field is built from @/lib/date-segments + @/lib/time-segments directly (a picker that needed a sibling family for its own field would not be installable alone), with `layout` \"combined\" | \"split\" and granularity day|hour|minute|second. Picking a date KEEPS the chosen time; picking a slot keeps the date. Time lists on a transition day come from generateDaySlots, so the skipped hour is absent and the repeated hour appears twice with its abbreviation — and a slot click commits the exact INSTANT, which is the only way to pin which side of an overlap was meant. On a sheet the panel is a two-step date → time flow with the time preserved across the step. Hidden inputs carry ISO plain or RFC 9557, with an optional second input for epoch ms or UTC ISO via `alsoSubmit`.",
      file: "date-time-picker.tsx",
      dependencies: ["react", "lucide-react"],
      registryDependencies: [
        "utils",
        "compose",
        "use-controllable-state",
        "use-merged-refs",
        "use-field",
        "locale",
        "date",
        "date-locale",
        "datetime",
        "timezone",
        "time-locale",
        "date-segments",
        "time-segments",
        "date-picker-core",
      ],
      cssVars: [
        {
          name: "--date-time-picker-times-width",
          default: "9rem",
          description: "Width of the time column beside the calendar",
        },
        {
          name: "--date-time-picker-times-height",
          default: "18rem",
          description: "Maximum height of the scrolling time list",
        },
      ],
      slots: [
        { name: "field", dataSlot: "date-time-picker-field", description: "The segmented field" },
        {
          name: "segment",
          dataSlot: "date-time-picker-segment",
          description: "One spinbutton segment",
        },
        { name: "trigger", dataSlot: "date-time-picker-trigger", description: "The panel button" },
        {
          name: "calendar",
          dataSlot: "date-time-picker-calendar",
          description: "Wraps the calendar pane",
        },
        { name: "times", dataSlot: "date-time-picker-times", description: "The time listbox" },
        {
          name: "notice",
          dataSlot: "date-time-picker-notice",
          description: "The gap notice, overlap choice or reject error",
        },
        {
          name: "preview",
          dataSlot: "date-time-picker-preview",
          description: "The viewer's own time, when the zones differ",
        },
        { name: "footer", dataSlot: "date-time-picker-footer", description: "Now / Clear / Apply" },
      ],
    },
    {
      name: "meeting",
      title: "Meeting",
      description:
        "The zoned case: useMeetingPicker() holds the meeting's own zone as state (changing it KEEPS the wall clock — an organiser who typed 10:00 and then picked New York means 10:00 New York, not a conversion), MeetingTimeZoneField renders a zone picker through a render prop with the meeting's instant as its referenceDate, and MeetingAttendeeTimes lists what each attendee's clock will say, computed with withTimeZone so the instant is preserved, with a \"+1 day\" flag on the rows where the calendar day rolls over.",
      file: "meeting-date-time-picker.tsx",
      dependencies: ["react"],
      registryDependencies: [
        "utils",
        "locale",
        "time-locale",
        "datetime",
        "timezone",
        "date-time-picker/default",
      ],
      slots: [
        {
          name: "attendees",
          dataSlot: "meeting-attendee-times",
          description: "The attendee preview list",
        },
        {
          name: "zone-field",
          dataSlot: "meeting-time-zone-field",
          description: "The meeting's zone picker and its summary",
        },
      ],
    },
    {
      name: "reminder",
      title: "Reminder",
      description:
        "The plain case: no timeZone, so the value stays a wall clock — \"remind me tomorrow at 9\" means 9am wherever I am when tomorrow comes, and storing it as an instant is what makes a reminder fire an hour early after a clock change. ReminderPresets offers \"In 1 hour\" (rounded up to the next 5 minutes), \"This evening\", \"Tomorrow 9 AM\" and \"Next Monday 9 AM\", all computed from the picker's own today, with out-of-range presets rendered disabled. useReminderPicker() adds the no-past bound and a 15-minute grid.",
      file: "reminder-date-time-picker.tsx",
      dependencies: ["react"],
      registryDependencies: [
        "utils",
        "compose",
        "time-locale",
        "date",
        "datetime",
        "timezone",
        "date-picker-core",
        "date-time-picker/default",
      ],
      slots: [
        { name: "presets", dataSlot: "reminder-presets", description: "The shortcut row" },
        { name: "preset", dataSlot: "reminder-preset", description: "One shortcut button" },
      ],
    },
    {
      name: "event-range",
      title: "Event range",
      description:
        "Start + end as one value. Moving the START moves the end, keeping the duration (differenceInMsDateTime + addDateTime on the wall clocks, then re-resolved against the zone, so dragging a meeting onto a spring-forward morning reports its gap rather than quietly becoming zero minutes long); editing the END never moves the start. The all-day toggle changes the SEMANTICS, not the display: an all-day event is a date range — true in every zone — so the submitted value becomes plain ISO dates, and coming back from it restores 09:00/10:00 rather than midnight. Plus a real role=\"switch\" toggle, a localized duration summary with an alert when the range is backwards, and the three hidden inputs.",
      file: "event-range-date-time-picker.tsx",
      dependencies: ["react"],
      registryDependencies: [
        "utils",
        "compose",
        "use-controllable-state",
        "time-locale",
        "date",
        "datetime",
        "timezone",
        "date-time-picker/default",
      ],
      slots: [
        {
          name: "all-day",
          dataSlot: "event-range-all-day",
          description: "The all-day switch",
        },
        {
          name: "summary",
          dataSlot: "event-range-summary",
          description: "Duration, or the backwards-range alert",
        },
      ],
    },
  ],
} satisfies RegistryItemMeta;

export default meta;
