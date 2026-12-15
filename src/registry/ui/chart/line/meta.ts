import type { RegistryItemMeta } from "@/registry/types";

const base = ["line/default"];

export const meta = {
  name: "line",
  title: "Line charts",
  description:
    "Trends over categories or time on the chart core: time axes over PlainDate / ISO / epoch / ZonedDateTime with calendar ticks in the data's zone, linear / monotone / step curves, marker shapes and dashes per series, gaps or connected nulls, comparison and forecast styles, confidence bands, threshold colouring, annotations, an optional dual axis, LTTB for 10,000+ points, an accessible brush, real-time streaming and synced charts.",
  category: "ui",
  variants: [
    {
      name: "default",
      title: "Line chart",
      description: "Simple trend or several series with legend toggles; every option of the family lives here.",
      file: "line-chart.tsx",
      dependencies: ["react", "recharts"],
      registryDependencies: [
        "use-controllable-state",
        "use-resize-observer",
        "chart-format",
        "chart-data",
        "chart-core",
        "chart-parts",
        "chart-brush",
      ],
    },
    {
      name: "comparison",
      title: "Comparison",
      description: "Current against a previous period: the comparison dashed and muted, the change in the tooltip.",
      file: "comparison-line-chart.tsx",
      dependencies: [],
      registryDependencies: base,
    },
    {
      name: "forecast",
      title: "Forecast with confidence band",
      description: "Actuals then a dotted forecast, with a shaded confidence band whose bounds stay in the table.",
      file: "forecast-line-chart.tsx",
      dependencies: [],
      registryDependencies: base,
    },
    {
      name: "threshold",
      title: "Threshold",
      description: "The line changes colour across a limit, which is drawn, labelled and shaded beyond.",
      file: "threshold-line-chart.tsx",
      dependencies: [],
      registryDependencies: base,
    },
    {
      name: "brush",
      title: "Brush / zoom",
      description: "A range brush with slider semantics under the chart; the chart, summary and table follow the window.",
      file: "brush-line-chart.tsx",
      dependencies: [],
      registryDependencies: base,
    },
    {
      name: "realtime",
      title: "Real-time",
      description: "A sliding window fed by a subscription, committed once per frame and paused when hidden or offscreen.",
      file: "realtime-line-chart.tsx",
      dependencies: ["react"],
      registryDependencies: ["use-merged-refs", "chart-core", "chart-data", ...base],
    },
    {
      name: "synced",
      title: "Synced pair",
      description: "Stacked charts sharing a pointer cursor and tooltip (syncId): the alternative to a dual axis.",
      file: "synced-line-charts.tsx",
      dependencies: ["react"],
      registryDependencies: ["utils", ...base],
      slots: [{ name: "root", dataSlot: "synced-line-charts", description: "The stack of charts" }],
    },
  ],
} satisfies RegistryItemMeta;

export default meta;
