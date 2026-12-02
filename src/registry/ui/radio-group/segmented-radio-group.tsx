import * as React from "react";
import { cn } from "@/lib/utils";
import {
  RadioGroup,
  RadioGroupItem,
  type RadioGroupItemProps,
  type RadioGroupProps,
} from "./radio-group";

/** Segmented container: a pill-shaped track. */
export function SegmentedRadioGroup({
  className,
  orientation = "horizontal",
  ...props
}: RadioGroupProps) {
  return (
    <RadioGroup
      {...props}
      orientation={orientation}
      className={cn(
        "[--segmented-radio-height:2.25rem]",
        "inline-flex w-fit max-w-full flex-nowrap gap-0.5 rounded-lg border border-border bg-muted p-0.5",
        orientation === "vertical" && "flex-col",
        className,
      )}
    />
  );
}

export type SegmentedRadioItemProps = Omit<
  RadioGroupItemProps,
  "label" | "description" | "icon" | "className"
> & {
  /** Visible label (also the accessible name). */
  label: React.ReactNode;
  /** Optional leading icon (decorative). */
  icon?: React.ReactNode;
  className?: string;
};

/**
 * A segment: a native radio stretched over the whole pill (so the entire segment is the hit
 * area and the tab stop), with the selected look driven by `has-checked`.
 */
export function SegmentedRadioItem({
  label,
  icon,
  className,
  style,
  classNames,
  ...props
}: SegmentedRadioItemProps) {
  return (
    <label
      data-slot="segmented-radio-item"
      style={style}
      className={cn(
        "relative flex h-(--segmented-radio-height) min-w-0 flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-md px-3 text-sm font-medium whitespace-nowrap text-muted-foreground select-none",
        "transition-[background-color,color,box-shadow] duration-motion-fast ease-motion-out motion-reduce:transition-none",
        "hover:text-foreground has-checked:bg-background has-checked:text-foreground has-checked:shadow-sm",
        "has-focus-visible:ring-2 has-focus-visible:ring-ring has-focus-visible:ring-offset-2 has-focus-visible:ring-offset-background",
        "has-disabled:cursor-not-allowed has-disabled:opacity-50",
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
      {icon && (
        <span aria-hidden className="shrink-0 [&_svg]:size-4">
          {icon}
        </span>
      )}
      <span data-slot="segmented-radio-label" className="truncate">
        {label}
      </span>
    </label>
  );
}
