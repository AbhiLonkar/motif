import type { RegistryItemMeta } from "@/registry/types";

export const meta = {
  name: "time-range-picker",
  title: "Time range picker",
  description:
    "A start time and an end time with the rules that only exist once you have both: order (an end before a start is either an error or an overnight span, and which one is a property of the form), duration against min/max, auto-advance from start to end, and one logical value submitted as two form fields. The overnight case reuses durationUntil, so 22:00 to 02:00 is four hours rather than minus twenty, and is marked \"+1 day\" rather than silently accepted.",
  category: "ui",
  variants: [
    {
      name: "default",
      title: "TimeRangePicker",
      description:
        "Two time fields, a duration line and the pair's validation. The field itself is a render prop (`renderField`), because TimeField is its own family and a registry component may not import another one — the same reason @/lib/date-picker-core exists. `allowOvernight` defaults to OFF: most ranges sit inside a day, and an accidental 17:00-09:00 quietly becoming a sixteen-hour span is a worse failure than an error message. The error is shown on the END field, which is the control the user can act on. validateTimeRange(), timeRangeDuration() and isOvernight() are exported for forms computing the same answer.",
      file: "time-range-picker.tsx",
      dependencies: ["react", "lucide-react"],
      registryDependencies: [
        "utils",
        "compose",
        "use-controllable-state",
        "use-field",
        "locale",
        "datetime",
        "time-locale",
      ],
      cssVars: [
        {
          name: "--time-range-gap",
          default: "0.5rem",
          description: "Space between the two fields and the separator",
        },
      ],
      slots: [
        {
          name: "fields",
          dataSlot: "time-range-picker-fields",
          description: "Row holding both fields and the separator",
        },
        {
          name: "field",
          dataSlot: "time-range-picker-field",
          description: "Wrapper around one of the two fields",
        },
        {
          name: "separator",
          dataSlot: "time-range-picker-separator",
          description: "The arrow between the fields",
        },
        {
          name: "duration",
          dataSlot: "time-range-picker-duration",
          description: "The computed duration line",
        },
        {
          name: "nextDay",
          dataSlot: "time-range-picker-next-day",
          description: "The \"+1 day\" marker on an overnight span",
        },
        {
          name: "error",
          dataSlot: "time-range-picker-error",
          description: "The validation message",
        },
      ],
    },
  ],
} satisfies RegistryItemMeta;

export default meta;
