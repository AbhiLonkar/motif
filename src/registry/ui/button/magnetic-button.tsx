import * as React from "react";
import { motion, useReducedMotionConfig, useSpring } from "motion/react";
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

export type MagneticButtonSlot = ButtonSlot | "label";

export type MagneticButtonProps = NativeButtonProps &
  ButtonSizeProps &
  ButtonContentProps & {
    variant?: ButtonVariant | null;
    /** How far the button follows the cursor, as a fraction of the cursor's offset. 0–1. */
    strength?: number;
    /** Class names for inner elements: `label` (parallax wrapper), `content`, `spinner`. */
    classNames?: SlotClassNames<MagneticButtonSlot>;
  };

const DEFAULT_STRENGTH = 0.3;
/** The label travels a little further than the surface for a subtle parallax. */
const LABEL_PARALLAX = 0.35;

function resolveStrength(strength: number) {
  if (!Number.isFinite(strength)) return DEFAULT_STRENGTH;
  return Math.min(Math.max(strength, 0), 1);
}

/**
 * A button that drifts toward the pointer (mouse / pen only) and springs back on leave.
 * No pull while disabled, aria-disabled, loading or with reduced motion.
 *
 * CSS variables: none (pull is controlled by the `strength` prop).
 *
 * Slots (`classNames`):
 * - `label` → `data-slot="magnetic-button-label"`: parallax wrapper around the content
 * - `content` → `data-slot="button-content"`: label + icons
 * - `spinner` → `data-slot="button-spinner"`: loading spinner overlay
 */
export function MagneticButton({
  className,
  classNames,
  variant,
  size,
  strength = DEFAULT_STRENGTH,
  loading = false,
  loadingText,
  spinner,
  leftIcon,
  rightIcon,
  disabled,
  type = "button",
  style,
  children,
  onClick,
  onPointerMove,
  onPointerLeave,
  "aria-disabled": ariaDisabled,
  ...props
}: MagneticButtonProps) {
  const reduceMotion = useReducedMotionConfig();
  const inert = isButtonInert({ disabled, loading, "aria-disabled": ariaDisabled });
  const state = getButtonStateProps({ disabled, loading, "aria-disabled": ariaDisabled });
  const x = useSpring(0, spring.gentle);
  const y = useSpring(0, spring.gentle);
  const labelX = useSpring(0, spring.gentle);
  const labelY = useSpring(0, spring.gentle);

  const reset = React.useCallback(() => {
    x.set(0);
    y.set(0);
    labelX.set(0);
    labelY.set(0);
  }, [x, y, labelX, labelY]);

  // A disabled button never receives pointerleave, so spring back as soon as the pull stops
  // being allowed. These are motion values, not React state.
  React.useEffect(() => {
    if (inert || reduceMotion) reset();
  }, [inert, reduceMotion, reset]);

  return (
    <motion.button
      type={type}
      data-slot="button"
      className={cn(buttonVariants({ variant, size }), "will-change-transform", className)}
      style={{ ...style, x, y }}
      {...state}
      {...props}
      onPointerMove={composeEventHandlers(
        onPointerMove,
        (event: React.PointerEvent<HTMLButtonElement>) => {
          if (reduceMotion || inert || event.pointerType === "touch") return;
          // The rect includes the current offset; subtract it to measure from the resting centre,
          // otherwise the button under-follows the pointer.
          const rect = event.currentTarget.getBoundingClientRect();
          const dx = event.clientX - (rect.left + rect.width / 2 - x.get());
          const dy = event.clientY - (rect.top + rect.height / 2 - y.get());
          const k = resolveStrength(strength);
          x.set(dx * k);
          y.set(dy * k);
          labelX.set(dx * k * LABEL_PARALLAX);
          labelY.set(dy * k * LABEL_PARALLAX);
        },
      )}
      onPointerLeave={composeEventHandlers(onPointerLeave, reset)}
      onClick={guardClick(inert, onClick)}
    >
      <motion.span
        data-slot="magnetic-button-label"
        className={cn(
          "relative inline-flex items-center justify-center gap-[inherit]",
          classNames?.label,
        )}
        style={{ x: labelX, y: labelY }}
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
      </motion.span>
    </motion.button>
  );
}
