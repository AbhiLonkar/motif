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
  isButtonInert,
  type ButtonContentProps,
  type ButtonSizeProps,
  type ButtonSlot,
  type ButtonVariant,
  type SlotClassNames,
} from "./button";

export type RippleButtonSlot = ButtonSlot | "ripples" | "ripple";

export type RippleButtonProps = React.ComponentProps<"button"> &
  ButtonSizeProps &
  ButtonContentProps & {
    variant?: ButtonVariant | null;
    /** Class names for inner elements: `ripples`, `ripple`, `content`, `spinner`. */
    classNames?: SlotClassNames<RippleButtonSlot>;
  };

interface Ripple {
  id: number;
  x: number;
  y: number;
  size: number;
  /** Captured at spawn so a reduced-motion change mid-animation can't strand the ripple. */
  reduced: boolean;
}

const RIPPLE_DURATION = duration.slow * 1.5;
const FLASH_DURATION = duration.base;
/** Rapid clicking can't pile up unbounded ripples; the oldest are dropped first. */
const MAX_RIPPLES = 8;
/** The reduced-motion flash starts fainter than a full ripple. */
const FLASH_OPACITY = 0.6;

/** Ripple keys only need to be unique; a module counter is read only in event handlers. */
let nextRippleId = 0;

/**
 * A button that emits an ink ripple from the press point (from the centre for keyboard
 * activation). No ripples while disabled, aria-disabled or loading; reduced motion swaps the
 * expanding circle for a brief flat flash.
 *
 * CSS variables:
 * - `--ripple-color` (default `currentColor`): ripple colour
 * - `--ripple-opacity` (default `0.25`): peak ripple opacity, 0–1
 *
 * Slots (`classNames`):
 * - `ripples` → `data-slot="ripple-button-ripples"`: clipping container behind the content
 * - `ripple` → `data-slot="ripple-button-ripple"`: each ripple element
 * - `content` → `data-slot="button-content"`: label + icons
 * - `spinner` → `data-slot="button-spinner"`: loading spinner overlay
 */
export function RippleButton({
  className,
  classNames,
  variant,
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
  onPointerDown,
  onKeyDown,
  "aria-disabled": ariaDisabled,
  ...props
}: RippleButtonProps) {
  const reduceMotion = useReducedMotionConfig();
  const inert = isButtonInert({ disabled, loading, "aria-disabled": ariaDisabled });
  const state = getButtonStateProps({ disabled, loading, "aria-disabled": ariaDisabled });
  const [ripples, setRipples] = React.useState<Ripple[]>([]);

  const spawn = (el: HTMLElement, clientX?: number, clientY?: number) => {
    if (inert) return;
    const rect = el.getBoundingClientRect();
    const x = clientX === undefined ? rect.width / 2 : clientX - rect.left;
    const y = clientY === undefined ? rect.height / 2 : clientY - rect.top;
    // Diameter large enough to reach the farthest corner from the origin.
    const size = 2 * Math.hypot(Math.max(x, rect.width - x), Math.max(y, rect.height - y));
    const id = nextRippleId++;
    const ripple: Ripple = { id, x, y, size, reduced: Boolean(reduceMotion) };
    setRipples((prev) => [...prev, ripple].slice(-MAX_RIPPLES));
  };

  const remove = (id: number) => setRipples((prev) => prev.filter((r) => r.id !== id));

  const rippleClassName = cn(
    "absolute bg-[color-mix(in_oklab,var(--ripple-color)_calc(var(--ripple-opacity)*100%),transparent)]",
    classNames?.ripple,
  );

  return (
    <button
      type={type}
      data-slot="button"
      className={cn(
        "[--ripple-color:currentColor] [--ripple-opacity:0.25]",
        buttonVariants({ variant, size }),
        "isolate overflow-hidden",
        className,
      )}
      {...state}
      {...props}
      onPointerDown={composeEventHandlers(
        onPointerDown,
        (event: React.PointerEvent<HTMLButtonElement>) => {
          if (event.button === 0) spawn(event.currentTarget, event.clientX, event.clientY);
        },
      )}
      onKeyDown={composeEventHandlers(
        onKeyDown,
        (event: React.KeyboardEvent<HTMLButtonElement>) => {
          // Keyboard activation ripples from the centre.
          if ((event.key === "Enter" || event.key === " ") && !event.repeat) {
            spawn(event.currentTarget);
          }
        },
      )}
      onClick={guardClick(inert, onClick)}
    >
      <span
        aria-hidden
        data-slot="ripple-button-ripples"
        className={cn("pointer-events-none absolute inset-0 -z-10", classNames?.ripples)}
      >
        {ripples.map((r) =>
          r.reduced ? (
            // Reduced motion: a brief flat flash instead of an expanding circle.
            <motion.span
              key={r.id}
              data-slot="ripple-button-ripple"
              className={cn("inset-0", rippleClassName)}
              initial={{ opacity: FLASH_OPACITY }}
              animate={{ opacity: 0 }}
              transition={{ duration: FLASH_DURATION, ease: ease.out }}
              onAnimationComplete={() => remove(r.id)}
            />
          ) : (
            <motion.span
              key={r.id}
              data-slot="ripple-button-ripple"
              className={cn("rounded-full", rippleClassName)}
              style={{
                left: r.x - r.size / 2,
                top: r.y - r.size / 2,
                width: r.size,
                height: r.size,
              }}
              initial={{ scale: 0, opacity: 1 }}
              animate={{ scale: 1, opacity: 0 }}
              transition={{
                scale: { duration: RIPPLE_DURATION, ease: ease.out },
                opacity: { duration: RIPPLE_DURATION, ease: ease.in },
              }}
              onAnimationComplete={() => remove(r.id)}
            />
          ),
        )}
      </span>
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
