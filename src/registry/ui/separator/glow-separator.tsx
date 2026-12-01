import { cn } from "@/lib/utils";
import { Separator, type SeparatorProps } from "./separator";

export type GlowSeparatorProps = SeparatorProps;

/**
 * A primary-tinted rule with a soft glow (a box-shadow, so it costs nothing to animate and
 * never affects layout). Static: there is no motion to reduce. Same props as Separator.
 *
 * CSS variables (in addition to Separator's; `--separator-color` defaults to primary at 70%):
 * - `--separator-glow-color`: glow colour (default primary at 45%).
 * - `--separator-glow-blur`: glow blur radius (default `10px`).
 * - `--separator-glow-spread`: glow spread (default `1px`).
 */
export function GlowSeparator({ className, classNames, ...props }: GlowSeparatorProps) {
  return (
    <Separator
      className={cn(
        "[--separator-color:color-mix(in_oklab,var(--color-primary)_70%,transparent)]",
        "[--separator-glow-color:color-mix(in_oklab,var(--color-primary)_45%,transparent)]",
        "[--separator-glow-blur:10px] [--separator-glow-spread:1px]",
        className,
      )}
      classNames={{
        ...classNames,
        line: cn(
          "rounded-full shadow-[0_0_var(--separator-glow-blur)_var(--separator-glow-spread)_var(--separator-glow-color)]",
          classNames?.line,
        ),
      }}
      {...props}
    />
  );
}
