import type { RegistryItemMeta } from "@/registry/types";

const deps = ["toggle-group/default"];

export const meta = {
  name: "toggle-group",
  title: "Toggle group",
  description:
    "A set of toggle buttons: single (radio semantics) or multiple (aria-pressed), roving focus, RTL arrows, controlled / uncontrolled, hidden inputs for FormData, plus text-format, view-switcher and sliding-highlight variants.",
  category: "ui",
  variants: [
    {
      name: "default",
      title: "Toggle group",
      description:
        "ToggleGroup + ToggleGroupItem. type=single: role=radiogroup / radio, arrows move and select. type=multiple: role=group of aria-pressed buttons, arrows only move focus. One tab stop, Home / End, disabled items skipped, Field + FormField wiring, value(s) submitted via hidden inputs.",
      file: "toggle-group.tsx",
      dependencies: ["react", "class-variance-authority"],
      registryDependencies: [
        "utils",
        "compose",
        "use-controllable-state",
        "use-merged-refs",
        "use-roving-focus",
        "use-field",
      ],
      cssVars: [
        {
          name: "--toggle-group-gap",
          default: "0.25rem",
          description: "Space between items",
        },
        {
          name: "--toggle-group-selected-bg",
          default: "default: var(--color-background); outline: var(--color-primary)",
          description: "Background of selected items",
        },
        {
          name: "--toggle-group-selected-fg",
          default: "default: var(--color-foreground); outline: var(--color-primary-foreground)",
          description: "Text colour of selected items",
        },
      ],
      slots: [{ name: "item", dataSlot: "toggle-group-item", description: "Each toggle button" }],
    },
    {
      name: "format",
      title: "Text format toolbar",
      description:
        "Bold / Italic / Underline as a multiple-selection group with translatable names.",
      file: "format-toggle-group.tsx",
      dependencies: ["lucide-react"],
      registryDependencies: deps,
    },
    {
      name: "view",
      title: "View switcher",
      description: "Grid / list (or your own views) as a single-selection icon group.",
      file: "view-toggle-group.tsx",
      dependencies: ["react", "lucide-react"],
      registryDependencies: deps,
    },
    {
      name: "sliding",
      title: "Sliding highlight",
      description:
        "A highlight that slides between items with a shared layoutId; no React state while moving, instant under reduced motion.",
      file: "sliding-toggle-group.tsx",
      dependencies: ["react", "motion"],
      registryDependencies: ["utils", "motion-tokens", ...deps],
      cssVars: [
        {
          name: "--toggle-group-indicator",
          default: "var(--color-primary)",
          description: "Highlight colour",
        },
      ],
      slots: [
        {
          name: "indicator",
          dataSlot: "sliding-toggle-group-indicator",
          description: "The sliding highlight",
        },
      ],
    },
  ],
} satisfies RegistryItemMeta;

export default meta;
