import { useReducedMotionConfig } from "motion/react";
import { cn } from "@/lib/utils";
import type { SlotClassNames } from "@/lib/compose";
import { Input, type InputProps } from "./input";

export type UnderlineInputProps = Omit<InputProps, "classNames"> & {
  /** Where the focus line grows from. Default "center"; "start" follows the text direction. */
  origin?: "center" | "start";
  /** `className` targets the `<input>`; these target the wrapper, focus line and spinner. */
  classNames?: SlotClassNames<"root" | "line" | "spinner">;
};

/**
 * Minimal input: no box, just a bottom border. On focus a thicker line grows across it
 * (`scale-x` only, from the centre or the inline start, RTL-aware); it is the focus indicator.
 * Invalid inputs turn the line and border destructive. Instant with reduced motion.
 *
 * CSS variables: `--underline-input-color` (primary: focus line), `--underline-input-thickness`
 * (2px: focus line height).
 */
export function UnderlineInput({
  origin = "center",
  className,
  classNames,
  ...rest
}: UnderlineInputProps) {
  const reduceMotion = useReducedMotionConfig();
  return (
    <span
      data-slot="underline-input"
      className={cn(
        "[--underline-input-color:var(--color-primary)] [--underline-input-thickness:2px]",
        "has-[input[aria-invalid=true]]:[--underline-input-color:var(--color-destructive)]",
        "group/underline relative flex w-full min-w-0",
        classNames?.root,
      )}
    >
      <Input
        className={cn(
          "rounded-none border-0 border-b bg-transparent px-0 shadow-none",
          "read-only:bg-transparent hover:border-foreground/40",
          "focus-visible:ring-0 focus-visible:ring-offset-0",
          "autofill:shadow-[inset_0_0_0_1000px_var(--color-background)]",
          className,
        )}
        classNames={{ spinner: cn("end-0", classNames?.spinner) }}
        {...rest}
      />
      <span
        aria-hidden
        data-slot="underline-input-line"
        className={cn(
          "pointer-events-none absolute inset-x-0 bottom-0 h-(--underline-input-thickness) bg-(--underline-input-color)",
          "scale-x-0 group-focus-within/underline:scale-x-100 group-has-[input[aria-invalid=true]]/underline:scale-x-100",
          origin === "start" ? "origin-left rtl:origin-right" : "origin-center",
          reduceMotion
            ? "transition-none"
            : "transition-[scale] duration-motion-base ease-motion-out",
          classNames?.line,
        )}
      />
    </span>
  );
}
