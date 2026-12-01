import type * as React from "react";
import { cn } from "@/lib/utils";
import {
  BackgroundLayer,
  useBackgroundState,
  type BackgroundProps,
  type SlotClassNames,
} from "./background";

export type LineGridBackgroundSlot = "grid" | "floor";

export type LineGridBackgroundProps = BackgroundProps & {
  /** Tilt the grid into a perspective "floor" receding toward a horizon (still static). */
  floor?: boolean;
  /** Class names for the `grid` lines and the perspective `floor` wrapper. */
  classNames?: SlotClassNames<LineGridBackgroundSlot>;
};

/** Cell size: `--bg-size` divided by `--bg-density`. */
const CELL = "calc(var(--bg-size)/var(--bg-density))";
const LINE = "var(--line-grid-color) var(--line-grid-width),transparent var(--line-grid-width)";

const GRID_STYLE: React.CSSProperties = {
  backgroundImage: `linear-gradient(to right,${LINE}),linear-gradient(to bottom,${LINE})`,
  backgroundSize: `${CELL} ${CELL}`,
  backgroundPosition: "center",
};

/**
 * The tilted sheet hinges on the layer's bottom edge (so no part ever comes toward the viewer)
 * and is wider and taller than the layer so it still covers the edges near the horizon.
 */
const FLOOR_SHEET_STYLE: React.CSSProperties = {
  ...GRID_STYLE,
  backgroundPosition: "center bottom",
  insetInline: "-100%",
  bottom: 0,
  height: "200%",
};

/**
 * Static CSS grid lines (two linear-gradient tiles). With `floor`, the grid lies down in 3D
 * (`perspective` + `rotateX`) and fades toward the horizon. Nothing animates, so reduced motion
 * and offscreen pausing have nothing to do.
 *
 * CSS variables:
 * - `--line-grid-color`: line colour (default `var(--color-border)`).
 * - `--line-grid-width`: line thickness (default `1px`).
 * - `--line-grid-angle`: floor tilt (default `62deg`).
 * - `--line-grid-perspective`: floor perspective distance (default `420px`).
 * - `--bg-size`: cell size at density 1 (default `40px`); `--bg-density` divides it.
 * - `--bg-opacity`; `--bg-speed` is unused.
 */
export function LineGridBackground({
  floor = false,
  paused,
  fixed,
  fade = "radial",
  className,
  classNames,
  ...props
}: LineGridBackgroundProps) {
  const state = useBackgroundState({ paused, fixed });

  return (
    <BackgroundLayer
      variant="line-grid"
      state={state}
      fixed={fixed}
      fade={fade}
      className={cn(
        "[--bg-size:40px] [--line-grid-angle:62deg] [--line-grid-color:var(--color-border)] [--line-grid-perspective:420px] [--line-grid-width:1px]",
        className,
      )}
      {...props}
    >
      {floor ? (
        <div
          data-slot="line-grid-background-floor"
          className={cn(
            "absolute inset-0 perspective-(--line-grid-perspective)",
            "mask-[linear-gradient(to_bottom,transparent_25%,black_80%)]",
            classNames?.floor,
          )}
        >
          <div
            className="absolute inset-0 origin-bottom"
            style={{ transform: "rotateX(var(--line-grid-angle))" }}
          >
            <div
              data-slot="line-grid-background-grid"
              className={cn("absolute", classNames?.grid)}
              style={FLOOR_SHEET_STYLE}
            />
          </div>
        </div>
      ) : (
        <div
          data-slot="line-grid-background-grid"
          className={cn("absolute inset-0", classNames?.grid)}
          style={GRID_STYLE}
        />
      )}
    </BackgroundLayer>
  );
}
