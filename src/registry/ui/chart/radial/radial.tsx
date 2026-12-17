import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import {
  animate,
  motion,
  useMotionValue,
  useReducedMotionConfig,
  useTransform,
  type MotionValue,
  type Transition,
} from "motion/react";
import { cn } from "@/lib/utils";
import { dataAttr, type SlotClassNames } from "@/lib/compose";
import { spring } from "@/lib/motion";
import { useMessages, useResolvedLocale } from "@/lib/locale";
import { createValueFormatter, getNumberFormat, type ChartValueFormat } from "@/lib/chart-format";

export { type SlotClassNames } from "@/lib/compose";

/**
 * Radial progress and meters, drawn as plain SVG (no chart engine).
 *
 * **progressbar or meter?** Both expose `aria-valuenow / min / max` and a formatted
 * `aria-valuetext`, but they mean different things, and screen readers announce them
 * differently:
 * - `role="progressbar"`: **how far a task has got** (an upload, an onboarding checklist, a
 *   goal that is being worked towards). It may be indeterminate (no `aria-valuenow`) while the
 *   amount is unknown. Default for `RadialProgress`.
 * - `role="meter"`: **a measurement within a known range** that is not "progress" (disk
 *   usage, battery, CPU load, a score, a speed). Always has a value; a missing value is shown
 *   as the minimum with "No data" as its text. Default for `StorageMeter`.
 * Pick with `semantics`. Both are named by `aria-label` or `aria-labelledby`, which the type
 * requires (the same rule as an icon-only button). Neither is focusable: they are read in the
 * flow of the page.
 *
 * **Values.** `value` is clamped into `[min, max]`. A non-finite value (`NaN`, `±Infinity`,
 * `null`, `undefined`) never reaches an attribute: a progressbar becomes indeterminate, a
 * meter reads as "No data" at the minimum. An invalid range (non-finite, or `max <= min`)
 * falls back to 0–100.
 *
 * **Geometry.** The ring is a `<circle pathLength="100">` in a 100-unit viewBox, so the arc is a
 * dash (`stroke-dasharray`) and no path maths runs per frame. Thickness is the CSS variable
 * `--radial-thickness` (viewBox units: the ring box is 100 wide), applied with the CSS `r` and
 * `stroke-width` properties; browsers without CSS geometry properties fall back to the
 * default radius.
 *
 * **Motion.** Value changes spring (`spring.snappy`) on a motion value: no React render per
 * frame. Reduced motion: instant, and the indeterminate spin stops (a static arc).
 */

/* -------------------------------------------------------------------------------------------------
 * Shared types and helpers
 * -----------------------------------------------------------------------------------------------*/

export type RadialSemantics = "progressbar" | "meter";

/** An accessible name is required: `aria-label` or `aria-labelledby` (like icon-only buttons). */
export type RadialAccessibleName =
  | { "aria-label": string; "aria-labelledby"?: string }
  | { "aria-labelledby": string; "aria-label"?: string };

/** The root's native props, minus what the component owns. */
export type RadialRootProps = Omit<
  React.ComponentProps<"div">,
  "children" | "role" | "aria-label" | "aria-labelledby" | "aria-valuenow" | "aria-valuemin" | "aria-valuemax" | "aria-valuetext"
> &
  RadialAccessibleName;

