import type { RegistryItemMeta } from "@/registry/types";

export const meta = {
  name: "calendar",
  title: "Calendar",
  description:
    "A date grid following the APG date-picker grid pattern: real roving focus, single / multiple / range selection, multiple months, min/max and per-day availability, month and year pickers, week numbers, async per-month data, and full locale support (week start, names, numerals, RTL). Built on PlainDate, so no Date object ever reaches the calendar logic.",
  category: "ui",
  variants: [
    {
      name: "default",
      title: "Calendar",
      description:
        "Calendar, CalendarHeader, CalendarHeading (polite live region), CalendarPrev / CalendarNext, CalendarMonths, CalendarMonthView, CalendarGrid, CalendarGridHead, CalendarGridBody, CalendarCell, CalendarDay, CalendarWeekNumber, CalendarMonthPicker, CalendarYearPicker, CalendarPresets / CalendarPreset. Keyboard: arrows (RTL-flipped), Home / End within the week, PageUp / PageDown by month, Shift+PageUp / PageDown by year, Enter / Space to select; navigation clamps to min/max and pulls the visible month along. Disabled and unavailable days stay focusable so their state can be read.",
      file: "calendar.tsx",
      dependencies: ["react", "lucide-react", "class-variance-authority"],
      registryDependencies: [
        "utils",
        "compose",
        "use-controllable-state",
        "locale",
        "date",
        "date-locale",
      ],
      cssVars: [
        {
          name: "--calendar-day-size",
          default: "2.5rem",
          description: "Day cell size; 2.5rem keeps the 40px touch target on phones",
        },
        {
          name: "--calendar-gap",
          default: "0.25rem",
          description: "Gap between grid cells",
        },
        {
          name: "--calendar-font-size",
          default: "0.875rem",
          description: "Base text size inside the calendar",
        },
      ],
      slots: [
        { name: "header", dataSlot: "calendar-header", description: "Nav row above the grid" },
        { name: "heading", dataSlot: "calendar-heading", description: "Month label (live region)" },
        { name: "prev", dataSlot: "calendar-prev", description: "Previous-month button" },
        { name: "next", dataSlot: "calendar-next", description: "Next-month button" },
        { name: "months", dataSlot: "calendar-months", description: "Wrapper for all months" },
        { name: "month", dataSlot: "calendar-month", description: "One month" },
        { name: "grid", dataSlot: "calendar-grid", description: "role=grid table" },
        { name: "gridHead", dataSlot: "calendar-grid-head", description: "Weekday header row" },
        { name: "headCell", dataSlot: "calendar-head-cell", description: "One weekday header" },
        { name: "gridBody", dataSlot: "calendar-grid-body", description: "Rows of days" },
        { name: "week", dataSlot: "calendar-week", description: "One week row" },
        {
          name: "weekNumber",
          dataSlot: "calendar-week-number",
          description: "ISO week number row header",
        },
        { name: "cell", dataSlot: "calendar-cell", description: "role=gridcell" },
        { name: "day", dataSlot: "calendar-day", description: "The day button" },
        { name: "presets", dataSlot: "calendar-presets", description: "Shortcut sidebar / chip row" },
      ],
    },
    {
      name: "range",
      title: "Range with presets",
      description:
        "Two months side by side with a preset sidebar (Today, Yesterday, Last 7 / 30 days, This month, Last month, This year), all computed in the configured time zone. A preset whose range falls outside min/max is disabled. Below sm the sidebar becomes a scrollable chip row and the months stack.",
      file: "range-calendar.tsx",
      dependencies: ["react"],
      registryDependencies: ["utils", "date", "calendar/default"],
    },
    {
      name: "month-data",
      title: "useMonthData",
      description:
        "Loads per-day data for the visible months: cache per month, prefetch of the adjacent months, AbortController per request, a monotonic stale guard so a slow response for an old month never lands, loading state for visible months only, and error + retry.",
      file: "use-month-data.ts",
      dependencies: ["react"],
      registryDependencies: ["date"],
    },
    {
      name: "booking",
      title: "Booking calendar",
      description:
        "Hotel-style range picker: async per-month prices and unavailable days, a minimum and maximum number of nights, and no ranges spanning an unavailable day. Prices render under the day number and are added to the day's accessible name.",
      file: "booking-calendar.tsx",
      dependencies: ["react"],
      registryDependencies: [
        "utils",
        "date",
        "date-locale",
        "calendar/default",
        "calendar/month-data",
      ],
    },
    {
      name: "event",
      title: "Event calendar",
      description:
        "Dots per day from an async source, beside a list of the selected day's events with loading, empty and error states. The dots are aria-hidden; the event count reaches assistive tech through the day's accessible name.",
      file: "event-calendar.tsx",
      dependencies: ["react"],
      registryDependencies: [
        "utils",
        "date",
        "date-locale",
        "calendar/default",
        "calendar/month-data",
      ],
    },
    {
      name: "multiple",
      title: "Multiple selection",
      description:
        "Pick several dates with an optional maximum, a polite count (announcing when the maximum is reached), a readable list of what is chosen, and clear-all.",
      file: "multiple-calendar.tsx",
      dependencies: ["react"],
      registryDependencies: ["utils", "date", "date-locale", "calendar/default"],
    },
    {
      name: "mini",
      title: "Mini calendar",
      description:
        "A compact calendar for sidebars, sized entirely through the component's CSS variables. The day size only shrinks from sm up, so phones keep a 40px touch target.",
      file: "mini-calendar.tsx",
      dependencies: [],
      registryDependencies: ["utils", "calendar/default"],
    },
  ],
} satisfies RegistryItemMeta;

export default meta;
