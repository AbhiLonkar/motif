import type { RegistryItemMeta } from "@/registry/types";

export const meta = {
  name: "table",
  title: "Tables",
  description:
    "Styled semantic table primitives: real <table> elements with density, striping, borders, hover rows, a sticky header and a horizontal scroll container that becomes a labelled, keyboard-scrollable region only when the table actually overflows. Cell helpers cover numeric alignment, truncation and line clamping, and row state (selected / disabled / highlighted) is exposed as data attributes.",
  category: "ui",
  variants: [
    {
      name: "default",
      title: "Table",
      description:
        "Table, TableCaption, TableHeader, TableBody, TableFooter, TableRow, TableHead and TableCell. Options (density, striped, bordered, hoverable, stickyHeader, maxHeight) are set on the root and reach the parts through CSS variables and data attributes, so a part still renders correctly outside the default arrangement. The scroll container fades at whichever edges have content beyond them, flips in RTL, and only becomes a tab stop while it scrolls. Exports useIsTruncated for truncation-aware UI.",
      file: "table.tsx",
      dependencies: ["react", "class-variance-authority"],
      registryDependencies: ["utils", "compose", "use-merged-refs"],
      cssVars: [
        {
          name: "--table-cell-padding",
          default: "0.75rem 1rem (comfortable; compact 0.375rem 0.75rem, spacious 1rem 1.25rem)",
          description: "Cell padding, set by the density prop and read by every cell",
        },
        {
          name: "--table-max-height",
          default: "the maxHeight prop (set inline; unset by default)",
          description: "Cap on the scroll container's height",
        },
        {
          name: "--table-stripe",
          default: "var(--color-muted)/40",
          description: "Background of even body rows when striped",
        },
        {
          name: "--table-row-hover",
          default: "var(--color-muted)/60",
          description: "Row background on hover and focus-within",
        },
        {
          name: "--table-shadow-size",
          default: "1.5rem",
          description: "Width of the scroll fade at each edge",
        },
      ],
      slots: [
        {
          name: "scroller",
          dataSlot: "table-scroller",
          description:
            "Horizontal scroll container (data-overflowing / data-scrolled-start / data-scrolled-end)",
        },
        { name: "table", dataSlot: "table", description: "The <table> (data-density, data-striped…)" },
        { name: "caption", dataSlot: "table-caption", description: "Caption, optionally visually hidden" },
        { name: "header", dataSlot: "table-header", description: "<thead>" },
        { name: "body", dataSlot: "table-body", description: "<tbody>" },
        { name: "footer", dataSlot: "table-footer", description: "<tfoot>, sticky at the bottom" },
        {
          name: "row",
          dataSlot: "table-row",
          description: "<tr> (data-selected / data-disabled / data-highlighted)",
        },
        { name: "head", dataSlot: "table-head", description: "<th> (data-align, sticky when enabled)" },
        { name: "cell", dataSlot: "table-cell", description: "<td> (data-align)" },
      ],
    },
    {
      name: "truncated-cell",
      title: "Truncated Cell",
      description:
        "A cell that cuts long text off and shows the full text in a tooltip only when it is actually cut off (measured, not assumed). The truncating element is a tab stop while truncated and not otherwise, so the tooltip opens on focus as well as hover and the table gains no empty tab stops. The visible text stays a real text node, so copying gives the whole string.",
      file: "truncated-cell.tsx",
      dependencies: ["react"],
      registryDependencies: ["utils", "tooltip-core", "use-merged-refs", "table/default"],
      slots: [
        {
          name: "content",
          dataSlot: "truncated-cell-content",
          description: "Inner truncating element (focusable only while truncated)",
        },
        {
          name: "tooltip",
          dataSlot: "truncated-cell-tooltip",
          description: "The tooltip panel holding the full text",
        },
      ],
    },
  ],
} satisfies RegistryItemMeta;

export default meta;
