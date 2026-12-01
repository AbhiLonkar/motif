import type * as React from "react";
import { cn } from "@/lib/utils";
import {
  BackgroundLayer,
  animationDuration,
  clampNumber,
  useBackgroundState,
  type BackgroundProps,
  type SlotClassNames,
} from "./background";

export type BeamsBackgroundSlot = "track" | "beam";

export type BeamsBackgroundProps = BackgroundProps & {
  /** Number of beams, 1–12. Default: 5 × `density` (rounded). */
  count?: number;
  /** Class names for the rotated `track` and each `beam`. */
  classNames?: SlotClassNames<BeamsBackgroundSlot>;
};

const BASE_COUNT = 5;
const MAX_COUNT = 12;
/** One sweep at speed 1: `--motion-duration-slow` × 22 ≈ 9s. */
const SWEEP_CYCLE = 22;

/** Deterministic 0–1 value per index (render must stay pure: no Math.random). */
function hash(index: number) {
  const x = Math.sin((index + 1) * 12.9898) * 43758.5453;
  return x - Math.floor(x);
}

const BEAM_STYLE_BASE: React.CSSProperties = {
  backgroundImage: "linear-gradient(to right,transparent,var(--beams-color),transparent)",
  maskImage: "linear-gradient(to bottom,transparent,black 30%,black 70%,transparent)",
};

/**
 * Soft light beams sweeping diagonally across the layer. Each beam is a narrow gradient strip
 * that only moves with `transform` (CSS keyframes, travelling `100cqw` of its track, a size
 * container), staggered by index. The track is mirrored in RTL, which flips both the angle and
 * the sweep direction. Pauses offscreen; reduced motion leaves the beams still, spread across
 * the layer.
 *
 * CSS variables:
 * - `--beams-color`: beam colour (default primary at 35%).
 * - `--beams-angle`: tilt of the beams (default `-25deg`).
 * - `--bg-size`: beam width (default `7rem`); each beam varies around it.
 * - `--bg-speed`: sweep speed; `--bg-opacity` (default `0.8`). `--bg-density` sets the default count.
 */
export function BeamsBackground({
  count,
  density,
  paused,
  fixed,
  className,
  classNames,
  ...props
}: BeamsBackgroundProps) {
  const state = useBackgroundState({ paused, fixed });
  const densityValue = clampNumber(density, 0.1, 5) ?? 1;
  const beams = Math.round(
    clampNumber(count, 1, MAX_COUNT) ??
      Math.min(MAX_COUNT, Math.max(1, Math.round(BASE_COUNT * densityValue))),
  );

  return (
    <BackgroundLayer
      variant="beams"
      state={state}
      fixed={fixed}
      density={density}
      className={cn(
        "[--beams-angle:-25deg] [--bg-opacity:0.8] [--bg-size:7rem]",
        "[--beams-color:color-mix(in_oklab,var(--color-primary)_35%,transparent)]",
        className,
      )}
      {...props}
    >
      {/* Oversized, rotated size container. Physical `left` inside on purpose: RTL mirrors the
          whole track (rtl:-scale-x-100), so the beams' direction flips with it. */}
      <div
        data-slot="beams-background-track"
        className={cn(
          "[container-type:size] absolute inset-x-[-25%] inset-y-[-150%] rtl:-scale-x-100",
          classNames?.track,
        )}
        style={{ transform: "rotate(var(--beams-angle))" }}
      >
        {Array.from({ length: beams }, (_, i) => {
          const h = hash(i);
          const duration = animationDuration(SWEEP_CYCLE * (0.8 + h * 0.6));
          return (
            <div
              key={i}
              data-slot="beams-background-beam"
              data-bg-anim="sweep"
              className={cn("absolute inset-y-0 left-0 will-change-transform", classNames?.beam)}
              style={
                {
                  ...BEAM_STYLE_BASE,
                  width: `calc(var(--bg-size) * ${(0.5 + hash(i + 7)).toFixed(2)})`,
                  opacity: (0.45 + hash(i + 3) * 0.55).toFixed(2),
                  // Rest position (reduced motion / before the keyframes apply): spread out.
                  transform: `translate3d(${(18 + ((i + h) / beams) * 60).toFixed(1)}cqw,0,0)`,
                  "--bg-anim-duration": duration,
                  "--bg-anim-delay": `calc(${duration} * -${((i + h) / beams).toFixed(3)})`,
                } as React.CSSProperties
              }
            />
          );
        })}
      </div>
    </BackgroundLayer>
  );
}
