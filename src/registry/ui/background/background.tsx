import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { useReducedMotionConfig } from "motion/react";
import { cn } from "@/lib/utils";
import { dataAttr } from "@/lib/compose";
import { useInView } from "@/lib/use-in-view";
import { useMergedRefs } from "@/lib/use-merged-refs";
import { subscribeAnimationFrame } from "@/lib/use-animation-frame";
import { subscribePointer } from "@/lib/use-pointer";

// Re-exported so variant files only need "./background".
export { type SlotClassNames } from "@/lib/compose";

/* -------------------------------------------------------------------------------------------------
 * Keyframes (one copy per page, however many backgrounds render)
 * -----------------------------------------------------------------------------------------------*/

/**
 * Every looping part of the family is marked `data-bg-anim="<name>"` and animated by these rules
 * (transform only). Per element, `--bg-anim-duration` and `--bg-anim-delay` set the timing; the
 * keyframes read per-element variables (`--bg-drift-x/y`, `--bg-cell`), so one rule serves every
 * blob / beam / grid. `100cqw` / `cqh` resolve against the nearest size container (the beam
 * track, the spotlight layer).
 *
 * - `data-paused` on the layer (offscreen or `paused`) freezes the loops in place.
 * - `data-reduced-motion` on the layer (or the OS setting, for no-JS) removes them entirely, so
 *   every part shows its static rest position: a complete, still frame.
 */
const BACKGROUND_KEYFRAMES = [
  "@keyframes motif-bg-drift{0%,100%{transform:translate3d(0,0,0) scale(1)}33%{transform:translate3d(var(--bg-drift-x,8%),var(--bg-drift-y,-6%),0) scale(1.08)}66%{transform:translate3d(calc(var(--bg-drift-x,8%)*-.7),calc(var(--bg-drift-y,-6%)*-.5),0) scale(.95)}}",
  "@keyframes motif-bg-sweep{from{transform:translate3d(-100%,0,0)}to{transform:translate3d(100cqw,0,0)}}",
  "@keyframes motif-bg-scroll{from{transform:translate3d(0,calc(var(--bg-cell,40px)*-1),0)}to{transform:translate3d(0,0,0)}}",
  "@keyframes motif-bg-idle{0%,100%{transform:translate3d(-18cqw,-10cqh,0)}50%{transform:translate3d(18cqw,10cqh,0)}}",
  "[data-bg-anim]{animation-duration:var(--bg-anim-duration,10s);animation-delay:var(--bg-anim-delay,0s);animation-iteration-count:infinite;animation-timing-function:var(--motion-ease-in-out,ease-in-out)}",
  "[data-bg-anim=drift]{animation-name:motif-bg-drift}",
  "[data-bg-anim=sweep]{animation-name:motif-bg-sweep;animation-timing-function:linear}",
  "[data-bg-anim=scroll]{animation-name:motif-bg-scroll;animation-timing-function:linear}",
  "[data-bg-anim=idle]{animation-name:motif-bg-idle}",
  "[data-slot=background][data-paused] [data-bg-anim]{animation-play-state:paused}",
  "[data-slot=background][data-reduced-motion] [data-bg-anim]{animation:none}",
  "@media (prefers-reduced-motion:reduce){[data-bg-anim]{animation:none!important}}",
].join("");

/** The family's de-duplicated style tag (React 19 hoists it and keeps one copy per `href`). */
export function BackgroundKeyframes() {
  return (
    <style href="motif-background-keyframes" precedence="motif">
      {BACKGROUND_KEYFRAMES}
    </style>
  );
}

/**
 * Base cycle that every looping background scales (`--motion-duration-slow` = 400ms), divided
 * by `--bg-speed`. Variants multiply it, e.g. `animationDuration(50)` = 20s at speed 1.
 */
export function animationDuration(multiplier: number) {
  return `calc(var(--motion-duration-slow,400ms)*${multiplier}/var(--bg-speed,1))`;
}

/* -------------------------------------------------------------------------------------------------
 * Variants + helpers
 * -----------------------------------------------------------------------------------------------*/

/**
 * Layer root. `-z-10` places it behind the parent's in-flow content: give the parent
 * `relative isolate` (a stacking context) so the layer stays above the parent's own background.
 * Use `className="z-0"` instead when the content above it is positioned (`relative z-10`).
 */
