import { cn } from "@/lib/utils";
import { Dock, type DockProps } from "./dock";

export type FloatingGlassDockProps = DockProps;

/**
 * A blurred, translucent pill fixed to the bottom of the viewport (safe-area aware). Where
 * `backdrop-filter` isn't supported, the pill falls back to an almost opaque background so
 * icons stay readable. Pass `position="inline"` to place it in the flow (e.g. a demo).
 *
 * CSS variable: `--glass-opacity` (55%: background opacity when blur is supported).
 */
export function FloatingGlassDock({
  position = "bottom",
  magnification = 1.4,
  classNames,
  className,
  ...props
}: FloatingGlassDockProps) {
  return (
    <Dock
      position={position}
      magnification={magnification}
      className={cn("[--dock-radius:9999px] [--glass-opacity:55%]", className)}
      classNames={{
        ...classNames,
        background: cn(
          "border-border/60 bg-background/95 shadow-xl",
          "supports-[backdrop-filter]:bg-background/(--glass-opacity) supports-[backdrop-filter]:backdrop-blur-xl supports-[backdrop-filter]:backdrop-saturate-150",
          classNames?.background,
        ),
      }}
      {...props}
    />
  );
}
