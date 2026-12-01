import * as React from "react";
import { motion, useReducedMotionConfig } from "motion/react";
import { cn } from "@/lib/utils";
import { duration, ease } from "@/lib/motion";
import type { SlotClassNames } from "@/lib/compose";

export type RingProgressAvatarSlot = "ring" | "track" | "indicator";

export type RingProgressAvatarProps = React.ComponentProps<"span"> & {
  /** Progress 0–100. Non-finite values count as 0; out-of-range values are clamped. */
  value?: number;
  /** Unknown progress: a spinning arc (static full ring with reduced motion). */
  indeterminate?: boolean;
  /** Accessible name of the progressbar. Default "Progress". */
  label?: string;
  /** Class names for `ring` (the progressbar), `track` and `indicator` (SVG circles). */
  classNames?: SlotClassNames<RingProgressAvatarSlot>;
  /** Usually an `<Avatar>` (any shape works; the ring itself is circular). */
  children?: React.ReactNode;
};

/** One revolution of the indeterminate arc. */
const SPIN = duration.slow * 3;
/** Length of the indeterminate arc, as a fraction of the circle. */
const INDETERMINATE_ARC = 0.3;
const FILL = { duration: duration.slow, ease: ease.out };

/** Clamp a progress value to 0–100 (non-finite → 0). */
export function clampProgress(value: number | undefined) {
  if (value === undefined || !Number.isFinite(value)) return 0;
  return Math.min(Math.max(value, 0), 100);
}

/**
 * A circular progress / story ring around an avatar (e.g. upload progress, unseen stories at
 * 100). The ring is exposed as `role="progressbar"` with `aria-valuenow` (omitted while
 * indeterminate); the avatar inside keeps its own accessible name.
 *
 * State: `data-state="progress" | "complete" | "indeterminate"` on the root.
 *
 * CSS variables:
 * - `--ring-progress-color`: indicator colour (default `var(--color-primary)`).
 * - `--ring-progress-track`: track colour (default `var(--color-muted)`).
 * - `--ring-progress-width`: stroke width (default `3px`).
 * - `--ring-progress-gap`: space between the ring and the avatar (default `2px`).
 *
 * Slots: `ring` → `ring-progress-avatar-ring`, `track` → `ring-progress-avatar-track`,
 * `indicator` → `ring-progress-avatar-indicator`. Root: `data-slot="ring-progress-avatar"`.
 */
export function RingProgressAvatar({
  value,
  indeterminate = false,
  label = "Progress",
  className,
  classNames,
  children,
  ...props
}: RingProgressAvatarProps) {
  const reduceMotion = useReducedMotionConfig();
  const progress = clampProgress(value);
  const spinning = indeterminate && !reduceMotion;
  const pathLength = indeterminate ? (reduceMotion ? 1 : INDETERMINATE_ARC) : progress / 100;
  const state = indeterminate ? "indeterminate" : progress >= 100 ? "complete" : "progress";

  const svg = (
    <svg aria-hidden className="absolute inset-0 size-full -rotate-90 overflow-visible">
      <circle
        data-slot="ring-progress-avatar-track"
        cx="50%"
        cy="50%"
        r="46%"
        fill="none"
        className={cn(
          "stroke-(--ring-progress-track) [stroke-width:var(--ring-progress-width)] [r:calc(50%_-_var(--ring-progress-width)/2)]",
          classNames?.track,
        )}
      />
      <motion.circle
        data-slot="ring-progress-avatar-indicator"
        cx="50%"
        cy="50%"
        r="46%"
        fill="none"
        strokeLinecap="round"
        className={cn(
          "stroke-(--ring-progress-color) [stroke-width:var(--ring-progress-width)] [r:calc(50%_-_var(--ring-progress-width)/2)]",
          classNames?.indicator,
        )}
        initial={false}
        animate={{ pathLength, opacity: !indeterminate && progress === 0 ? 0 : 1 }}
        transition={reduceMotion ? { duration: 0 } : FILL}
      />
    </svg>
  );

  return (
    <span
      data-slot="ring-progress-avatar"
      data-state={state}
      className={cn(
        "[--ring-progress-color:var(--color-primary)] [--ring-progress-gap:2px] [--ring-progress-track:var(--color-muted)] [--ring-progress-width:3px]",
        "relative inline-flex shrink-0 rounded-full p-[calc(var(--ring-progress-width)_+_var(--ring-progress-gap))]",
        className,
      )}
      {...props}
    >
      {children}
      <span
        role="progressbar"
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={indeterminate ? undefined : Math.round(progress)}
        data-slot="ring-progress-avatar-ring"
        className={cn("pointer-events-none absolute inset-0", classNames?.ring)}
      >
        {spinning ? (
          <motion.span
            className="absolute inset-0"
            animate={{ rotate: 360 }}
            transition={{ duration: SPIN, ease: "linear", repeat: Infinity }}
          >
            {svg}
          </motion.span>
        ) : (
          svg
        )}
      </span>
    </span>
  );
}
