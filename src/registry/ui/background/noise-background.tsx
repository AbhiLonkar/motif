import type * as React from "react";
import { cn } from "@/lib/utils";
import {
  BackgroundLayer,
  useBackgroundState,
  type BackgroundProps,
  type SlotClassNames,
} from "./background";

export type NoiseBackgroundSlot = "grain";
export type NoiseBlend = "normal" | "overlay" | "soft-light" | "multiply" | "screen";

export type NoiseBackgroundProps = BackgroundProps & {
  /** `mix-blend-mode` of the grain over what's behind it. Default `"normal"`. */
  blend?: NoiseBlend;
  /** Class names for the `grain` layer. */
  classNames?: SlotClassNames<NoiseBackgroundSlot>;
};

/**
 * A tiny tileable feTurbulence texture (≈400 bytes, inline), used as an alpha mask over a
 * token-coloured fill, so the grain takes `--noise-color` instead of a baked-in grey. The colour
 * matrix sharpens the noise's alpha channel into grain.
 */
const NOISE_SVG =
  "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='160' height='160'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.85' numOctaves='3' stitchTiles='stitch'/%3E%3CfeColorMatrix values='0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 1.6 -0.45'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)'/%3E%3C/svg%3E\")";

/** Tile size: `--bg-size` divided by `--bg-density` (smaller tiles = finer grain). */
const TILE = "calc(var(--bg-size)/var(--bg-density))";

const GRAIN_STYLE: React.CSSProperties = {
  backgroundColor: "var(--noise-color)",
  maskImage: NOISE_SVG,
  maskSize: `${TILE} ${TILE}`,
  maskRepeat: "repeat",
};

const blendClass: Record<NoiseBlend, string> = {
  normal: "",
  overlay: "mix-blend-overlay",
  "soft-light": "mix-blend-soft-light",
  multiply: "mix-blend-multiply",
  screen: "mix-blend-screen",
};

/**
 * Static film grain: no animation, no JS after render, nothing to pause. Put it over a
 * gradient or an image (or another background) to break up banding.
 *
 * CSS variables:
 * - `--noise-color`: grain colour (default `var(--color-foreground)`).
 * - `--bg-size`: texture tile size at density 1 (default `160px`); `--bg-density` divides it.
 * - `--bg-opacity`: grain strength (default `0.07`). `--bg-speed` is unused.
 */
export function NoiseBackground({
  blend = "normal",
  paused,
  fixed,
  className,
  classNames,
  ...props
}: NoiseBackgroundProps) {
  const state = useBackgroundState({ paused, fixed });

  return (
    <BackgroundLayer
      variant="noise"
      state={state}
      fixed={fixed}
      data-blend={blend}
      className={cn(
        "[--bg-opacity:0.07] [--bg-size:160px] [--noise-color:var(--color-foreground)]",
        blendClass[blend],
        className,
      )}
      {...props}
    >
      <div
        data-slot="noise-background-grain"
        className={cn("absolute inset-0", classNames?.grain)}
        style={GRAIN_STYLE}
      />
    </BackgroundLayer>
  );
}
