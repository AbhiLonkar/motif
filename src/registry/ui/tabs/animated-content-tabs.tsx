import * as React from "react";
import { motion, useReducedMotionConfig } from "motion/react";
import { cn } from "@/lib/utils";
import { duration, ease } from "@/lib/motion";
import { useMergedRefs } from "@/lib/use-merged-refs";
import { useTabsContent, type TabsContentProps } from "./tabs";

/** Horizontal travel of the incoming panel. */
const SLIDE = 24;

/**
 * Tab panel that slides + fades in from the direction of travel (moving to a later tab slides
 * in from the end side, to an earlier tab from the start side; flipped when `<Tabs dir="rtl">`).
 * Same mounting / ARIA as TabsContent. Reduced motion: instant.
 */
export function AnimatedTabsContent({
  value,
  forceMount,
  keepMounted,
  className,
  ref,
  children,
  ...props
}: TabsContentProps) {
  const reduceMotion = useReducedMotionConfig();
  const panel = useTabsContent({ value, forceMount, keepMounted });
  const mergedRef = useMergedRefs(ref, panel.props.ref);
  if (!panel.render) return null;

  const rtl = panel.ctx.dir === "rtl" ? -1 : 1;
  const offset = panel.ctx.direction * SLIDE * rtl;

  return (
    <div
      data-slot="tabs-content"
      {...panel.props}
      {...props}
      ref={mergedRef}
      className={cn(
        "min-w-0 flex-1 overflow-hidden rounded-md outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
        className,
      )}
    >
      {panel.active ? (
        <motion.div
          // Re-key per activation so the entrance replays.
          key={`${value}-${panel.ctx.direction}`}
          data-slot="animated-tabs-content-inner"
          initial={reduceMotion || offset === 0 ? false : { opacity: 0, x: offset }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ duration: duration.base, ease: ease.out }}
        >
          {children}
        </motion.div>
      ) : (
        children
      )}
    </div>
  );
}
