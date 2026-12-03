import type { RegistryItemMeta } from "@/registry/types";

export const meta = {
  name: "tooltip",
  title: "Tooltip",
  description:
    "APG Tooltip that meets WCAG 1.4.13: hover (with delay) and keyboard focus, hoverable and persistent, Escape closes only the tooltip, skip-delay groups via TooltipProvider, description or label mode, disabled-button wrapper, opt-in long press on touch.",
  category: "ui",
  variants: [
    {
      name: "default",
      title: "Tooltip",
      description:
        "Tooltip, TooltipTrigger, TooltipContent, TooltipProvider, useTooltipTrigger. Description mode wires aria-describedby to an always-rendered hidden copy; label mode sets aria-label and hides the visible bubble from assistive tech. Collision-aware placement, optional arrow, wraps at --tooltip-max-width.",
      file: "tooltip.tsx",
      dependencies: ["react"],
      registryDependencies: ["utils", "compose", "use-merged-refs", "tooltip-core"],
      cssVars: [
        {
          name: "--tooltip-bg",
          default: "var(--color-foreground)",
          description: "Bubble and arrow background (text uses the background token)",
        },
        { name: "--tooltip-max-width", default: "16rem", description: "Wrap width" },
      ],
      slots: [
        { name: "content", dataSlot: "tooltip-content", description: "The tooltip bubble" },
        { name: "arrow", dataSlot: "floating-arrow", description: "Arrow (when `arrow` is set)" },
        {
          name: "description",
          dataSlot: "tooltip-description",
          description: "Hidden copy referenced by aria-describedby",
        },
        {
          name: "wrapper",
          dataSlot: "tooltip-trigger-wrapper",
          description: "Focusable wrapper around a disabled trigger",
        },
      ],
    },
  ],
} satisfies RegistryItemMeta;

export default meta;
