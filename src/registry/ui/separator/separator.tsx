import type * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";
import type { SlotClassNames } from "@/lib/compose";

// Re-exported so variant files only need "./separator".
export { type SlotClassNames } from "@/lib/compose";

/* -------------------------------------------------------------------------------------------------
 * Variants
 * -----------------------------------------------------------------------------------------------*/

/**
 * Root layout. Thickness, colour, spacing and label gap are read with fallbacks (not declared),
 * so they can be themed from any ancestor as well as on the separator itself.
 */
export const separatorVariants = cva("flex shrink-0 items-center", {
  variants: {
    orientation: {
      horizontal: "my-[var(--separator-spacing,0px)] w-full max-w-full flex-row",
      // Stretches to the cross size of flex / grid containers; min height for block contexts.
      vertical: "mx-[var(--separator-spacing,0px)] h-auto min-h-4 flex-col self-stretch",
    },
  },
  defaultVariants: { orientation: "horizontal" },
});

/** One line segment. Variants restyle it through `classNames.line` (and `data-position`). */
export const separatorLineVariants = cva(
  "block min-w-0 bg-[var(--separator-color,var(--color-border))]",
  {
    variants: {
      orientation: {
        horizontal: "h-[var(--separator-thickness,1px)] min-w-4",
        vertical: "min-h-4 w-[var(--separator-thickness,1px)]",
      },
      /** `grow`: shares the free space; `stub`: a fixed 1rem lead-in before a start/end label. */
      size: {
        grow: "grow basis-0",
        stub: "grow-0 basis-4",
      },
    },
    defaultVariants: { orientation: "horizontal", size: "grow" },
  },
);

type SeparatorCva = VariantProps<typeof separatorVariants>;
export type SeparatorOrientation = NonNullable<SeparatorCva["orientation"]>;
export type SeparatorAlign = "start" | "center" | "end";
export type SeparatorSlot = "line" | "label";
/** `full` = the only line (no label); `leading` / `trailing` = before / after the label. */
export type SeparatorLinePosition = "full" | "leading" | "trailing";

export type SeparatorProps = React.ComponentProps<"div"> & {
  /** Default `"horizontal"`. Vertical separators stretch to the height of flex / grid rows. */
  orientation?: SeparatorOrientation;
  /**
   * `true` (default): purely visual, `role="none"`. `false`: a semantic `role="separator"` with
   * `aria-orientation` (a string label becomes its `aria-label`; pass `aria-label` otherwise).
   */
  decorative?: boolean;
  /** Label position along the line (logical, so it flips in RTL). Default `"center"`. */
  align?: SeparatorAlign;
  /** Class names for `line` (every segment) and `label`. */
  classNames?: SlotClassNames<SeparatorSlot>;
  /** Optional label (text or icon) shown in the line. */
  children?: React.ReactNode;
};

function hasContent(children: React.ReactNode) {
  return children !== undefined && children !== null && children !== false && children !== "";
}

/**
 * Horizontal or vertical rule, optionally with a label (text or icon) in the middle or at the
 * start / end. Lines are `flex-1 min-w-4` and the label wraps (`max-w` + balanced wrapping), so
 * labels stay readable on narrow screens. Works inside flex and grid containers.
 *
 * Every line has `data-slot="separator-line"` and `data-position="full" | "leading" | "trailing"`.
 *
 * CSS variables (read with fallbacks, set them here or on any ancestor):
 * - `--separator-thickness`: line thickness (default `1px`).
 * - `--separator-color`: line colour (default `var(--color-border)`).
 * - `--separator-spacing`: margin on both sides across the line (default `0px`).
 * - `--separator-label-gap`: space between the label and the lines (default `0.75rem`).
 */
export function Separator({
  orientation = "horizontal",
  decorative = true,
  align = "center",
  className,
  classNames,
  children,
  "aria-label": ariaLabel,
  ...props
}: SeparatorProps) {
  const labeled = hasContent(children);
  const semanticLabel =
    !decorative && labeled && typeof children === "string" ? children : undefined;

  const line = (position: SeparatorLinePosition) => {
    const stub =
      (position === "leading" && align === "start") || (position === "trailing" && align === "end");
    return (
      <span
        aria-hidden
        data-slot="separator-line"
        data-position={position}
        className={cn(
          separatorLineVariants({ orientation, size: stub ? "stub" : "grow" }),
          classNames?.line,
        )}
      />
    );
  };

  return (
    <div
      role={decorative ? "none" : "separator"}
      aria-orientation={decorative ? undefined : orientation}
      aria-label={ariaLabel ?? semanticLabel}
      data-slot="separator"
      data-orientation={orientation}
      data-align={labeled ? align : undefined}
      className={cn(
        separatorVariants({ orientation }),
        labeled && "gap-[var(--separator-label-gap,0.75rem)]",
        className,
      )}
      {...props}
    >
      {labeled ? (
        <>
          {line("leading")}
          <span
            data-slot="separator-label"
            className={cn(
              "inline-flex max-w-full min-w-0 shrink items-center justify-center gap-1.5 text-xs text-muted-foreground",
              "text-balance wrap-break-word [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
              orientation === "horizontal"
                ? "max-w-[min(80%,24rem)] text-center"
                : "py-0.5 text-center",
              classNames?.label,
            )}
          >
            {children}
          </span>
          {line("trailing")}
        </>
      ) : (
        line("full")
      )}
    </div>
  );
}
