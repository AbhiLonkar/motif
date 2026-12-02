import { motion, useReducedMotionConfig } from "motion/react";
import { duration, ease } from "@/lib/motion";
import { Checkbox, type CheckboxProps, type CheckboxState } from "./checkbox";

const DRAW = duration.base;

/**
 * Checkbox whose checkmark is drawn stroke-by-stroke (SVG `pathLength`). Same native input,
 * same props; with reduced motion the mark just appears.
 */
export function DrawCheckbox(props: CheckboxProps) {
  const reduceMotion = Boolean(useReducedMotionConfig());
  const transition = reduceMotion ? { duration: 0 } : { duration: DRAW, ease: ease.out };

  const icon = (state: CheckboxState) => (
    <svg
      data-slot="draw-checkbox-mark"
      viewBox="0 0 24 24"
      aria-hidden
      fill="none"
      stroke="currentColor"
      strokeWidth={3.25}
      strokeLinecap="round"
      strokeLinejoin="round"
      className="absolute size-[72%]"
    >
      <motion.path
        d="M4.5 12.5 9.5 17.5 19.5 6.5"
        initial={false}
        animate={{ pathLength: state === "checked" ? 1 : 0, opacity: state === "checked" ? 1 : 0 }}
        transition={transition}
      />
      <motion.path
        d="M5.5 12H18.5"
        initial={false}
        animate={{
          pathLength: state === "indeterminate" ? 1 : 0,
          opacity: state === "indeterminate" ? 1 : 0,
        }}
        transition={transition}
      />
    </svg>
  );

  return <Checkbox {...props} icon={icon} />;
}
