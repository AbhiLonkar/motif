import type { RegistryItemMeta } from "@/registry/types";

export const meta = {
  name: "time-picker",
  title: "Time picker",
  description:
    "A segmented field plus a clock button that opens a list of times or a set of iOS-style wheels. The list follows Select's focus model exactly: DOM focus stays on the list container and aria-activedescendant points at the highlighted option, so typing keeps working while the highlight moves (\"9\" jumps to 9:00, \"14\" to 2 PM). The selected slot is centred on open, slots outside min/max are disabled rather than hidden, and async availability goes through the shared abort / stale-drop / retry machinery. The TimeField is rendered by the consumer through a render prop, because a registry component may not import another family; the dialog and its layer-stack behaviour come from @/lib/date-picker-core.",
  category: "ui",
  variants: [
    {
      name: "default",
      title: "TimePicker",
      description:
        "TimePicker, TimePickerField, TimePickerTrigger, TimePickerContent, TimePickerList, TimePickerColumns, TimePickerTimeZone and TimePickerFooter. The list is a listbox with virtual focus (↑/↓ clamped rather than looping, Home/End, PageUp/PageDown, digit typeahead, Enter/Space to pick), virtualized above 200 slots with the active row force-mounted so aria-activedescendant always resolves. Columns are one listbox PER wheel, each with its own activedescendant, arrows, Home/End and typeahead, committing per column so changing the hour keeps the minute; scroll-snap gives the wheel feel and reduced motion drops the smooth scroll. \"Now\" rounds UP to the next valid slot (a slot in the past is not bookable) and disables itself rather than clamping when there is none left. Optional Apply/Cancel draft mode, where a dismissal is a cancel.",
      file: "time-picker.tsx",
      dependencies: ["react", "lucide-react", "motion"],
      registryDependencies: [
        "utils",
        "compose",
        "use-controllable-state",
        "use-merged-refs",
        "locale",
        "date-picker-core",
        "datetime",
        "time-locale",
        "time-segments",
        "timezone",
        "use-async-options",
        "use-virtual-list",
      ],
      cssVars: [
        {
          name: "--time-picker-list-height",
          default: "16rem",
          description: "Maximum height of the slot list before it scrolls",
        },
        {
          name: "--time-picker-list-width",
          default: "11rem",
          description: "Width of the slot list",
        },
        {
          name: "--time-picker-column-height",
          default: "12rem",
          description: "Height of one wheel column",
        },
        {
          name: "--time-picker-column-width",
          default: "4rem",
          description: "Width of one wheel column",
        },
      ],
      slots: [
        { name: "field", dataSlot: "time-picker-field", description: "Wraps the segmented field" },
        { name: "trigger", dataSlot: "time-picker-trigger", description: "The clock button" },
        { name: "list", dataSlot: "time-picker-list", description: "The slot listbox" },
        { name: "slot", dataSlot: "time-picker-slot", description: "One offered time" },
        { name: "columns", dataSlot: "time-picker-columns", description: "The wheel row" },
        { name: "column", dataSlot: "time-picker-column", description: "One wheel listbox" },
        {
          name: "timezone",
          dataSlot: "time-picker-timezone",
          description: "The zone abbreviation",
        },
        { name: "footer", dataSlot: "time-picker-footer", description: "Now / Clear / Apply row" },
      ],
    },
    {
      name: "list",
      title: "List",
      description:
        "The whole list picker assembled: field, clock button, slot list and footer. Every prop passes through to the root, and the field stays a render prop because TimeField is its own family. Use it when the arrangement is the usual one and the compound parts would only be boilerplate.",
      file: "list-time-picker.tsx",
      dependencies: ["react"],
      registryDependencies: ["utils", "time-picker/default"],
    },
    {
      name: "wheel",
      title: "Wheel",
      description:
        "The columns panel assembled, with the defaults a wheel wants: a one-minute step (it has its own minute column, so the list's 30-minute default would be wrong), closeOnSelect off and draft mode ON — a wheel value is half-made between the hour and the minute, so Apply/Cancel marks the boundary and Escape reverts rather than committing something still being assembled. Prefer it over the list when the time is an arbitrary quantity (an alarm, a reminder) rather than one of a few offered slots.",
      file: "wheel-time-picker.tsx",
      dependencies: ["react"],
      registryDependencies: ["utils", "time-picker/default"],
    },
    {
      name: "booking",
      title: "Booking",
      description:
        "An async grid of the times a server says are free for a date, grouped into morning / afternoon / evening. Deliberately real <button>s with real focus rather than the base's listbox: the set is small and visible at once, so Tab and Enter are simpler and more robust, and there is nothing to type that virtual focus would protect. Per-slot `detail` (\"3 left\") is linked with aria-describedby, never folded into the name. Loading shows a skeleton grid, a failure shows Retry, and an empty day says so — all through the shared useAsyncOptions, so a stale response can never overwrite a newer one.",
      file: "booking-time-picker.tsx",
      dependencies: [],
      registryDependencies: ["utils", "compose", "time-picker/default"],
    },
    {
      name: "compact",
      title: "Compact",
      description:
        "A button-style picker (\"9:30 AM\") with no field, for toolbars, table cells and filter bars where a segmented field is three times too wide. The whole value lives in the button's accessible name while the visible text is aria-hidden, so it is announced once. The trade is explicit: no typing, so use it where the time is one of a handful of sensible options rather than an arbitrary value.",
      file: "compact-time-picker.tsx",
      dependencies: [],
      registryDependencies: ["utils", "time-picker/default"],
    },
    {
      name: "duration",
      title: "Duration",
      description:
        "An END-time picker that labels every slot with how long it would make the meeting: \"10:00 AM (30 min)\", \"10:30 AM (1 hr)\". A user setting an end is thinking in length, and a bare list of clock readings makes them do the subtraction for every row. The duration is part of each option's NAME (unlike booking's detail), because it is what the choice is being made by. Overnight works — durationUntil treats an end at or before the start as the next day, so 22:00 to 02:00 is 4 hr — and the list stops at maxDuration (12 hours) rather than running a whole day. durationSlots() and formatSpan() are exported for consumers rendering their own list or a summary line.",
      file: "duration-time-picker.tsx",
      dependencies: ["react"],
      registryDependencies: ["utils", "datetime", "time-locale", "time-picker/default"],
    },
  ],
} satisfies RegistryItemMeta;

export default meta;
