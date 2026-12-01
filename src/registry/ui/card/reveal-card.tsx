import type * as React from "react";
import { useReducedMotionConfig } from "motion/react";
import { cn } from "@/lib/utils";
import { Card, type CardProps, type SlotClassNames } from "./card";

export type RevealCardProps = CardProps & {
  /** Extra content (actions, details) that slides up over the bottom of the card. */
  reveal: React.ReactNode;
  /** Class names for `reveal` (the sliding panel). */
  classNames?: SlotClassNames<"reveal">;
};

/**
 * A card whose extra content slides up from the bottom on hover **and** when anything inside
 * the card has keyboard focus (focus-within), so Tab reaches and reveals it. On touch-first
 * devices (`hover: none`) the panel is shown in normal flow from the start. The panel is never
 * hidden from screen readers; it is only visually deferred. Reduced motion fades instead of
 * sliding.
 *
 * CSS variables: none of its own (uses the card's `--card-padding`). The panel inherits the
 * card's background colour (`bg-inherit`).
 *
 * Slots: `reveal` (`data-slot="reveal-card-reveal"`). All Card parts work inside.
 */
export function RevealCard({ className, classNames, reveal, children, ...props }: RevealCardProps) {
  const reduceMotion = useReducedMotionConfig();
  return (
    <Card className={cn("group/reveal-card", className)} {...props}>
      {children}
      <div
        data-slot="reveal-card-reveal"
        className={cn(
          // Touch / no hover: an ordinary block at the end of the card.
          "relative z-10 flex min-w-0 flex-wrap items-center gap-2 px-(--card-padding)",
          // Hover-capable: an overlay parked below the card's clipped bottom edge.
          "[@media(hover:hover)]:absolute [@media(hover:hover)]:inset-x-0 [@media(hover:hover)]:bottom-0",
          "[@media(hover:hover)]:border-t [@media(hover:hover)]:border-border [@media(hover:hover)]:bg-inherit [@media(hover:hover)]:py-[calc(var(--card-padding)*0.75)]",
          "[@media(hover:hover)]:translate-y-full [@media(hover:hover)]:opacity-0",
          "group-focus-within/reveal-card:translate-y-0 group-focus-within/reveal-card:opacity-100",
          "group-hover/reveal-card:translate-y-0 group-hover/reveal-card:opacity-100",
          "transition-[translate,opacity] duration-motion-base ease-motion-out",
          reduceMotion && "transition-opacity [@media(hover:hover)]:translate-y-0",
          classNames?.reveal,
        )}
      >
        {reveal}
      </div>
    </Card>
  );
}
