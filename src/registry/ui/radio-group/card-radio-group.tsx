import * as React from "react";
import { cn } from "@/lib/utils";
import { RadioGroupItem, type RadioGroupItemProps } from "./radio-group";

export type RadioCardProps = Omit<
  RadioGroupItemProps,
  "label" | "description" | "className" | "icon"
> & {
  /** Card title (also the accessible name: the whole card is the label). */
  label: React.ReactNode;
  description?: React.ReactNode;
  /** Small highlighted tag, e.g. "Recommended". Rendered inline (no cross-family Badge). */
  badge?: React.ReactNode;
  /** Right-aligned extra, e.g. a price. */
  meta?: React.ReactNode;
  /** Optional decorative leading media (icon). */
  media?: React.ReactNode;
  className?: string;
};

/**
 * Radio card (plan / pricing picker): the whole card is the `<label>` of a native radio. Card
 * styling is inlined from tokens; selected / focus-visible / disabled / invalid are styled from
 * the input with `has-*`.
 */
export function RadioCard({
  label,
  description,
  badge,
  meta,
  media,
  className,
  style,
  classNames,
  ...props
}: RadioCardProps) {
  return (
    <label
      data-slot="radio-card"
      style={style}
      className={cn(
        "[--radio-card-padding:1rem]",
        "relative flex cursor-pointer items-start gap-3 rounded-xl border border-border bg-card p-(--radio-card-padding) text-card-foreground shadow-xs",
        "transition-[border-color,background-color,box-shadow] duration-motion-fast ease-motion-out motion-reduce:transition-none",
        "hover:border-ring/60 has-checked:border-primary has-checked:bg-primary/5",
        "has-focus-visible:ring-2 has-focus-visible:ring-ring has-focus-visible:ring-offset-2 has-focus-visible:ring-offset-background",
        "has-disabled:cursor-not-allowed has-disabled:opacity-60 has-disabled:hover:border-border",
        "has-[[aria-invalid=true]]:border-destructive has-[[aria-invalid=true]]:has-focus-visible:ring-destructive",
        className,
      )}
    >
      <RadioGroupItem {...props} classNames={classNames} className="mt-0.5" />
      {media && (
        <span data-slot="radio-card-media" aria-hidden className="shrink-0 text-muted-foreground">
          {media}
        </span>
      )}
      <span className="grid min-w-0 flex-1 gap-0.5">
        <span className="flex flex-wrap items-center gap-2">
          <span data-slot="radio-card-title" className="text-sm leading-snug font-medium">
            {label}
          </span>
          {badge && (
            <span
              data-slot="radio-card-badge"
              className="rounded-full bg-primary px-2 py-0.5 text-xs leading-none font-medium text-primary-foreground"
            >
              {badge}
            </span>
          )}
        </span>
        {description && (
          <span data-slot="radio-card-description" className="text-sm text-muted-foreground">
            {description}
          </span>
        )}
      </span>
      {meta && (
        <span data-slot="radio-card-meta" className="shrink-0 text-sm font-semibold">
          {meta}
        </span>
      )}
    </label>
  );
}
