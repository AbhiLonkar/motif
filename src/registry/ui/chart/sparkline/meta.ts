import type { RegistryItemMeta } from "@/registry/types";

export const meta = {
  name: "sparkline",
  title: "Sparkline",
  description:
    "Word-sized line, area, bar and win-loss charts in plain SVG: a stretchable viewBox with non-scaling strokes and always-round markers (no measuring, no per-instance observers, so a thousand of them stay smooth), gaps for missing values, a zero baseline for negatives, a target line, a gradient fill, an automatic plain-language summary as the accessible name, and an opt-in interactive mode with ←/→ point reading and polite announcements.",
  category: "ui",
  variants: [
    {
      name: "default",
      title: "Sparkline",
      description:
        "type line / area / bar / win-loss, baseline auto / zero, reference (target) line, last-point and min / max markers, gradient fill (unique id per instance), labels for points, LTTB above maxPoints, summary override, interactive mode. Never renders NaN; empty data is a labelled placeholder.",
      file: "sparkline.tsx",
      dependencies: ["react"],
      registryDependencies: ["utils", "compose", "motion-tokens", "locale", "chart-format", "chart-data", "chart-summary"],
      cssVars: [
        { name: "--sparkline-height", default: "2rem", description: "Height (width follows the container)" },
        { name: "--sparkline-color", default: "var(--chart-1)", description: "Line, area and bar colour" },
        { name: "--sparkline-positive-color", default: "var(--chart-positive)", description: "Win bars" },
        { name: "--sparkline-negative-color", default: "var(--chart-negative)", description: "Loss bars and negative bars" },
        { name: "--sparkline-reference-color", default: "var(--chart-reference)", description: "Target line" },
        { name: "--sparkline-stroke-width", default: "1.5px", description: "Line width (screen pixels)" },
        { name: "--sparkline-dot-size", default: "5px", description: "Marker diameter (screen pixels)" },
      ],
      slots: [
        { name: "svg", dataSlot: "sparkline-svg", description: "The SVG" },
        { name: "line", dataSlot: "sparkline-line", description: "Line path (one per run)" },
        { name: "area", dataSlot: "sparkline-area", description: "Area path (one per run)" },
        { name: "bar", dataSlot: "sparkline-bar", description: "A bar (bar / win-loss)" },
        { name: "marker", dataSlot: "sparkline-marker", description: "Last / min / max / isolated-point dot" },
        { name: "reference", dataSlot: "sparkline-reference", description: "Target line" },
        { name: "zero", dataSlot: "sparkline-zero", description: "Zero line" },
        { name: "tooltip", dataSlot: "sparkline-tooltip", description: "Interactive tooltip" },
      ],
    },
  ],
} satisfies RegistryItemMeta;

export default meta;
