import * as React from "react";
import { cn } from "@/lib/utils";
import { useMediaQuery } from "@/lib/use-media-query";
import { useMergedRefs } from "@/lib/use-merged-refs";
import {
  Tabs,
  TabsList,
  tabsTriggerClassName,
  useTabsTrigger,
  type TabsListProps,
  type TabsProps,
  type TabsTriggerProps,
} from "./tabs";

/** Tailwind `md` breakpoint. */
const MD_QUERY = "(min-width: 48rem)";

export type VerticalTabsProps = Omit<TabsProps, "orientation">;

/**
 * Settings-page tabs: a vertical sidebar from `md` up. Below `md` the same tabs become a
 * horizontal, scrollable tablist above the panel. The ARIA orientation (and therefore the
 * arrow keys: ↑/↓ on desktop, ←/→ on mobile) follows the layout, so it is never misleading.
 */
export function VerticalTabs({ className, ...props }: VerticalTabsProps) {
  const desktop = useMediaQuery(MD_QUERY);
  return (
    <Tabs
      orientation={desktop ? "vertical" : "horizontal"}
      className={cn("w-full md:gap-6", className)}
      {...props}
    />
  );
}

/** Sidebar list (full-width items on desktop). */
export function VerticalTabsList({ className, ...props }: TabsListProps) {
  return (
    <TabsList
      className={cn(
        "gap-1 data-[orientation=vertical]:w-56 data-[orientation=vertical]:shrink-0",
        className,
      )}
      {...props}
    />
  );
}

/** Sidebar item with an inline-start accent bar when active. */
export function VerticalTabsTrigger({
  value,
  disabled,
  className,
  ref,
  onClick,
  onFocus,
  ...props
}: TabsTriggerProps) {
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
        tabsTriggerClassName,
        "data-[orientation=vertical]:w-full data-[orientation=vertical]:justify-start data-[orientation=vertical]:text-start",
        "hover:bg-accent/60 data-[state=active]:bg-accent data-[state=active]:text-accent-foreground",
        "data-[orientation=vertical]:before:absolute data-[orientation=vertical]:before:inset-y-1.5 data-[orientation=vertical]:before:start-0 data-[orientation=vertical]:before:w-0.5 data-[orientation=vertical]:before:rounded-full data-[orientation=vertical]:data-[state=active]:before:bg-primary",
        className,
      )}
    />
  );
}
