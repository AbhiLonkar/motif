import { cn } from "@/lib/utils";
import {
  PointerPosition,
  PointerRoot,
  usePointerCursor,
  type PointerBaseProps,
  type SlotClassNames,
} from "./pointer";

export type DotRingPointerSlot = "ring" | "dot";

export type DotRingPointerProps = PointerBaseProps & {
  /** Class names for `ring` (the lagging circle) and `dot` (the exact point). */
  classNames?: SlotClassNames<DotRingPointerSlot>;
};

/**
 * A small dot exactly at the pointer and a ring that follows on a spring. Over links, buttons
 * and `[data-cursor]` elements the ring grows and fills faintly; over form fields both fade so
 * the native text cursor shows. Reduced motion: the ring follows exactly and doesn't animate.
 *
 * Use inside `PointerArea` (scoped) or `PointerProvider` (global).
 *
 * CSS variables:
 * - `--pointer-size`: ring diameter (size prop: sm 1.25rem, md 2rem, lg 3rem)
 * - `--pointer-color`: ring and dot colour (default foreground)
 * - `--pointer-hover-scale`: ring scale over interactive elements (default 1.75)
 * - `--dot-ring-dot-size`: dot diameter (default 0.375rem)
 *
 * Slots: `ring` (`data-slot="dot-ring-pointer-ring"`), `dot` (`data-slot="dot-ring-pointer-dot"`).
 */
export function DotRingPointer({ disabled, className, classNames, ...props }: DotRingPointerProps) {
  const cursor = usePointerCursor({ lag: "gentle", disabled });
  if (!cursor.enabled) return null;

  const transition = cursor.reduceMotion
    ? "transition-none"
    : "transition-[scale,opacity,background-color] duration-motion-base ease-motion-out";

  return (
    <PointerRoot
      cursor={cursor}
      className={cn("[--dot-ring-dot-size:0.375rem] [--pointer-hover-scale:1.75]", className)}
      {...props}
    >
      <PointerPosition x={cursor.lagX} y={cursor.lagY}>
        <div
          data-slot="dot-ring-pointer-ring"
          className={cn(
            "size-(--pointer-size) -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-(--pointer-color) opacity-60",
            transition,
            "group-data-hover/pointer:scale-(--pointer-hover-scale) group-data-hover/pointer:bg-(--pointer-color)/10 group-data-hover/pointer:opacity-90",
            "group-data-native/pointer:opacity-0",
            classNames?.ring,
          )}
        />
      </PointerPosition>
      <PointerPosition x={cursor.x} y={cursor.y}>
        <div
          data-slot="dot-ring-pointer-dot"
          className={cn(
            "size-(--dot-ring-dot-size) -translate-x-1/2 -translate-y-1/2 rounded-full bg-(--pointer-color)",
            transition,
            "group-data-native/pointer:opacity-0",
            classNames?.dot,
          )}
        />
      </PointerPosition>
    </PointerRoot>
  );
}
