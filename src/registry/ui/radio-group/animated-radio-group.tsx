import { motion, useReducedMotionConfig } from "motion/react";
import { duration, spring } from "@/lib/motion";
import { RadioGroupItem, type RadioGroupItemProps } from "./radio-group";

/**
 * Radio whose dot springs in (and out). Same native input; with reduced motion the dot fades
 * instead of springing.
 */
export function AnimatedRadioItem(props: Omit<RadioGroupItemProps, "icon">) {
  const reduceMotion = Boolean(useReducedMotionConfig());
  return (
    <RadioGroupItem
      {...props}
      icon={({ checked }) => (
        <motion.span
          data-slot="animated-radio-dot"
          className="size-[50%] rounded-full bg-(--radio-color)"
          initial={false}
          animate={
            reduceMotion
              ? { opacity: checked ? 1 : 0 }
              : { scale: checked ? 1 : 0, opacity: checked ? 1 : 0 }
          }
          transition={reduceMotion ? { duration: duration.fast } : spring.bouncy}
        />
      )}
    />
  );
}