export const backgroundVariants = cva(
  [
    "[--bg-density:1] [--bg-opacity:1] [--bg-speed:1]",
    "group/bg pointer-events-none inset-0 isolate -z-10 overflow-hidden [contain:strict] select-none",
    "opacity-(--bg-opacity)",
  ],
  {
    variants: {
      position: { absolute: "absolute", fixed: "fixed" },
      /** Masks the layer (mask-image) so content on top stays readable. */
      fade: {
        none: "",
        radial: "mask-[radial-gradient(ellipse_at_center,black_20%,transparent_72%)]",
        edges:
          "mask-[linear-gradient(to_right,transparent,black_12%,black_88%,transparent),linear-gradient(to_bottom,transparent,black_12%,black_88%,transparent)] mask-intersect",
        top: "mask-[linear-gradient(to_top,black_35%,transparent)]",
        bottom: "mask-[linear-gradient(to_bottom,black_35%,transparent)]",
      },
    },
    defaultVariants: { position: "absolute", fade: "none" },
  },
);

type CvaProps = VariantProps<typeof backgroundVariants>;
export type BackgroundFade = NonNullable<CvaProps["fade"]>;

/** Clamp a numeric prop; `undefined` / non-finite → `undefined` (the CSS default applies). */
export function clampNumber(value: number | undefined, min: number, max: number) {
  if (value === undefined || !Number.isFinite(value)) return undefined;
  return Math.min(max, Math.max(min, value));
}

/** `24` → `"24px"`, strings pass through, invalid / empty → `undefined`. */
export function toCssLength(value: number | string | undefined) {
  if (typeof value === "number")
    return Number.isFinite(value) && value > 0 ? `${value}px` : undefined;
  return value ? value : undefined;
}

/** A positive number from a CSS custom property on `element` (fallback when unset / invalid). */
export function readCssNumber(element: Element, name: string, fallback: number) {
  const value = Number.parseFloat(getComputedStyle(element).getPropertyValue(name));
  return Number.isFinite(value) && value > 0 ? value : fallback;
}

/* -------------------------------------------------------------------------------------------------
 * Props shared by every background
 * -----------------------------------------------------------------------------------------------*/

export interface BackgroundOptions {
  /** Mask that keeps content readable: `"radial"`, `"edges"`, `"top"`, `"bottom"` or `"none"`. */
  fade?: BackgroundFade;
  /** Cover the viewport (`position: fixed`) instead of the nearest positioned parent. */
  fixed?: boolean;
  /** 0–1, sets `--bg-opacity`. */
  opacity?: number;
  /** Animation speed multiplier (1 = default, 2 = twice as fast), sets `--bg-speed`. 0.05–10. */
  speed?: number;
  /** Density multiplier (more dots / lines / particles), sets `--bg-density`. 0.1–5. */
  density?: number;
  /** Base pattern / feature size: a number (px) or CSS length, sets `--bg-size`. */
  size?: number | string;
  /** Freeze the animation without unmounting (the current frame stays on screen). */
  paused?: boolean;
}

export type BackgroundProps = Omit<React.ComponentProps<"div">, "children"> & BackgroundOptions;

/* -------------------------------------------------------------------------------------------------
 * State: visibility + reduced motion
 * -----------------------------------------------------------------------------------------------*/

/**
 * Whether a background should animate: on screen (IntersectionObserver), not `paused`, and no
 * reduced motion (`useReducedMotionConfig`, so `<MotionConfig reducedMotion>` counts). A hidden
 * tab needs no check: CSS animations stop rendering and the shared frame loop stops itself.
 * Re-renders only when visibility flips, never per frame.
 */
export function useBackgroundState({ paused = false, fixed = false } = {}) {
  const reduceMotion = Boolean(useReducedMotionConfig());
  const { ref, inView, node } = useInView<HTMLDivElement>({
    rootMargin: "64px",
    initialInView: true,
  });
  const visible = fixed || inView;
  return { ref, node, reduceMotion, visible, animate: visible && !paused && !reduceMotion };
}

export type BackgroundState = ReturnType<typeof useBackgroundState>;

/* -------------------------------------------------------------------------------------------------
 * BackgroundLayer
 * -----------------------------------------------------------------------------------------------*/

export type BackgroundLayerProps = Omit<BackgroundProps, "paused"> & {
  /** Variant name, rendered as `data-variant`. */
  variant: string;
  /** From `useBackgroundState()`: drives `data-paused` / `data-reduced-motion`. */
  state: BackgroundState;
  children?: React.ReactNode;
};

/**
 * Root shared by every background: an `aria-hidden`, `pointer-events: none`, isolated layer that
 * fills its positioned parent (or the viewport with `fixed`), with the shared CSS variables,
 * optional fade mask, state attributes and the family keyframes. Build your own background by
 * rendering any decoration inside it (mark loops `data-bg-anim`).
 *
 * CSS variables (props set them inline; `className="[--bg-opacity:.5]"` or `style` also work):
 * `--bg-opacity` (default 1), `--bg-speed` (1), `--bg-density` (1), `--bg-size` (per variant).
 */
