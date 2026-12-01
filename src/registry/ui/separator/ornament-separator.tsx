import type * as React from "react";
import { Sparkle } from "lucide-react";
import { cn } from "@/lib/utils";
import { Separator, type SeparatorProps } from "./separator";

export type OrnamentSeparatorProps = Omit<SeparatorProps, "children"> & {
  /** Centre ornament. Default: lucide `Sparkle`. Decorative (`aria-hidden`). */
  icon?: React.ReactNode;
};

// Lines fade away from the ornament (mirrored in RTL). Full class strings for Tailwind.
const FADE = {
  horizontal: cn(
    "bg-transparent bg-linear-to-r",
    "data-[position=leading]:from-transparent data-[position=leading]:to-[color:var(--separator-color,var(--color-border))] data-[position=leading]:rtl:bg-linear-to-l",
    "data-[position=trailing]:from-[color:var(--separator-color,var(--color-border))] data-[position=trailing]:to-transparent data-[position=trailing]:rtl:bg-linear-to-l",
  ),
  vertical: cn(
    "bg-transparent bg-linear-to-b",
    "data-[position=leading]:from-transparent data-[position=leading]:to-[color:var(--separator-color,var(--color-border))]",
    "data-[position=trailing]:from-[color:var(--separator-color,var(--color-border))] data-[position=trailing]:to-transparent",
  ),
} as const;

/**
 * A section break with an icon in the centre (or at the start / end with `align`) and lines
 * that fade away from it. The icon is decorative: with `decorative={false}` pass an
 * `aria-label` for the semantic separator.
 *
 * CSS variables (in addition to Separator's):
 * - `--separator-ornament-color`: icon colour (default `var(--color-primary)`).
 */
export function OrnamentSeparator({
  orientation = "horizontal",
  icon,
  className,
  classNames,
  ...props
}: OrnamentSeparatorProps) {
  return (
    <Separator
      orientation={orientation}
      className={cn("[--separator-ornament-color:var(--color-primary)]", className)}
      classNames={{
        line: cn(FADE[orientation], classNames?.line),
        label: cn(
          "text-(--separator-ornament-color) [&_svg:not([class*='size-'])]:size-4",
          classNames?.label,
        ),
      }}
      {...props}
    >
      <span aria-hidden data-slot="ornament-separator-icon" className="inline-flex">
        {icon ?? <Sparkle />}
      </span>
    </Separator>
  );
}
