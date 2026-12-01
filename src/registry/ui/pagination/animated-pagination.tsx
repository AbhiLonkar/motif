import * as React from "react";
import { motion, useReducedMotionConfig } from "motion/react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";
import { spring } from "@/lib/motion";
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
import { usePagination, type PaginationOptions } from "./use-pagination";

export type AnimatedPaginationProps = Omit<React.ComponentProps<"nav">, "children"> &
  PaginationStateOptions &
  Omit<PaginationOptions, "page" | "showFirstLast" | "showPrevNext"> & {
    size?: PaginationSize;
    labels?: Partial<PaginationLabels>;
    classNames?: SlotClassNames<"list" | "page" | "highlight" | "prev" | "next" | "indicator">;
  };

/**
 * Numbered pagination whose active highlight slides between pages (shared layout animation,
 * scoped per instance with useId so several paginations never share a highlight). Buttons only;
 * use `Pagination` for link mode. Reduced motion: the highlight jumps.
 *
 * CSS variable: `--pagination-highlight` (default `var(--color-primary)`).
 */
export function AnimatedPagination({
  page: pageProp,
  defaultPage,
  onPageChange,
  loading,
  totalPages,
  totalItems,
  pageSize,
  siblingCount,
  boundaryCount,
  size = "md",
  labels: labelsProp,
  classNames,
  className,
  ...props
}: AnimatedPaginationProps) {
  const labels = { ...DEFAULT_PAGINATION_LABELS, ...labelsProp };
  const layoutId = `${React.useId()}-highlight`;
  const reduceMotion = useReducedMotionConfig();
  const state = usePaginationState({ page: pageProp, defaultPage, onPageChange, loading });
  const model = usePagination({
    page: state.page,
    totalPages,
    totalItems,
    pageSize,
    siblingCount,
    boundaryCount,
  });

  return (
    <nav
      data-slot="animated-pagination"
      data-loading={dataAttr(state.busy)}
      aria-label={labels.nav}
      aria-busy={state.busy || undefined}
      className={cn(
        "relative inline-flex max-w-full [--pagination-highlight:var(--color-primary)]",
        className,
      )}
      {...props}
    >
      <ul className={cn("flex max-w-full flex-wrap items-center gap-1", classNames?.list)}>
        {model.items.map((item) => {
          if (item.type === "ellipsis-start" || item.type === "ellipsis-end") {
            return (
              <li
                key={item.key}
                aria-hidden
                className="inline-flex min-w-6 justify-center text-muted-foreground"
              >
                …
              </li>
            );
          }
          if (item.type === "page") {
            return (
              <li key={item.key} className="flex">
                <button
                  type="button"
                  data-slot="animated-pagination-page"
                  aria-label={labels.page(item.page)}
                  aria-current={item.selected ? "page" : undefined}
                  aria-disabled={state.busy || undefined}
                  onClick={() => state.goTo(item.page)}
                  className={cn(
                    paginationItemVariants({ size }),
                    // The sliding highlight replaces the static current-page fill.
                    "aria-[current=page]:bg-transparent aria-[current=page]:text-primary-foreground aria-[current=page]:hover:bg-transparent",
                    "isolate",
                    classNames?.page,
                  )}
                >
                  {item.selected && (
                    <motion.span
                      aria-hidden
                      layoutId={layoutId}
                      data-slot="animated-pagination-highlight"
                      transition={reduceMotion ? { duration: 0 } : spring.snappy}
                      className={cn(
                        "absolute inset-0 -z-10 rounded-[inherit] bg-(--pagination-highlight)",
                        classNames?.highlight,
                      )}
                    />
                  )}
                  {item.page}
                </button>
              </li>
            );
          }
          const prev = item.type === "prev" || item.type === "first";
          return (
            <li key={item.key} className="flex">
              <button
                type="button"
                data-slot={`animated-pagination-${prev ? "prev" : "next"}`}
                aria-label={prev ? labels.previous : labels.next}
                aria-disabled={item.disabled || state.busy || undefined}
                tabIndex={item.disabled ? -1 : undefined}
                onClick={() => {
                  if (!item.disabled) state.goTo(item.page);
                }}
                className={cn(
                  paginationItemVariants({ size }),
                  classNames?.[prev ? "prev" : "next"],
                )}
              >
                {prev ? <ChevronLeft aria-hidden /> : <ChevronRight aria-hidden />}
              </button>
            </li>
          );
        })}
      </ul>
      {state.busy && <PaginationIndicator className={classNames?.indicator} />}
    </nav>
  );
}
