import { cn } from "@/lib/utils";
import { Separator, type SeparatorProps } from "./separator";

export type DottedSeparatorProps = SeparatorProps;

// Round dots: a radial gradient tile `thickness + gap` long and `thickness` thick.
const DOTS = {
  horizontal: cn(
    "h-[var(--separator-thickness,2px)] bg-repeat-x",
    "bg-size-[calc(var(--separator-thickness,2px)_+_var(--separator-dot-gap))_100%]",
  ),
  vertical: cn(
    "w-[var(--separator-thickness,2px)] bg-repeat-y",
    "bg-size-[100%_calc(var(--separator-thickness,2px)_+_var(--separator-dot-gap))]",
  ),
} as const;

/**
 * Dotted rule with truly round dots (radial-gradient tiles, not `border-style: dotted`), so dot
 * size and spacing are tunable. Same props as Separator, label included.
 *
 * CSS variables (in addition to Separator's; `--separator-thickness` is the dot diameter and
 * defaults to `2px` here):
 * - `--separator-dot-gap`: space between dots (default `4px`).
 */
export function DottedSeparator({
  orientation = "horizontal",
  className,
  classNames,
  ...props
}: DottedSeparatorProps) {
  return (
    <Separator
      orientation={orientation}
      className={cn("[--separator-dot-gap:4px]", className)}
      classNames={{
        ...classNames,
        line: cn(
          "bg-transparent bg-[radial-gradient(circle_closest-side,var(--separator-color,var(--color-border))_96%,transparent)] bg-center",
          DOTS[orientation],
          classNames?.line,
        ),
      }}
      {...props}
    />
  );
}
