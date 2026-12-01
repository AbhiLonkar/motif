import * as React from "react";
import { useReducedMotionConfig } from "motion/react";
import { cn } from "@/lib/utils";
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

export type NeubrutalismButtonProps = React.ComponentProps<"button"> &
  ButtonSizeProps &
  ButtonContentProps & {
    /** Class names for inner elements: `content` and `spinner`. */
    classNames?: SlotClassNames<ButtonSlot>;
  };

/**
 * Flat button with a hard offset shadow. It lifts on hover / keyboard focus (shadow grows to
 * 1.5x the offset) and travels onto its shadow when pressed. No lift or press while disabled,
 * aria-disabled or loading; reduced motion removes the transition.
 *
 * CSS variables (override with a className like `[--brutal-offset:6px]` or `style`):
 * - `--brutal-offset`: shadow offset and press travel (default `4px`).
 * - `--brutal-shadow`: shadow colour (default `var(--color-foreground)`).
 *
 * Slots (`classNames` / `data-slot`): `content` (button-content), `spinner` (button-spinner).
 */
export function NeubrutalismButton({
  className,
  classNames,
  size,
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
}: NeubrutalismButtonProps) {
  const reduceMotion = useReducedMotionConfig();
  const state = getButtonStateProps({ disabled, loading, "aria-disabled": ariaDisabled });
  const inert = Boolean(state["data-disabled"]);

  return (
    <button
      type={type}
      data-slot="button"
      className={cn(
        buttonVariants({ variant: null, size }),
        "[--brutal-offset:4px] [--brutal-shadow:var(--color-foreground)]",
        "rounded-sm border-2 border-foreground bg-primary font-semibold text-primary-foreground",
        // Hard offset shadow drawn with the foreground token: ink in light, paper in dark.
        "shadow-[var(--brutal-offset)_var(--brutal-offset)_0_0_var(--brutal-shadow)]",
        "transition-[translate,box-shadow,background-color] duration-motion-fast ease-motion-out",
        "focus-visible:ring-offset-4",
        !inert && [
          // Lift by half the offset while the shadow grows to 1.5x, so the base stays put.
          "hover:translate-x-[calc(var(--brutal-offset)*-0.5)] hover:translate-y-[calc(var(--brutal-offset)*-0.5)] hover:shadow-[calc(var(--brutal-offset)*1.5)_calc(var(--brutal-offset)*1.5)_0_0_var(--brutal-shadow)]",
          // Keyboard users get the same "lifted" affordance as hover.
          "focus-visible:translate-x-[calc(var(--brutal-offset)*-0.5)] focus-visible:translate-y-[calc(var(--brutal-offset)*-0.5)] focus-visible:shadow-[calc(var(--brutal-offset)*1.5)_calc(var(--brutal-offset)*1.5)_0_0_var(--brutal-shadow)]",
          // Press: the button travels onto its shadow.
          "active:translate-x-(--brutal-offset) active:translate-y-(--brutal-offset) active:shadow-[0_0_0_0_var(--brutal-shadow)]",
        ],
        reduceMotion && "transition-none",
        className,
      )}
      {...state}
      {...props}
      onClick={guardClick(inert, onClick)}
    >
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
