import { cn } from "@/lib/utils";
import { Card, type CardProps } from "./card";

export type GlassCardProps = Omit<CardProps, "variant">;

/**
 * A frosted, translucent card for use over images, gradients or busy backgrounds. Where
 * `backdrop-filter` is unsupported it falls back to an opaque `--glass-tint` surface, so text
 * stays readable. Static (no animation), so reduced motion needs no special handling.
 *
 * CSS variables (override with a className like `[--glass-blur:24px]` or `style`):
 * - `--glass-tint`: surface colour (default `var(--color-card)`).
 * - `--glass-opacity`: how much tint is mixed in when blur is supported (default `60%`).
 * - `--glass-blur`: backdrop blur radius (default `16px`).
 *
 * All Card parts work inside.
 */
export function GlassCard({ className, ...props }: GlassCardProps) {
  return (
    <Card
      variant={null}
      className={cn(
        "[--glass-blur:16px] [--glass-opacity:60%] [--glass-tint:var(--color-card)]",
        // Fallback first: an opaque surface. Only translucent when the blur can actually apply.
        "border border-foreground/10 bg-(--glass-tint) shadow-lg shadow-foreground/5",
        "supports-[backdrop-filter]:bg-[color-mix(in_oklab,var(--glass-tint)_var(--glass-opacity),transparent)]",
        "supports-[backdrop-filter]:backdrop-blur-(--glass-blur) supports-[backdrop-filter]:backdrop-saturate-150",
        className,
      )}
      {...props}
    />
  );
}
