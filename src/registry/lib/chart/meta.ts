import type { RegistryItemMeta } from "@/registry/types";

/**
 * Chart foundations. Lib items (imported as "@/lib/chart-*"), shared by every chart family
 * (bar, line, area today; donut, radial, heatmap, sparkline, scatter… on Day 18) for the same
 * reason @/lib/menu exists: a registry component may not import another family.
 *
 * Only `chart-parts` imports recharts. `chart-core` (the container, states, accessibility layer,
 * tooltip panel, table fallback and exports) is engine-free, so a non-recharts chart (a sparkline
 * drawn by hand, a canvas heatmap) can use it without pulling recharts in.
 */
export const meta = {
  name: "chart",
  title: "Chart foundations",
  description:
    "Tokens, formatting, data hygiene, summaries, exports, the ChartContainer with its accessibility layer, and the recharts adapters every chart family shares.",
  category: "lib",
  variants: [
    {
      name: "chart-palette",
      title: "Chart palette",
      description:
        "Series colours from the --chart-1…8 tokens assigned by config position (never cycled, never by rank), per-series --color-<key> variables, and OKLCH sequential / diverging scales (CSS color-mix, or literal OKLCH steps).",
      file: "chart-palette.ts",
      dependencies: [],
      registryDependencies: [],
    },
    {
      name: "chart-format",
      title: "Chart formatting",
      description:
        "Memoized Intl number formats (compact, currency, percent, unit), nice ticks and domains, tick count from size, grapheme-safe label truncation and a category-label planner (truncate / angle / thin), and time axes over PlainDate, ISO, epoch or ZonedDateTime that pick a calendar granularity and walk real calendar boundaries in the data's zone.",
      file: "chart-format.ts",
      dependencies: [],
      registryDependencies: ["date", "datetime", "timezone"],
    },
    {
      name: "chart-data",
      title: "Chart data",
      description:
        "Data hygiene (null as gap / connect / zero, non-numeric strings dropped with a dev warning), extents, totals, LTTB downsampling that keeps gaps, top-N with an Other row, and a sliding-window appendPoints.",
      file: "chart-data.ts",
      dependencies: [],
      registryDependencies: [],
    },
    {
      name: "chart-summary",
      title: "Chart summary",
      description:
        "A plain-language description of a chart (trend, peak, low, range per series) for aria-describedby and an optional visible caption. Messages are functions, so translators own word order.",
      file: "chart-summary.ts",
      dependencies: [],
      registryDependencies: [],
    },
    {
      name: "chart-export",
      title: "Chart export",
      description:
        "SVG export with every CSS variable resolved to the computed colour (theme and Theme override kept), PNG at the device pixel ratio, and CSV of the raw numbers through @/lib/csv.",
      file: "chart-export.ts",
      dependencies: [],
      registryDependencies: ["csv"],
    },
    {
      name: "chart-core",
      title: "Chart core",
      description:
        "ChartConfig, ChartContainer (figure, caption, measured plot, loading / empty / error / refetching states, legend slot), the accessibility layer (one role=application tab stop, arrow-key navigation, keyboard tooltip, debounced polite announcements, summary, data-table fallback), enter-only animation, useChartStream, swatches, patterns and the export menu. No recharts import.",
      file: "chart-core.tsx",
      dependencies: ["react", "motion", "lucide-react"],
      registryDependencies: [
        "utils",
        "compose",
        "motion-tokens",
        "use-controllable-state",
        "use-resize-observer",
        "use-in-view",
        "use-animation-frame",
        "locale",
        "menu",
        "chart-palette",
        "chart-format",
        "chart-data",
        "chart-summary",
        "chart-export",
      ],
      cssVars: [
        { name: "--chart-min-height", default: "12rem", description: "Minimum plot height" },
        {
          name: "--chart-bar-radius",
          default: "max(0px, calc(var(--radius) - 6px))",
          description: "Radius of a bar's outer end (square under a radius-0 theme)",
        },
      ],
      slots: [
        { name: "header", dataSlot: "chart-header", description: "Caption + toolbar row" },
        { name: "caption", dataSlot: "chart-caption", description: "The figcaption" },
        { name: "title", dataSlot: "chart-title", description: "Title (the accessible name)" },
        { name: "description", dataSlot: "chart-description", description: "Description line" },
        { name: "toolbar", dataSlot: "chart-toolbar", description: "Table toggle and actions" },
        { name: "body", dataSlot: "chart-body", description: "Legend + plot layout" },
        { name: "plot", dataSlot: "chart-plot", description: "The measured plot box" },
        { name: "surface", dataSlot: "chart-surface", description: "The focusable chart surface" },
        { name: "summary", dataSlot: "chart-summary", description: "Text summary" },
        { name: "state", dataSlot: "chart-state", description: "Empty / error panel" },
        { name: "table", dataSlot: "chart-table", description: "Data-table fallback" },
        { name: "footer", dataSlot: "chart-footer", description: "Below the plot (brush, notes)" },
      ],
    },
    {
      name: "chart-parts",
      title: "Chart parts (recharts)",
      description:
        "The recharts adapters: themed ChartTooltip + content, the interactive ChartLegend (aria-pressed toggles, highlight, last-series guard), the keyboard cursor that anchors the keyboard tooltip, pattern / gradient defs, the bar shape (outer-end radius from the token, diverging fills, target markers), value labels, marker dots and token-styled axis helpers.",
      file: "chart-parts.tsx",
      dependencies: ["react", "recharts"],
      registryDependencies: ["utils", "compose", "chart-format", "chart-data", "chart-core"],
    },
    {
      name: "chart-brush",
      title: "Chart brush",
      description:
        "A range selector with Slider semantics: two role=slider handles (arrows, PageUp / PageDown, Home / End, RTL-aware), a draggable window, controlled or uncontrolled value in data indices, and an optional overview drawn behind it.",
      file: "chart-brush.tsx",
      dependencies: ["react"],
      registryDependencies: ["utils", "compose", "use-controllable-state", "use-drag", "locale", "use-merged-refs"],
      cssVars: [{ name: "--brush-height", default: "3.5rem", description: "Brush height" }],
    },
  ],
} satisfies RegistryItemMeta;

export default meta;
