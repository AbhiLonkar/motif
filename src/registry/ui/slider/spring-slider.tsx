import * as React from "react";
import { motion, useReducedMotionConfig } from "motion/react";
import { cn } from "@/lib/utils";
import { spring } from "@/lib/motion";
import { Slider, type SliderProps } from "./slider";

export type SpringSliderProps = SliderProps;

/**
 * Slider whose thumb grows with a spring while it is held (transform only). The thumb's own
 * border / fill move into a scaled child, so the focus ring and hit area stay put. With
 * reduced motion the thumb doesn't scale.
 */
export function SpringSlider({ classNames, renderThumb, ...rest }: SpringSliderProps) {
  const reduceMotion = useReducedMotionConfig();
  return (
    <Slider
      {...rest}
      classNames={{
        ...classNames,
        thumb: cn("border-transparent bg-transparent shadow-none", classNames?.thumb),
      }}
      renderThumb={(state) => (
        <>
          <motion.span
            aria-hidden="true"
            data-slot="spring-slider-thumb"
            className="absolute inset-0 rounded-full border-2 border-(--slider-range-color) bg-(--slider-thumb-color) shadow-xs"
            animate={{ scale: state.dragging && !reduceMotion ? 1.35 : 1 }}
            transition={reduceMotion ? { duration: 0 } : spring.bouncy}
          />
          {renderThumb?.(state)}
        </>
      )}
    />
  );
}
