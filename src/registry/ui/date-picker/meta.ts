import type { RegistryItemMeta } from "@/registry/types";

export const meta = {
  name: "date-picker",
  title: "Date picker",
  description:
    "The APG date picker dialog: a segmented field plus a button that opens a calendar. Opening moves focus to the selected day (else today, else the first enabled day) and Escape returns it to the button. The field and the calendar stay in sync both ways, and the dialog is a floating panel on desktop or a modal bottom sheet on small / touch screens. The Calendar and DateField are rendered by the consumer through render props, because a registry component may not import another family; the shared engine lives in @/lib/date-picker-core.",
  category: "ui",
  variants: [
    {
      name: "default",
      title: "DatePicker",
      description:
        "DatePicker, DatePickerField, DatePickerTrigger, DatePickerContent, DatePickerCalendar, DatePickerPresets and DatePickerFooter. The trigger's accessible name carries the current value; the dialog registers in the shared layer stack, so Escape and outside presses close exactly one layer and a picker inside a Dialog never closes the Dialog too. closeOnSelect (default true) and an optional Apply / Cancel draft mode, where a dismissal is a cancel rather than a commit. Today is disabled when today is out of range. `showLabel` turns the trigger into a button-style one showing the formatted date for compact toolbars.",
      file: "date-picker.tsx",
      dependencies: ["react", "lucide-react"],
      registryDependencies: [
        "utils",
        "compose",
        "use-controllable-state",
        "use-merged-refs",
        "locale",
        "date",
        "date-locale",
        "date-picker-core",
      ],
      slots: [
        { name: "field", dataSlot: "date-picker-field", description: "Wraps the segmented field" },
        { name: "trigger", dataSlot: "date-picker-trigger", description: "The calendar button" },
        {
          name: "calendar",
          dataSlot: "date-picker-calendar",
          description: "Wraps the calendar inside the dialog",
        },
        { name: "footer", dataSlot: "date-picker-footer", description: "Today / Clear / Apply row" },
        { name: "presets", dataSlot: "date-picker-presets", description: "Shortcut sidebar" },
      ],
    },
    {
      name: "birthday",
      title: "Birthday",
      description:
        "useBirthdayPicker(): the constraints that make a picker suit a date of birth — no future dates, a minimum age bound, opening on the year grid at a plausible year rather than this month, and a century window that expands a 2-digit year backwards so \"91\" is 1991 and never 2091. Returns props to spread on the picker, the field and the calendar.",
      file: "birthday-date-picker.tsx",
      dependencies: ["react"],
      registryDependencies: ["date", "locale", "date-segments", "date-picker/default"],
    },
    {
      name: "presets",
      title: "Preset sets",
      description:
        "Ready-made shortcut sets for the preset sidebar (scheduling: tomorrow through next month; deadlines: end of week / month / quarter) plus builders (nextWeekday, daysFromToday, monthStart). Every one is computed from the picker's zoned today, so a Tokyo-zoned picker offers Tokyo's tomorrow, and none constructs a Date.",
      file: "presets-date-picker.tsx",
      dependencies: [],
      registryDependencies: ["date", "date-picker/default"],
    },
    {
      name: "native-on-mobile",
      title: "Native on mobile",
      description:
        "useNativeDatePreferred(): decides when to render <input type=\"date\"> (via DateField's `native` prop) instead of the segmented field plus calendar, trading styling, presets and per-day availability for the OS picker users already know. Switches on a coarse pointer or a phone-sized viewport, and takes an override for testing both paths.",
      file: "native-date-picker.tsx",
      dependencies: [],
      registryDependencies: ["use-media-query"],
    },
  ],
} satisfies RegistryItemMeta;

export default meta;
