import type { RegistryItemMeta } from "@/registry/types";

const base = "stat/default";

export const meta = {
  name: "stat",
  title: "Stat (KPI card)",
  description:
    "KPI cards: a label, a counting value (tabular digits, width reserved, the target spoken once), a delta with direction and meaning (positiveDirection down for churn or cost) spoken as one sentence, \"New\" instead of Infinity when the previous value was 0, compact numbers with the full value in a title, durations and bytes through Intl, an info tooltip, a stretched link, loading / refetching / error + Retry / empty / partial states, live announcements, and a StatGrid that is a real list. Trend and progress are slots, so Sparkline and other families are passed in, never imported.",
  category: "ui",
  variants: [
    {
      name: "default",
      title: "Stat",
      description:
        "Stat, StatValue (animated, reduced motion shows the value at once), StatDelta, StatInfo, StatGrid, statVariants (default / outline / elevated / ghost / plain × sm / md / lg), and the pure helpers computeDelta, deltaSentiment, formatStatValue, formatStatDuration and formatStatBytes. Strings in DEFAULT_STAT_MESSAGES.",
      file: "stat.tsx",
      dependencies: ["react", "motion", "class-variance-authority", "lucide-react"],
      registryDependencies: ["utils", "compose", "motion-tokens", "locale", "use-in-view", "tooltip-core", "chart-format"],
      cssVars: [
        { name: "--stat-gap", default: "0.375rem", description: "Gap between label, value and delta" },
        { name: "--stat-padding", default: "1.25rem", description: "Card padding (1rem sm, 1.5rem lg)" },
        { name: "--stat-value-size", default: "1.875rem", description: "Value font size (1.5rem sm, 2.25rem lg)" },
        {
          name: "--stat-positive-color",
          default: "var(--chart-positive)",
          description: "Favourable delta text (≥ 4.5:1 on --card in every theme)",
        },
        {
          name: "--stat-negative-color",
          default: "var(--chart-negative)",
          description: "Unfavourable delta text (≥ 4.5:1 on --card in every theme)",
        },
        { name: "--stat-grid-gap", default: "1rem", description: "StatGrid gap" },
        { name: "--stat-grid-min", default: "12rem", description: "StatGrid minimum column width (columns=\"auto\")" },
        {
          name: "--stat-grid-columns",
          default: "repeat(<columns>, minmax(0, 1fr))",
          description: "StatGrid wide-container template (set from the columns prop)",
        },
      ],
      slots: [
        { name: "body", dataSlot: "stat-body", description: "The <dl> holding label, value and delta" },
        { name: "label", dataSlot: "stat-label", description: "The <dt> label row" },
        { name: "link", dataSlot: "stat-link", description: "Stretched link on the label (href)" },
        { name: "icon", dataSlot: "stat-icon", description: "Decorative icon at the end of the label row" },
        { name: "value", dataSlot: "stat-value", description: "The formatted, animated value" },
        { name: "valueSr", dataSlot: "stat-value-sr", description: "Screen-reader copy of the value" },
        { name: "valueVisible", dataSlot: "stat-value-visible", description: "The visible (aria-hidden) counting value" },
        { name: "delta", dataSlot: "stat-delta", description: "Delta (data-direction, data-sentiment, data-new)" },
        { name: "deltaIcon", dataSlot: "stat-delta-icon", description: "Delta arrow" },
        { name: "deltaText", dataSlot: "stat-delta-text", description: "Delta number or \"New\" badge" },
        { name: "deltaPeriod", dataSlot: "stat-delta-period", description: "Comparison period text" },
        { name: "deltaSr", dataSlot: "stat-delta-sr", description: "The spoken delta sentence" },
        { name: "info", dataSlot: "stat-info", description: "Info button" },
        { name: "infoContent", dataSlot: "stat-info-content", description: "Info tooltip surface" },
        { name: "note", dataSlot: "stat-note", description: "Empty explanation / partial-data note" },
        { name: "skeleton", dataSlot: "stat-skeleton", description: "Loading skeleton for the value" },
        { name: "error", dataSlot: "stat-error", description: "Error message + Retry" },
        { name: "retry", dataSlot: "stat-retry", description: "Retry button" },
        { name: "sparkline", dataSlot: "stat-sparkline", description: "Sparkline slot wrapper" },
        { name: "progress", dataSlot: "stat-progress", description: "Progress slot wrapper" },
        { name: "footer", dataSlot: "stat-footer", description: "Footer" },
        { name: "grid", dataSlot: "stat-grid", description: "StatGrid root (a size container)" },
        { name: "gridList", dataSlot: "stat-grid-list", description: "StatGrid <ul role=list>" },
        { name: "gridItem", dataSlot: "stat-grid-item", description: "StatGrid <li>" },
      ],
    },
    {
      name: "simple",
      title: "Simple stat",
      description: "Label, value and delta; no trend or progress slots. Every state, the info tooltip and the stretched link.",
      file: "simple-stat.tsx",
      dependencies: [],
      registryDependencies: [base],
    },
    {
      name: "sparkline",
      title: "Stat with sparkline",
      description:
        "A required sparkline slot (pass the Sparkline family) under or beside the value; tint colours it by the delta's sentiment. Dimmed, not removed, while loading.",
      file: "sparkline-stat.tsx",
      dependencies: ["react"],
      registryDependencies: ["utils", base],
    },
    {
      name: "goal",
      title: "Stat with goal progress",
      description:
        "Progress to a target: role progressbar (default) or meter, aria-valuenow clamped to 0–100, aria-valuetext with the real share (\"120% of target\") and what is left; a scaleX fill; \"No target set\" for a missing / zero / negative / NaN target. goalProgress() is exported.",
      file: "goal-stat.tsx",
      dependencies: ["react", "motion"],
      registryDependencies: ["utils", "compose", "motion-tokens", "locale", base],
      cssVars: [
        { name: "--stat-progress-color", default: "var(--color-primary)", description: "Fill colour (reached: --stat-positive-color)" },
        { name: "--stat-progress-height", default: "0.5rem", description: "Bar height" },
      ],
      slots: [
        { name: "progress", dataSlot: "goal-stat-progress", description: "Bar + caption (data-state progress | reached)" },
        { name: "track", dataSlot: "goal-stat-track", description: "The progressbar / meter" },
        { name: "fill", dataSlot: "goal-stat-fill", description: "The fill" },
        { name: "caption", dataSlot: "goal-stat-caption", description: "Visible share and target" },
      ],
    },
    {
      name: "compact",
      title: "Compact inline stat",
      description: "Label, value and delta on one row with no surface, for toolbars, table cells and headers; wraps on narrow screens.",
      file: "compact-stat.tsx",
      dependencies: [],
      registryDependencies: ["utils", base],
    },
    {
      name: "comparison",
      title: "Comparison stat",
      description:
        "Two periods side by side (a <dl> of period → value), both values in full and the change between them; the columns stack below an 18rem card width.",
      file: "comparison-stat.tsx",
      dependencies: ["react", "motion", "lucide-react"],
      registryDependencies: ["utils", "compose", "locale", base],
      slots: [
        { name: "periods", dataSlot: "comparison-stat-periods", description: "The two-column <dl>" },
        { name: "period", dataSlot: "comparison-stat-period", description: "One column (data-period current | previous)" },
        { name: "delta", dataSlot: "comparison-stat-delta", description: "The change line" },
      ],
    },
    {
      name: "breakdown",
      title: "Stat with breakdown bar",
      description:
        "A mini stacked bar of the parts (aria-hidden, hairline-separated) and a text legend list with every value and share (largest-remainder percentages summing to 100), small parts folded into \"Other\". breakdownPercents() is exported.",
      file: "breakdown-stat.tsx",
      dependencies: ["react"],
      registryDependencies: ["utils", "locale", base],
      cssVars: [{ name: "--stat-bar-height", default: "0.5rem", description: "Breakdown bar height" }],
      slots: [
        { name: "bar", dataSlot: "breakdown-stat-bar", description: "The stacked bar" },
        { name: "segment", dataSlot: "breakdown-stat-segment", description: "One part of the bar" },
        { name: "legend", dataSlot: "breakdown-stat-legend", description: "Legend list" },
        { name: "item", dataSlot: "breakdown-stat-item", description: "One legend entry" },
      ],
    },
    {
      name: "live",
      title: "Live (streaming) stat",
      description:
        "Counts to each reading and announces politely at most once per liveDebounce (5 s) with the latest value; a Live / Paused indicator in words with a dot that is static under reduced motion.",
      file: "live-stat.tsx",
      dependencies: ["motion"],
      registryDependencies: ["utils", "locale", base],
      slots: [{ name: "indicator", dataSlot: "live-stat-indicator", description: "Live / Paused indicator" }],
    },
  ],
} satisfies RegistryItemMeta;

export default meta;
