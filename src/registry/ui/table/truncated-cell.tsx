import * as React from "react";
import { cn } from "@/lib/utils";
import { useTooltip, TooltipPanel } from "@/lib/tooltip";
import { useMergedRefs } from "@/lib/use-merged-refs";
import { TableCell, useIsTruncated, type TableCellProps } from "./table";

/**
 * A table cell whose long text is cut off, with the full text in a tooltip **only when it is
 * actually cut off**.
 *
 * Two rules drive the design:
 *
 * 1. **Never a tooltip for text that is fully visible.** The cell measures itself
 *    (`useIsTruncated`) and the tooltip is `disabled` while the text fits, so widening the
 *    column silently removes the tooltip rather than leaving a redundant one.
 * 2. **The full text must be reachable without a pointer.** The truncating element is a tab
 *    stop while truncated, so the tooltip opens on focus as well as hover (WCAG 1.4.13), and
 *    it stops being a tab stop when it is not, adding no empty stops to the table.
 *
 * The visible text stays a real text node, so selecting and copying the cell gives the whole
 * string, not the ellipsised one.
 */

export type TruncatedCellProps = Omit<TableCellProps, "children" | "truncate" | "clamp"> & {
  /** The full text. Used for the tooltip and as the accessible name when cut off. */
  text: string;
  /** Clamp to N lines (2–6) instead of one line with an ellipsis. */
  clamp?: number;
  /** Render something other than the raw string (a Highlight, a link). */
  children?: React.ReactNode;
  /** Side the tooltip opens on. Default "top". */
  side?: "top" | "bottom" | "left" | "right";
  /** Never show the tooltip (the column is wide enough by construction). */
  disableTooltip?: boolean;
  /** Class for the inner truncating element. */
  contentClassName?: string;
};

export function TruncatedCell({
  text,
  clamp,
  children,
  side = "top",
  disableTooltip = false,
  contentClassName,
  className,
  ...props
}: TruncatedCellProps) {
  const { ref: measureRef, truncated } = useIsTruncated<HTMLDivElement>(text);
  const tooltip = useTooltip({ disabled: disableTooltip || !truncated });
  const ref = useMergedRefs(measureRef, tooltip.setAnchor);

  const lines = typeof clamp === "number" && Number.isFinite(clamp) ? Math.round(clamp) : undefined;
  const clamped = lines !== undefined && lines >= 2 && lines <= 6;

  return (
    <TableCell
      data-slot="table-cell"
      data-truncated={truncated ? "" : undefined}
      className={cn("max-w-0", className)}
      {...props}
    >
      <div
        ref={ref}
        data-slot="truncated-cell-content"
        // Focusable only while the text is cut off: otherwise it is an empty tab stop.
        {...(truncated && !disableTooltip ? { tabIndex: 0 } : {})}
        className={cn(
          "rounded-sm outline-none",
          "focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2",
          "focus-visible:ring-offset-background",
          clamped
            ? "overflow-hidden [display:-webkit-box] [-webkit-box-orient:vertical]"
            : "truncate",
          contentClassName,
        )}
        style={clamped ? ({ WebkitLineClamp: lines } as React.CSSProperties) : undefined}
        {...tooltip.triggerHandlers}
      >
        {children ?? text}
      </div>
      {tooltip.open && (
        <TooltipPanel
          tooltip={tooltip}
          side={side}
          data-slot="truncated-cell-tooltip"
          className="max-w-xs rounded-md bg-popover px-2 py-1 text-xs text-popover-foreground shadow-md"
        >
          {text}
        </TooltipPanel>
      )}
    </TableCell>
  );
}
