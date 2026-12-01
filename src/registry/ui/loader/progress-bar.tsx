import type * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { useReducedMotionConfig } from "motion/react";
import { cn } from "@/lib/utils";
import {
  LoaderKeyframes,
  dataAttr,
  loaderVariants,
  normalizeProgress,
  useLoaderPresence,
  type LoaderPresenceProps,
  type LoaderSpeed,
  type SlotClassNames,
} from "./loader";

export const progressBarVariants = cva("", {
  variants: {
    size: {
      sm: "[--progress-bar-height:0.25rem]",
      md: "[--progress-bar-height:0.5rem]",
      lg: "[--progress-bar-height:0.75rem]",
    },
  },
  defaultVariants: { size: "md" },
});

export type ProgressBarSize = NonNullable<VariantProps<typeof progressBarVariants>["size"]>;

export type ProgressBarProps = Omit<React.ComponentProps<"div">, "children"> &
  LoaderPresenceProps & {
    /**
     * Progress 0–100. Out-of-range values are clamped; `undefined`, `null` or `NaN` (unknown)
     * switch to the indeterminate mode.
     */
    value?: number | null;
    /** Force the indeterminate mode (no `aria-valuenow`) even when `value` is set. */
    indeterminate?: boolean;
    /** Sets `--progress-bar-height` (sm 0.25rem, md 0.5rem, lg 0.75rem). */
    size?: ProgressBarSize | null;
    /** Sets `--loader-speed` for the indeterminate sweep. */
    speed?: LoaderSpeed | null;
    /** Accessible name (`aria-label`) unless you pass `aria-labelledby`. Default "Loading". */
    label?: string;
    /** Class name for the moving `indicator` (the root is the track). */
    classNames?: SlotClassNames<"indicator">;
  };

const SLIDE =
  "animate-[motif-loader-slide_calc(var(--loader-speed,1s)*1.4)_var(--motion-ease-in-out,ease-in-out)_infinite]";

/**
 * Linear progress. **Determinate** (`value` 0–100): `role="progressbar"` with
 * `aria-valuenow/min/max`; the indicator slides in from the inline start (left in LTR, right
 * in RTL) with a `translate` transition. **Indeterminate** (no value, `NaN`, or
 * `indeterminate`): no `aria-valuenow`, a segment sweeps across (reversed in RTL); reduced
 * motion shows a full-width bar fading in and out instead.
 *
 * Colour: the indicator is `currentColor` and the track is `currentColor` at 15%, so
 * `className="text-primary"` recolours both; restyle the track with `bg-*` on the root.
 *
 * CSS variables: `--progress-bar-height`, `--progress-bar-value` (set inline from `value`),
 * `--loader-speed` (indeterminate sweep cycle).
 */
export function ProgressBar({
  value,
  indeterminate = false,
  size,
  speed,
  label = "Loading",
  loading,
  delay,
  minDuration,
  className,
  classNames,
  "aria-labelledby": labelledBy,
  ...props
}: ProgressBarProps) {
  const reduceMotion = useReducedMotionConfig() ?? false;
  const visible = useLoaderPresence({ loading, delay, minDuration });
  if (!visible) return null;

  const progress = indeterminate ? null : normalizeProgress(value);
  const determinate = progress !== null;
  const state = !determinate ? "indeterminate" : progress >= 100 ? "complete" : "loading";

  return (
    <div
      role="progressbar"
      aria-label={labelledBy ? undefined : label}
      aria-labelledby={labelledBy}
      aria-valuemin={determinate ? 0 : undefined}
      aria-valuemax={determinate ? 100 : undefined}
      aria-valuenow={determinate ? Math.round(progress) : undefined}
      data-slot="loader"
      data-variant="progress-bar"
      data-state={state}
      data-reduced-motion={dataAttr(reduceMotion)}
      className={cn(
        loaderVariants({ size: null, speed }),
        progressBarVariants({ size }),
        "relative block h-(--progress-bar-height) w-full min-w-0 overflow-hidden rounded-full bg-current/15",
        className,
      )}
      {...props}
    >
      <LoaderKeyframes />
      {determinate ? (
        <div
          data-slot="progress-bar-indicator"
          className={cn(
            "absolute inset-0 rounded-full bg-current",
            // Full-width indicator pushed back toward the inline start by (100 - value)%.
            "[translate:calc(var(--progress-bar-value)*1%_-_100%)_0] rtl:[translate:calc(100%_-_var(--progress-bar-value)*1%)_0]",
            !reduceMotion && "transition-[translate] duration-motion-slow ease-motion-out",
            classNames?.indicator,
          )}
          style={{ "--progress-bar-value": String(progress) } as React.CSSProperties}
        />
      ) : (
        <div
          data-slot="progress-bar-indicator"
          data-loader-anim=""
          className={cn(
            // Physical `left-0` on purpose: the sweep runs left to right and is reversed in RTL.
            "absolute inset-y-0 left-0 w-2/5 rounded-full bg-current rtl:[animation-direction:reverse]",
            SLIDE,
            reduceMotion && "w-full",
            classNames?.indicator,
          )}
        />
      )}
    </div>
  );
}
