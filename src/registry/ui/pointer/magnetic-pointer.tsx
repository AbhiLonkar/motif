import * as React from "react";
import { motion, useReducedMotionConfig, useSpring } from "motion/react";
import { cn } from "@/lib/utils";
import { composeEventHandlers, dataAttr } from "@/lib/compose";
import { spring } from "@/lib/motion";
import { useIsTouch } from "@/lib/use-media-query";

/** Native drag / CSS-animation handlers clash with motion's gesture props of the same name. */
type NativeDivProps = Omit<
  React.ComponentProps<"div">,
  "onAnimationStart" | "onDrag" | "onDragStart" | "onDragEnd"
>;

export type MagneticAreaProps = NativeDivProps & {
  /** How far the child follows the pointer, as a fraction of the pointer's offset. 0–1 (default 0.3). */
  strength?: number;
  /** No pull (springs back to rest). */
  disabled?: boolean;
};

const DEFAULT_STRENGTH = 0.3;
const INERT_TARGET = ':disabled,[aria-disabled="true"]';

function resolveStrength(strength: number) {
  if (!Number.isFinite(strength)) return DEFAULT_STRENGTH;
  return Math.min(Math.max(strength, 0), 1);
}

/**
 * Wraps any child (a Button, a link, an icon) and pulls it toward the pointer while hovered,
 * springing back on leave. Not a cursor, but part of the pointer family: pair it with a
 * custom pointer for a "sticky" feel. The measurement subtracts the current offset, so the
 * pull is relative to the resting position. No pull on touch, with reduced motion, while
 * `disabled`, or over a disabled / aria-disabled child; it resets as soon as any of these
 * becomes true. Driven by springs (motion values), so moving the pointer never re-renders.
 *
 * CSS variables: none (the pull is the `strength` prop). Inline-block by default; pass a
 * className to change the display.
 *
 * Slots: root `data-slot="magnetic-area"` (`data-disabled`).
 */
export function MagneticArea({
  strength = DEFAULT_STRENGTH,
  disabled = false,
  className,
  style,
  onPointerMove,
  onPointerLeave,
  children,
  ...props
}: MagneticAreaProps) {
  const reduceMotion = useReducedMotionConfig() ?? false;
  const isTouch = useIsTouch();
  const off = disabled || reduceMotion || isTouch;
  const x = useSpring(0, spring.gentle);
  const y = useSpring(0, spring.gentle);

  const reset = React.useCallback(
    (instant: boolean) => {
      if (instant) {
        x.jump(0);
        y.jump(0);
      } else {
        x.set(0);
        y.set(0);
      }
    },
    [x, y],
  );

  // A disabled child never sends pointerleave; spring back as soon as the pull is not allowed.
  React.useEffect(() => {
    if (off) reset(reduceMotion);
  }, [off, reduceMotion, reset]);

  return (
    <motion.div
      data-slot="magnetic-area"
      data-disabled={dataAttr(disabled)}
      className={cn("inline-block will-change-transform", className)}
      {...props}
      style={{ ...style, x, y }}
      onPointerMove={composeEventHandlers(
        onPointerMove,
        (event: React.PointerEvent<HTMLDivElement>) => {
          if (off || event.pointerType === "touch") return;
          // Disabled buttons often have pointer-events: none, so the event lands on the wrapper:
          // check the hovered element and the wrapped child.
          const overInert =
            (event.target instanceof Element && event.target.closest(INERT_TARGET) !== null) ||
            event.currentTarget.firstElementChild?.matches(INERT_TARGET) === true;
          if (overInert) {
            reset(false);
            return;
          }
          // The rect includes the current offset; subtract it to measure from the resting centre.
          const rect = event.currentTarget.getBoundingClientRect();
          const k = resolveStrength(strength);
          x.set((event.clientX - (rect.left + rect.width / 2 - x.get())) * k);
          y.set((event.clientY - (rect.top + rect.height / 2 - y.get())) * k);
        },
      )}
      onPointerLeave={composeEventHandlers(onPointerLeave, () => reset(reduceMotion))}
    >
      {children}
    </motion.div>
  );
}
