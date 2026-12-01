import { motion } from "motion/react";
import { cn } from "@/lib/utils";
import { spring } from "@/lib/motion";
import { Dock, DockItem, useDock, type DockItemProps, type DockProps } from "./dock";

export type TabBarDockProps = Omit<DockProps, "mode" | "orientation" | "labels" | "magnification">;

/**
 * A mobile bottom tab bar (nav mode, 4–5 links): icons with labels underneath, an active pill
 * that slides between tabs (shared layout per instance), safe-area padding. Use
 * `<TabBarDockItem>` for the links. `position="bottom"` fixes it to the viewport.
 */
export function TabBarDock({ className, classNames, ...props }: TabBarDockProps) {
  return (
    <Dock
      mode="nav"
      labels="below"
      className={cn(
        "[--dock-gap:0.25rem] [--dock-item-size:3.5rem] [--dock-radius:1.25rem]",
        "data-[position=bottom]:pb-[env(safe-area-inset-bottom)]",
        className,
      )}
      classNames={{ ...classNames, list: cn("w-full justify-around", classNames?.list) }}
      {...props}
    />
  );
}

export type TabBarDockItemProps = DockItemProps;

/** A tab bar link; the active one carries the sliding indicator. */
export function TabBarDockItem({ active, children, ...props }: TabBarDockItemProps) {
  const dock = useDock();
  return (
    <DockItem active={active} labelMode="below" className="w-16" {...props}>
      {active && (
        <motion.span
          aria-hidden
          layoutId={`${dock.baseId}-tab-indicator`}
          transition={dock.reduceMotion ? { duration: 0 } : spring.snappy}
          data-slot="tab-bar-dock-indicator"
          className="absolute inset-0 -z-10 rounded-[calc(var(--dock-radius)-var(--dock-padding))] bg-primary/12"
        />
      )}
      {children}
    </DockItem>
  );
}
