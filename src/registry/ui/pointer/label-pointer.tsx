import * as React from "react";
import { AnimatePresence, motion } from "motion/react";
import { cn } from "@/lib/utils";
import { duration, ease } from "@/lib/motion";
import {
  PointerPosition,
  PointerRoot,
  usePointerCursor,
  type PointerBaseProps,
  type SlotClassNames,
} from "./pointer";

export type LabelPointerSlot = "dot" | "label";

export type LabelPointerProps = PointerBaseProps & {
  /** Class names for `dot` (idle state) and `label` (the pill). */
  classNames?: SlotClassNames<LabelPointerSlot>;
};

/** Labels longer than this are cut (the pill also truncates visually). */
const MAX_LABEL_LENGTH = 32;
const MORPH = { duration: duration.base, ease: ease.out };

function readLabel(element: Element | null) {
  const raw = element?.closest("[data-cursor-label]")?.getAttribute("data-cursor-label") ?? "";
  const text = raw.trim().slice(0, MAX_LABEL_LENGTH);
  return text === "" ? null : text;
}

/**
 * A dot that morphs into a pill showing the hovered element's `data-cursor-label`
 * (e.g. `<a data-cursor-label="View">`). React state changes only when the label text changes,
 * never per move. The pill sits beside the pointer (towards the inline end, so it flips in RTL)
 * rather than over the target, and the pointer hides while the keyboard moves focus, so focus
 * rings stay visible. The label is decorative (`aria-hidden`): keep the real name on the target.
 * Reduced motion: no spring lag, and the morph is a plain fade.
 *
 * CSS variables:
 * - `--pointer-size`: base size; the idle dot is half of it (size prop: sm, md, lg)
 * - `--pointer-color`: dot and pill background (default foreground)
 * - `--label-pointer-foreground`: pill text colour (default background)
 *
 * Slots: `dot` (`data-slot="label-pointer-dot"`), `label` (`data-slot="label-pointer-label"`).
 */
export function LabelPointer({ disabled, className, classNames, ...props }: LabelPointerProps) {
  const cursor = usePointerCursor({ lag: "snappy", disabled });
  const { target, reduceMotion } = cursor;
  const [label, setLabel] = React.useState<string | null>(null);

  // Subscribed to the hovered *element* (changes only when it changes), and state is set only
  // when the label text differs.
  React.useEffect(() => {
    let current: string | null = null;
    return target.on("change", (element) => {
      const next = readLabel(element);
      if (next === current) return;
      current = next;
      setLabel(next);
    });
  }, [target]);

  if (!cursor.enabled) return null;

  const hidden = reduceMotion ? { opacity: 0 } : { opacity: 0, scale: 0.4 };
  const shown = reduceMotion ? { opacity: 1 } : { opacity: 1, scale: 1 };

  return (
    <PointerRoot
      cursor={cursor}
      data-state={label === null ? "idle" : "label"}
      className={cn("[--label-pointer-foreground:var(--color-background)]", className)}
      {...props}
    >
      <PointerPosition
        x={cursor.lagX}
        y={cursor.lagY}
        // Over form fields the native caret shows instead (opacity here, motion owns the parts').
        className="transition-opacity duration-motion-fast group-data-native/pointer:opacity-0"
      >
        <motion.div
          data-slot="label-pointer-dot"
          className={cn(
            "size-[calc(var(--pointer-size)*0.5)] -translate-x-1/2 -translate-y-1/2 rounded-full bg-(--pointer-color)",
            classNames?.dot,
          )}
          initial={false}
          animate={label === null ? shown : hidden}
          transition={MORPH}
        />
        <AnimatePresence initial={false}>
          {label !== null && (
            <motion.div
              key={label}
              data-slot="label-pointer-label"
              className={cn(
                "absolute start-3 top-3 max-w-48 origin-top-left truncate rounded-full bg-(--pointer-color) px-3 py-1 text-xs font-medium text-(--label-pointer-foreground) shadow-sm rtl:origin-top-right",
                classNames?.label,
              )}
              initial={hidden}
              animate={shown}
              exit={hidden}
              transition={MORPH}
            >
              {label}
            </motion.div>
          )}
        </AnimatePresence>
      </PointerPosition>
    </PointerRoot>
  );
}
