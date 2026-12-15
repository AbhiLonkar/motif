import type { RegistryItemMeta } from "@/registry/types";

export const meta = {
  name: "time-field",
  title: "Time field",
  description:
    "A segmented time input: one spinbutton per part of the time, on the clock the locale actually uses. The hour cycle, the segment order and whether there is an AM/PM segment at all come from Intl, so en-US shows \"9:00 AM\", en-GB \"09:00\" and ko-KR puts the period first. Typing auto-advances as soon as no further digit could be valid, arrows wrap within a segment without carrying into the hour by default, and the day period takes the locale's own letter or the ASCII a/p. Built on PlainTime, so no Date object reaches the logic and 12 AM = 00 / 12 PM = 12 is decided in exactly one place.",
  category: "ui",
  variants: [
    {
      name: "default",
      title: "TimeField",
      description:
        "The segmented field. Keyboard: digits fill the focused segment and advance when settled (an h12 hour waits after \"1\" because 10-12 exist, and advances on \"2\"-\"9\"; minutes advance from \"6\"), a separator key advances, ←/→ move between segments (flipped in RTL), ↑/↓ step and wrap, Up/Down on the day period toggles it, PageUp/PageDown step further, Home/End jump to the segment's bounds, Backspace drops the last digit then walks back, Delete clears. Tab leaves the whole field, so a time takes one tab stop. Segments are contentEditable with inputMode numeric (text on the day period), so phones raise a keyboard; a `native` prop renders <input type=\"time\"> instead. `granularity` adds seconds or drops minutes, `step` constrains to a grid, `carry` opts into minute-to-hour carrying, and partial input reads as a null value while the segments keep what was typed.",
      file: "time-field.tsx",
      dependencies: ["react", "lucide-react", "class-variance-authority"],
      registryDependencies: [
        "utils",
        "compose",
        "use-controllable-state",
        "use-merged-refs",
        "use-field",
        "locale",
        "date-segments",
        "datetime",
        "time-locale",
        "time-segments",
      ],
      cssVars: [
        {
          name: "--time-field-font-size",
          default: "0.875rem",
          description: "Text size from md up (16px below, so iOS never zooms on focus)",
        },
        {
          name: "--time-field-gap",
          default: "0.0625rem",
          description: "Space between segments and separators",
        },
        {
          name: "--time-field-segment-radius",
          default: "0.1875rem",
          description: "Corner radius of a focused segment's highlight",
        },
      ],
      slots: [
        {
          name: "segments",
          dataSlot: "time-field-segments",
          description: "Row holding the segments and separators",
        },
        { name: "segment", dataSlot: "time-field-segment", description: "One editable segment" },
        {
          name: "literal",
          dataSlot: "time-field-literal",
          description: "A separator between segments",
        },
        { name: "clear", dataSlot: "time-field-clear", description: "The clear button" },
      ],
    },
    {
      name: "date-time",
      title: "DateTimeField",
      description:
        "Date segments and time segments in ONE row of spinbuttons, joined by the locale's own date/time separator (\", \" in en-US, \" \" in de-DE). Not two fields side by side: ←/→ run straight from the year into the hour, Tab leaves the lot in one stop, and a paste fills both halves. Each keystroke is dispatched to the date or the time engine by segment type, so the two-digit year window, month-name typing, the day period and minute steps all work unchanged. Value is a PlainDateTime; the hidden input submits \"YYYY-MM-DDTHH:mm\".",
      file: "date-time-field.tsx",
      dependencies: ["react", "lucide-react"],
      registryDependencies: [
        "utils",
        "compose",
        "use-controllable-state",
        "use-merged-refs",
        "use-field",
        "locale",
        "date",
        "date-segments",
        "datetime",
        "time-locale",
        "time-segments",
        "time-field/default",
      ],
      slots: [
        {
          name: "segments",
          dataSlot: "date-time-field-segments",
          description: "Row holding both halves' segments",
        },
        {
          name: "literal",
          dataSlot: "date-time-field-literal",
          description: "A separator between segments",
        },
        {
          name: "clear",
          dataSlot: "date-time-field-clear",
          description: "The clear button",
        },
      ],
    },
  ],
} satisfies RegistryItemMeta;

export default meta;
