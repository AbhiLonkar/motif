import type { RegistryItemMeta } from "@/registry/types";

const base = ["area/default"];

export const meta = {
  name: "area",
  title: "Area charts",
  description:
    "Volume over categories or time on the chart core: single or overlapping, stacked, 100% stacked, solid / gradient / patterned fills, a zero or minimum baseline, time axes, LTTB and references. Keyboard navigable, summarised, with a data-table fallback.",
  category: "ui",
  variants: [
    {
      name: "default",
      title: "Area chart",
      description: "The base chart: stack none / stacked / percent, fill solid / gradient, baseline zero / min.",
      file: "area-chart.tsx",
      dependencies: ["react", "recharts"],
      registryDependencies: ["chart-format", "chart-data", "chart-core", "chart-parts"],
    },
    {
      name: "stacked",
      title: "Stacked area",
      description: "Parts of a growing whole, in legend order, with a total in the tooltip.",
      file: "stacked-area-chart.tsx",
      dependencies: [],
      registryDependencies: base,
    },
    {
      name: "percent",
      title: "100% stacked area",
      description: "Shares over time on a 0–100% axis, value and share in the tooltip.",
      file: "percent-area-chart.tsx",
      dependencies: [],
      registryDependencies: base,
    },
    {
      name: "gradient",
      title: "Gradient area",
      description: "A fill fading to the baseline, drawn from the series token.",
      file: "gradient-area-chart.tsx",
      dependencies: [],
      registryDependencies: base,
    },
  ],
} satisfies RegistryItemMeta;

export default meta;