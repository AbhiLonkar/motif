import * as React from "react";
import { AnimatePresence, motion, useReducedMotionConfig, type Variants } from "motion/react";
import { cn } from "@/lib/utils";
import { duration, ease } from "@/lib/motion";
import {
  badgeVariants,
  dataAttr,
  type BadgeSize,
  type BadgeVariant,
  type SlotClassNames,
} from "./badge";

export type CountBadgeSlot = "value" | "status";

export type CountBadgeProps = Omit<React.ComponentProps<"span">, "children"> & {
  /**
   * The count. NaN / Infinity / negative values are treated as 0 and fractions are rounded
   * down, so bad input never renders "NaN" or "-1".
   */
  value: number;
  /** Values above this render as `max+` (e.g. "99+"). Non-finite or < 1 falls back to 99. */
  max?: number;
  /** Render the badge at 0. By default it is hidden at 0 (the live region stays). */
  showZero?: boolean;
  variant?: BadgeVariant | null;
  size?: BadgeSize | null;
  /**
   * Accessible text. A string is appended to the shown value ("5 unread", "99+ unread"); a
   * function receives the normalised count and the shown text and returns the whole label.
   * Default: the shown text.
   */
  label?: string | ((count: number, display: string) => string);
  /**
   * Milliseconds the count must stay unchanged before the new label is announced, so rapid
   * changes produce one polite announcement. Non-finite or negative falls back to 600.
   */
  announceDelay?: number;
  /** Class names for `value` (the rolling number) and `status` (the visually hidden label). */
  classNames?: SlotClassNames<CountBadgeSlot>;
};

const DEFAULT_MAX = 99;
const DEFAULT_ANNOUNCE_DELAY = 600;
const ROLL_TRANSITION = { duration: duration.base, ease: ease.out } as const;

/** NaN / ±Infinity / negative → 0; fractions round down. */
export function normalizeCount(value: number) {
  if (!Number.isFinite(value) || value <= 0) return 0;
  return Math.floor(value);
}

function resolveMax(max: number) {
  return Number.isFinite(max) && max >= 1 ? Math.floor(max) : DEFAULT_MAX;
}

function resolveDelay(delay: number) {
  return Number.isFinite(delay) && delay >= 0 ? delay : DEFAULT_ANNOUNCE_DELAY;
}

/** The new value rolls in from below when the count goes up and from above when it goes down. */
const roll: Variants = {
  enter: (direction: number) => ({ y: `${direction * 100}%`, opacity: 0 }),
  center: { y: "0%", opacity: 1 },
  exit: (direction: number) => ({ y: `${direction * -100}%`, opacity: 0 }),
};

/**
 * A numeric badge (unread counts, notifications) whose value rolls when it changes.
 *
 * Capped with `max` ("99+"), hidden at 0 unless `showZero`, and robust to bad input.
 * The visible number is `aria-hidden`; a visually hidden sibling carries the accessible label
 * (`label`) and is a polite, atomic live region updated after `announceDelay` ms of quiet, so
 * bursts of changes are announced once. Reduced motion swaps the roll for an instant change.
 *
 * The badge reuses the base `--badge-*` variables; it is at least as wide as it is tall.
 * `ref` and native props go to the visible badge (absent while hidden at 0).
 *
 * Slots (`classNames` / `data-slot`): `value` (count-badge-value), `status`
 * (count-badge-status). The root has `data-slot="badge"`, `data-count` and `data-capped`.
 *
 * @example
 * <CountBadge value={unread} max={99} label="unread" variant="destructive" />
 */
export function CountBadge({
  className,
  classNames,
  value,
  max = DEFAULT_MAX,
  showZero = false,
  variant,
  size,
  label,
  announceDelay = DEFAULT_ANNOUNCE_DELAY,
  ...props
}: CountBadgeProps) {
  const reduceMotion = useReducedMotionConfig();
  const count = normalizeCount(value);
  const cap = resolveMax(max);
  const capped = count > cap;
  const display = capped ? `${cap}+` : String(count);
  const visible = count > 0 || showZero;
  // A bare "0" means nothing while the badge is hidden; custom labels ("0 unread") still read.
  const labelText =
    typeof label === "function"
      ? label(count, display)
      : label
        ? `${display} ${label}`
        : visible
          ? display
          : "";

  // Roll direction, derived during render from the previous count.
  const [previous, setPrevious] = React.useState(count);
  const [direction, setDirection] = React.useState(1);
  if (previous !== count) {
    setPrevious(count);
    setDirection(count > previous ? 1 : -1);
  }

  // Debounced announcement: the live region only changes after the label has settled.
  const [announced, setAnnounced] = React.useState(labelText);
  const delay = resolveDelay(announceDelay);
  React.useEffect(() => {
    if (announced === labelText) return;
    const timer = setTimeout(() => setAnnounced(labelText), delay);
    return () => clearTimeout(timer);
  }, [announced, labelText, delay]);

  return (
    <>
      {visible && (
        <span
          aria-hidden
          data-slot="badge"
          data-count={count}
          data-capped={dataAttr(capped)}
          className={cn(
            badgeVariants({ variant, size }),
            "min-w-(--badge-height) justify-center px-[calc(var(--badge-px)*0.75)] tabular-nums",
            className,
          )}
          {...props}
        >
          <span
            data-slot="count-badge-value"
            className={cn("inline-grid overflow-hidden", classNames?.value)}
          >
            {reduceMotion ? (
              <span className="[grid-area:1/1]">{display}</span>
            ) : (
              <AnimatePresence initial={false} custom={direction}>
                <motion.span
                  key={display}
                  className="[grid-area:1/1]"
                  custom={direction}
                  variants={roll}
                  initial="enter"
                  animate="center"
                  exit="exit"
                  transition={ROLL_TRANSITION}
                >
                  {display}
                </motion.span>
              </AnimatePresence>
            )}
          </span>
        </span>
      )}
      <span
        role="status"
        aria-live="polite"
        aria-atomic
        data-slot="count-badge-status"
        className={cn("sr-only", classNames?.status)}
      >
        {announced}
      </span>
    </>
  );
}
