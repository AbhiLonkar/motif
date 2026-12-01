import * as React from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";
import {
  DEFAULT_PAGINATION_LABELS,
  PaginationIndicator,
  dataAttr,
  paginationItemVariants,
  usePaginationState,
  type PaginationLabels,
  type PaginationStateOptions,
  type SlotClassNames,
} from "./pagination";
import { clampPage, resolveTotalPages } from "./use-pagination";

export type CompactPaginationProps = Omit<React.ComponentProps<"nav">, "children"> &
  PaginationStateOptions & {
    totalPages?: number;
    totalItems?: number;
    pageSize?: number;
    /** Show a native page select between the arrows (jump anywhere on small screens). Default true. */
    pageSelect?: boolean;
    labels?: Partial<PaginationLabels>;
    classNames?: SlotClassNames<"prev" | "next" | "select" | "label" | "indicator">;
  };

/**
 * Mobile-first compact pagination: icon arrows around a native page select ("3 / 20").
 * Native select = the platform picker on touch devices and full keyboard support for free.
 */
export function CompactPagination({
  page: pageProp,
  defaultPage,
  onPageChange,
  loading,
  totalPages,
  totalItems,
  pageSize,
  pageSelect = true,
  labels: labelsProp,
  classNames,
  className,
  ...props
}: CompactPaginationProps) {
  const labels = { ...DEFAULT_PAGINATION_LABELS, ...labelsProp };
  const selectId = React.useId();
  const state = usePaginationState({ page: pageProp, defaultPage, onPageChange, loading });
  const total = resolveTotalPages({ totalPages, totalItems, pageSize });
  const page = clampPage(state.page, total);
  // A select with thousands of options is unusable; fall back to the plain label.
  const useSelect = pageSelect && total > 1 && total <= 500;

  const arrow = (direction: "prev" | "next") => {
    const enabled = direction === "prev" ? total > 0 && page > 1 : total > 0 && page < total;
    return (
      <button
        type="button"
        data-slot={`compact-pagination-${direction}`}
        aria-label={direction === "prev" ? labels.previous : labels.next}
        aria-disabled={!enabled || state.busy || undefined}
        tabIndex={enabled ? undefined : -1}
        onClick={() => {
          if (enabled) state.goTo(direction === "prev" ? page - 1 : page + 1);
        }}
        className={cn(
          paginationItemVariants({ size: "sm" }),
          "border border-input",
          classNames?.[direction],
        )}
      >
        {direction === "prev" ? <ChevronLeft aria-hidden /> : <ChevronRight aria-hidden />}
      </button>
    );
  };

  return (
    <nav
      data-slot="compact-pagination"
      data-loading={dataAttr(state.busy)}
      aria-label={labels.nav}
      aria-busy={state.busy || undefined}
      className={cn("relative inline-flex items-center gap-2", className)}
      {...props}
    >
      {arrow("prev")}
      {useSelect ? (
        <span
          className={cn("inline-flex items-center gap-1 text-sm tabular-nums", classNames?.label)}
        >
          <label htmlFor={selectId} className="sr-only">
            Page
          </label>
          <select
            id={selectId}
            value={page}
            aria-disabled={state.busy || undefined}
            onChange={(event) => state.goTo(Number(event.target.value))}
            className={cn(
              "h-8 rounded-md border border-input bg-background px-1.5 text-sm text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring",
              classNames?.select,
            )}
          >
            {Array.from({ length: total }, (_, i) => (
              <option key={i + 1} value={i + 1}>
                {i + 1}
              </option>
            ))}
          </select>
          <span className="text-muted-foreground">/ {total}</span>
        </span>
      ) : (
        <span className={cn("text-sm text-muted-foreground tabular-nums", classNames?.label)}>
          {total > 0 ? `${page} / ${total}` : "0 / 0"}
        </span>
      )}
      {arrow("next")}
      {state.busy && <PaginationIndicator className={classNames?.indicator} />}
    </nav>
  );
}
