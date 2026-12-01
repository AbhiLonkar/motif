import { useReducedMotionConfig } from "motion/react";
import { cn } from "@/lib/utils";
import { useInView } from "@/lib/use-in-view";
import { useMergedRefs } from "@/lib/use-merged-refs";
import { Separator, type SeparatorProps } from "./separator";

export type AnimatedDrawSeparatorProps = SeparatorProps & {
  /** Draw only the first time it scrolls into view. Default true. */
  once?: boolean;
  /** Visible fraction (0–1) that triggers the draw. Default 0.5. */
  threshold?: number;
};

const DEFAULT_THRESHOLD = 0.5;

function resolveThreshold(value: number) {
  if (!Number.isFinite(value)) return DEFAULT_THRESHOLD;
  return Math.min(Math.max(value, 0), 1);
}

/**
 * The line draws itself from the inline start when it scrolls into view (`scale` from the
 * left, or from the right in RTL; top to bottom when vertical). With a label, the leading line
 * draws first, the label fades in, then the trailing line follows. Reduced motion: drawn
 * immediately. `data-state="drawn" | "hidden"` on the root.
 *
 * CSS variables (in addition to Separator's):
 * - `--separator-draw-duration`: draw time per line (default `--motion-duration-slow` x 2).
 */
export function AnimatedDrawSeparator({
  orientation = "horizontal",
  once = true,
  threshold = DEFAULT_THRESHOLD,
  className,
  classNames,
  ref,
  ...props
}: AnimatedDrawSeparatorProps) {
  const reduceMotion = Boolean(useReducedMotionConfig());
  const { ref: inViewRef, inView } = useInView<HTMLDivElement>({
    once,
    threshold: resolveThreshold(threshold),
  });
  const mergedRef = useMergedRefs(ref, inViewRef);
  const drawn = inView || reduceMotion;
  const vertical = orientation === "vertical";

  return (
    <Separator
      ref={mergedRef}
      orientation={orientation}
      data-state={drawn ? "drawn" : "hidden"}
      className={cn("[--separator-draw-duration:calc(var(--motion-duration-slow)*2)]", className)}
      classNames={{
        line: cn(
          "transition-[scale] duration-(--separator-draw-duration) ease-motion-out",
          "data-[position=trailing]:delay-[calc(var(--separator-draw-duration)*0.5)]",
          vertical ? "origin-top" : "origin-left rtl:origin-right",
          vertical ? (drawn ? "scale-y-100" : "scale-y-0") : drawn ? "scale-x-100" : "scale-x-0",
          reduceMotion && "transition-none",
          classNames?.line,
        ),
        label: cn(
          "transition-opacity duration-(--separator-draw-duration) ease-motion-out",
          "delay-[calc(var(--separator-draw-duration)*0.3)]",
          drawn ? "opacity-100" : "opacity-0",
          reduceMotion && "transition-none",
          classNames?.label,
        ),
      }}
      {...props}
    />
  );
}
