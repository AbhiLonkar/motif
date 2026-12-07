import * as React from "react";
import { useReducedMotionConfig } from "motion/react";
import { cn } from "@/lib/utils";
import { useMergedRefs } from "@/lib/use-merged-refs";
import {
  DropdownMenuContent,
  staggerMenuItems,
  type DropdownMenuContentProps,
} from "./dropdown-menu";

export type AnimatedDropdownMenuContentProps = DropdownMenuContentProps & {
  /** Seconds between items. Default 0.025 (first 20 items only). */
  stagger?: number;
};

/**
 * DropdownMenuContent with a staggered entrance: the panel grows from the side it opened on
 * (origin follows the real, post-flip placement) and items slide in one after another. Only
 * transform / opacity animate. Reduced motion: the panel fades, items appear at once.
 */
export function AnimatedDropdownMenuContent({
  stagger = 0.025,
  className,
  ref,
  ...props
}: AnimatedDropdownMenuContentProps) {
  const reduce = useReducedMotionConfig() ?? false;
  const step = Number.isFinite(stagger) ? Math.min(Math.max(stagger, 0), 0.1) : 0.025;
  // Runs when the menu element mounts (each open); React 19 calls the returned cleanup.
  const animateRef = React.useCallback(
    (node: HTMLDivElement | null) => {
      if (!node) return;
      return staggerMenuItems(node, { step, reduce });
    },
    [step, reduce],
  );
  const mergedRef = useMergedRefs<HTMLDivElement>(ref, animateRef);
  return (
    <DropdownMenuContent
      ref={mergedRef}
      data-slot="animated-dropdown-menu-content"
      className={cn("shadow-lg", className)}
      {...props}
    />
  );
}
