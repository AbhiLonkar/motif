import type * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { useReducedMotionConfig } from "motion/react";
import { cn } from "@/lib/utils";
import {
  LoaderKeyframes,
  dataAttr,
  loaderVariants,
  normalizeProgress,
  useLoaderPresence,
  type LoaderPresenceProps,
  type LoaderSpeed,
  type SlotClassNames,
} from "./loader";

export const circularProgressVariants = cva("", {
  variants: {
    size: {
      sm: "[--loader-size:2rem]",
      md: "[--loader-size:3rem]",
      lg: "[--loader-size:4.5rem]",
    },
  },
  defaultVariants: { size: "md" },
});

export type CircularProgressSize = NonNullable<
  VariantProps<typeof circularProgressVariants>["size"]
>;

export type CircularProgressSlot = "svg" | "track" | "indicator" | "label";

export type CircularProgressProps = Omit<React.ComponentProps<"div">, "children"> &
  LoaderPresenceProps & {
    /**
     * Progress 0–100. Out-of-range values are clamped; `undefined`, `null` or `NaN` (unknown)
     * switch to the indeterminate mode.
     */
    value?: number | null;
    /** Force the indeterminate mode (no `aria-valuenow`) even when `value` is set. */
    indeterminate?: boolean;
    /** Sets `--loader-size` (sm 2rem, md 3rem, lg 4.5rem). */
    size?: CircularProgressSize | null;
    /** Sets `--loader-speed` for the indeterminate rotation. */
    speed?: LoaderSpeed | null;
    /** Ring width in viewBox units (the box is 40 wide). Clamped 1–8, default 3.5. */
    thickness?: number;
    /** Show the rounded percentage in the centre (determinate only). */
    showValue?: boolean;
    /**
     * Custom centre content (replaces `showValue`). Decorative (`aria-hidden`): if it carries
     * information beyond the percentage, also pass it as `aria-valuetext`.
     */
    children?: React.ReactNode;
    /** Accessible name (`aria-label`) unless you pass `aria-labelledby`. Default "Loading". */
    label?: string;
    classNames?: SlotClassNames<CircularProgressSlot>;
  };

const ROTATE = "animate-[motif-loader-spin_calc(var(--loader-speed,1s)*1.1)_linear_infinite]";

const VIEWBOX = 40;
const MID = VIEWBOX / 2;
const RADIUS = 16;
const DEFAULT_THICKNESS = 3.5;
const MIN_THICKNESS = 1;
const MAX_THICKNESS = 8;
/** Visible share of the ring (out of pathLength 100) in the indeterminate mode. */
const INDETERMINATE_ARC = 28;

function resolveThickness(value: number | undefined) {
  if (value === undefined || !Number.isFinite(value)) return DEFAULT_THICKNESS;
  return Math.min(MAX_THICKNESS, Math.max(MIN_THICKNESS, value));
}

/**
 * Ring-shaped progress. **Determinate** (`value` 0–100): `role="progressbar"` with
 * `aria-valuenow/min/max`; the arc fills clockwise from 12 o'clock (counter-clockwise in RTL)
 * with a `stroke-dashoffset` transition, and `showValue` / `children` put a label in the
 * centre. **Indeterminate** (no value, `NaN`, or `indeterminate`): a fixed arc rotates
 * (transform only); reduced motion stops it and fades it instead.
 *
 * Colour: arc and track use `currentColor` (track at 20%), so `className="text-primary"`
 * recolours it.
 *
 * CSS variables: `--loader-size` (diameter; the centre label scales with it), `--loader-speed`.
 */
export function CircularProgress({
  value,
  indeterminate = false,
  size,
  speed,
  thickness,
  showValue = false,
  label = "Loading",
  loading,
  delay,
  minDuration,
  className,
  classNames,
  children,
  "aria-labelledby": labelledBy,
  ...props
}: CircularProgressProps) {
  const reduceMotion = useReducedMotionConfig() ?? false;
  const visible = useLoaderPresence({ loading, delay, minDuration });
  if (!visible) return null;

  const progress = indeterminate ? null : normalizeProgress(value);
  const determinate = progress !== null;
  const state = !determinate ? "indeterminate" : progress >= 100 ? "complete" : "loading";
  const stroke = resolveThickness(thickness);
  const centre = children ?? (showValue && determinate ? `${Math.round(progress)}%` : undefined);

  return (
    <div
      role="progressbar"
      aria-label={labelledBy ? undefined : label}
      aria-labelledby={labelledBy}
      aria-valuemin={determinate ? 0 : undefined}
      aria-valuemax={determinate ? 100 : undefined}
      aria-valuenow={determinate ? Math.round(progress) : undefined}
      data-slot="loader"
      data-variant="circular-progress"
      data-state={state}
      data-reduced-motion={dataAttr(reduceMotion)}
      className={cn(
        loaderVariants({ size: null, speed }),
        circularProgressVariants({ size }),
        "relative inline-flex size-(--loader-size) shrink-0 items-center justify-center align-middle",
        className,
      )}
      {...props}
    >
      <LoaderKeyframes />
      <svg
        aria-hidden
        data-slot="circular-progress-svg"
        data-loader-anim={determinate ? undefined : ""}
        viewBox={`0 0 ${VIEWBOX} ${VIEWBOX}`}
        fill="none"
        className={cn(
          // Start at 12 o'clock; in RTL flip vertically first so the arc runs counter-clockwise.
          "absolute inset-0 size-full -rotate-90 rtl:-scale-y-100",
          !determinate && ROTATE,
          classNames?.svg,
        )}
      >
        <circle
          data-slot="circular-progress-track"
          cx={MID}
          cy={MID}
          r={RADIUS}
          stroke="currentColor"
          strokeWidth={stroke}
          className={cn("opacity-20", classNames?.track)}
        />
        <circle
          data-slot="circular-progress-indicator"
          cx={MID}
          cy={MID}
          r={RADIUS}
          stroke="currentColor"
          strokeWidth={stroke}
          strokeLinecap="round"
          pathLength={100}
          strokeDasharray={
            determinate ? "100 100" : `${INDETERMINATE_ARC} ${100 - INDETERMINATE_ARC}`
          }
          strokeDashoffset={determinate ? 100 - progress : 0}
          className={cn(
            // A zero-length dash with round caps would still draw a dot at 0%.
            determinate && progress === 0 && "opacity-0",
            determinate &&
              !reduceMotion &&
              "transition-[stroke-dashoffset] duration-motion-slow ease-motion-out",
            classNames?.indicator,
          )}
        />
      </svg>
      {centre !== undefined && centre !== null && (
        <span
          aria-hidden
          data-slot="circular-progress-label"
          className={cn(
            "relative text-[length:calc(var(--loader-size)*0.26)] leading-none font-medium tabular-nums",
            classNames?.label,
          )}
        >
          {centre}
        </span>
      )}
    </div>
  );
}
