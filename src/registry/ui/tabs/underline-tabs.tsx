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

/** TabsList with a bottom border (inline-start border when vertical). */
export function UnderlineTabsList({ className, ...props }: TabsListProps) {
  return (
    <TabsList
      className={cn(
        "gap-1 border-border data-[orientation=horizontal]:border-b data-[orientation=vertical]:border-s",
        className,
      )}
      {...props}
    />
  );
}

/**
 * Tab with an animated sliding underline. The indicator lives inside the active tab
 * (absolutely positioned), so it follows resizes and font loading by construction; switching
 * tabs animates it with a per-Tabs shared layout id. Reduced motion: it jumps.
 *
 * CSS variables: `--tabs-indicator` (default `var(--color-primary)`), `--tabs-indicator-size`
 * (default 2px).
 */
export function UnderlineTabsTrigger({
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
  const vertical = trigger.ctx.orientation === "vertical";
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
        "[--tabs-indicator-size:2px] [--tabs-indicator:var(--color-primary)]",
        tabsTriggerClassName,
        "rounded-sm hover:bg-accent/60",
        className,
      )}
    >
      {children}
      {trigger.selected && (
        <motion.span
          aria-hidden
          layoutId={`${trigger.ctx.baseId}-underline`}
          data-slot="underline-tabs-indicator"
          transition={reduceMotion ? { duration: 0 } : spring.snappy}
          className={cn(
            "absolute rounded-full bg-(--tabs-indicator)",
            vertical
              ? "inset-y-1 -start-px w-(--tabs-indicator-size)"
              : "inset-x-1 -bottom-px h-(--tabs-indicator-size)",
          )}
        />
      )}
    </button>
  );
}
