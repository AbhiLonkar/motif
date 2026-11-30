import type * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { useReducedMotionConfig } from "motion/react";
import { cn } from "@/lib/utils";
import { dataAttr } from "@/lib/compose";
import { useMinimumLoading } from "@/lib/use-minimum-loading";

// Re-exported so variant files only need "./loader".
export { dataAttr, type SlotClassNames } from "@/lib/compose";

/* -------------------------------------------------------------------------------------------------
 * Keyframes
 * -----------------------------------------------------------------------------------------------*/

/**
 * Reduced-motion replacement for every element marked `data-loader-anim`: a slow opacity
 * "breathe" instead of spinning / bouncing / travelling. Stagger delays set on the element are
 * kept, so dots and bars fade in sequence. Unlayered CSS, so it beats the Tailwind utilities.
 */
const REDUCED_ANIMATION =
  "animation-name:motif-loader-breathe;animation-duration:calc(var(--loader-speed,1s)*2);" +
  "animation-timing-function:var(--motion-ease-in-out,ease-in-out);" +
  "animation-direction:alternate;animation-iteration-count:infinite";

/**
 * Every keyframe the loader family uses (transform / opacity only). Rendered once per page by
 * React 19's de-duplicated `<style href precedence>`, however many loaders are mounted.
 */
export const LOADER_KEYFRAMES = [
  "@keyframes motif-loader-spin{to{transform:rotate(1turn)}}",
  "@keyframes motif-loader-bounce{0%,80%,100%{transform:translateY(0);opacity:.45}40%{transform:translateY(-70%);opacity:1}}",
  "@keyframes motif-loader-bars{0%,100%{transform:scaleY(.35);opacity:.6}50%{transform:scaleY(1);opacity:1}}",
  "@keyframes motif-loader-ping{0%{transform:scale(.3);opacity:.85}80%,100%{transform:scale(1);opacity:0}}",
  "@keyframes motif-loader-slide{0%{transform:translateX(-100%)}100%{transform:translateX(250%)}}",
  "@keyframes motif-loader-breathe{0%{opacity:1}100%{opacity:.35}}",
  "@keyframes motif-loader-fade-in{from{opacity:0}}",
  // JS path: useReducedMotionConfig() (OS setting or <MotionConfig reducedMotion>).
  `[data-reduced-motion] [data-loader-anim]{${REDUCED_ANIMATION}}`,
  // No-JS / pre-hydration path: the OS setting alone.
  `@media (prefers-reduced-motion:reduce){[data-loader-anim]{${REDUCED_ANIMATION}}}`,
].join("");

/** One copy of the family's keyframes per page (React 19 hoists and de-duplicates by `href`). */
export function LoaderKeyframes() {
  return (
    <style href="motif-loader-keyframes" precedence="motif">
      {LOADER_KEYFRAMES}
    </style>
  );
}

/* -------------------------------------------------------------------------------------------------
 * Variants
 * -----------------------------------------------------------------------------------------------*/

/**
 * Size and speed shared by the loaders. Both are CSS variables, so a className like
 * `[--loader-size:3rem]` or `style={{ "--loader-speed": "2s" }}` overrides them.
 * `--loader-speed` is one base cycle; each variant scales it (a spinner turn is 0.8 cycles).
 * Defaults derive from the motion tokens (`--motion-duration-slow` = 400ms).
 */
export const loaderVariants = cva("", {
  variants: {
    size: {
      sm: "[--loader-size:1rem]",
      md: "[--loader-size:1.5rem]",
      lg: "[--loader-size:2.5rem]",
    },
    speed: {
      slow: "[--loader-speed:calc(var(--motion-duration-slow,400ms)*4)]",
      normal: "[--loader-speed:calc(var(--motion-duration-slow,400ms)*2.5)]",
      fast: "[--loader-speed:calc(var(--motion-duration-slow,400ms)*1.5)]",
    },
  },
  defaultVariants: { size: "md", speed: "normal" },
});

type CvaProps = VariantProps<typeof loaderVariants>;
export type LoaderSize = NonNullable<CvaProps["size"]>;
export type LoaderSpeed = NonNullable<CvaProps["speed"]>;

