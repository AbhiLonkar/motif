import type * as React from "react";
import { motion, useTransform } from "motion/react";
import { cn } from "@/lib/utils";
import {
  PointerPosition,
  PointerRoot,
  usePointerCursor,
  type PointerBaseProps,
  type PointerSpring,
  type SlotClassNames,
} from "./pointer";

export type FollowerPointerProps = PointerBaseProps & {
  /** What follows the pointer: an emoji, an icon, an image… (decorative, aria-hidden). */
  children: React.ReactNode;
  /** Spring preset from the motion tokens. Default "bouncy". */
  physics?: PointerSpring;
  /** Lean into the direction of travel. Default true. */
  tilt?: boolean;
  /** Class names for `content` (e.g. an offset like `ms-6 mt-6` to sit beside the pointer). */
  classNames?: SlotClassNames<"content">;
};

/** Degrees of lean per px the follower trails behind the pointer, and the cap. */
const TILT_PER_PX = 0.35;
const MAX_TILT = 20;

/**
 * Any ReactNode (emoji, lucide icon, image) that follows the pointer with spring physics and
 * leans into the movement; grows a little over interactive elements. Reduced motion: it follows exactly and never leans (the lean is
 * derived from the spring's lag, which is zero then).
 *
 * CSS variables:
 * - `--pointer-size`: font size / icon size of the content (size prop: sm, md, lg)
 * - `--pointer-color`: `currentColor` for icons (default foreground)
 *
 * Slots: `content` (`data-slot="follower-pointer-content"`).
 */
export function FollowerPointer({
  children,
  physics = "bouncy",
  tilt = true,
  disabled,
  className,
  classNames,
  ...props
}: FollowerPointerProps) {
  const cursor = usePointerCursor({ lag: physics, disabled });
  const rotate = useTransform<number, number>([cursor.x, cursor.lagX], ([exact, lagging]) => {
    const lean = ((exact ?? 0) - (lagging ?? 0)) * TILT_PER_PX;
    return Math.min(MAX_TILT, Math.max(-MAX_TILT, lean));
  });
  if (!cursor.enabled) return null;

  return (
    <PointerRoot cursor={cursor} className={className} {...props}>
      <PointerPosition
        x={cursor.lagX}
        y={cursor.lagY}
        className="transition-opacity duration-motion-fast group-data-native/pointer:opacity-0"
      >
        <motion.div
          data-slot="follower-pointer-content"
          className={cn(
            "-translate-x-1/2 -translate-y-1/2 text-(length:--pointer-size) leading-none whitespace-nowrap text-(--pointer-color) [&_svg]:size-(--pointer-size)",
            // `scale` is its own CSS property, so it composes with motion's rotate transform.
            cursor.reduceMotion
              ? "transition-none"
              : "transition-[scale] duration-motion-base ease-motion-out",
            "group-data-hover/pointer:scale-[1.25]",
            classNames?.content,
          )}
          style={tilt ? { rotate } : undefined}
        >
          {children}
        </motion.div>
      </PointerPosition>
    </PointerRoot>
  );
}
