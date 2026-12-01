import * as React from "react";
import { cn } from "@/lib/utils";
import { duration as motionDuration, ease } from "@/lib/motion";
import {
  BackgroundLayer,
  animationDuration,
  useBackgroundState,
  type BackgroundProps,
  type SlotClassNames,
} from "./background";

export type RetroGridBackgroundSlot = "floor" | "grid" | "ripple";

export type RetroGridBackgroundProps = BackgroundProps & {
  /**
   * Expanding rings from every primary-button pointerdown on the layer's **parent** (the layer
   * itself never takes input). At most 4 rings at once (pooled). Off with reduced motion.
   */
  ripple?: boolean;
  /** Class names for the perspective `floor`, the scrolling `grid` sheet and each `ripple`. */
  classNames?: SlotClassNames<RetroGridBackgroundSlot>;
};

/** Time for the grid to scroll one cell at speed 1: `--motion-duration-slow` × 3 = 1.2s. */
const SCROLL_CYCLE = 3;
/** Ripple duration (ms): `duration.slow` × 3 = 1.2s. */
const RIPPLE_MS = motionDuration.slow * 3 * 1000;
const RIPPLE_POOL = 4;
const RIPPLE_EASING = `cubic-bezier(${ease.out.join(",")})`;

/** Cell size: `--bg-size` divided by `--bg-density`. */
const CELL = "calc(var(--bg-size)/var(--bg-density))";
const LINE =
  "var(--retro-grid-color) var(--retro-grid-line-width),transparent var(--retro-grid-line-width)";

/**
 * The scrolling sheet hinges on the layer's bottom edge (never comes toward the viewer), is wider
 * than the layer so the edges stay covered near the horizon, and is one cell taller than the
 * visible floor so translating it by exactly one cell loops seamlessly.
 */
const SHEET_STYLE: React.CSSProperties = {
  backgroundImage: `linear-gradient(to right,${LINE}),linear-gradient(to bottom,${LINE})`,
  backgroundSize: `${CELL} ${CELL}`,
  backgroundPosition: "center bottom",
  insetInline: "-100%",
  bottom: `calc(${CELL} * -1)`,
  height: `calc(200% + ${CELL})`,
  "--bg-cell": CELL,
  "--bg-anim-duration": animationDuration(SCROLL_CYCLE),
} as React.CSSProperties;

/**
 * An animated perspective grid (synthwave floor) scrolling toward the viewer: one sheet
 * translated by exactly one cell per loop (transform only, CSS keyframes), faded toward the
 * horizon with a mask. Optional click ripples: a `pointerdown` listener on the parent element
 * starts a pooled ring with the Web Animations API (compositor transform + opacity). Pauses
 * offscreen; reduced motion shows the still grid and disables ripples.
 *
 * CSS variables:
 * - `--retro-grid-color`: line colour (default primary at 45%).
 * - `--retro-grid-line-width`: line thickness (default `1px`).
 * - `--retro-grid-angle`: floor tilt (default `70deg`).
 * - `--retro-grid-perspective`: perspective distance (default `360px`).
 * - `--retro-grid-ripple-color`: ripple ring colour (default `var(--color-primary)`).
 * - `--bg-size`: cell size at density 1 (default `56px`); `--bg-density` divides it.
 * - `--bg-speed`: scroll speed; `--bg-opacity`.
 */
export function RetroGridBackground({
  ripple = false,
  paused,
  fixed,
  className,
  classNames,
  ...props
}: RetroGridBackgroundProps) {
  const state = useBackgroundState({ paused, fixed });
  const layer = state.node;
  const rippleOn = ripple && !state.reduceMotion && !paused;

  React.useEffect(() => {
    const parent = layer?.parentElement;
    if (!rippleOn || !layer || !parent) return;
    const pool = Array.from(
      layer.querySelectorAll<HTMLElement>('[data-slot="retro-grid-background-ripple"]'),
    );
    const running = new Set<Animation>();
    let next = 0;

    const onPointerDown = (event: PointerEvent) => {
      if (event.pointerType === "mouse" && event.button !== 0) return;
      const element = pool[next % pool.length];
      next += 1;
      if (!element || typeof element.animate !== "function") return;
      const rect = layer.getBoundingClientRect();
      const x = event.clientX - rect.left;
      const y = event.clientY - rect.top;
      // Big enough to reach the farthest corner.
      const radius = Math.hypot(Math.max(x, rect.width - x), Math.max(y, rect.height - y));
      for (const animation of element.getAnimations()) animation.cancel();
      element.style.left = `${x}px`;
      element.style.top = `${y}px`;
      element.style.width = `${radius * 2}px`;
      element.style.height = `${radius * 2}px`;
      const animation = element.animate(
        [
          { transform: "translate(-50%,-50%) scale(0)", opacity: 1 },
          { transform: "translate(-50%,-50%) scale(1)", opacity: 0 },
        ],
        { duration: RIPPLE_MS, easing: RIPPLE_EASING },
      );
      running.add(animation);
      animation.onfinish = () => running.delete(animation);
      animation.oncancel = () => running.delete(animation);
    };

    parent.addEventListener("pointerdown", onPointerDown, { passive: true });
    return () => {
      parent.removeEventListener("pointerdown", onPointerDown);
      for (const animation of running) animation.cancel();
      running.clear();
    };
  }, [layer, rippleOn]);

  return (
    <BackgroundLayer
      variant="retro-grid"
      state={state}
      fixed={fixed}
      className={cn(
        "[--bg-size:56px] [--retro-grid-angle:70deg] [--retro-grid-line-width:1px] [--retro-grid-perspective:360px]",
        "[--retro-grid-color:color-mix(in_oklab,var(--color-primary)_45%,transparent)] [--retro-grid-ripple-color:var(--color-primary)]",
        className,
      )}
      {...props}
    >
      <div
        data-slot="retro-grid-background-floor"
        className={cn(
          "absolute inset-0 perspective-(--retro-grid-perspective)",
          "mask-[linear-gradient(to_bottom,transparent_30%,black_85%)]",
          classNames?.floor,
        )}
      >
        <div
          className="absolute inset-0 origin-bottom"
          style={{ transform: "rotateX(var(--retro-grid-angle))" }}
        >
          <div
            data-slot="retro-grid-background-grid"
            data-bg-anim="scroll"
            className={cn("absolute will-change-transform", classNames?.grid)}
            style={SHEET_STYLE}
          />
        </div>
      </div>
      {rippleOn &&
        Array.from({ length: RIPPLE_POOL }, (_, i) => (
          <span
            key={i}
            data-slot="retro-grid-background-ripple"
            className={cn(
              "absolute top-0 left-0 size-0 rounded-full border-2 border-(--retro-grid-ripple-color) opacity-0",
              classNames?.ripple,
            )}
          />
        ))}
    </BackgroundLayer>
  );
}
