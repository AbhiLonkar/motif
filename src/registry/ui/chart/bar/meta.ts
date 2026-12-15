import type { RegistryItemMeta } from "@/registry/types";

const base = ["bar/default"];

export const meta = {
  name: "bar",
  title: "Bar charts",
  description:
    "Columns and horizontal bars on the chart core: grouped, stacked and 100%, negatives from a zero baseline, value labels that hide when they don't fit, outer-end radius from the token, target markers, reference lines and areas, scroll or auto-horizontal for many categories, and drill-down by click or Enter. Keyboard navigable, summarised, with a data-table fallback.",
  category: "ui",
  variants: [
    {
      name: "default",
      title: "Bar chart",
      description:
        "The base chart. layout vertical / horizontal / auto, stack none / stacked / percent, diverging, valueLabels, overflow scroll, referenceLines / referenceAreas, targetKey and onBarClick.",
      file: "bar-chart.tsx",
      dependencies: ["react", "recharts"],
      registryDependencies: ["chart-format", "chart-data", "chart-core", "chart-parts"],
      slots: [
        { name: "legend", dataSlot: "bar-chart-legend", description: "Legend row (series + target key)" },
        { name: "scroller", dataSlot: "bar-chart-scroller", description: "Horizontal scroller with overflow=\"scroll\"" },
      ],
    },
    {
      name: "ranked",
      title: "Ranked (horizontal)",
      description: "Horizontal bars sorted by value, with top-N and an \"Other\" bar for the tail. The form for long labels and rankings.",
      file: "ranked-bar-chart.tsx",
      dependencies: ["react"],
      registryDependencies: ["chart-data", "locale", ...base],
    },
    {
      name: "grouped",
      title: "Grouped",
      description: "Series side by side per category, in legend order.",
      file: "grouped-bar-chart.tsx",
      dependencies: [],
      registryDependencies: base,
    },
    {
      name: "stacked",
      title: "Stacked",
      description: "Parts of a whole with a total in the tooltip; only the outermost segment is rounded; negatives stack below zero.",
      file: "stacked-bar-chart.tsx",
      dependencies: [],
      registryDependencies: base,
    },
    {
      name: "percent",
      title: "Stacked 100%",
      description: "Shares within each category: 0–100% axis, value and share in the tooltip, share labels.",
      file: "percent-bar-chart.tsx",
      dependencies: [],
      registryDependencies: base,
    },
    {
      name: "diverging",
      title: "Diverging",
      description: "Gains and losses around zero in the positive / negative tokens, with an icon + word legend.",
      file: "diverging-bar-chart.tsx",
      dependencies: ["lucide-react"],
      registryDependencies: ["locale", ...base],
      slots: [{ name: "legend", dataSlot: "diverging-bar-chart-legend", description: "Sign legend" }],
    },
    {
      name: "target",
      title: "Target markers",
      description: "Actual against target (bullet chart) with the difference in the tooltip.",
      file: "target-bar-chart.tsx",
      dependencies: [],
      registryDependencies: base,
    },
    {
      name: "series-switcher",
      title: "Series switcher",
      description:
        "One measure at a time, chosen by a switcher: a render prop for the ToggleGroup family, or the built-in roving radio group.",
      file: "series-switcher-bar-chart.tsx",
      dependencies: ["react"],
      registryDependencies: ["utils", "use-controllable-state", "use-roving-focus", "locale", ...base],
      slots: [
        { name: "switcher", dataSlot: "series-switcher", description: "The built-in radio group" },
      ],
    },
    {
      name: "race",
      title: "Race",
      description: "A ranking that re-sorts as data updates, bars travelling to their new rank (instant under reduced motion).",
      file: "race-bar-chart.tsx",
      dependencies: ["react"],
      registryDependencies: ["chart-data", ...base],
    },
  ],
} satisfies RegistryItemMeta;

export default meta;
