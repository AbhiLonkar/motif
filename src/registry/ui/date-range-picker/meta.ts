import type { RegistryItemMeta } from "@/registry/types";

export const meta = {
  name: "date-range-picker",
  title: "Date range picker",
  description:
    "Two segmented fields plus a range calendar in a dialog. Completing the start date hands focus to the end field; order, length and unavailable-day validation is announced politely and blocks Apply. Draft mode (Apply / Cancel) is ON by default here, because a range is two interactions and the state between them is not a value anyone wants committed. The Calendar and DateFields are rendered by the consumer through render props, since a registry component may not import another family.",
  category: "ui",
  variants: [
    {
      name: "default",
      title: "DateRangePicker",
      description:
        "DateRangePicker, DateRangePickerField (both ends in one labelled group with a localized separator), DateRangePickerTrigger (optionally showing the whole range via Intl formatRange), DateRangePickerContent, DateRangePickerCalendar, DateRangePickerPresets and DateRangePickerFooter. end-before-start is an error by default or an automatic swap; min/max range length and ranges crossing an unavailable day are rejected with localized messages. onValueChange fires only for complete valid ranges, onPartialChange for everything. Hidden inputs submit `name.start` / `name.end` as ISO dates.",
      file: "date-range-picker.tsx",
      dependencies: ["react", "lucide-react"],
      registryDependencies: [
        "utils",
        "compose",
        "use-controllable-state",
        "use-merged-refs",
        "use-media-query",
        "locale",
        "date",
        "date-locale",
        "date-picker-core",
      ],
      slots: [
        {
          name: "field",
          dataSlot: "date-range-picker-field",
          description: "The labelled group holding both fields",
        },
        {
          name: "separator",
          dataSlot: "date-range-picker-separator",
          description: "The dash between the fields",
        },
        {
          name: "trigger",
          dataSlot: "date-range-picker-trigger",
          description: "The calendar button",
        },
        {
          name: "calendar",
          dataSlot: "date-range-picker-calendar",
          description: "Wraps the range calendar",
        },
        {
          name: "presets",
          dataSlot: "date-range-picker-presets",
          description: "Shortcut sidebar",
        },
        {
          name: "footer",
          dataSlot: "date-range-picker-footer",
          description: "Clear / nights / Apply row",
        },
      ],
    },
    {
      name: "analytics",
      title: "Analytics range",
      description:
        "useCompareRange(): the \"compare to previous period\" behaviour of a dashboard picker. The comparison range is derived rather than picked — the span of the same length ending the day before the selection starts — so the two periods stay comparable and no second picker is needed. Reports the derived range only when it actually changes.",
      file: "analytics-range-picker.tsx",
      dependencies: ["react"],
      registryDependencies: ["date-picker-core", "date-range-picker/default"],
    },
    {
      name: "booking",
      title: "Booking range",
      description:
        "Hotel-style helpers: bookingConstraints() converts a stay expressed in nights into the day-counted range lengths the picker takes (3rd to 5th is 2 nights but 3 days), and BookingSummary renders \"3 nights · £360\" outside the dialog, where it stays visible after the range is applied.",
      file: "booking-range-picker.tsx",
      dependencies: ["react"],
      registryDependencies: ["utils", "date-picker-core"],
    },
  ],
} satisfies RegistryItemMeta;

export default meta;
