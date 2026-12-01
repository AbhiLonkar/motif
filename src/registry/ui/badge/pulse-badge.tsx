import type * as React from "react";
import { motion, useReducedMotionConfig } from "motion/react";
import { cn } from "@/lib/utils";
import { duration, ease } from "@/lib/motion";
import {
  BadgeContent,
  badgeVariants,
  getBadgeStateProps,
  type BadgeContentProps,
  type BadgeSize,
  type BadgeSlot,
  type BadgeVariant,
  type SlotClassNames,
} from "./badge";

export type PulseBadgeSlot = BadgeSlot | "ping";

export type PulseBadgeProps = React.ComponentProps<"span"> &
  Omit<BadgeContentProps, "dot"> & {
    variant?: BadgeVariant | null;
    size?: BadgeSize | null;
    /** Dims the badge, stops the ping and disables the remove button. */
    disabled?: boolean;
    /** Animate the ping. `false` keeps a static dot. Default `true`. */
    pulse?: boolean;
    /** Class names for `dot`, `ping` (the expanding ring), `icon`, `label` and `remove`. */
    classNames?: SlotClassNames<PulseBadgeSlot>;
  };

const PING = { duration: duration.slow * 3, repeatDelay: duration.slow * 1.5 } as const;
const PING_SCALE = 2.6;
const PING_OPACITY = 0.7;

/**
 * Dot colour per variant: on solid fills the dot uses the foreground (always readable); on
 * neutral surfaces it uses the success token, the usual "live / online" signal.
 */
const PULSE_COLOR: Record<BadgeVariant, string> = {
  default: "[--pulse-color:currentColor]",
  secondary: "[--pulse-color:var(--color-success)]",
  outline: "[--pulse-color:var(--color-success)]",
  destructive: "[--pulse-color:currentColor]",
  success: "[--pulse-color:currentColor]",
  warning: "[--pulse-color:currentColor]",
  info: "[--pulse-color:currentColor]",
};

/**
 * A badge with a status dot that emits a repeating ping, for "live", "online" or
 * "recording" states. The dot stays static with reduced motion, when `pulse={false}` and
 * while disabled. Supports `icon` and `onRemove` like the base Badge.
 *
 * Give a dot-only badge (no children) an accessible name, e.g. `role="img" aria-label="Online"`.
 *
 * CSS variables:
 * - `--pulse-color`: dot and ping colour. Defaults to `currentColor` on solid variants and
 *   `var(--color-success)` on `secondary` / `outline`.
 * - plus the base `--badge-*` variables (`--badge-dot-size` sizes the dot).
 *
 * Slots (`classNames` / `data-slot`): `dot` (badge-dot), `ping` (pulse-badge-ping), `icon`,
 * `label`, `remove`. The root has `data-state="pulsing" | "static"`.
 */
export function PulseBadge({
  className,
  classNames,
  variant,
  size,
  pulse = true,
  icon,
  onRemove,
  removeLabel,
  removeRef,
  removeIcon,
  disabled = false,
  children,
  ...props
}: PulseBadgeProps) {
  const reduceMotion = useReducedMotionConfig();
  const animate = pulse && !disabled && !reduceMotion;

  return (
    <span
      data-slot="badge"
      data-state={animate ? "pulsing" : "static"}
      {...getBadgeStateProps({ disabled, removable: Boolean(onRemove) })}
      className={cn(
        badgeVariants({ variant, size }),
        PULSE_COLOR[variant ?? "default"],
        "[--badge-dot-color:var(--pulse-color)]",
        className,
      )}
      {...props}
    >
      <BadgeContent
        dot
        dotChildren={
          animate && (
            <motion.span
              data-slot="pulse-badge-ping"
              className={cn(
                "pointer-events-none absolute inset-0 rounded-full bg-(--badge-dot-color)",
                classNames?.ping,
              )}
              initial={{ scale: 1, opacity: PING_OPACITY }}
              animate={{ scale: PING_SCALE, opacity: 0 }}
              transition={{
                duration: PING.duration,
                ease: ease.out,
                repeat: Infinity,
                repeatDelay: PING.repeatDelay,
              }}
            />
          )
        }
        icon={icon}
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
