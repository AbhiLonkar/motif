import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";
import { formatHotkey, useHotkeyPlatform, type HotkeyPlatform } from "@/lib/use-hotkeys";

export const kbdVariants = cva(
  [
    "[--kbd-height:1.25rem]",
    "inline-flex h-(--kbd-height) min-w-(--kbd-height) shrink-0 items-center justify-center gap-0.5 rounded-sm px-1 font-sans leading-none font-medium whitespace-nowrap tabular-nums select-none",
  ],
  {
    variants: {
      variant: {
        outline:
          "border border-border bg-muted text-muted-foreground shadow-[inset_0_-1px_0_var(--color-border)]",
        ghost: "bg-transparent text-muted-foreground",
        solid: "bg-foreground/10 text-foreground",
      },
      size: {
        sm: "text-[0.6875rem] [--kbd-height:1.125rem]",
        md: "text-xs [--kbd-height:1.25rem]",
        lg: "text-sm [--kbd-height:1.625rem] px-1.5",
      },
    },
    defaultVariants: { variant: "outline", size: "md" },
  },
);

export type KbdVariant = NonNullable<VariantProps<typeof kbdVariants>["variant"]>;
export type KbdSize = NonNullable<VariantProps<typeof kbdVariants>["size"]>;

export type KbdSlot = "key" | "separator";

export type KbdProps = Omit<React.ComponentProps<"kbd">, "children"> &
  VariantProps<typeof kbdVariants> & {
    /**
     * A combo to format for the user's platform: "Mod+K" renders ⌘K on mac and Ctrl+K elsewhere,
     * with an accessible label ("Command K" / "Control K"). Takes precedence over `children`.
     */
    keys?: string;
    /** Plain content (e.g. `<Kbd>Esc</Kbd>`), rendered as is. */
    children?: React.ReactNode;
    /** Render each key in its own cap ("Ctrl" "+" "K"). Default false (one cap). */
    split?: boolean;
    /** Force a platform (docs, screenshots). Default: detected after hydration. */
    platform?: HotkeyPlatform;
    classNames?: Partial<Record<KbdSlot, string>>;
  };

/**
 * A keyboard key or shortcut. With `keys`, the combo is formatted per platform and the visual
 * symbols are `aria-hidden`; a visually hidden label spells it out ("Command K"), so screen
 * readers never read "⌘" or "place of interest sign".
 *
 * CSS variable: `--kbd-height` (1.25rem, set by size).
 */
export function Kbd({
  keys,
  children,
  split = false,
  platform: platformProp,
  variant,
  size,
  classNames,
  className,
  ...props
}: KbdProps) {
  const platform = useHotkeyPlatform(platformProp);
  if (!keys) {
    return (
      <kbd
        data-slot="kbd"
        className={cn(kbdVariants({ variant, size }), className)}
        {...props}
      >
        {children}
      </kbd>
    );
  }
  const formatted = formatHotkey(keys, platform);
  const mac = platform === "mac";
  if (split) {
    return (
      <span
        data-slot="kbd-group"
        data-platform={platform}
        className={cn("inline-flex items-center gap-1", className)}
        {...(props as React.ComponentProps<"span">)}
      >
        <span aria-hidden="true" className="inline-flex items-center gap-1">
          {formatted.parts.map((part, index) => (
            <React.Fragment key={`${part.label}-${index}`}>
              {index > 0 && !mac ? (
                <span
                  data-slot="kbd-separator"
                  className={cn("text-xs text-muted-foreground", classNames?.separator)}
                >
                  +
                </span>
              ) : null}
              <kbd
                data-slot="kbd-key"
                className={cn(kbdVariants({ variant, size }), classNames?.key)}
              >
                {part.symbol}
              </kbd>
            </React.Fragment>
          ))}
        </span>
        <span className="sr-only">{formatted.label}</span>
      </span>
    );
  }
  return (
    <kbd
      data-slot="kbd"
      data-platform={platform}
      className={cn(kbdVariants({ variant, size }), className)}
      {...props}
    >
      <span aria-hidden="true" data-slot="kbd-key" className={classNames?.key}>
        {formatted.text}
      </span>
      <span className="sr-only">{formatted.label}</span>
    </kbd>
  );
}

export type KbdGroupProps = React.ComponentProps<"span">;

/** Lays out several keys / combos inline ("Press ⌘K then Enter"). */
export function KbdGroup({ className, ...props }: KbdGroupProps) {
  return (
    <span
      data-slot="kbd-group"
      className={cn("inline-flex flex-wrap items-center gap-1", className)}
      {...props}
    />
  );
}
