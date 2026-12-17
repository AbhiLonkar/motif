import type { RegistryItemMeta } from "@/registry/types";

const core = "heatmap/default";

const calendarVars = [
  { name: "--heatmap-cell-size", default: "0.75rem", description: "Width and height of a day cell" },
  { name: "--heatmap-cell-gap", default: "3px", description: "Gap between cells" },
  { name: "--heatmap-cell-radius", default: "max(0px, calc(var(--radius) - 8px))", description: "Cell corner radius (square under a radius-0 theme)" },
  { name: "--heatmap-zero-color", default: "var(--color-muted)", description: "Fill of the zero level" },
  { name: "--heatmap-scale-start", default: "var(--chart-sequential-start)", description: "Lightest end of the bucket scale" },
  { name: "--heatmap-scale-end", default: "var(--chart-sequential-end)", description: "Darkest end of the bucket scale" },
];

const calendarSlots = [
  { name: "root", dataSlot: "calendar-heatmap", description: "Grid wrapper (positions the tooltip)" },
  { name: "scroller", dataSlot: "calendar-heatmap-scroller", description: "Horizontal scroll container" },
  { name: "grid", dataSlot: "calendar-heatmap-grid", description: "The table role=grid" },
  { name: "monthLabel", dataSlot: "calendar-heatmap-month", description: "Week column header (month label)" },
  { name: "weekdayLabel", dataSlot: "calendar-heatmap-weekday", description: "Weekday row header" },
  { name: "cell", dataSlot: "calendar-heatmap-cell", description: "A day cell" },
  { name: "legend", dataSlot: "heatmap-legend", description: "Less ▢▢▢▢ More legend" },
  { name: "tooltip", dataSlot: "heatmap-tooltip", description: "Hover / focus tooltip" },
];

export const meta = {
  name: "heatmap",
  title: "Heatmaps",
  description:
    "Calendar heatmaps as an HTML table role=grid on the chart core: bucket (quantize / quantile / thresholds) token scales, zero and no-data as distinct labelled states, an APG grid keyboard with one tab stop (RTL-aware), a tooltip, legends, horizontal scrolling that starts at the latest week, and CSV export. No recharts.",
  category: "ui",
  variants: [
    {
      name: "default",
      title: "Heatmap core",
      description:
        "Shared pieces: createBucketScale, the imperative tooltip, the bucket legend, the scroll container hook and the grid key map.",
      file: "heatmap.tsx",
      dependencies: ["react"],
      registryDependencies: ["utils", "compose", "locale", "chart-core", "chart-palette"],
      slots: [
        { name: "legend", dataSlot: "heatmap-legend", description: "Legend row" },
        { name: "tooltip", dataSlot: "heatmap-tooltip", description: "Tooltip" },
      ],
    },
    {
      name: "calendar",
      title: "Calendar heatmap",
      description:
        "Days as cells, weeks as columns and weekdays as rows on PlainDate: last 12 months / a year / a custom range, locale week start and names, missing days as zero or no data, bucket legend, date-keyed grid keyboard (week / day / month / range), selection and onCellClick, summary with total, active days, busiest day and longest streak.",
      file: "calendar-heatmap.tsx",
      dependencies: ["react"],
      registryDependencies: [
        "utils",
        "compose",
        "use-controllable-state",
        "locale",
        "date",
        "date-locale",
        "chart-core",
        "chart-format",
        "chart-data",
        core,
      ],
      cssVars: calendarVars,
      slots: calendarSlots,
    },
    {
      name: "contributions",
      title: "Contributions calendar",
      description: "The last 12 months of daily counts: whole numbers, quantile levels, “12 contributions on …” labels.",
      file: "contributions-heatmap.tsx",
      dependencies: [],
      registryDependencies: ["locale", "chart-format", "heatmap/calendar"],
    },
    {
      name: "yearly-activity",
      title: "Yearly activity (year tabs)",
      description:
        "One calendar year with a year-switcher slot above the chart (fill it with the Tabs family); the slot stays mounted while a year loads.",
      file: "yearly-activity-heatmap.tsx",
      dependencies: ["react"],
      registryDependencies: ["utils", "compose", "heatmap/calendar"],
      slots: [
        { name: "wrapper", dataSlot: "yearly-activity-heatmap", description: "Toolbar + chart column" },
        { name: "toolbar", dataSlot: "yearly-activity-heatmap-toolbar", description: "The year switcher slot" },
        { name: "panel", dataSlot: "yearly-activity-heatmap-panel", description: "Wrapper around the chart (tabpanel)" },
      ],
    },
  ],
} satisfies RegistryItemMeta;

export default meta;
