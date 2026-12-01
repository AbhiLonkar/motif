import type * as React from "react";
import { cn } from "@/lib/utils";
import { useIsTouch } from "@/lib/use-media-query";
import {
  BackgroundLayer,
  animationDuration,
  useBackgroundState,
  useLayerPointer,
  type BackgroundProps,
  type SlotClassNames,
} from "./background";

export type SpotlightBackgroundSlot = "anchor" | "light";
export type SpotlightBackgroundMode = "pointer" | "idle" | "static";

export type SpotlightBackgroundProps = BackgroundProps & {
  /**
   * `"pointer"` (default) follows a fine pointer and drifts idly on touch; `"idle"` always drifts;
   * `"static"` stays centred. Reduced motion always renders the static, centred light.
   */
  mode?: SpotlightBackgroundMode;
  /** Class names for the positioned `anchor` and the radial `light`. */
  classNames?: SlotClassNames<SpotlightBackgroundSlot>;
};

/** Idle drift cycle at speed 1: `--motion-duration-slow` × 35 = 14s. */
const IDLE_CYCLE = 35;

/**
 * Anchor position: the shared pointer writes `--bg-pointer-x/y` (px, physical, from the layer's
 * top-left) on the layer; without them it rests at the centre (`50cqw` / `50cqh`, the layer is a
 * size container). A short transform transition smooths the follow and the return to centre.
 */
const ANCHOR_STYLE: React.CSSProperties = {
  transform: "translate3d(var(--bg-pointer-x,50cqw),var(--bg-pointer-y,50cqh),0)",
};

const LIGHT_STYLE: React.CSSProperties = {
  width: "calc(var(--bg-size) * 2)",
  height: "calc(var(--bg-size) * 2)",
  backgroundImage: "radial-gradient(circle at center,var(--spotlight-color),transparent 70%)",
};

/**
 * A large, soft radial highlight that follows the pointer within its parent. The shared pointer
 * (one page-wide listener) writes CSS variables on the layer, coalesced to one write per frame,
 * relative to the layer rect (re-read only after scroll / resize), so moving the pointer never
 * re-renders. When the pointer leaves, the light glides back to the centre. On touch devices
 * (no hover) it drifts slowly on its own (CSS keyframes) instead. Reduced motion: static and
 * centred. Offscreen: unsubscribed and the drift paused.
 *
 * CSS variables:
 * - `--spotlight-color`: highlight colour (default primary at 22%).
 * - `--bg-size`: light radius (default `22rem`).
 * - `--bg-speed`: idle drift speed; `--bg-opacity`; `--bg-density` is unused.
 */
export function SpotlightBackground({
  mode = "pointer",
  paused,
  fixed,
  className,
  classNames,
  ...props
}: SpotlightBackgroundProps) {
  const state = useBackgroundState({ paused, fixed });
  const touch = useIsTouch();
  const follow = mode === "pointer" && !touch && !state.reduceMotion;
  const idle = !state.reduceMotion && (mode === "idle" || (mode === "pointer" && touch));
  useLayerPointer(state.node, follow && state.animate, { resetOnLeave: true });

  return (
    <BackgroundLayer
      variant="spotlight"
      state={state}
      fixed={fixed}
      data-mode={follow ? "pointer" : idle ? "idle" : "static"}
      className={cn(
        "[--bg-size:22rem] [--spotlight-color:color-mix(in_oklab,var(--color-primary)_22%,transparent)]",
        "[container-type:size]",
        className,
      )}
      {...props}
    >
      {/* Physical left/top on purpose: pointer coordinates are physical. */}
      <div
        data-slot="spotlight-background-anchor"
        className={cn(
          "absolute top-0 left-0 size-0",
          follow &&
            "transition-transform duration-motion-slow ease-motion-out motion-reduce:transition-none",
          classNames?.anchor,
        )}
        style={ANCHOR_STYLE}
      >
        <div
          data-slot="spotlight-background-light"
          data-bg-anim={idle ? "idle" : undefined}
          className={cn(
            "absolute top-0 left-0 -translate-x-1/2 -translate-y-1/2 rounded-full will-change-transform",
            classNames?.light,
          )}
          style={
            idle
              ? ({
                  ...LIGHT_STYLE,
                  "--bg-anim-duration": animationDuration(IDLE_CYCLE),
                } as React.CSSProperties)
              : LIGHT_STYLE
          }
        />
      </div>
    </BackgroundLayer>
  );
}
