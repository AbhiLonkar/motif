import * as React from "react";
import { motion, useReducedMotionConfig } from "motion/react";
import { cn } from "@/lib/utils";
import { duration, ease } from "@/lib/motion";
import {
  BadgeContent,
  badgeVariants,
  composeEventHandlers,
  getBadgeStateProps,
  type BadgeContentProps,
  type BadgeSize,
  type BadgeSlot,
  type BadgeVariant,
  type SlotClassNames,
} from "./badge";

export type ShineBadgeSlot = BadgeSlot | "sweep";

export type ShineBadgeProps = React.ComponentProps<"span"> &
  BadgeContentProps & {
    variant?: BadgeVariant | null;
    size?: BadgeSize | null;
    /** Dims the badge, stops the sheen and disables the remove button. */
    disabled?: boolean;
    /** Sweep continuously instead of once per hover / keyboard focus. */
    loop?: boolean;
    /** Class names for `sweep` (the sheen band), `dot`, `icon`, `label` and `remove`. */
    classNames?: SlotClassNames<ShineBadgeSlot>;
  };

const SWEEP = { duration: duration.slow * 2.5, repeatDelay: duration.slow * 5 } as const;

/**
 * A badge with a subtle sheen that sweeps across on hover, on keyboard focus (of the badge
 * when it is focusable, or of its remove button), or on a loop. Static with reduced motion
 * and while disabled. Supports `icon`, `dot` and `onRemove` like the base Badge.
 *
 * CSS variables:
 * - `--shine-color`: sheen colour. Defaults to background/55 (light) and foreground/40 (dark).
 * - `--shine-width`: width of the band relative to the badge (default `60%`).
 *
 * Slots (`classNames` / `data-slot`): `sweep` (shine-badge-sweep), `dot`, `icon`, `label`,
 * `remove`.
 */
export function ShineBadge({
  className,
  classNames,
  variant,
  size,
  loop = false,
  icon,
  dot = false,
  onRemove,
  removeLabel,
  removeRef,
  removeIcon,
  disabled = false,
  children,
  onPointerEnter,
  onFocus,
  ...props
}: ShineBadgeProps) {
  const reduceMotion = useReducedMotionConfig();
  const animate = !reduceMotion && !disabled;
  // Each hover / keyboard focus bumps the key, remounting the sweep so it plays once more.
  const [sweepKey, setSweepKey] = React.useState(0);

  return (
    <span
      data-slot="badge"
      {...getBadgeStateProps({ disabled, removable: Boolean(onRemove) })}
      className={cn(
        badgeVariants({ variant, size }),
        // The default sheen lives in a private var so a consumer's `--shine-color` wins in
        // both themes.
        "[--shine-color-default:color-mix(in_oklab,var(--color-background)_55%,transparent)] dark:[--shine-color-default:color-mix(in_oklab,var(--color-foreground)_40%,transparent)]",
        "[--shine-width:60%]",
        "isolate overflow-hidden",
        className,
      )}
      {...props}
      onPointerEnter={composeEventHandlers(onPointerEnter, () => {
        if (!loop && animate) setSweepKey((k) => k + 1);
      })}
      onFocus={composeEventHandlers(onFocus, (event: React.FocusEvent<HTMLSpanElement>) => {
        // Focus bubbles from the remove button too; only keyboard focus replays the sweep.
        if (!loop && animate && event.target.matches(":focus-visible")) {
          setSweepKey((k) => k + 1);
        }
      })}
    >
      {animate && (loop || sweepKey > 0) && (
        // The track spans the badge and travels one full width each way, so the band enters
        // and leaves fully outside whatever `--shine-width` is.
        <motion.span
          key={loop ? "loop" : sweepKey}
          aria-hidden
          className="pointer-events-none absolute inset-0 -z-10"
          initial={{ x: "-100%" }}
          animate={{ x: "100%" }}
          transition={{
            duration: SWEEP.duration,
            ease: ease.inOut,
            repeat: loop ? Infinity : 0,
            repeatDelay: SWEEP.repeatDelay,
          }}
        >
          <span
            data-slot="shine-badge-sweep"
            className={cn(
              "absolute inset-y-0 left-0 w-(--shine-width) -skew-x-12 bg-linear-to-r from-transparent via-[color:var(--shine-color,var(--shine-color-default))] to-transparent",
              classNames?.sweep,
            )}
          />
        </motion.span>
      )}
      <BadgeContent
        icon={icon}
        dot={dot}
        onRemove={onRemove}
        removeLabel={removeLabel}
        removeRef={removeRef}
        removeIcon={removeIcon}
        disabled={disabled}
        classNames={classNames}
      >
        {children}
      </BadgeContent>
    </span>
  );
}
