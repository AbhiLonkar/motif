import { cn } from "@/lib/utils";
import {
  PointerPosition,
  PointerRoot,
  usePointerCursor,
  type PointerBaseProps,
  type SlotClassNames,
} from "./pointer";

export type BlendPointerProps = PointerBaseProps & {
  /** Class names for `circle`. */
  classNames?: SlotClassNames<"circle">;
};

/**
 * A large circle with `mix-blend-mode: difference`: it inverts whatever is under it, so text
 * and focus rings stay visible (inverted) instead of being covered. Grows over interactive
 * elements and shrinks away over form fields. Follows on a snappy spring (exact with reduced
 * motion).
 *
 * Colour: difference blending needs a near-white source to invert in both themes, so the
 * default is the foreground token lifted to near-white with relative colour syntax (keeps the
 * brand hue). Set `--pointer-color` to any token for a tinted effect.
 *
 * CSS variables:
 * - `--pointer-size`: base size; the circle is twice that (size prop: sm, md, lg)
 * - `--pointer-color`: circle colour (default `oklch(from var(--color-foreground) 0.98 0.02 h)`)
 * - `--pointer-hover-scale`: scale over interactive elements (default 1.5)
 *
 * Slots: `circle` (`data-slot="blend-pointer-circle"`).
 */
export function BlendPointer({ disabled, className, classNames, ...props }: BlendPointerProps) {
  const cursor = usePointerCursor({ lag: "snappy", disabled });
  if (!cursor.enabled) return null;

  return (
    <PointerRoot
      cursor={cursor}
      // The blend must sit on the root: it is the stacking context that composites with the page.
      className={cn(
        "mix-blend-difference [--pointer-color:oklch(from_var(--color-foreground)_0.98_0.02_h)] [--pointer-hover-scale:1.5]",
        className,
      )}
      {...props}
    >
      <PointerPosition x={cursor.lagX} y={cursor.lagY}>
        <div
          data-slot="blend-pointer-circle"
          className={cn(
            "size-[calc(var(--pointer-size)*2)] -translate-x-1/2 -translate-y-1/2 rounded-full bg-(--pointer-color)",
            cursor.reduceMotion
              ? "transition-none"
              : "transition-[scale] duration-motion-base ease-motion-out",
            "group-data-hover/pointer:scale-(--pointer-hover-scale) group-data-native/pointer:scale-[0.15]",
            classNames?.circle,
          )}
        />
      </PointerPosition>
    </PointerRoot>
  );
}
