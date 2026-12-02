import * as React from "react";
import { useReducedMotionConfig } from "motion/react";
import { cn } from "@/lib/utils";
import type { SlotClassNames } from "@/lib/compose";
import { useFieldContext } from "@/lib/use-field";
import { Input, type InputProps, type InputSize } from "./input";

export type FloatingLabelInputProps = Omit<InputProps, "classNames"> & {
  /** The label (a real `<label htmlFor>`). Required: the floating label is the field's name. */
  label: React.ReactNode;
  /** `className` targets the `<input>`; these target the wrapper, label and spinner. */
  classNames?: SlotClassNames<"root" | "label" | "spinner">;
};

// Height + horizontal inset per size, matching inputVariants (h-8/10/12, px-2.5/3/4).
const SIZE_VARS: Record<InputSize, string> = {
  sm: "[--floating-label-input-height:2rem] [--floating-label-input-inset:0.625rem]",
  md: "[--floating-label-input-height:2.5rem] [--floating-label-input-inset:0.75rem]",
  lg: "[--floating-label-input-height:3rem] [--floating-label-input-inset:1rem]",
};

/**
 * Input whose label rests inside the box and floats onto the border when the input is focused
 * or has a value. Pure CSS (`:has()`), so it is correct for default values, React Hook Form
 * values, browser autofill (`:autofill`) and server rendering, with no JS measuring. A
 * `placeholder` (if any) only shows while focused, so it never overlaps the label.
 *
 * Animates `translate` + `scale` only; instant with reduced motion. RTL-aware (logical inset,
 * mirrored transform origin).
 *
 * CSS variables: `--floating-label-input-height` (per size), `--floating-label-input-inset`
 * (per size), `--floating-label-input-scale` (0.8: floated label scale).
 */
export function FloatingLabelInput({
  label,
  size,
  id,
  placeholder,
  className,
  classNames,
  ...rest
}: FloatingLabelInputProps) {
  const reduceMotion = useReducedMotionConfig();
  const field = useFieldContext();
  const autoId = React.useId();
  const inputId = id ?? field?.controlId ?? autoId;
  const required = rest.required ?? field?.required ?? false;

  return (
    <span
      data-slot="floating-label-input"
      className={cn(
        SIZE_VARS[size ?? "md"],
        "[--floating-label-input-progress:0] [--floating-label-input-scale:0.8]",
        "group/floating relative flex w-full min-w-0",
        // Floated when focused, filled (placeholder not shown) or autofilled.
        "has-[input:-webkit-autofill]:[--floating-label-input-progress:1] has-[input:autofill]:[--floating-label-input-progress:1] has-[input:focus]:[--floating-label-input-progress:1] has-[input:not(:placeholder-shown)]:[--floating-label-input-progress:1]",
        classNames?.root,
      )}
    >
      <Input
        id={inputId}
        size={size}
        // A placeholder is required for :placeholder-shown; a space is invisible.
        placeholder={placeholder ?? " "}
        className={cn(
          "placeholder:text-transparent focus:placeholder:text-muted-foreground",
          className,
        )}
        classNames={{ spinner: classNames?.spinner }}
        {...rest}
      />
      <label
        htmlFor={inputId}
        data-slot="floating-label-input-label"
        className={cn(
          "pointer-events-none absolute start-(--floating-label-input-inset) top-1/2 -ms-1 max-w-[calc(100%-2*var(--floating-label-input-inset))] truncate rounded-sm bg-background px-1",
          "text-base leading-normal text-muted-foreground md:text-sm",
          size === "lg" && "md:text-base",
          "origin-[0%_50%] rtl:origin-[100%_50%]",
          "translate-y-[calc(-50%_-_var(--floating-label-input-progress)*var(--floating-label-input-height)/2)]",
          "scale-[calc(1_-_var(--floating-label-input-progress)*(1_-_var(--floating-label-input-scale)))]",
          "group-focus-within/floating:text-primary group-has-[input:disabled]/floating:opacity-50 group-has-[input[aria-invalid=true]]/floating:text-destructive",
          reduceMotion
            ? "transition-none"
            : "transition-[translate,scale,color] duration-motion-fast ease-motion-out",
          classNames?.label,
        )}
      >
        {label}
        {required && (
          <span aria-hidden className="ms-0.5 text-destructive">
            *
          </span>
        )}
      </label>
    </span>
  );
}
