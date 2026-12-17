import type { RegistryItemMeta } from "@/registry/types";

const base = "radial/default";

const radialVars = [
  { name: "--radial-size", default: "4rem (set by size)", description: "Diameter" },
  { name: "--radial-thickness", default: "10", description: "Ring width in viewBox units (the box is 100 wide)" },
  { name: "--radial-color", default: "var(--color-primary)", description: "Arc / fill colour" },
  { name: "--radial-track-color", default: "var(--color-muted)", description: "Track colour" },
];

export const meta = {
  name: "radial",
  title: "Radial progress and rings",
  description:
    "Rings and meters drawn as plain SVG (no chart engine): progressbar or meter semantics with formatted aria-valuetext and a required name, clamped values that never render NaN, spring-animated values (instant under reduced motion), and concentric activity rings on the chart core with keyboard navigation between rings.",
  category: "ui",
  variants: [
    {
      name: "default",
      title: "Radial progress",
      description:
        "RadialProgress: value / min / max, start angle, rounded caps, thickness and size through CSS variables, centre label slot (or beside the ring), indeterminate spin (static under reduced motion, no aria-valuenow), Intl formatting. role=progressbar by default, role=meter with semantics=\"meter\". Also the family's shared helpers and messages.",
      file: "radial.tsx",
      dependencies: ["react", "motion", "class-variance-authority"],
      registryDependencies: ["utils", "compose", "motion-tokens", "locale", "chart-format"],
      cssVars: [...radialVars, { name: "--radial-speed", default: "calc(var(--motion-duration-slow) * 3.5)", description: "Indeterminate rotation period" }],
      slots: [
        { name: "ring", dataSlot: "radial-progress-ring", description: "The ring box" },
        { name: "svg", dataSlot: "radial-progress-svg", description: "The SVG" },
        { name: "track", dataSlot: "radial-progress-track", description: "Track circle" },
        { name: "indicator", dataSlot: "radial-progress-indicator", description: "Value arc" },
        { name: "label", dataSlot: "radial-progress-label", description: "Centre (or beside) label" },
      ],
    },
    {
      name: "radial-bars",
      title: "Radial bars",
      description:
        "Concentric rings, one per goal, on ChartContainer: ↑/↓ between rings with announcements and a keyboard tooltip at the ring's head, inactive rings dimmed, extra laps over 100% with an outlined head, a text legend, a summary and a Ring | Value | Goal | Progress data table.",
      file: "radial-bars.tsx",
      dependencies: ["react", "motion"],
      registryDependencies: ["utils", "compose", "motion-tokens", "locale", "chart-palette", "chart-format", "chart-data", "chart-core", base],
      slots: [
        { name: "legend", dataSlot: "radial-bars-legend", description: "Text legend" },
        { name: "svg", dataSlot: "radial-bars-svg", description: "The rings' SVG" },
      ],
    },
    {
      name: "percent-ring",
      title: "Percent ring",
      description: "The simple case: 0–100 with the percentage in the centre.",
      file: "percent-ring.tsx",
      dependencies: [],
      registryDependencies: [base],
    },
    {
      name: "storage-meter",
      title: "Storage meter",
      description:
        "Used of total as a meter, in Intl byte units with a documented 1000 / 1024 choice; warning and critical colours plus \"Almost full\" / \"Full\" in text.",
      file: "storage-meter.tsx",
      dependencies: ["react"],
      registryDependencies: ["utils", "locale", "chart-format", base],
      cssVars: [
        {
          name: "--storage-meter-warning-color",
          default: "color-mix(in oklch, var(--warning) 70%, var(--color-foreground))",
          description: "Ring colour from warnAt (deepened so it passes 3:1); read with a fallback, so it can be themed",
        },
        { name: "--storage-meter-critical-color", default: "var(--chart-negative)", description: "Ring colour from criticalAt" },
      ],
      slots: [
        { name: "text", dataSlot: "storage-meter-text", description: "Amounts beside the ring" },
        { name: "used", dataSlot: "storage-meter-used", description: "Used of total" },
        { name: "free", dataSlot: "storage-meter-free", description: "Free space" },
        { name: "status", dataSlot: "storage-meter-status", description: "Almost full / Full" },
      ],
    },
    {
      name: "activity-rings",
      title: "Activity rings",
      description:
        "Move, Exercise and Stand rings: minutes and hours as Intl units, kilocalories through a message (Intl has no kilocalorie unit); a second lap past the goal.",
      file: "activity-rings.tsx",
      dependencies: ["react"],
      registryDependencies: ["locale", "chart-format", base, "radial/radial-bars"],
    },
    {
      name: "compact-ring",
      title: "Compact ring",
      description: "A 1.25rem ring with its value beside it, for table cells; no mount animation.",
      file: "compact-ring.tsx",
      dependencies: [],
      registryDependencies: [base],
    },
    {
      name: "step-ring",
      title: "Step ring",
      description: "Multi-step goal progress: one segment per step, \"3 of 5 steps\" in the centre and in aria-valuetext, an optional step name.",
      file: "step-ring.tsx",
      dependencies: ["react", "motion"],
      registryDependencies: ["utils", "compose", "locale", "chart-format", base],
      cssVars: radialVars,
      slots: [
        { name: "ring", dataSlot: "step-ring-ring", description: "Ring box" },
        { name: "svg", dataSlot: "step-ring-svg", description: "The SVG" },
        { name: "segment", dataSlot: "step-ring-segment", description: "One step segment" },
        { name: "label", dataSlot: "step-ring-label", description: "Centre count" },
        { name: "caption", dataSlot: "step-ring-caption", description: "Step name beside the ring" },
      ],
    },
  ],
} satisfies RegistryItemMeta;

export default meta;
