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
  type PaginationSize,
  type PaginationStateOptions,
  type SlotClassNames,
} from "./pagination";
import { resolveTotalPages, clampPage } from "./use-pagination";

export type SimplePaginationProps = Omit<React.ComponentProps<"nav">, "children"> &
  PaginationStateOptions & {
    totalPages?: number;
    totalItems?: number;
    pageSize?: number;
    size?: PaginationSize;
    labels?: Partial<PaginationLabels>;
    classNames?: SlotClassNames<"prev" | "next" | "label" | "indicator">;
  };

/**
 * Previous / "Page 3 of 20" / Next with text labels. Same state, busy and ignore-while-busy
 * behaviour as `Pagination`. The label is a polite live region so page changes are announced.
 */
export function SimplePagination({
  page: pageProp,
  defaultPage,
  onPageChange,
  loading,
  totalPages,
  totalItems,
  pageSize,
  size = "md",
  labels: labelsProp,
  classNames,
  className,
  ...props
}: SimplePaginationProps) {
  const labels = { ...DEFAULT_PAGINATION_LABELS, ...labelsProp };
  const state = usePaginationState({ page: pageProp, defaultPage, onPageChange, loading });
  const total = resolveTotalPages({ totalPages, totalItems, pageSize });
  const page = clampPage(state.page, total);
  const canPrev = total > 0 && page > 1;
  const canNext = total > 0 && page < total;

  const button = (direction: "prev" | "next", enabled: boolean) => (
    <button
      type="button"
      data-slot={`simple-pagination-${direction}`}
      aria-label={direction === "prev" ? labels.previous : labels.next}
      aria-disabled={!enabled || state.busy || undefined}
      tabIndex={enabled ? undefined : -1}
      onClick={() => {
        if (enabled) state.goTo(direction === "prev" ? page - 1 : page + 1);
      }}
      className={cn(
        paginationItemVariants({ size }),
        "border border-input px-3",
        classNames?.[direction],
      )}
    >
      {direction === "prev" ? (
        <>
          <ChevronLeft aria-hidden />
          <span>Previous</span>
        </>
      ) : (
        <>
          <span>Next</span>
          <ChevronRight aria-hidden />
        </>
      )}
    </button>
  );

  return (
    <nav
      data-slot="simple-pagination"
      data-loading={dataAttr(state.busy)}
      aria-label={labels.nav}
      aria-busy={state.busy || undefined}
      className={cn("relative inline-flex items-center gap-3", className)}
      {...props}
    >
      {button("prev", canPrev)}
      <span
        aria-live="polite"
        className={cn("text-sm text-muted-foreground tabular-nums", classNames?.label)}
      >
        {labels.pageOf(total > 0 ? page : 0, total)}
      </span>
      {button("next", canNext)}
      {state.busy && <PaginationIndicator className={classNames?.indicator} />}
    </nav>
  );
}
