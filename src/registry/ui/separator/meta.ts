import type { RegistryItemMeta, RegistrySlot } from "@/registry/types";

const baseSlots: RegistrySlot[] = [
  {
    name: "root",
    dataSlot: "separator",
    description: "Root (role none or separator, data-orientation, data-align when labelled)",
  },
  {
    name: "line",
    dataSlot: "separator-line",
    description: "Each line segment (classNames.line; data-position full | leading | trailing)",
  },
  {
    name: "label",
    dataSlot: "separator-label",
    description: "Text or icon between the lines (classNames.label)",
  },
];

const variantDeps = ["utils", "separator/default"];

export const meta = {
  name: "separator",
  title: "Separators",
  description:
    "Horizontal and vertical rules, decorative or semantic, with optional text or icon labels that wrap safely and flip in RTL, plus dashed, dotted, gradient-fade, scroll-drawn, glowing and ornament variants.",
  category: "ui",
  variants: [
    {
      name: "default",
      title: "Separator",
      description:
        "Horizontal / vertical rule that stretches in flex and grid containers. Decorative by default (role=none); decorative={false} gives role=separator + aria-orientation. Optional label at start, center or end (logical, RTL-aware) that wraps on narrow screens. Thickness, colour, spacing and label gap via CSS variables.",
      file: "separator.tsx",
      dependencies: ["react", "class-variance-authority"],
      registryDependencies: ["utils", "compose"],
      cssVars: [
        {
          name: "--separator-thickness",
          default: "1px (fallback; not declared)",
          description: "Line thickness. Read with a fallback, so it can be set on any ancestor",
        },
        {
          name: "--separator-color",
          default: "var(--color-border) (fallback; not declared)",
          description: "Line colour",
        },
        {
          name: "--separator-spacing",
          default: "0px (fallback; not declared)",
          description: "Margin on both sides across the line (block axis when horizontal)",
        },
        {
          name: "--separator-label-gap",
          default: "0.75rem (fallback; not declared)",
          description: "Space between the label and the lines",
        },
      ],
      slots: baseSlots,
    },
    {
      name: "dashed",
      title: "Dashed",
      description:
        "Dashes drawn with a repeating gradient, so dash and gap lengths are exact and tunable.",
      file: "dashed-separator.tsx",
      dependencies: [],
      registryDependencies: variantDeps,
      cssVars: [
        { name: "--separator-dash", default: "6px", description: "Dash length" },
        { name: "--separator-gap", default: "4px", description: "Gap between dashes" },
        {
          name: "--separator-color",
          default: "var(--color-border) (fallback)",
          description: "Dash colour",
        },
      ],
      slots: baseSlots,
    },
    {
      name: "dotted",
      title: "Dotted",
      description:
        "Truly round dots from radial-gradient tiles; --separator-thickness is the dot diameter (2px here).",
      file: "dotted-separator.tsx",
      dependencies: [],
      registryDependencies: variantDeps,
      cssVars: [
        { name: "--separator-dot-gap", default: "4px", description: "Space between dots" },
        {
          name: "--separator-thickness",
          default: "2px (fallback)",
          description: "Dot diameter",
        },
        {
          name: "--separator-color",
          default: "var(--color-border) (fallback)",
          description: "Dot colour",
        },
      ],
      slots: baseSlots,
    },
    {
      name: "gradient-fade",
      title: "Gradient Fade",
      description:
        "Fades out at both ends; with a label each line fades away from it, mirrored in RTL.",
      file: "gradient-fade-separator.tsx",
      dependencies: [],
      registryDependencies: variantDeps,
      cssVars: [
        {
          name: "--separator-color",
          default: "var(--color-border) (fallback)",
          description: "Colour at the solid end of the fade",
        },
      ],
      slots: baseSlots,
    },
    {
      name: "animated-draw",
      title: "Animated Draw",
      description:
        "Draws in from the inline start when scrolled into view (useInView, once by default); with a label the lines draw in sequence around it. RTL-aware; drawn immediately with reduced motion.",
      file: "animated-draw-separator.tsx",
      dependencies: ["motion"],
      registryDependencies: [...variantDeps, "use-in-view", "use-merged-refs"],
      cssVars: [
        {
          name: "--separator-draw-duration",
          default: "calc(var(--motion-duration-slow) * 2)",
          description: "Draw time per line; the trailing line starts halfway through",
        },
      ],
      slots: baseSlots,
    },
    {
      name: "glow",
      title: "Glow",
      description:
        "A primary-tinted rule with a soft box-shadow glow; static, so nothing to reduce.",
      file: "glow-separator.tsx",
      dependencies: [],
      registryDependencies: variantDeps,
      cssVars: [
        {
          name: "--separator-color",
          default: "color-mix(in oklab, var(--color-primary) 70%, transparent)",
          description: "Line colour",
        },
        {
          name: "--separator-glow-color",
          default: "color-mix(in oklab, var(--color-primary) 45%, transparent)",
          description: "Glow colour",
        },
        { name: "--separator-glow-blur", default: "10px", description: "Glow blur radius" },
        { name: "--separator-glow-spread", default: "1px", description: "Glow spread" },
      ],
      slots: baseSlots,
    },
    {
      name: "ornament",
      title: "Ornament",
      description:
        "An icon (lucide Sparkle by default) between lines that fade away from it; decorative icon, aria-label when semantic.",
      file: "ornament-separator.tsx",
      dependencies: ["react", "lucide-react"],
      registryDependencies: variantDeps,
      cssVars: [
        {
          name: "--separator-ornament-color",
          default: "var(--color-primary)",
          description: "Icon colour",
        },
        {
          name: "--separator-color",
          default: "var(--color-border) (fallback)",
          description: "Colour at the solid end of each line",
        },
      ],
      slots: [
        ...baseSlots,
        {
          name: "icon",
          dataSlot: "ornament-separator-icon",
          description: "Wrapper around the ornament icon",
        },
      ],
    },
  ],
} satisfies RegistryItemMeta;

export default meta;
