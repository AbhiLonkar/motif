import * as React from "react";
import { motion, useReducedMotionConfig } from "motion/react";
import { cn } from "@/lib/utils";
import { spring } from "@/lib/motion";
import { ToggleGroup, type SingleToggleGroupProps } from "./toggle-group";

export type SlidingToggleGroupProps = Omit<SingleToggleGroupProps, "type" | "indicator">;

/**
 * Single-select group with a highlight that slides between items (a shared `layoutId`, so it
 * follows resizes and RTL and writes no React state while moving). Compose with
 * `<ToggleGroupItem>` children. Reduced motion: the highlight jumps.
 */
export function SlidingToggleGroup({ className, ...props }: SlidingToggleGroupProps) {
  const reduceMotion = useReducedMotionConfig();
  const layoutId = React.useId();
  return (
    <ToggleGroup
      {...props}
      type="single"
      className={cn(
        "[--toggle-group-indicator:var(--color-primary)] [--toggle-group-selected-bg:transparent] [--toggle-group-selected-fg:var(--color-primary-foreground)] data-[orientation=vertical]:items-stretch",
        className,
      )}
      indicator={
        <motion.span
          layoutId={layoutId}
          aria-hidden="true"
          data-slot="sliding-toggle-group-indicator"
          className="absolute inset-0 -z-10 rounded-md bg-(--toggle-group-indicator) shadow-sm"
          transition={reduceMotion ? { duration: 0 } : spring.snappy}
        />
      }
    />
  );
}
