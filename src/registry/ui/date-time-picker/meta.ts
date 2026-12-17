import type { RegistryItemMeta } from "@/registry/types";

export const meta = {
  name: "date-time-picker",
  title: "Date and time picker",
  description:
    "A date AND a time as one wall-clock value: a PlainDateTime (\"remind me at 9am\", a local alarm, a store's opening hour), with no zone and no offset, so there is no DST gap or overlap to resolve. Picking a date keeps the chosen time and picking a time keeps the date.",
  category: "ui",
  variants: [
    {
      name: "default",
      title: "DateTimePicker",
      description:
        "DateTimePicker, DateTimePickerField, DateTimePickerTrigger, DateTimePickerContent, DateTimePickerPanes, DateTimePickerCalendar, DateTimePickerTimes and DateTimePickerFooter. The field is built from @/lib/date-segments + @/lib/time-segments directly (a picker that needed a sibling family for its own field would not be installable alone), with `layout` \"combined\" | \"split\" and granularity day|hour|minute|second. Picking a date KEEPS the chosen time; picking a slot keeps the date. The time list is a straight walk of the clock face at `step` minutes. On a sheet the panel is a two-step date → time flow with the time preserved across the step. The hidden input carries an ISO date-time.",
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
        { name: "footer", dataSlot: "date-time-picker-footer", description: "Now / Clear / Apply" },
      ],
    },
    {
      name: "reminder",
      title: "Reminder",
      description:
        "The value stays a wall clock — \"remind me tomorrow at 9\" means 9am wherever I am when tomorrow comes, and storing it as an instant is what makes a reminder fire an hour early after a clock change. ReminderPresets offers \"In 1 hour\" (rounded up to the next 5 minutes), \"This evening\", \"Tomorrow 9 AM\" and \"Next Monday 9 AM\", all computed from the picker's own today, with out-of-range presets rendered disabled. useReminderPicker() adds the no-past bound and a 15-minute grid.",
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
        "Start + end as one value, both PlainDateTime wall clocks. Moving the START moves the end, keeping the duration (differenceInMsDateTime + addDateTime on the wall clocks); editing the END never moves the start. The all-day toggle changes the SEMANTICS, not the display: an all-day event is a date range, so the submitted value becomes plain ISO dates, and coming back from it restores 09:00/10:00 rather than midnight. Plus a real role=\"switch\" toggle, a localized duration summary with an alert when the range is backwards, and the three hidden inputs.",
      file: "event-range-date-time-picker.tsx",
      dependencies: ["react"],
      registryDependencies: [
        "utils",
        "compose",
        "use-controllable-state",
        "time-locale",
        "date",
        "datetime",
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