export interface RadialMessages {
  /** aria-valuetext / centre text for a meter without a value. */
  noValue: string;
  /** "420 kcal of 600 kcal": a ring's value against its goal. */
  ofGoal: (p: { value: string; goal: string }) => string;
  /** Announcement for the active ring: "Move: 420 kcal of 600 kcal, 70%". */
  ringPoint: (p: { label: string; value: string; goal: string; percent: string; complete: boolean }) => string;
  /** The rings' summary (aria-describedby of the chart). */
  ringsSummary: (items: { label: string; value: string; goal: string; percent: string; complete: boolean }[]) => string;
  ringsKeyboardHelp: string;
  ringsChartType: string;
  ringHeader: string;
  valueHeader: string;
  goalHeader: string;
  progressHeader: string;
  goalMet: string;
  /** Activity ring names (ActivityRings). */
  move: string;
  exercise: string;
  stand: string;
  /**
   * Active energy: "420 kcal". A message, not an Intl unit: `kilocalorie` is not one of
   * ECMA-402's sanctioned units, so `Intl.NumberFormat` rejects it in every engine.
   */
  kilocalories: (p: { value: number; formattedValue: string }) => string;
  /** "12.4 GB of 64 GB used". */
  storageUsed: (p: { used: string; total: string; percent: string }) => string;
  storageFree: (p: { free: string }) => string;
  storageAlmostFull: string;
  storageFull: string;
  /** "3 of 5 steps". */
  steps: (p: { current: string; total: string }) => string;
  /** "Step 3 of 5: Payment". */
  stepsWithLabel: (p: { current: string; total: string; label: string }) => string;
}

const listFormat = (items: string[]) => {
  try {
    return new Intl.ListFormat("en", { style: "long", type: "conjunction" }).format(items);
  } catch {
    return items.join(", ");
  }
};

export const DEFAULT_RADIAL_MESSAGES: RadialMessages = {
  noValue: "No data",
  ofGoal: ({ value, goal }) => `${value} of ${goal}`,
  ringPoint: ({ label, value, goal, percent, complete }) =>
    `${label}: ${value} of ${goal}, ${percent}${complete ? ", goal met" : ""}`,
  ringsSummary: (items) =>
    items.length === 0
      ? "No rings."
      : `Activity rings. ${listFormat(items.map((i) => `${i.label} ${i.value} of ${i.goal} (${i.percent}${i.complete ? ", goal met" : ""})`))}.`,
  ringsKeyboardHelp: "Use Up and Down arrows to move between rings, Home and End for the first and last, and Escape to clear.",
  ringsChartType: "Activity rings",
  ringHeader: "Ring",
  valueHeader: "Value",
  goalHeader: "Goal",
  progressHeader: "Progress",
  goalMet: "Goal met",
  move: "Move",
  exercise: "Exercise",
  stand: "Stand",
  kilocalories: ({ formattedValue }) => `${formattedValue} kcal`,
  storageUsed: ({ used, total }) => `${used} of ${total} used`,
  storageFree: ({ free }) => `${free} free`,
  storageAlmostFull: "Almost full",
  storageFull: "Full",
  steps: ({ current, total }) => `${current} of ${total} steps`,
  stepsWithLabel: ({ current, total, label }) => `Step ${current} of ${total}: ${label}`,
};

const DEFAULT_RANGE: [number, number] = [0, 100];

/** `[min, max]`, falling back to 0–100 when either end is non-finite or `max <= min`. */
export function resolveRadialRange(min: number | undefined, max: number | undefined): [number, number] {
  const lo = min ?? DEFAULT_RANGE[0];
  const hi = max ?? DEFAULT_RANGE[1];
  if (!Number.isFinite(lo) || !Number.isFinite(hi) || hi <= lo) return DEFAULT_RANGE;
  return [lo, hi];
}

/** The value clamped into the range, or `null` when it isn't a finite number. */
export function clampRadialValue(value: number | null | undefined, [min, max]: readonly [number, number]): number | null {
  if (typeof value !== "number" || !Number.isFinite(value)) return null;
  return Math.min(max, Math.max(min, value));
}

/** Position of `value` in the range as 0–1 (never NaN). */
export function radialFraction(value: number, [min, max]: readonly [number, number]): number {
  const span = max - min;
  if (!Number.isFinite(value) || !(span > 0)) return 0;
  return Math.min(1, Math.max(0, (value - min) / span));
}

/** A memoized percent formatter: 0.42 → "42%". */
export function formatRadialPercent(fraction: number, locale?: string, maximumFractionDigits = 0): string {
  return Number.isFinite(fraction) ? getNumberFormat(locale, { style: "percent", maximumFractionDigits }).format(fraction) : "";
}

