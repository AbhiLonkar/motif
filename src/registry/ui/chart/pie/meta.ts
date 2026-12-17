import type { RegistryItemMeta } from "@/registry/types";

const base = ["pie/default"];

export const meta = {
  name: "pie",
  title: "Pie and donut charts",
  description:
    "Parts of one whole on the chart core: zero / negative / NaN slices excluded, largest-remainder percentages that always sum to 100%, small slices folded into an \"Other\" slice that lists its contents, auto labels (inside, outside with collision-avoided leader lines, or none + a value / percent legend), a donut centre that follows the active slice, concentric rings for comparisons, fill patterns, and keyboard cycling around the ring with \"Marketing: $12,400, 31% of total\" announcements. Prefer bars beyond ~6 categories (warns in development).",
  category: "ui",
  variants: [
    {
      name: "default",
      title: "Pie / donut chart",
      description:
        "PieChart and DonutChart. innerRadius, arc full / half, startAngle, labels auto / inside / outside / none, sort, group (threshold / maxSlices), center, onSliceClick, selected, colors, legend list / table, patterns, maxCategories, percentDecimals and one ring per series key.",
      file: "pie-chart.tsx",
      dependencies: ["react", "recharts"],
      registryDependencies: ["utils", "compose", "locale", "chart-palette", "chart-format", "chart-data", "chart-core", "pie/data"],
      slots: [
        { name: "slice", dataSlot: "pie-chart-slice", description: "One slice (data-index, data-ring, data-active)" },
        { name: "labels", dataSlot: "pie-chart-labels", description: "Inside / outside label layer" },
        { name: "label", dataSlot: "pie-chart-label", description: "One outside label with its leader line" },
        { name: "center", dataSlot: "pie-chart-center", description: "Donut centre (total / active slice)" },
        { name: "legend", dataSlot: "pie-chart-legend", description: "Slice legend (list or table)" },
        { name: "legendItem", dataSlot: "pie-chart-legend-item", description: "One legend entry" },
        { name: "tooltipOther", dataSlot: "pie-chart-tooltip-other", description: "What the \"Other\" slice holds" },
      ],
    },
    {
      name: "data",
      title: "Pie data helpers",
      description:
        "Pure helpers: largestRemainderPercents, preparePieData (exclusions + Other grouping + colour indexes), pieArcs, polarPoint and layoutOutsideLabels (leader lines with collision avoidance).",
      file: "pie-data.ts",
      dependencies: [],
      registryDependencies: ["chart-data"],
    },
    {
      name: "total-donut",
      title: "Donut with centre total",
      description: "Total in the centre, swapped for the hovered / focused slice; value + percent legend.",
      file: "total-donut-chart.tsx",
      dependencies: [],
      registryDependencies: base,
    },
    {
      name: "labeled-pie",
      title: "Pie with outside labels",
      description: "Leader-line labels (\"Name 31%\") placed per side without overlaps.",
      file: "labeled-pie-chart.tsx",
      dependencies: [],
      registryDependencies: base,
    },
    {
      name: "half-donut",
      title: "Half donut",
      description: "A semicircle share-of-whole for short cards, total in the open centre.",
      file: "half-donut-chart.tsx",
      dependencies: [],
      registryDependencies: base,
    },
    {
      name: "filter-donut",
      title: "Interactive filter donut",
      description:
        "Selecting a slice (click, legend toggle or Enter) filters something else; value / defaultValue / onValueChange, a polite status line and Clear filter.",
      file: "filter-donut-chart.tsx",
      dependencies: ["lucide-react"],
      registryDependencies: ["locale", "use-controllable-state", ...base],
      slots: [{ name: "status", dataSlot: "filter-donut-chart-status", description: "Filter status + Clear" }],
    },
    {
      name: "comparison-donut",
      title: "Two-ring comparison",
      description: "This period (outer ring) vs last period (inner ring); ↑/↓ switch rings, the tooltip shows both.",
      file: "comparison-donut-chart.tsx",
      dependencies: [],
      registryDependencies: base,
    },
    {
      name: "legend-table-donut",
      title: "Donut with legend table",
      description: "A donut beside a table of category, value and share (below it on narrow screens).",
      file: "legend-table-donut-chart.tsx",
      dependencies: [],
      registryDependencies: base,
    },
  ],
} satisfies RegistryItemMeta;

export default meta;
