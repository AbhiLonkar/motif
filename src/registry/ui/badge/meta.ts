import type { RegistryCssVar, RegistryItemMeta, RegistrySlot } from "@/registry/types";

const animated = ["utils", "motion-tokens", "badge/default"];

/** Variables every badge gets from badgeVariants (declared in badge.tsx). */
const baseCssVars: RegistryCssVar[] = [
  {
    name: "--badge-height",
    default: "per size: sm 1.125rem, md 1.375rem, lg 1.75rem",
    description: "Badge height (also the minimum width of CountBadge)",
  },
  {
    name: "--badge-px",
    default: "per size: sm 0.375rem, md 0.5rem, lg 0.75rem",
    description: "Horizontal padding",
  },
  {
    name: "--badge-radius",
    default: "calc(var(--radius) * 2)",
    description: "Corner radius (a pill at the default --radius; square under radius 0)",
  },
  { name: "--badge-dot-size", default: "0.375rem", description: "Status dot diameter" },
  { name: "--badge-dot-color", default: "currentColor", description: "Status dot colour" },
];

/** Slots every badge gets from BadgeContent. */
const contentSlots: RegistrySlot[] = [
  { name: "dot", dataSlot: "badge-dot", description: "Leading status dot" },
  { name: "icon", dataSlot: "badge-icon", description: "Leading icon wrapper" },
  { name: "label", dataSlot: "badge-label", description: "Text label (truncates)" },
  { name: "remove", dataSlot: "badge-remove", description: "Remove button (when onRemove is set)" },
];

export const meta = {
  name: "badge",
  title: "Badges",
  description:
    "A base Badge with seven variants (including success, warning and info), three sizes, icon / dot slots and accessible removal, plus animated variants and a tag-ready BadgeList.",
  category: "ui",
  variants: [
    {
      name: "default",
      title: "Badge",
      description:
        "The base badge: seven variants, three sizes, a leading icon or status dot, truncating labels, an optional keyboard-accessible remove button and an AnimatePresence-ready exit.",
      file: "badge.tsx",
      dependencies: ["react", "motion", "class-variance-authority", "lucide-react"],
      registryDependencies: ["utils", "motion-tokens", "compose"],
      cssVars: baseCssVars,
      slots: contentSlots,
    },
    {
      name: "pulse",
      title: "Pulse",
      description:
        "A status dot that pings on a loop, for live or online states. Static with reduced motion or while disabled.",
      file: "pulse-badge.tsx",
      dependencies: ["react", "motion"],
      registryDependencies: animated,
      cssVars: [
        {
          name: "--pulse-color",
          default: "currentColor (solid variants) / var(--color-success) (secondary, outline)",
          description: "Dot and ping colour",
        },
      ],
      slots: [
        ...contentSlots,
        { name: "ping", dataSlot: "pulse-badge-ping", description: "The expanding ring" },
      ],
    },
    {
      name: "count",
      title: "Count",
      description:
        "A numeric badge whose value rolls on change, capped with max (99+), hidden at zero unless showZero, robust to invalid numbers, with a debounced polite announcement.",
      file: "count-badge.tsx",
      dependencies: ["react", "motion"],
      registryDependencies: animated,
      slots: [
        {
          name: "value",
          dataSlot: "count-badge-value",
          description: "Clipping box of the rolling number",
        },
        {
          name: "status",
          dataSlot: "count-badge-status",
          description: "Visually hidden polite live region with the accessible label",
        },
      ],
    },
    {
      name: "shine",
      title: "Shine",
      description:
        "A subtle sheen sweeps across the badge on hover or keyboard focus, or on a loop.",
      file: "shine-badge.tsx",
      dependencies: ["react", "motion"],
      registryDependencies: animated,
      cssVars: [
        {
          name: "--shine-color",
          default: "background at 55% (light) / foreground at 40% (dark)",
          description: "Sheen colour",
        },
        { name: "--shine-width", default: "60%", description: "Width of the sheen band" },
      ],
      slots: [
        ...contentSlots,
        { name: "sweep", dataSlot: "shine-badge-sweep", description: "The moving sheen" },
      ],
    },
    {
      name: "list",
      title: "Badge List",
      description:
        "A wrapping, tag-input-ready list of removable badges: controlled or uncontrolled, focus moves to the next or previous badge (or a fallback) after a removal, which is announced.",
      file: "badge-list.tsx",
      dependencies: ["react", "motion"],
      registryDependencies: ["utils", "use-controllable-state", "use-merged-refs", "badge/default"],
      slots: [
        { name: "item", dataSlot: "badge-list-item", description: "Each list item" },
        { name: "badge", dataSlot: "badge", description: "Each badge" },
        { name: "empty", dataSlot: "badge-list-empty", description: "Empty-state content" },
        {
          name: "status",
          dataSlot: "badge-list-status",
          description: "Visually hidden polite live region announcing removals",
        },
      ],
    },
  ],
} satisfies RegistryItemMeta;

export default meta;
