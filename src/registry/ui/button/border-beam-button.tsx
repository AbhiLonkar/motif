import * as React from "react";
import { motion, useReducedMotionConfig } from "motion/react";
import { cn } from "@/lib/utils";
import { duration } from "@/lib/motion";
import {
  ButtonContent,
  buttonVariants,
  getButtonStateProps,
  guardClick,
  type ButtonContentProps,
  type ButtonSizeProps,
  type ButtonSlot,
  type SlotClassNames,
} from "./button";

export type BorderBeamButtonProps = React.ComponentProps<"button"> &
  ButtonSizeProps &
  ButtonContentProps & {
    /** Seconds for one full lap of the beam. Non-finite or <= 0 falls back to the default. */
    lapDuration?: number;
    /**
     * Class names for inner elements: `content`, `spinner`, `beam` (the travelling / static
     * border light) and `surface` (the face inside the border).
     */
    classNames?: SlotClassNames<ButtonSlot | "beam" | "surface">;
  };

const DEFAULT_LAP = duration.slow * 10;

/**
 * Outlined button with a light beam travelling around its border. The beam is replaced by a
 * static tinted border while disabled, aria-disabled or loading, and with reduced motion.
 * Works with any radius (`rounded-full`, `rounded-none`, …).
 *
 * CSS variables (override with a className like `[--beam-color:var(--color-destructive)]` or `style`):
 * - `--beam-color`: leading colour of the beam (default `var(--color-primary)`).
 * - `--beam-color-to`: trailing colour of the beam (default `var(--color-accent-foreground)`).
 * - `--beam-width`: border thickness (default `1px`).
 *
 * Slots (`classNames` / `data-slot`): `content` (button-content), `spinner` (button-spinner),
 * `beam` (border-beam-button-beam), `surface` (border-beam-button-surface).
 */
export function BorderBeamButton({
  className,
  classNames,
  size,
  lapDuration = DEFAULT_LAP,
  loading = false,
  loadingText,
  spinner,
  leftIcon,
  rightIcon,
  disabled,
  type = "button",
  children,
  onClick,
  "aria-disabled": ariaDisabled,
  ...props
}: BorderBeamButtonProps) {
  const reduceMotion = useReducedMotionConfig();
  const state = getButtonStateProps({ disabled, loading, "aria-disabled": ariaDisabled });
  const inert = Boolean(state["data-disabled"]);
  const spinning = !reduceMotion && !inert;
  const lap = Number.isFinite(lapDuration) && lapDuration > 0 ? lapDuration : DEFAULT_LAP;

  return (
    <button
      type={type}
      data-slot="button"
      className={cn(
        buttonVariants({ variant: null, size }),
        "[--beam-color-to:var(--color-accent-foreground)] [--beam-color:var(--color-primary)] [--beam-width:1px]",
        "group isolate overflow-hidden bg-border text-foreground",
        className,
      )}
      {...state}
      {...props}
      onClick={guardClick(inert, onClick)}
    >
      {/* Border light; only the ring around the inner surface shows through. */}
      <span
        aria-hidden
        data-slot="border-beam-button-beam"
        className={cn(
          "pointer-events-none absolute inset-0 -z-20",
          spinning &&
            "opacity-80 transition-opacity duration-motion-base group-hover:opacity-100 group-focus-visible:opacity-100",
          classNames?.beam,
        )}
      >
        {spinning ? (
          <motion.span
            className="absolute top-1/2 left-1/2 aspect-square w-[max(250%,12rem)] -translate-x-1/2 -translate-y-1/2 bg-[conic-gradient(from_0deg,transparent_0deg,transparent_250deg,var(--beam-color)_320deg,var(--beam-color-to)_345deg,transparent_360deg)]"
            animate={{ rotate: 360 }}
            transition={{ duration: lap, ease: "linear", repeat: Infinity }}
          />
        ) : (
          // Reduced motion / inert: a static tinted border instead of a travelling beam.
          <span className="absolute inset-0 bg-linear-to-r from-(--beam-color)/70 via-(--beam-color)/30 to-(--beam-color)/70" />
        )}
      </span>
      {/* Inner surface, inset by the border width; inherits the radius so any rounding works. */}
      <span
        aria-hidden
        data-slot="border-beam-button-surface"
        className={cn(
          "pointer-events-none absolute inset-(--beam-width) -z-10 rounded-[inherit] bg-background transition-colors duration-motion-fast",
          !inert && "group-hover:bg-accent",
          classNames?.surface,
        )}
      />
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
