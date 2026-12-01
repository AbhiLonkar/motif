import * as React from "react";
import { motion, useReducedMotionConfig } from "motion/react";
import { cn } from "@/lib/utils";
import { spring } from "@/lib/motion";
import { useMergedRefs } from "@/lib/use-merged-refs";
import {
  TabsList,
  tabsTriggerClassName,
  useTabsTrigger,
  type TabsListProps,
  type TabsTriggerProps,
} from "./tabs";

/** Segmented-control track. */
export function PillTabsList({ className, ...props }: TabsListProps) {
  return (
    <TabsList
      className={cn(
        "w-fit max-w-full gap-1 rounded-lg bg-muted p-1 data-[orientation=vertical]:w-auto",
        className,
      )}
      {...props}
    />
  );
}

/**
 * Segment whose background pill slides to the active tab (per-Tabs shared layout id).
 * Reduced motion: the pill jumps.
 *
 * CSS variable: `--tabs-pill` (default `var(--color-background)`).
 */
export function PillTabsTrigger({
  value,
  disabled,
  className,
  children,
  ref,
  onClick,
  onFocus,
  ...props
}: TabsTriggerProps) {
  const reduceMotion = useReducedMotionConfig();
  const trigger = useTabsTrigger({ value, disabled });
  const mergedRef = useMergedRefs(ref, trigger.props.ref);
  return (
    <button
      data-slot="tabs-trigger"
      {...trigger.props}
      {...props}
      ref={mergedRef}
      onFocus={(event) => {
        onFocus?.(event);
        trigger.props.onFocus?.();
      }}
      onClick={(event) => {
        onClick?.(event);
        if (!event.defaultPrevented) trigger.props.onClick();
      }}
      className={cn(
        "[--tabs-pill:var(--color-background)]",
        tabsTriggerClassName,
        "isolate",
        className,
      )}
    >
      {trigger.selected && (
        <motion.span
          aria-hidden
          layoutId={`${trigger.ctx.baseId}-pill`}
          data-slot="pill-tabs-pill"
          transition={reduceMotion ? { duration: 0 } : spring.snappy}
          className="absolute inset-0 -z-10 rounded-[inherit] bg-(--tabs-pill) shadow-xs"
        />
      )}
      {children}
    </button>
  );
}
