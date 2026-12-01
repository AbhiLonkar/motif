import * as React from "react";
import { animate, useReducedMotionConfig } from "motion/react";
import { cn } from "@/lib/utils";
import { duration } from "@/lib/motion";
import { useMergedRefs } from "@/lib/use-merged-refs";
import { Card, type CardProps } from "./card";

export type GradientBorderCardProps = Omit<CardProps, "variant"> & {
  /** Seconds for one full lap of the light. Non-finite or <= 0 falls back to the default. */
  lapDuration?: number;
};

const DEFAULT_LAP = duration.slow * 15;

/**
 * A card whose border carries a beam of primary light travelling around it. The border is
 * painted with layered backgrounds (padding-box surface over a border-box conic gradient), so
 * any radius works and media inside never covers it. The angle is a CSS variable animated by
 * motion. Static gradient border with reduced motion, and while disabled or loading.
 *
 * CSS variables (override with a className like `[--gradient-border-width:2px]` or `style`):
 * - `--gradient-border-color`: leading colour of the beam (default `var(--color-primary)`).
 * - `--gradient-border-color-to`: trailing colour (default `var(--color-accent-foreground)`).
 * - `--gradient-border-width`: border thickness (default `1px`).
 * - `--gradient-border-surface`: fill inside the border (default `var(--color-card)`).
 *
 * All Card parts work inside.
 */
export function GradientBorderCard({
  className,
  lapDuration = DEFAULT_LAP,
  disabled,
  loading,
  ref,
  ...props
}: GradientBorderCardProps) {
  const reduceMotion = useReducedMotionConfig();
  const spinning = !reduceMotion && !disabled && !loading;
  const lap = Number.isFinite(lapDuration) && lapDuration > 0 ? lapDuration : DEFAULT_LAP;
  const local = React.useRef<HTMLDivElement>(null);
  const mergedRef = useMergedRefs(local, ref);

  React.useEffect(() => {
    const node = local.current;
    if (!node || !spinning) return;
    const controls = animate(
      node,
      { "--gradient-border-angle": ["0deg", "360deg"] },
      { duration: lap, ease: "linear", repeat: Infinity },
    );
    return () => {
      controls.stop();
      node.style.removeProperty("--gradient-border-angle");
    };
  }, [spinning, lap]);

  return (
    <Card
      variant={null}
      className={cn(
        "[--gradient-border-angle:0deg] [--gradient-border-color-to:var(--color-accent-foreground)] [--gradient-border-color:var(--color-primary)] [--gradient-border-surface:var(--color-card)] [--gradient-border-width:1px]",
        "border-(length:--gradient-border-width) border-transparent shadow-xs",
        spinning
          ? "[background:linear-gradient(var(--gradient-border-surface),var(--gradient-border-surface))_padding-box,conic-gradient(from_var(--gradient-border-angle),transparent_0deg,transparent_230deg,var(--gradient-border-color)_310deg,var(--gradient-border-color-to)_345deg,transparent_360deg)_border-box,linear-gradient(var(--color-border),var(--color-border))_border-box]"
          : "[background:linear-gradient(var(--gradient-border-surface),var(--gradient-border-surface))_padding-box,linear-gradient(135deg,var(--gradient-border-color),color-mix(in_oklab,var(--gradient-border-color)_25%,var(--color-border)),var(--gradient-border-color-to))_border-box]",
        className,
      )}
      disabled={disabled}
      loading={loading}
      {...props}
      ref={mergedRef}
    />
  );
}