export function BackgroundLayer({
  variant,
  state,
  fade,
  fixed = false,
  opacity,
  speed,
  density,
  size,
  className,
  style,
  ref,
  children,
  ...props
}: BackgroundLayerProps) {
  const mergedRef = useMergedRefs(ref, state.ref);
  const vars: Record<string, string> = {};
  const o = clampNumber(opacity, 0, 1);
  const s = clampNumber(speed, 0.05, 10);
  const d = clampNumber(density, 0.1, 5);
  const length = toCssLength(size);
  if (o !== undefined) vars["--bg-opacity"] = String(o);
  if (s !== undefined) vars["--bg-speed"] = String(s);
  if (d !== undefined) vars["--bg-density"] = String(d);
  if (length) vars["--bg-size"] = length;

  return (
    <div
      ref={mergedRef}
      aria-hidden
      data-slot="background"
      data-variant={variant}
      data-state={state.animate ? "running" : "paused"}
      data-paused={dataAttr(!state.animate)}
      data-reduced-motion={dataAttr(state.reduceMotion)}
      className={cn(
        backgroundVariants({ position: fixed ? "fixed" : "absolute", fade }),
        className,
      )}
      style={{ ...vars, ...style } as React.CSSProperties}
      {...props}
    >
      <BackgroundKeyframes />
      {children}
    </div>
  );
}

/* -------------------------------------------------------------------------------------------------
 * Pointer tracking (shared pointer → CSS variables, zero renders)
 * -----------------------------------------------------------------------------------------------*/

/** Run `run` once on the next shared animation frame; repeated calls in one frame coalesce. */
function createFrameScheduler(run: () => void) {
  let unsubscribe: (() => void) | null = null;
  return {
    schedule() {
      if (unsubscribe) return;
      unsubscribe = subscribeAnimationFrame(() => {
        run();
        // Unsubscribe after running, so the loop never empties and restarts within one frame.
        unsubscribe?.();
        unsubscribe = null;
      });
    },
    cancel() {
      unsubscribe?.();
      unsubscribe = null;
    },
  };
}

export interface LayerPointerOptions {
  /** Remove the position variables when the pointer leaves (effects fall back to their CSS default). */
  resetOnLeave?: boolean;
}

/**
 * Follows the shared pointer (`subscribePointer`, one window listener per page) relative to
 * `node` and writes `--bg-pointer-x` / `--bg-pointer-y` (px from the layer's top-left) plus a
 * `data-pointer` attribute while the pointer is inside. Coalesced to one write per frame on the
 * shared loop; the layer rect is cached and re-read only after a scroll or resize. Touch
 * pointers are ignored. Pass `enabled: false` offscreen, with reduced motion and on touch devices:
 * nothing is subscribed then.
 */
export function useLayerPointer(
  node: HTMLElement | null,
  enabled: boolean,
  { resetOnLeave = false }: LayerPointerOptions = {},
) {
  React.useEffect(() => {
    if (!node || !enabled || typeof window === "undefined") return;
    let rect: DOMRect | null = null;
    let clientX = 0;
    let clientY = 0;
    let active = false;
    let touch = false;
    let inside = false;

    const update = () => {
      rect ??= node.getBoundingClientRect();
      const x = clientX - rect.left;
      const y = clientY - rect.top;
      const next = active && !touch && x >= 0 && y >= 0 && x <= rect.width && y <= rect.height;
      if (next) {
        node.style.setProperty("--bg-pointer-x", `${x}px`);
        node.style.setProperty("--bg-pointer-y", `${y}px`);
      } else if (inside && resetOnLeave) {
        node.style.removeProperty("--bg-pointer-x");
        node.style.removeProperty("--bg-pointer-y");
      }
      if (next !== inside) {
        inside = next;
        node.toggleAttribute("data-pointer", inside);
      }
    };

    const frame = createFrameScheduler(update);
    const unsubscribe = subscribePointer((state, event) => {
      clientX = state.x;
      clientY = state.y;
      active = state.active;
      touch = (event?.pointerType ?? state.pointerType) === "touch";
      frame.schedule();
    });
    // Scrolling moves the layer under a still pointer; resizing changes its rect.
    const invalidate = () => {
      rect = null;
      if (active) frame.schedule();
    };
    window.addEventListener("scroll", invalidate, { passive: true, capture: true });
    const resizeObserver =
      typeof ResizeObserver === "undefined" ? null : new ResizeObserver(invalidate);
    resizeObserver?.observe(node);

    return () => {
      unsubscribe();
      frame.cancel();
      window.removeEventListener("scroll", invalidate, { capture: true });
      resizeObserver?.disconnect();
      node.style.removeProperty("--bg-pointer-x");
      node.style.removeProperty("--bg-pointer-y");
      node.removeAttribute("data-pointer");
    };
  }, [node, enabled, resetOnLeave]);
}
