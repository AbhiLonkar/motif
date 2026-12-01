import type * as React from "react";
import { cn } from "@/lib/utils";
import { useIsTouch } from "@/lib/use-media-query";
import {
  BackgroundLayer,
  useBackgroundState,
  useLayerPointer,
  type BackgroundProps,
  type SlotClassNames,
} from "./background";

export type DotGridBackgroundSlot = "dots" | "glow";

export type DotGridBackgroundProps = BackgroundProps & {
  /**
   * Brighter dots in a soft circle around the pointer (fine pointers only; never on touch, with
   * reduced motion or offscreen). Driven by CSS variables, so moving the pointer never re-renders.
   */
  glow?: boolean;
  /** Class names for the `dots` pattern and the pointer `glow` layer. */
  classNames?: SlotClassNames<DotGridBackgroundSlot>;
};

/** Spacing between dots: `--bg-size` divided by `--bg-density`. */
const GAP = "calc(var(--bg-size)/var(--bg-density))";

const pattern = (color: string, radius: string): React.CSSProperties => ({
  backgroundImage: `radial-gradient(circle at center,${color} ${radius},transparent calc(${radius} + 0.5px))`,
  backgroundSize: `${GAP} ${GAP}`,
  backgroundPosition: "center",
});

const DOTS_STYLE = pattern("var(--dot-grid-color)", "var(--dot-grid-dot-size)");
const GLOW_STYLE: React.CSSProperties = {
  ...pattern("var(--dot-grid-glow-color)", "calc(var(--dot-grid-dot-size) * 1.6)"),
  maskImage:
    "radial-gradient(circle var(--dot-grid-glow-size) at var(--bg-pointer-x,50%) var(--bg-pointer-y,50%),black,transparent)",
};

/**
 * A CSS dot pattern (one radial-gradient tile, no JS per frame). With `glow`, the dots near the
 * pointer light up in the primary colour: the shared pointer writes `--bg-pointer-x/y` on the
 * layer and a second, masked dot layer fades in while the pointer is inside. Static by nature,
 * so reduced motion only turns the glow off.
 *
 * CSS variables:
 * - `--dot-grid-color`: dot colour (default muted-foreground at 35%).
 * - `--dot-grid-dot-size`: dot radius (default `1px`).
 * - `--dot-grid-glow-color`: glow dot colour (default `var(--color-primary)`).
 * - `--dot-grid-glow-size`: glow radius (default `10rem`).
 * - `--bg-size`: dot spacing at density 1 (default `24px`); `--bg-density` divides it.
 * - `--bg-opacity`; `--bg-speed` is unused (nothing loops).
 */
export function DotGridBackground({
  glow = false,
  paused,
  fixed,
  fade = "radial",
  className,
  classNames,
  ...props
}: DotGridBackgroundProps) {
  const state = useBackgroundState({ paused, fixed });
  const touch = useIsTouch();
  const glowOn = glow && !touch && !state.reduceMotion;
  useLayerPointer(state.node, glowOn && state.animate);

  return (
    <BackgroundLayer
      variant="dot-grid"
      state={state}
      fixed={fixed}
      fade={fade}
      className={cn(
        "[--bg-size:24px] [--dot-grid-dot-size:1px] [--dot-grid-glow-size:10rem]",
        "[--dot-grid-color:color-mix(in_oklab,var(--color-muted-foreground)_35%,transparent)] [--dot-grid-glow-color:var(--color-primary)]",
        className,
      )}
      {...props}
    >
      <div
        data-slot="dot-grid-background-dots"
        className={cn("absolute inset-0", classNames?.dots)}
        style={DOTS_STYLE}
      />
      {glowOn && (
        <div
          data-slot="dot-grid-background-glow"
          className={cn(
            "absolute inset-0 opacity-0 transition-opacity duration-motion-slow ease-motion-out group-data-[pointer]/bg:opacity-100",
            classNames?.glow,
          )}
          style={GLOW_STYLE}
        />
      )}
    </BackgroundLayer>
  );
}
