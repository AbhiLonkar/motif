import * as React from "react";
import { motion, useReducedMotionConfig } from "motion/react";
import { cn } from "@/lib/utils";
import { spring } from "@/lib/motion";
import {
  ButtonContent,
  buttonVariants,
  composeEventHandlers,
  getButtonStateProps,
  guardClick,
  isButtonInert,
  type ButtonContentProps,
  type ButtonSizeProps,
  type ButtonSlot,
  type ButtonVariant,
  type SlotClassNames,
} from "./button";

/** Native drag / CSS-animation handlers clash with motion's gesture props of the same name. */
type NativeButtonProps = Omit<
  React.ComponentProps<"button">,
  "onAnimationStart" | "onDrag" | "onDragStart" | "onDragEnd"
>;

export type PressButtonProps = NativeButtonProps &
  ButtonSizeProps &
  ButtonContentProps & {
    variant?: ButtonVariant | null;
    /** Scale while pressed. Clamped to 0.8–1. */
    pressScale?: number;
    /** Class names for inner elements: `content` (label + icons) and `spinner`. */
    classNames?: SlotClassNames<ButtonSlot>;
  };

const DEFAULT_PRESS_SCALE = 0.95;
const MIN_PRESS_SCALE = 0.8;
const MAX_PRESS_SCALE = 1;

function resolvePressScale(pressScale: number) {
  if (!Number.isFinite(pressScale)) return DEFAULT_PRESS_SCALE;
  return Math.min(Math.max(pressScale, MIN_PRESS_SCALE), MAX_PRESS_SCALE);
}

const isActivationKey = (key: string) => key === " " || key === "Enter";

/**
 * A tactile button that scales down and flattens its shadow while pressed (pointer or
 * keyboard). No press feedback while disabled, aria-disabled or loading.
 *
 * CSS variables:
 * - `--press-shadow-color` (default `var(--color-foreground)`): colour of the resting / pressed shadow
 *
 * Slots (`classNames`):
 * - `content` → `data-slot="button-content"`: label + icons
 * - `spinner` → `data-slot="button-spinner"`: loading spinner overlay
 */
export function PressButton({
  className,
  classNames,
  variant,
  size,
  pressScale = DEFAULT_PRESS_SCALE,
  loading = false,
  loadingText,
  spinner,
  leftIcon,
  rightIcon,
  disabled,
  type = "button",
  children,
  onClick,
  onPointerDown,
  onPointerUp,
  onPointerLeave,
  onPointerCancel,
  onLostPointerCapture,
  onKeyDown,
  onKeyUp,
  onBlur,
  "aria-disabled": ariaDisabled,
  ...props
}: PressButtonProps) {
  const reduceMotion = useReducedMotionConfig();
  const inert = isButtonInert({ disabled, loading, "aria-disabled": ariaDisabled });
  const state = getButtonStateProps({ disabled, loading, "aria-disabled": ariaDisabled });
  const [pressedState, setPressed] = React.useState(false);
  // A disabled button never receives pointerup, so drop the press as soon as it becomes inert
  // (adjusting state during render, not in an effect) and never show it while inert.
  if (inert && pressedState) setPressed(false);
  const pressed = pressedState && !inert;

  const press = () => {
    if (!inert) setPressed(true);
  };
  const release = () => setPressed(false);

  return (
    <motion.button
      type={type}
      data-slot="button"
      data-pressed={pressed || undefined}
      className={cn(
        "[--press-shadow-color:var(--color-foreground)]",
        buttonVariants({ variant, size }),
        "shadow-md shadow-(color:--press-shadow-color)/10",
        "data-pressed:shadow-xs data-pressed:shadow-(color:--press-shadow-color)/5",
        reduceMotion && "transition-none",
        className,
      )}
      animate={{ scale: pressed && !reduceMotion ? resolvePressScale(pressScale) : 1 }}
      transition={spring.snappy}
      {...state}
      {...props}
      onPointerDown={composeEventHandlers(
        onPointerDown,
        (event: React.PointerEvent<HTMLButtonElement>) => {
          if (event.button === 0) press();
        },
      )}
      onPointerUp={composeEventHandlers(onPointerUp, release)}
      onPointerLeave={composeEventHandlers(onPointerLeave, release)}
      onPointerCancel={composeEventHandlers(onPointerCancel, release)}
      onLostPointerCapture={composeEventHandlers(onLostPointerCapture, release)}
      onKeyDown={composeEventHandlers(
        onKeyDown,
        (event: React.KeyboardEvent<HTMLButtonElement>) => {
          // Same tactile feedback for keyboard activation.
          if (isActivationKey(event.key)) press();
        },
      )}
      onKeyUp={composeEventHandlers(onKeyUp, (event: React.KeyboardEvent<HTMLButtonElement>) => {
        if (isActivationKey(event.key)) release();
      })}
      onBlur={composeEventHandlers(onBlur, release)}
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
    </motion.button>
  );
}
