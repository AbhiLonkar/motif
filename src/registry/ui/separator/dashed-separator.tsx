import { cn } from "@/lib/utils";
import { Separator, type SeparatorProps } from "./separator";

export type DashedSeparatorProps = SeparatorProps;

// Full class strings (no interpolation) so Tailwind can find them in the source.
const DASHES = {
  horizontal:
    "bg-[repeating-linear-gradient(to_right,var(--separator-color,var(--color-border))_0_var(--separator-dash),transparent_var(--separator-dash)_calc(var(--separator-dash)_+_var(--separator-gap)))]",
  vertical:
    "bg-[repeating-linear-gradient(to_bottom,var(--separator-color,var(--color-border))_0_var(--separator-dash),transparent_var(--separator-dash)_calc(var(--separator-dash)_+_var(--separator-gap)))]",
} as const;

/**
 * Dashed rule drawn with a repeating gradient, so dash and gap lengths are exact and tunable
 * (unlike `border-style: dashed`). Same props as Separator, label included.
 *
 * CSS variables (in addition to Separator's):
 * - `--separator-dash`: dash length (default `6px`).
 * - `--separator-gap`: gap between dashes (default `4px`).
 */
export function DashedSeparator({
  orientation = "horizontal",
  className,
  classNames,
  ...props
}: DashedSeparatorProps) {
  return (
    <Separator
      orientation={orientation}
      className={cn("[--separator-dash:6px] [--separator-gap:4px]", className)}
      classNames={{
        ...classNames,
        line: cn("bg-transparent", DASHES[orientation], classNames?.line),
      }}
      {...props}
    />
  );
}
