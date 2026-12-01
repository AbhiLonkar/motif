import * as React from "react";
import {
  animate,
  motion,
  useMotionTemplate,
  useMotionValue,
  useReducedMotionConfig,
} from "motion/react";
import { cn } from "@/lib/utils";
import { duration, ease } from "@/lib/motion";
import { Card, composeEventHandlers, type CardProps, type SlotClassNames } from "./card";

export type SpotlightCardProps = CardProps & {
  /** Class names for `spotlight` (the radial highlight layer). */
  classNames?: SlotClassNames<"spotlight">;
};

/**
 * A card with a soft radial highlight that follows the pointer (mouse / pen) and fades out on
 * leave. Keyboard focus inside the card lights it from the centre. Driven by motion values,
 * so moving the pointer never re-renders React. No effect on touch, while disabled or loading.
 *
 * CSS variables (override with a className like `[--spotlight-size:30rem]` or `style`):
 * - `--spotlight-color`: highlight colour (default primary at 18%).
 * - `--spotlight-size`: radius of the highlight (default `20rem`).
 *
 * Slots: `spotlight` (`data-slot="spotlight-card-spotlight"`). All Card parts work inside.
 */
export function SpotlightCard({
  className,
  classNames,
  children,
  disabled,
  loading,
  onPointerMove,
  onPointerLeave,
  onFocus,
  onBlur,
  ...props
}: SpotlightCardProps) {
  const reduceMotion = useReducedMotionConfig();
  const inert = Boolean(disabled || loading);
  const x = useMotionValue(0);
  const y = useMotionValue(0);
  const opacity = useMotionValue(0);
  const background = useMotionTemplate`radial-gradient(var(--spotlight-size) circle at ${x}px ${y}px, var(--spotlight-color), transparent 70%)`;
  const shown = React.useRef(false);

  const fade = React.useCallback(
    (visible: boolean) => {
      if (shown.current === visible) return;
      shown.current = visible;
      const target = visible ? 1 : 0;
      if (reduceMotion) opacity.jump(target);
      else animate(opacity, target, { duration: duration.base, ease: ease.out });
    },
    [opacity, reduceMotion],
  );

  // A disabled card never gets pointerleave, so hide the light as soon as it becomes inert.
  React.useEffect(() => {
    if (inert) fade(false);
  }, [inert, fade]);

  return (
    <Card
      className={cn(
        "[--spotlight-color:color-mix(in_oklab,var(--color-primary)_18%,transparent)] [--spotlight-size:20rem]",
        className,
      )}
      disabled={disabled}
      loading={loading}
      {...props}
      onPointerMove={composeEventHandlers(
        onPointerMove,
        (event: React.PointerEvent<HTMLDivElement>) => {
          if (inert || event.pointerType === "touch") return;
          const rect = event.currentTarget.getBoundingClientRect();
          x.set(event.clientX - rect.left);
          y.set(event.clientY - rect.top);
          fade(true);
        },
      )}
      onPointerLeave={composeEventHandlers(onPointerLeave, () => fade(false))}
      onFocus={composeEventHandlers(onFocus, (event: React.FocusEvent<HTMLDivElement>) => {
        if (inert || !(event.target instanceof Element) || !event.target.matches(":focus-visible"))
          return;
        const rect = event.currentTarget.getBoundingClientRect();
        x.jump(rect.width / 2);
        y.jump(rect.height / 2);
        fade(true);
      })}
      onBlur={composeEventHandlers(onBlur, (event: React.FocusEvent<HTMLDivElement>) => {
        if (!event.currentTarget.contains(event.relatedTarget)) fade(false);
      })}
    >
      <motion.div
        aria-hidden
        data-slot="spotlight-card-spotlight"
        className={cn("pointer-events-none absolute inset-0 -z-10", classNames?.spotlight)}
        style={{ background, opacity }}
      />
      {children}
    </Card>
  );
}
