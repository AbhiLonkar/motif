import { cn } from "@/lib/utils";
import { useMediaQuery } from "@/lib/use-media-query";
import { Dock, type DockProps } from "./dock";

export type SidebarDockProps = Omit<DockProps, "orientation" | "labels"> & {
  /** Media query from which the dock is a vertical sidebar. Default md (48rem). */
  sidebarQuery?: string;
};

/**
 * A vertical icon sidebar whose labels slide out next to the icons while the dock is hovered
 * or has keyboard focus; below `md` it becomes a horizontal bottom tab bar with labels under
 * the icons. Works in toolbar or nav mode.
 */
export function SidebarDock({
  sidebarQuery = "(min-width: 48rem)",
  className,
  ...props
}: SidebarDockProps) {
  const wide = useMediaQuery(sidebarQuery);
  return (
    <Dock
      orientation={wide ? "vertical" : "horizontal"}
      labels={wide ? "expand" : "below"}
      className={cn(!wide && "[--dock-item-size:3.25rem]", className)}
      {...props}
    />
  );
}
