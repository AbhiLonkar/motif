import type * as React from "react";
import { cn } from "@/lib/utils";
import { SkeletonText, resolveSkeletonCount, type SkeletonAnimation } from "./skeleton";

export type SkeletonTableProps = Omit<React.ComponentProps<"div">, "children"> & {
  animation?: SkeletonAnimation;
  sync?: boolean;
  /** Body rows, 1–50. Default 5. */
  rows?: number;
  /** Columns, 1–12. Default 4. */
  columns?: number;
  /** Header row. Default true. */
  header?: boolean;
};

const DEFAULT_ROWS = 5;
const MAX_ROWS = 50;
const DEFAULT_COLUMNS = 4;
const MAX_COLUMNS = 12;
// Deterministic "ragged" cell widths so rows don't look stamped.
const CELL_WIDTHS = ["w-3/4", "w-1/2", "w-5/6", "w-2/3", "w-2/5", "w-3/5"] as const;

const ROW = cn(
  "grid min-w-0 gap-4 px-4 py-3",
  "grid-cols-[repeat(var(--skeleton-table-columns),minmax(0,1fr))]",
);

/**
 * Placeholder for a data table: an optional header row and `rows` x `columns` cells in a grid
 * (`--skeleton-table-columns`). Cells are one `text-sm` line tall with `px-4 py-3` padding, so
 * it matches a table using the same cell padding. In wave mode each row pulses in turn.
 * Decorative (`aria-hidden`).
 */
export function SkeletonTable({
  animation,
  sync,
  rows = DEFAULT_ROWS,
  columns = DEFAULT_COLUMNS,
  header = true,
  className,
  style,
  ...props
}: SkeletonTableProps) {
  const rowCount = resolveSkeletonCount(rows, 1, MAX_ROWS, DEFAULT_ROWS);
  const colCount = resolveSkeletonCount(columns, 1, MAX_COLUMNS, DEFAULT_COLUMNS);
  const cols = Array.from({ length: colCount }, (_, c) => c);
  const shared = { animation, sync };

  return (
    <div
      aria-hidden
      data-slot="skeleton-table"
      className={cn(
        "w-full min-w-0 overflow-hidden rounded-lg border border-border text-sm",
        className,
      )}
      style={{ ...style, "--skeleton-table-columns": colCount } as React.CSSProperties}
      {...props}
    >
      {header && (
        <div data-slot="skeleton-table-header" className={cn(ROW, "bg-muted/50 text-xs")}>
          {cols.map((c) => (
            <SkeletonText key={c} {...shared} lines={1} className="w-1/2 font-medium" />
          ))}
        </div>
      )}
      <div className={cn("divide-y divide-border", header && "border-t border-border")}>
        {Array.from({ length: rowCount }, (_, r) => (
          <div
            key={r}
            data-slot="skeleton-table-row"
            className={ROW}
            style={{ "--skeleton-index-offset": r + 1 } as React.CSSProperties}
          >
            {cols.map((c) => (
              <SkeletonText
                key={c}
                {...shared}
                lines={1}
                className={CELL_WIDTHS[(r * colCount + c) % CELL_WIDTHS.length]}
              />
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}