/** Point on a circle around (50, 50): `angle` in degrees from 12 o'clock, clockwise. */
export function polarPoint(angle: number, radius: number, cx = 50, cy = 50): { x: number; y: number } {
  const rad = (angle * Math.PI) / 180;
  const round = (n: number) => Math.round(n * 1000) / 1000;
  return { x: round(cx + radius * Math.sin(rad)), y: round(cy - radius * Math.cos(rad)) };
}

function clamp01(n: number) {
  return Number.isFinite(n) ? Math.min(1, Math.max(0, n)) : 0;
}

/** Length (out of `pathLength="100"`) of an arc of `fraction` of `sweep` degrees. */
export function radialLength(fraction: number, sweep = 360): number {
  return Math.round(clamp01(fraction) * (Number.isFinite(sweep) ? sweep / 360 : 1) * 100 * 1000) / 1000;
}

/** `stroke-dasharray` for an arc of `fraction` of `sweep` degrees on a `pathLength="100"` circle. */
export function radialDash(fraction: number, sweep = 360): string {
  return `${radialLength(fraction, sweep)} 200`;
}

/**
 * A motion value that springs to `target`. Starts at `from` on mount (an enter animation) unless
 * `animateOnMount` is false; reduced motion jumps straight to the target.
 */
export function useRadialSpring(
  target: number,
  {
    reduced,
    animateOnMount = true,
    from = 0,
    transition = spring.snappy,
  }: { reduced: boolean; animateOnMount?: boolean; from?: number; transition?: Transition },
): MotionValue<number> {
  const safe = Number.isFinite(target) ? target : 0;
  const value = useMotionValue(animateOnMount && !reduced ? from : safe);
  React.useEffect(() => {
    if (reduced) {
      value.jump(safe);
      return;
    }
    const controls = animate(value, safe, transition);
    return () => controls.stop();
  }, [value, safe, reduced, transition]);
  return value;
}

/** CSS for the ring circle: radius and width follow `--radial-thickness` (viewBox units). */
export const RADIAL_RING_STYLE = {
  r: "calc(50px - var(--radial-thickness) * 0.5px)",
  strokeWidth: "calc(var(--radial-thickness) * 1px)",
} as React.CSSProperties;

/** Fallback radius for engines without the CSS `r` property (default thickness 10). */
export const RADIAL_FALLBACK_RADIUS = 45;

const SPIN_KEYFRAMES = [
  "@keyframes motif-radial-spin{to{transform:rotate(1turn)}}",
  "[data-radial-spin]{animation:motif-radial-spin var(--radial-speed,calc(var(--motion-duration-slow,400ms)*3.5)) linear infinite}",
  "[data-radial-spin][data-reduced-motion]{animation:none}",
  "@media (prefers-reduced-motion:reduce){[data-radial-spin]{animation:none!important}}",
].join("");

/** The family's de-duplicated keyframes (React keeps one copy per page). */
export function RadialKeyframes() {
  return (
    <style href="motif-radial-keyframes" precedence="motif">
      {SPIN_KEYFRAMES}
    </style>
  );
}

/** A value formatter from Intl options or a function, memoized per locale + options. */
export function useRadialFormatter(format: ChartValueFormat | undefined, locale: string | undefined) {
  const key = typeof format === "function" ? format : JSON.stringify(format ?? null);
  return React.useMemo(
    () => createValueFormatter(format, locale),
    // `key` stands in for the options object, so an inline literal doesn't rebuild it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [key, locale],
  );
}

/* -------------------------------------------------------------------------------------------------
 * RadialProgress
 * -----------------------------------------------------------------------------------------------*/

export const radialVariants = cva("", {
  variants: {
    size: {
      xs: "[--radial-size:1.25rem]",
      sm: "[--radial-size:2.5rem]",
      md: "[--radial-size:4rem]",
      lg: "[--radial-size:6rem]",
      xl: "[--radial-size:8rem]",
    },
  },
  defaultVariants: { size: "md" },
});

