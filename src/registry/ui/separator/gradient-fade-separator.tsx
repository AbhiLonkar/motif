import { cn } from "@/lib/utils";
import { Separator, type SeparatorProps } from "./separator";

export type GradientFadeSeparatorProps = SeparatorProps;

/*
 * Each segment fades toward the outer ends: a lone line fades at both ends; with a label the
 * leading line fades in from the inline start and the trailing line fades out toward the end
 * (mirrored in RTL). Full class strings so Tailwind can find them.
 */
const FADE = {
  horizontal: cn(
    "bg-linear-to-r",
    "data-[position=full]:from-transparent data-[position=full]:via-[color:var(--separator-color,var(--color-border))] data-[position=full]:to-transparent",
    "data-[position=leading]:from-transparent data-[position=leading]:to-[color:var(--separator-color,var(--color-border))] data-[position=leading]:rtl:bg-linear-to-l",
    "data-[position=trailing]:from-[color:var(--separator-color,var(--color-border))] data-[position=trailing]:to-transparent data-[position=trailing]:rtl:bg-linear-to-l",
  ),
  vertical: cn(
    "bg-linear-to-b",
    "data-[position=full]:from-transparent data-[position=full]:via-[color:var(--separator-color,var(--color-border))] data-[position=full]:to-transparent",
    "data-[position=leading]:from-transparent data-[position=leading]:to-[color:var(--separator-color,var(--color-border))]",
    "data-[position=trailing]:from-[color:var(--separator-color,var(--color-border))] data-[position=trailing]:to-transparent",
  ),
} as const;

/**
 * A rule that fades out at both ends (and away from a label). Same props as Separator; tune it
 * with `--separator-color` and `--separator-thickness`.
 */
export function GradientFadeSeparator({
  orientation = "horizontal",
  classNames,
  ...props
}: GradientFadeSeparatorProps) {
  return (
    <Separator
      orientation={orientation}
      classNames={{
        ...classNames,
        line: cn("bg-transparent", FADE[orientation], classNames?.line),
      }}
      {...props}
    />
  );
}
