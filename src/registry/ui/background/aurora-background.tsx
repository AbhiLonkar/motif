import type * as React from "react";
import { cn } from "@/lib/utils";
import {
  BackgroundLayer,
  animationDuration,
  useBackgroundState,
  type BackgroundProps,
  type SlotClassNames,
} from "./background";

export type AuroraBackgroundSlot = "blob";

export type AuroraBackgroundProps = BackgroundProps & {
  /** Class names for each `blob`. */
  classNames?: SlotClassNames<AuroraBackgroundSlot>;
};

/** One drift cycle at speed 1: `--motion-duration-slow` × 50 = 20s. */
const DRIFT_CYCLE = 50;

/**
 * Blob layout (logical start offsets, so RTL mirrors it). Each blob drifts along its own path
 * (`--bg-drift-x/y`), at its own pace, offset in phase by a negative delay.
 */
const BLOBS = [
  {
    color: "var(--aurora-color-1)",
    top: "-20%",
    start: "-10%",
    scale: 1,
    dx: "18%",
    dy: "14%",
    pace: 1,
    phase: 0,
  },
  {
    color: "var(--aurora-color-2)",
    top: "10%",
    start: "45%",
    scale: 0.85,
    dx: "-16%",
    dy: "12%",
    pace: 1.3,
    phase: 0.35,
  },
  {
    color: "var(--aurora-color-3)",
    top: "40%",
    start: "0%",
    scale: 0.75,
    dx: "14%",
    dy: "-16%",
    pace: 0.9,
    phase: 0.6,
  },
  {
    color: "var(--aurora-color-1)",
    top: "45%",
    start: "60%",
    scale: 0.65,
    dx: "-12%",
    dy: "-10%",
    pace: 1.15,
    phase: 0.2,
  },
] as const;

/**
 * Soft, blurred colour blobs drifting slowly (a gradient mesh). The blur is static on each blob
 * (painted once, then composited); only `transform` animates, via the family's CSS keyframes.
 * Pauses offscreen; reduced motion shows the blobs still at their rest positions.
 *
 * CSS variables:
 * - `--aurora-color-1` / `-2` / `-3`: blob colours (default primary, accent-foreground, info).
 * - `--aurora-blob-size`: largest blob width as a % of the layer (default `60%`).
 * - `--aurora-blur`: static blur radius (default `40px`).
 * - `--bg-density` scales every blob; `--bg-speed` speeds up the drift.
 * - `--bg-opacity` (default `0.3`, keeps muted body text at AA over the brightest spot).
 */
export function AuroraBackground({
  paused,
  fixed,
  className,
  classNames,
  ...props
}: AuroraBackgroundProps) {
  const state = useBackgroundState({ paused, fixed });

  return (
    <BackgroundLayer
      variant="aurora"
      state={state}
      fixed={fixed}
      className={cn(
        "[--aurora-blob-size:60%] [--aurora-blur:40px] [--bg-opacity:0.3]",
        "[--aurora-color-1:var(--color-primary)] [--aurora-color-2:var(--color-accent-foreground)] [--aurora-color-3:var(--color-info)]",
        className,
      )}
      {...props}
    >
      {BLOBS.map((blob, i) => {
        const duration = animationDuration(DRIFT_CYCLE * blob.pace);
        return (
          <div
            key={i}
            data-slot="aurora-background-blob"
            data-bg-anim="drift"
            className={cn(
              "absolute aspect-square rounded-full will-change-transform",
              classNames?.blob,
            )}
            style={
              {
                top: blob.top,
                insetInlineStart: blob.start,
                width: `calc(var(--aurora-blob-size) * var(--bg-density) * ${blob.scale})`,
                backgroundImage: `radial-gradient(circle at center,${blob.color} 0%,transparent 65%)`,
                filter: "blur(var(--aurora-blur))",
                "--bg-drift-x": blob.dx,
                "--bg-drift-y": blob.dy,
                "--bg-anim-duration": duration,
                "--bg-anim-delay": `calc(${duration} * -${blob.phase})`,
              } as React.CSSProperties
            }
          />
        );
      })}
    </BackgroundLayer>
  );
}