/**
 * Progress value for the determinate loaders: clamped to 0–100 (±Infinity clamp to the ends).
 * `undefined`, `null`, `NaN` or a non-number mean "unknown", returned as `null` so the caller
 * falls back to the indeterminate mode instead of showing a wrong value.
 */
export function normalizeProgress(value: number | null | undefined): number | null {
  if (typeof value !== "number" || Number.isNaN(value)) return null;
  return Math.min(100, Math.max(0, value));
}

/* -------------------------------------------------------------------------------------------------
 * Presence (loading + delay + minDuration)
 * -----------------------------------------------------------------------------------------------*/

export interface LoaderPresenceProps {
  /** Whether the work is in progress. Default true (mount the loader = show it). */
  loading?: boolean;
  /** Don't render until loading has lasted this long (ms). Fast loads never flash. Default 0. */
  delay?: number;
  /** Once rendered, stay at least this long (ms), so the loader never flickers. Default 0. */
  minDuration?: number;
}

const toMs = (value: number | undefined) =>
  value !== undefined && Number.isFinite(value) && value > 0 ? value : 0;

/**
 * "Should the loader be rendered right now?" for every loader in the family, built on
 * useMinimumLoading. With a `minDuration`, the first show waits at least 1ms so the hook
 * records when it appeared (a loader that is visible on its very first render would otherwise
 * skip the minimum).
 */
export function useLoaderPresence({ loading = true, delay, minDuration }: LoaderPresenceProps) {
  const min = toMs(minDuration);
  const wait = min > 0 ? Math.max(toMs(delay), 1) : toMs(delay);
  return useMinimumLoading(loading, { delay: wait, minDuration: min });
}

/* -------------------------------------------------------------------------------------------------
 * LoaderStatus
 * -----------------------------------------------------------------------------------------------*/

export type LoaderProps = Omit<React.ComponentProps<"span">, "children"> &
  LoaderPresenceProps & {
    /** Sets `--loader-size` (sm 1rem, md 1.5rem, lg 2.5rem). `null` leaves it to your CSS. */
    size?: LoaderSize | null;
    /** Sets `--loader-speed` (slow 1.6s, normal 1s, fast 0.6s per cycle). */
    speed?: LoaderSpeed | null;
    /** Visually hidden text announced by screen readers. Default "Loading". */
    label?: string;
  };

export type LoaderStatusProps = LoaderProps & {
  /** Variant name, rendered as `data-variant` (e.g. "spinner"). */
  variant?: string;
  /** The decorative visual. Give its elements `aria-hidden`; the label is the accessible text. */
  children?: React.ReactNode;
};

/**
 * Root shared by every loader: a polite `role="status"` live region with a visually hidden
 * label, the size / speed CSS variables, `data-reduced-motion`, and the family keyframes.
 * Renders nothing while `useLoaderPresence` says the loader should be hidden. Use it directly
 * to build your own loader from any visual (`<LoaderStatus><MyIcon aria-hidden /></LoaderStatus>`), and mark
 * looping parts with `data-loader-anim` to get the reduced-motion fade for free.
 *
 * Colour: everything draws with `currentColor`, so `className="text-primary"` recolours it.
 */
export function LoaderStatus({
  variant,
  className,
  size,
  speed,
  label = "Loading",
  loading,
  delay,
  minDuration,
  children,
  ...props
}: LoaderStatusProps) {
  const reduceMotion = useReducedMotionConfig() ?? false;
  const visible = useLoaderPresence({ loading, delay, minDuration });
  if (!visible) return null;

  return (
    <span
      role="status"
      aria-live="polite"
      data-slot="loader"
      data-variant={variant}
      data-state="loading"
      data-reduced-motion={dataAttr(reduceMotion)}
      className={cn(
        loaderVariants({ size, speed }),
        "relative inline-flex shrink-0 items-center justify-center align-middle",
        className,
      )}
      {...props}
    >
      <LoaderKeyframes />
      {children}
      <span data-slot="loader-label" className="sr-only">
        {label}
      </span>
    </span>
  );
}
