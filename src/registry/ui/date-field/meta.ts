import type { RegistryItemMeta } from "@/registry/types";

export const meta = {
  name: "date-field",
  title: "Date field",
  description:
    "A segmented date input: one spinbutton per part of the date, in the order the locale writes it. Typing auto-advances as soon as no further digit could be valid, arrows step and wrap within each segment's real range (the day knows its month's length), a 1-2 digit year expands against a sliding century window on blur, and paste understands ISO, the locale's numeric order and month-name text. Built on PlainDate, so no Date object reaches the logic.",
  category: "ui",
  variants: [
    {
      name: "default",
      title: "DateField",
      description:
        "The segmented field. Keyboard: digits fill the focused segment and advance when settled, a separator key advances, ←/→ move between segments (flipped in RTL), ↑/↓ step with wrapping, PageUp/PageDown step further, Home/End jump to the segment's bounds, Backspace drops the last digit then walks back, Delete clears. Tab leaves the whole field, so a date takes one tab stop. Segments are contentEditable with inputMode=\"numeric\", so iOS and Android raise the numeric keypad; a `native` prop renders <input type=\"date\"> instead. Partial input reads as a null value while the segments keep what was typed, and an impossible date is flagged (or constrained) rather than silently rewritten.",
      file: "date-field.tsx",
      dependencies: ["react", "lucide-react", "class-variance-authority"],
      registryDependencies: [
        "utils",
        "compose",
        "use-controllable-state",
        "use-merged-refs",
        "use-field",
        "locale",
        "date",
        "date-locale",
        "date-segments",
      ],
      cssVars: [
        {
          name: "--date-field-font-size",
          default: "0.875rem",
          description: "Text size from md up (16px below, so iOS never zooms on focus)",
        },
        {
          name: "--date-field-gap",
          default: "0.0625rem",
          description: "Space between segments and separators",
        },
        {
          name: "--date-field-segment-radius",
          default: "0.1875rem",
          description: "Corner radius of a focused segment's highlight",
        },
      ],
      slots: [
        {
          name: "segments",
          dataSlot: "date-field-segments",
          description: "Row holding the segments and separators",
        },
        { name: "segment", dataSlot: "date-field-segment", description: "One editable segment" },
        {
          name: "literal",
          dataSlot: "date-field-literal",
          description: "A separator between segments",
        },
        { name: "clear", dataSlot: "date-field-clear", description: "The clear button" },
      ],
    },
  ],
} satisfies RegistryItemMeta;

export default meta;
