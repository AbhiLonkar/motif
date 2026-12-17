import type { RegistryItemMeta } from "@/registry/types";

/**
 * Nav entry for the analytics dashboard. Playground only: nothing here is a registry item (the
 * dashboard will be extracted into Blocks later), so `file` points at the playground source.
 */
export const dashboardMeta = {
  name: "dashboard",
  title: "Analytics dashboard",
  description:
    "A date range with presets and a compare toggle driving six independently loaded widgets: KPI stats with sparklines, synced traffic and sign-up lines, revenue by channel with drill-down, a device donut that filters the table, a calendar heatmap and a top-pages DataTable with a sparkline column. Each widget loads, refetches and fails on its own; a range change aborts every request in flight.",
  category: "ui",
  variants: [
    {
      name: "analytics",
      title: "Analytics dashboard",
      description: "Seeded mock API; header Slow network / Fail requests toggles plus per-widget failure switches.",
      file: "dashboard/AnalyticsDashboard.tsx",
      dependencies: [],
      registryDependencies: [],
    },
  ],
} satisfies RegistryItemMeta;
