import * as React from "react";
import { useReducedMotionConfig } from "motion/react";
import { cn } from "@/lib/utils";
import { dataAttr, type SlotClassNames } from "@/lib/compose";
import { useMessages, useResolvedLocale } from "@/lib/locale";
import { getNumberFormat } from "@/lib/chart-format";
import {
  DEFAULT_RADIAL_MESSAGES,
  RADIAL_FALLBACK_RADIUS,
  RADIAL_RING_STYLE,
  radialLength,
  radialVariants,
  type RadialMessages,
  type RadialRootProps,
  type RadialSize,
} from "./radial";

export type StepRingSlot = "ring" | "svg" | "segment" | "label" | "caption";

export type StepRingProps = RadialRootProps & {
  /** Number of steps (1–50). Non-finite → 1. */
  steps: number;
  /** Completed steps (0…steps). Non-finite → 0. */
  current: number;
  /** Name of the current step, shown beside the ring and spoken ("Step 3 of 5: Payment"). */
  stepLabel?: string;
  /** Sets `--radial-size`. Default `md`. */
  size?: RadialSize | null;
  /** Ring width in viewBox units. Sets `--radial-thickness`. Default 12. */
  thickness?: number;
  locale?: string;
  messages?: Partial<RadialMessages>;
  classNames?: SlotClassNames<StepRingSlot>;
};

const MAX_STEPS = 50;

/**
 * Multi-step goal progress: a ring split into one segment per step, completed segments filled.
 * `role="progressbar"` with `aria-valuenow` = completed steps of `aria-valuemax` = steps, and a
 * spoken "3 of 5 steps" (or "Step 3 of 5: Payment" with `stepLabel`). Segments are separated by
 * gaps (shape, not only colour), and the count is written in the centre.
 */
export function StepRing({
  steps,
  current,
  stepLabel,
  size,
  thickness,
  locale: localeProp,
  messages: messageOverrides,
  className,
  classNames,
  style,
  ...props
}: StepRingProps) {
  const messages = useMessages(DEFAULT_RADIAL_MESSAGES, messageOverrides);
  const locale = useResolvedLocale(localeProp);
  const reduced = Boolean(useReducedMotionConfig());
  const total = Number.isFinite(steps) ? Math.min(MAX_STEPS, Math.max(1, Math.floor(steps))) : 1;
  const done = Number.isFinite(current) ? Math.min(total, Math.max(0, Math.floor(current))) : 0;
  const nf = getNumberFormat(locale, { maximumFractionDigits: 0 });
  const currentText = nf.format(done);
  const totalText = nf.format(total);
  const valueText = stepLabel
    ? messages.stepsWithLabel({ current: currentText, total: totalText, label: stepLabel })
    : messages.steps({ current: currentText, total: totalText });
  // Gap between segments, in pathLength units; narrower with many steps.
  const gap = total === 1 ? 0 : Math.min(3, 100 / total / 4);
  const segment = 100 / total - gap;
  const t = thickness !== undefined && Number.isFinite(thickness) ? Math.min(30, Math.max(2, thickness)) : undefined;

  return (
    <div
      role="progressbar"
      aria-valuenow={done}
      aria-valuemin={0}
      aria-valuemax={total}
      aria-valuetext={valueText}
      data-slot="step-ring"
      data-state={done >= total ? "complete" : "loading"}
      className={cn(
        "[--radial-color:var(--color-primary)] [--radial-thickness:12] [--radial-track-color:var(--color-muted)]",
        radialVariants({ size }),
        "inline-flex max-w-full items-center gap-3 align-middle",
        className,
      )}
      style={t === undefined ? style : ({ ...style, "--radial-thickness": String(t) } as React.CSSProperties)}
      {...props}
    >
      <span data-slot="step-ring-ring" className={cn("relative grid size-(--radial-size) shrink-0 place-items-center", classNames?.ring)}>
        <svg aria-hidden data-slot="step-ring-svg" viewBox="0 0 100 100" fill="none" className={cn("absolute inset-0 size-full rtl:-scale-x-100", classNames?.svg)}>
          <g transform="rotate(-90 50 50)">
            {Array.from({ length: total }, (_, index) => {
              const complete = index < done;
              return (
                <circle
                  key={index}
                  data-slot="step-ring-segment"
                  data-complete={dataAttr(complete)}
                  cx={50}
                  cy={50}
                  r={RADIAL_FALLBACK_RADIUS}
                  pathLength={100}
                  stroke={complete ? "var(--radial-color)" : "var(--radial-track-color)"}
                  strokeDasharray={`${Math.max(0.5, radialLength(segment / 100))} 200`}
                  strokeDashoffset={-(index * (100 / total) + gap / 2)}
                  style={RADIAL_RING_STYLE}
                  className={cn("transition-[stroke] duration-motion-base ease-motion-out", reduced && "transition-none", classNames?.segment)}
                />
              );
            })}
          </g>
        </svg>
        <span
          aria-hidden
          data-slot="step-ring-label"
          className={cn("relative text-[length:calc(var(--radial-size)*0.22)] leading-none font-semibold tabular-nums", classNames?.label)}
        >
          {currentText}/{totalText}
        </span>
      </span>
      {stepLabel && (
        <span aria-hidden data-slot="step-ring-caption" className={cn("grid min-w-0 text-sm", classNames?.caption)}>
          <span className="text-xs text-muted-foreground">{messages.steps({ current: currentText, total: totalText })}</span>
          <span className="truncate font-medium text-foreground">{stepLabel}</span>
        </span>
      )}
    </div>
  );
}
