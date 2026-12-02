import * as React from "react";
import { cn } from "@/lib/utils";
import { Checkbox, type CheckboxProps } from "./checkbox";

export type CheckboxCardProps = Omit<CheckboxProps, "label" | "description" | "className"> & {
  /** Card title (also the accessible name, because the whole card is the label). */
  label: React.ReactNode;
  description?: React.ReactNode;
  /** Optional leading media (icon, image). Decorative: keep it out of the accessible name. */
  media?: React.ReactNode;
  /** Right-aligned extra (price, badge). */
  meta?: React.ReactNode;
  className?: string;
};

/**
 * Checkbox card: the whole card is the `<label>` of a real checkbox, so clicking anywhere
 * toggles it. Card styling is inlined (no cross-family import) from tokens only. Selected,
 * focus-visible, disabled and invalid states are styled from the input with `has-*`.
 */
export function CheckboxCard({
  label,
  description,
  media,
  meta,
  className,
  style,
  classNames,
  ...props
}: CheckboxCardProps) {
  return (
    <label
      data-slot="checkbox-card"
      style={style}
      className={cn(
        "[--checkbox-card-padding:1rem]",
        "relative flex cursor-pointer items-start gap-3 rounded-xl border border-border bg-card p-(--checkbox-card-padding) text-card-foreground shadow-xs",
        "transition-[border-color,background-color,box-shadow] duration-motion-fast ease-motion-out",
        "hover:border-ring/60 has-checked:border-primary has-checked:bg-primary/5 has-indeterminate:border-primary",
        "has-focus-visible:ring-2 has-focus-visible:ring-ring has-focus-visible:ring-offset-2 has-focus-visible:ring-offset-background",
        "has-disabled:cursor-not-allowed has-disabled:opacity-60 has-disabled:hover:border-border",
        "has-[[aria-invalid=true]]:border-destructive has-[[aria-invalid=true]]:has-focus-visible:ring-destructive",
        className,
      )}
    >
      <Checkbox {...props} classNames={classNames} className="mt-0.5" />
      {media && (
        <span
          data-slot="checkbox-card-media"
          aria-hidden
          className="shrink-0 text-muted-foreground"
        >
          {media}
        </span>
      )}
      <span className="grid min-w-0 flex-1 gap-0.5">
        <span data-slot="checkbox-card-title" className="text-sm leading-snug font-medium">
          {label}
        </span>
        {description && (
          <span data-slot="checkbox-card-description" className="text-sm text-muted-foreground">
            {description}
          </span>
        )}
      </span>
      {meta && (
        <span data-slot="checkbox-card-meta" className="shrink-0 text-sm font-medium">
          {meta}
        </span>
      )}
    </label>
  );
}
