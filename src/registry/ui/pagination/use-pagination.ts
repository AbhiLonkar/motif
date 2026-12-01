import * as React from "react";

export type PaginationItem =
  | { type: "page"; key: string; page: number; selected: boolean }
  | { type: "ellipsis-start" | "ellipsis-end"; key: string }
  | { type: "first" | "prev" | "next" | "last"; key: string; page: number; disabled: boolean };

export interface PaginationOptions {
  /** Current page, 1-based. Clamped to [1, totalPages]. */
  page: number;
  /** Total number of pages. Takes precedence over totalItems / pageSize. */
  totalPages?: number;
  /** Total number of items (used with pageSize when totalPages is not given). */
  totalItems?: number;
  /** Items per page. Default 10. */
  pageSize?: number;
  /** Pages shown on each side of the current page. Default 1. */
  siblingCount?: number;
  /** Pages always shown at the start and end. Default 1. */
  boundaryCount?: number;
  /** Include "first" / "last" items. Default false. */
  showFirstLast?: boolean;
  /** Include "prev" / "next" items. Default true. */
  showPrevNext?: boolean;
}

export interface PaginationModel {
  items: PaginationItem[];
  /** The clamped current page (1 when there are no pages). */
  page: number;
  totalPages: number;
}

/** Non-negative integer, or `fallback` for NaN / ±Infinity / missing input. Floats floor. */
function toCount(value: number | undefined, fallback: number) {
  if (value === undefined || !Number.isFinite(value)) return fallback;
  return Math.max(0, Math.floor(value));
}

function range(start: number, end: number) {
  const out: number[] = [];
  for (let i = start; i <= end; i++) out.push(i);
  return out;
}

/** Total pages from either totalPages or totalItems / pageSize. */
export function resolveTotalPages({
  totalPages,
  totalItems,
  pageSize,
}: Pick<PaginationOptions, "totalPages" | "totalItems" | "pageSize">) {
  if (totalPages !== undefined) return toCount(totalPages, 0);
  const items = toCount(totalItems, 0);
  const size = Math.max(1, toCount(pageSize, 10));
  return Math.ceil(items / size);
}

/** Clamp a page to [1, totalPages]; 1 when there are no pages or input is invalid. */
export function clampPage(page: number, totalPages: number) {
  if (!Number.isFinite(page) || totalPages < 1) return 1;
  return Math.min(Math.max(1, Math.floor(page)), totalPages);
}

/**
 * Pure pagination model: a typed list of items for rendering, headless.
 *
 * The page window keeps a **constant item count** once there are enough pages
 * (`2 × boundaryCount + 2 × siblingCount + 3` page/ellipsis slots), so controls don't shift as
 * you page. Ellipses replace a single hidden page only when that saves space; a gap of exactly
 * one page shows the page instead. No duplicates, always ascending.
 */
export function getPaginationItems(options: PaginationOptions): PaginationModel {
  const totalPages = resolveTotalPages(options);
  const page = clampPage(options.page, totalPages);
  const sibling = toCount(options.siblingCount, 1);
  const boundary = toCount(options.boundaryCount, 1);
  const showPrevNext = options.showPrevNext ?? true;
  const showFirstLast = options.showFirstLast ?? false;

  const pages: (number | "ellipsis-start" | "ellipsis-end")[] = [];
  if (totalPages > 0) {
    // Enough slots to show everything without ellipses?
    const slots = 2 * boundary + 2 * sibling + 3;
    if (totalPages <= slots) {
      pages.push(...range(1, totalPages));
    } else {
      const startPages = range(1, boundary);
      const endPages = range(totalPages - boundary + 1, totalPages);
      // Window of siblings, kept a fixed width by shifting it away from the edges.
      const siblingsStart = Math.max(
        Math.min(page - sibling, totalPages - boundary - sibling * 2 - 1),
        boundary + 2,
      );
      const siblingsEnd = Math.min(
        Math.max(page + sibling, boundary + sibling * 2 + 2),
        totalPages - boundary - 1,
      );
      pages.push(...startPages);
      // Gap after the start boundary: an ellipsis, or the single page it would hide.
      if (siblingsStart > boundary + 2) pages.push("ellipsis-start");
      else if (boundary + 1 < totalPages - boundary) pages.push(boundary + 1);
      pages.push(...range(siblingsStart, siblingsEnd));
      if (siblingsEnd < totalPages - boundary - 1) pages.push("ellipsis-end");
      else if (totalPages - boundary > boundary) pages.push(totalPages - boundary);
      pages.push(...endPages);
    }
  }

  // Safety net: unique, ascending pages (ellipses kept in place).
  const seen = new Set<number>();
  const items: PaginationItem[] = [];
  const hasPages = totalPages > 0;
  if (showFirstLast) {
    items.push({ type: "first", key: "first", page: 1, disabled: !hasPages || page <= 1 });
  }
  if (showPrevNext) {
    items.push({ type: "prev", key: "prev", page: page - 1, disabled: !hasPages || page <= 1 });
  }
  for (const entry of pages) {
    if (typeof entry === "number") {
      if (seen.has(entry) || entry < 1 || entry > totalPages) continue;
      seen.add(entry);
      items.push({ type: "page", key: `page-${entry}`, page: entry, selected: entry === page });
    } else {
      items.push({ type: entry, key: entry });
    }
  }
  if (showPrevNext) {
    items.push({
      type: "next",
      key: "next",
      page: page + 1,
      disabled: !hasPages || page >= totalPages,
    });
  }
  if (showFirstLast) {
    items.push({
      type: "last",
      key: "last",
      page: totalPages,
      disabled: !hasPages || page >= totalPages,
    });
  }
  return { items, page, totalPages };
}

/** Memoised getPaginationItems for components. */
export function usePagination(options: PaginationOptions): PaginationModel {
  const {
    page,
    totalPages,
    totalItems,
    pageSize,
    siblingCount,
    boundaryCount,
    showFirstLast,
    showPrevNext,
  } = options;
  return React.useMemo(
    () =>
      getPaginationItems({
        page,
        totalPages,
        totalItems,
        pageSize,
        siblingCount,
        boundaryCount,
        showFirstLast,
        showPrevNext,
      }),
    [
      page,
      totalPages,
      totalItems,
      pageSize,
      siblingCount,
      boundaryCount,
      showFirstLast,
      showPrevNext,
    ],
  );
}

/**
 * When the page size changes, the page that keeps the first visible item on screen.
 * e.g. page 3 at 20/page shows item 41; at 50/page item 41 is on page 1.
 */
export function pageForPageSize(page: number, oldPageSize: number, newPageSize: number) {
  const oldSize = Math.max(1, toCount(oldPageSize, 10));
  const newSize = Math.max(1, toCount(newPageSize, 10));
  const firstItemIndex = (Math.max(1, toCount(page, 1)) - 1) * oldSize;
  return Math.floor(firstItemIndex / newSize) + 1;
}

/** First and last item numbers (1-based) on a page; [0, 0] when there are no items. */
export function getItemRange(page: number, pageSize: number, totalItems: number) {
  const total = toCount(totalItems, 0);
  const size = Math.max(1, toCount(pageSize, 10));
  if (total === 0) return [0, 0] as const;
  const totalPages = Math.ceil(total / size);
  const current = clampPage(page, totalPages);
  const start = (current - 1) * size + 1;
  return [start, Math.min(total, start + size - 1)] as const;
}
