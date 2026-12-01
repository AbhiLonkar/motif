import { cn } from "@/lib/utils";
import { Dock, type DockProps } from "./dock";

export type MagnifyDockProps = DockProps;

/**
 * The classic macOS dock: icons magnify with pointer distance (default 1.8× over 140px) and
 * push their neighbours apart; keyboard focus magnifies too. Translucent tray with a soft
 * shadow. Touch devices get plain ≥ 44px targets with press feedback.
 */
export function MagnifyDock({
  magnification = 1.8,
  classNames,
  className,
  ...props
}: MagnifyDockProps) {
  return (
    <Dock
      magnification={magnification}
      className={cn("[--dock-padding:0.5rem] [--dock-radius:1.5rem]", className)}
      classNames={{
        ...classNames,
        background: cn(
          "bg-muted/70 supports-[backdrop-filter]:bg-muted/50 supports-[backdrop-filter]:backdrop-blur-md",
          classNames?.background,
        ),
      }}
      {...props}
    />
  );
}
