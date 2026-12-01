import * as React from "react";
import { motion, useReducedMotionConfig } from "motion/react";
import { cn } from "@/lib/utils";
import { duration, ease } from "@/lib/motion";
import {
  ButtonContent,
  buttonVariants,
  composeEventHandlers,
  getButtonStateProps,
  guardClick,
  type ButtonContentProps,
  type ButtonSizeProps,
  type ButtonSlot,
  type SlotClassNames,
} from "./button";

export type ShimmerButtonProps = React.ComponentProps<"button"> &
  ButtonSizeProps &
  ButtonContentProps & {
    /** Sweep continuously instead of once per hover / keyboard focus. */
    loop?: boolean;
    /** Class names for inner elements: `content`, `spinner` and `sweep` (the highlight band). */
    classNames?: SlotClassNames<ButtonSlot | "sweep">;
  };

const SWEEP = { duration: duration.slow * 2.5, repeatDelay: duration.slow * 4 } as const;

/**
 * Primary button with a highlight that sweeps across on hover / keyboard focus (or on a loop).
 * The sweep stops while disabled, aria-disabled or loading, and with reduced motion.
 *
 * CSS variables (override with a className like `[--shimmer-color:var(--color-accent)]` or `style`):
 * - `--shimmer-color`: highlight colour. Defaults to primary-foreground/35 (light) and
 *   foreground/45 (dark).
 * - `--shimmer-width`: width of the highlight band, relative to the button (default `50%`).
 *
 * Slots (`classNames` / `data-slot`): `content` (button-content), `spinner` (button-spinner),
 * `sweep` (shimmer-button-sweep).
 */
export function ShimmerButton({
  className,
  classNames,
  size,
  loop = false,
  loading = false,
  loadingText,
  spinner,
  leftIcon,
  rightIcon,
  disabled,
  type = "button",
  children,
  onClick,
  onPointerEnter,
  onFocus,
  "aria-disabled": ariaDisabled,
  ...props
}: ShimmerButtonProps) {
  const reduceMotion = useReducedMotionConfig();
  const state = getButtonStateProps({ disabled, loading, "aria-disabled": ariaDisabled });
  const inert = Boolean(state["data-disabled"]);
  // Each hover / keyboard focus bumps the key, remounting the sweep so it plays once more.
  const [sweepKey, setSweepKey] = React.useState(0);
  const animate = !reduceMotion && !inert;

  return (
    <button
      type={type}
      data-slot="button"
      className={cn(
        buttonVariants({ variant: null, size }),
        // Theme hooks. The default highlight lives in a private var so a consumer's
        // `--shimmer-color` wins in both themes.
        "[--shimmer-color-default:color-mix(in_oklab,var(--color-primary-foreground)_35%,transparent)] dark:[--shimmer-color-default:color-mix(in_oklab,var(--color-foreground)_45%,transparent)]",
        "[--shimmer-width:50%]",
        "isolate overflow-hidden bg-primary text-primary-foreground shadow-xs hover:bg-primary/90",
        className,
      )}
      {...state}
      {...props}
      onPointerEnter={composeEventHandlers(onPointerEnter, () => {
        if (!loop && animate) setSweepKey((k) => k + 1);
      })}
      onFocus={composeEventHandlers(onFocus, (event) => {
        if (!loop && animate && event.currentTarget.matches(":focus-visible")) {
          setSweepKey((k) => k + 1);
        }
      })}
      onClick={guardClick(inert, onClick)}
    >
      {animate && (loop || sweepKey > 0) && (
        // The track spans the button and travels one full button width each way, so the band
        // enters and leaves fully off-screen whatever `--shimmer-width` is.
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
            data-slot="shimmer-button-sweep"
            className={cn(
              "absolute inset-y-0 left-0 w-(--shimmer-width) -skew-x-12 bg-linear-to-r from-transparent via-[color:var(--shimmer-color,var(--shimmer-color-default))] to-transparent",
              classNames?.sweep,
            )}
          />
        </motion.span>
      )}
      <ButtonContent
        loading={loading}
        loadingText={loadingText}
        spinner={spinner}
        leftIcon={leftIcon}
        rightIcon={rightIcon}
        classNames={classNames}
      >
        {children}
      </ButtonContent>
    </button>
  );
}
