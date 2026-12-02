import * as React from "react";
import { cn } from "@/lib/utils";
import { RadioGroupItem, type RadioGroupItemProps } from "./radio-group";

export type MediaRadioItemProps = Omit<
  RadioGroupItemProps,
  "label" | "description" | "icon" | "className"
> & {
  /** Visible label (also the accessible name). */
  label: React.ReactNode;
  /** An icon or an image. Decorative: the label names the option. */
  media: React.ReactNode;
  description?: React.ReactNode;
  className?: string;
};

/**
 * Tile with an icon or image above the label (theme picker, payment method, avatar choice).
 * A native radio covers the tile; selected / focus / disabled are styled with `has-*`.
 */
export function MediaRadioItem({
  label,
  media,
  description,
  className,
  style,
  classNames,
  ...props
}: MediaRadioItemProps) {
  return (
    <label
      data-slot="media-radio-item"
      style={style}
      className={cn(
        "[--media-radio-size:5rem]",
        "relative flex w-full min-w-24 cursor-pointer flex-col items-center gap-2 rounded-xl border border-border bg-card p-3 text-center text-card-foreground shadow-xs",
        "transition-[border-color,background-color,box-shadow] duration-motion-fast ease-motion-out motion-reduce:transition-none",
        "hover:border-ring/60 has-checked:border-primary has-checked:bg-primary/5 has-checked:ring-1 has-checked:ring-primary",
        "has-focus-visible:ring-2 has-focus-visible:ring-ring has-focus-visible:ring-offset-2 has-focus-visible:ring-offset-background",
        "has-disabled:cursor-not-allowed has-disabled:opacity-60",
        className,
      )}
    >
      <RadioGroupItem
        {...props}
        classNames={{
          ...classNames,
          box: cn("absolute inset-0 size-full", classNames?.box),
          indicator: "hidden",
        }}
      />
      <span
        data-slot="media-radio-media"
        aria-hidden
        className="flex h-(--media-radio-size) w-full items-center justify-center overflow-hidden rounded-lg bg-muted text-muted-foreground [&_img]:size-full [&_img]:object-cover [&_svg]:size-8"
      >
        {media}
      </span>
      <span className="grid gap-0.5">
        <span data-slot="media-radio-label" className="text-sm leading-snug font-medium">
          {label}
        </span>
        {description && <span className="text-xs text-muted-foreground">{description}</span>}
      </span>
    </label>
  );
}
