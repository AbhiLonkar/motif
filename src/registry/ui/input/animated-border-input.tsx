import * as React from "react";
import { motion, useReducedMotionConfig } from "motion/react";
import { cn } from "@/lib/utils";
import type { SlotClassNames } from "@/lib/compose";
import { duration } from "@/lib/motion";
import { Input, type InputProps } from "./input";

/** One full turn of the beam. */
const SPIN = duration.slow * 10;

export type AnimatedBorderInputProps = Omit<InputProps, "classNames"> & {
  /** `className` targets the `<input>`; these target the wrapper, track, beam and spinner. */
  classNames?: SlotClassNames<"root" | "track" | "beam" | "spinner">;
};

/**
 * Input with a gradient beam that travels around its border while focused. The beam is a
 * rotating conic gradient (motion, transform only) clipped to a thin frame; it only exists
 * while the input has focus, so idle inputs do no work. With reduced motion the frame is a
 * static solid ring. Invalid inputs switch the beam to the destructive token.
 *
 * CSS variables: `--animated-border-input-width` (2px: frame thickness),
 * `--animated-border-input-color` (primary: beam / ring colour).
 */
export function AnimatedBorderInput({
  className,
  classNames,
  onFocus,
  onBlur,
  ...rest
}: AnimatedBorderInputProps) {
  const reduceMotion = useReducedMotionConfig();
  const [focused, setFocused] = React.useState(false);

  return (
    <span
      data-slot="animated-border-input"
      data-focused={focused ? "" : undefined}
      className={cn(
        "[--animated-border-input-color:var(--color-primary)] [--animated-border-input-width:2px]",
        "has-[input[aria-invalid=true]]:[--animated-border-input-color:var(--color-destructive)]",
        "group/beam relative isolate flex w-full min-w-0 overflow-hidden rounded-md p-(--animated-border-input-width)",
        classNames?.root,
      )}
    >
      <span
        aria-hidden
        data-slot="animated-border-input-track"
        className={cn(
          "pointer-events-none absolute inset-0 -z-10 rounded-[inherit] opacity-0 group-focus-within/beam:opacity-100",
          reduceMotion
            ? "bg-(--animated-border-input-color)"
            : "bg-(--animated-border-input-color)/45 transition-opacity duration-motion-fast ease-motion-out",
          classNames?.track,
        )}
      />
      {focused && !reduceMotion && (
        <motion.span
          aria-hidden
          data-slot="animated-border-input-beam"
          className={cn(
            "pointer-events-none absolute top-1/2 left-1/2 -z-10 aspect-square w-[150%] -translate-x-1/2 -translate-y-1/2",
            "bg-[conic-gradient(from_0deg,transparent_0deg,transparent_250deg,var(--animated-border-input-color)_340deg,transparent_360deg)]",
            classNames?.beam,
          )}
          initial={{ rotate: 0 }}
          animate={{ rotate: 360 }}
          transition={{ duration: SPIN, ease: "linear", repeat: Infinity }}
        />
      )}
      <Input
        className={cn(
          "rounded-[max(0px,calc(var(--radius-md)-var(--animated-border-input-width)))] bg-clip-padding",
          "focus:border-transparent focus-visible:border-transparent focus-visible:ring-0 focus-visible:ring-offset-0",
          className,
        )}
        classNames={{ spinner: classNames?.spinner }}
        // Always track focus (even if the consumer's handler calls preventDefault).
        onFocus={(event) => {
          onFocus?.(event);
          setFocused(true);
        }}
        onBlur={(event) => {
          onBlur?.(event);
          setFocused(false);
        }}
        {...rest}
      />
    </span>
  );
}