export type RadialSize = NonNullable<VariantProps<typeof radialVariants>["size"]>;

export type RadialProgressSlot = "ring" | "svg" | "track" | "indicator" | "label";

export interface RadialValueInfo {
  /** The clamped value, or null (indeterminate / no data). */
  value: number | null;
  /** 0–1 position in the range (0 without a value). */
  fraction: number;
  /** The formatted value text (what aria-valuetext says). */
  text: string;
  /** The formatted percentage ("42%"). */
  percent: string;
}

export type RadialProgressProps = RadialRootProps & {
  /** The value. Non-finite → indeterminate (progressbar) or "No data" at `min` (meter). */
  value?: number | null;
  /** Default 0. */
  min?: number;
  /** Default 100. */
  max?: number;
  /** Force the indeterminate state (progressbar only): a spinning arc, no aria-valuenow. */
  indeterminate?: boolean;
  /** `progressbar` (default: task progress) or `meter` (a measurement in a range). */
  semantics?: RadialSemantics;
  /** Where the arc starts, in degrees clockwise from 12 o'clock. Mirrored in RTL. Default 0. */
  startAngle?: number;
  /** Ring width in viewBox units (the box is 100 wide). Sets `--radial-thickness`. 1–40. */
  thickness?: number;
  /** Sets `--radial-size` (xs 1.25rem … xl 8rem). */
  size?: RadialSize | null;
  /** Rounded arc ends. Default true. */
  rounded?: boolean;
  /** Formats the value for aria-valuetext and the label (Intl options or a function). */
  format?: ChartValueFormat;
  /** Override aria-valuetext (string, or from the computed info). */
  valueText?: string | ((info: RadialValueInfo) => string);
  /** Show the value text in the centre (or beside the ring with `labelPosition="end"`). */
  showValue?: boolean;
  /** `center` (default) or `end` (beside the ring: compact table cells). */
  labelPosition?: "center" | "end";
  /** Centre content (decorative: aria-valuetext carries the value). Replaces `showValue`. */
  children?: React.ReactNode | ((info: RadialValueInfo) => React.ReactNode);
  /** Spring from `min` on mount. Default true. */
  animateOnMount?: boolean;
  locale?: string;
  messages?: Partial<RadialMessages>;
  classNames?: SlotClassNames<RadialProgressSlot>;
};

function resolveThickness(thickness: number | undefined): number | undefined {
  if (thickness === undefined || !Number.isFinite(thickness)) return undefined;
  return Math.min(40, Math.max(1, thickness));
}

/**
 * A ring that fills from `startAngle`, clockwise (counter-clockwise in RTL), with an optional
 * centre label. See the file header for progressbar vs meter.
 *
 * CSS variables: `--radial-size` (diameter, set by `size`), `--radial-thickness` (ring width in
 * viewBox units, default 10), `--radial-color` (arc, default `--color-primary`),
 * `--radial-track-color` (default `--color-muted`), `--radial-speed` (indeterminate spin).
 *
 * State: `data-state="indeterminate" | "loading" | "complete" | "empty"` (empty = a meter
 * without a value), `data-semantics`.
 */
