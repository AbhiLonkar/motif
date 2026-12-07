import type { RegistryItemMeta } from "@/registry/types";

const base = ["utils", "dock/default"];

export const meta = {
  name: "dock",
  title: "Dock",
  description:
    "Icon dock as an APG toolbar (one tab stop, arrow keys) or a nav list (aria-current), with transform-only magnification, overflow handling, badges, running indicators and six variants.",
  category: "ui",
  variants: [
    {
      name: "default",
      title: "Dock",
      description:
        "Compound dock: Dock, DockItem, DockIcon, DockLabel, DockSeparator, DockIndicator, DockBadge. Toolbar or nav mode, horizontal / vertical, inline or fixed (safe-area aware), pointer + keyboard magnification without re-renders, scroll or “More” overflow.",
      file: "dock.tsx",
      dependencies: ["react", "motion", "lucide-react"],
      registryDependencies: [
        "utils",
        "motion-tokens",
        "compose",
        "use-merged-refs",
        "use-animation-frame",
        "use-pointer",
        "use-media-query",
        "use-roving-focus",
        "tooltip-core",
        "menu",
      ],
      cssVars: [
        { name: "--dock-item-size", default: "2.75rem", description: "Item size (≥ 44px)" },
        { name: "--dock-icon-size", default: "1.375rem", description: "Icon size" },
        { name: "--dock-gap", default: "0.375rem", description: "Space between items" },
        { name: "--dock-padding", default: "0.375rem", description: "Tray padding" },
        { name: "--dock-radius", default: "1.25rem", description: "Tray corner radius" },
        {
          name: "--dock-indicator",
          default: "var(--color-primary)",
          description: "Running indicator colour",
        },
      ],
      slots: [
        { name: "background", dataSlot: "dock-background", description: "Tray background" },
        { name: "list", dataSlot: "dock-list", description: "Item list" },
        { name: "more", dataSlot: "dock-more", description: "“More” overflow item" },
        { name: "item", dataSlot: "dock-item", description: "Item wrapper" },
        { name: "control", dataSlot: "dock-item-control", description: "Button / link" },
        {
          name: "label",
          dataSlot: "dock-label",
          description: "Tooltip label (floating, tooltip layer) / expanding label",
        },
        { name: "icon", dataSlot: "dock-icon", description: "Icon wrapper" },
        { name: "badge", dataSlot: "dock-badge", description: "Count badge" },
        { name: "indicator", dataSlot: "dock-indicator", description: "Running dot" },
        { name: "separator", dataSlot: "dock-separator", description: "Divider" },
      ],
    },
    {
      name: "magnify",
      title: "Magnify",
      description: "Classic macOS dock: 1.8× magnification, translucent tray.",
      file: "magnify-dock.tsx",
      dependencies: [],
      registryDependencies: base,
    },
    {
      name: "floating-glass",
      title: "Floating glass",
      description:
        "Blurred translucent pill fixed to the bottom (safe-area aware), opaque fallback without backdrop-filter.",
      file: "floating-glass-dock.tsx",
      dependencies: [],
      registryDependencies: base,
      cssVars: [
        {
          name: "--glass-opacity",
          default: "55%",
          description: "Background opacity when blur is supported",
        },
      ],
    },
    {
      name: "sidebar",
      title: "Sidebar",
      description:
        "Vertical icon sidebar whose labels slide out on hover / focus; a bottom tab bar below md.",
      file: "sidebar-dock.tsx",
      dependencies: [],
      registryDependencies: [...base, "use-media-query"],
    },
    {
      name: "tab-bar",
      title: "Mobile tab bar",
      description:
        "Nav-mode bottom tab bar with labels under icons and an active pill that slides (shared layout), safe-area aware.",
      file: "tab-bar-dock.tsx",
      dependencies: ["motion"],
      registryDependencies: [...base, "motion-tokens"],
      slots: [
        {
          name: "indicator",
          dataSlot: "tab-bar-dock-indicator",
          description: "Sliding active pill",
        },
      ],
    },
    {
      name: "expandable",
      title: "Expandable",
      description:
        "An item morphs the dock into a panel (layout animation); Escape / close returns focus to the trigger.",
      file: "expandable-dock.tsx",
      dependencies: ["react", "motion", "lucide-react"],
      registryDependencies: [...base, "motion-tokens", "use-controllable-state"],
      slots: [
        { name: "root", dataSlot: "expandable-dock", description: "Morphing shell" },
        { name: "panel", dataSlot: "expandable-dock-panel", description: "Open panel" },
        { name: "items", dataSlot: "expandable-dock-items", description: "Dock wrapper" },
      ],
    },
    {
      name: "reorderable",
      title: "Reorderable",
      description:
        "Drag to reorder (motion Reorder) or use the keyboard (Space, arrows, Space / Escape) with polite announcements; onReorder.",
      file: "reorderable-dock.tsx",
      dependencies: ["react", "motion"],
      registryDependencies: [...base, "compose", "use-controllable-state", "use-roving-focus"],
      slots: [
        {
          name: "background",
          dataSlot: "reorderable-dock-background",
          description: "Tray background",
        },
        { name: "list", dataSlot: "reorderable-dock-list", description: "Reorder group" },
        { name: "item", dataSlot: "reorderable-dock-item", description: "Reorder item" },
        { name: "status", dataSlot: "reorderable-dock-status", description: "Live region" },
      ],
    },
  ],
} satisfies RegistryItemMeta;

export default meta;