export function RadialProgress({
  value,
  min,
  max,
  indeterminate = false,
  semantics = "progressbar",
  startAngle = 0,
  thickness,
  size,
  rounded = true,
  format,
  valueText,
  showValue = false,
  labelPosition = "center",
  children,
  animateOnMount = true,
  locale: localeProp,
  messages: messageOverrides,
  className,
  classNames,
  style,
  ...props
}: RadialProgressProps) {
  const messages = useMessages(DEFAULT_RADIAL_MESSAGES, messageOverrides);
  const locale = useResolvedLocale(localeProp);
  const reduced = Boolean(useReducedMotionConfig());
  const range = resolveRadialRange(min, max);
  const clamped = clampRadialValue(value, range);
  const isMeter = semantics === "meter";
  const spinning = !isMeter && (indeterminate || clamped === null);
  const fraction = clamped === null ? 0 : radialFraction(clamped, range);
  const formatValue = useRadialFormatter(format, locale);
  const percent = formatRadialPercent(fraction, locale);

  const text =
    clamped === null
      ? isMeter
        ? messages.noValue
        : ""
      : isMeter || format
        ? formatValue(clamped)
        : percent;
  const info: RadialValueInfo = { value: spinning ? null : clamped, fraction, text, percent };
  const ariaText = spinning ? undefined : typeof valueText === "function" ? valueText(info) : (valueText ?? text);

  const progress = useRadialSpring(spinning ? 0.28 : fraction, { reduced, animateOnMount: animateOnMount && !spinning });
  const dash = useTransform(progress, (f) => radialDash(f));
  // A zero-length dash with round caps still draws a dot.
  const opacity = useTransform(progress, (f) => (f <= 0.001 ? 0 : 1));

  const state = spinning ? "indeterminate" : clamped === null ? "empty" : fraction >= 1 ? "complete" : "loading";
  const t = resolveThickness(thickness);
  const label =
    typeof children === "function" ? children(info) : children !== undefined ? children : showValue && !spinning ? text : null;
  const beside = labelPosition === "end";

  return (
    <div
      role={semantics}
      aria-valuenow={spinning ? undefined : (clamped ?? range[0])}
      aria-valuemin={spinning ? undefined : range[0]}
      aria-valuemax={spinning ? undefined : range[1]}
      aria-valuetext={ariaText || undefined}
      data-slot="radial-progress"
      data-state={state}
      data-semantics={semantics}
      data-reduced-motion={dataAttr(reduced)}
      className={cn(
        "[--radial-color:var(--color-primary)] [--radial-thickness:10] [--radial-track-color:var(--color-muted)]",
        radialVariants({ size }),
        "relative inline-flex max-w-full shrink-0 items-center gap-2 align-middle",
        className,
      )}
      style={t === undefined ? style : ({ ...style, "--radial-thickness": String(t) } as React.CSSProperties)}
      {...props}
    >
      <RadialKeyframes />
      <span data-slot="radial-progress-ring" className={cn("relative grid size-(--radial-size) shrink-0 place-items-center", classNames?.ring)}>
        <svg
          aria-hidden
          data-slot="radial-progress-svg"
          viewBox="0 0 100 100"
          fill="none"
          data-radial-spin={spinning ? "" : undefined}
          data-reduced-motion={dataAttr(reduced)}
          className={cn("absolute inset-0 size-full overflow-visible rtl:-scale-x-100", classNames?.svg)}
        >
          <g transform={`rotate(${Number.isFinite(startAngle) ? startAngle - 90 : -90} 50 50)`}>
            <circle
              data-slot="radial-progress-track"
              cx={50}
              cy={50}
              r={RADIAL_FALLBACK_RADIUS}
              stroke="var(--radial-track-color)"
              style={RADIAL_RING_STYLE}
              className={classNames?.track}
            />
            <motion.circle
              data-slot="radial-progress-indicator"
              cx={50}
              cy={50}
              r={RADIAL_FALLBACK_RADIUS}
              pathLength={100}
              stroke="var(--radial-color)"
              strokeLinecap={rounded ? "round" : "butt"}
              strokeDasharray={dash}
              style={{ ...RADIAL_RING_STYLE, opacity }}
              className={classNames?.indicator}
            />
          </g>
        </svg>
        {label !== null && label !== undefined && label !== "" && !beside && (
          <span
            aria-hidden
            data-slot="radial-progress-label"
            className={cn(
              "relative max-w-[70%] truncate text-center text-[length:calc(var(--radial-size)*0.22)] leading-none font-semibold tabular-nums",
              classNames?.label,
            )}
          >
            {label}
          </span>
        )}
      </span>
      {label !== null && label !== undefined && label !== "" && beside && (
        <span aria-hidden data-slot="radial-progress-label" className={cn("min-w-0 truncate text-sm tabular-nums", classNames?.label)}>
          {label}
        </span>
      )}
    </div>
  );
}
