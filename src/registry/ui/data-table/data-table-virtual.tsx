import * as React from "react";
import {
  useVirtualizer,
  defaultRangeExtractor,
  type Range,
  type Virtualizer,
  type VirtualizerOptions,
} from "@tanstack/react-virtual";
import type { Table as TanStackTable } from "@tanstack/react-table";
import { AlertCircle, Loader2, RefreshCw } from "lucide-react";
import { cn } from "@/lib/utils";
import { useMessages } from "@/lib/locale";
import { useInView } from "@/lib/use-in-view";
import type { DataTableFeature, DataTableRenderContext } from "./data-table";

/**
 * Row virtualization and infinite loading.
 *
 * **Semantics survive virtualization.** Only the visible window of rows is in the DOM, so:
 * - spacer `<tr aria-hidden>` rows keep the scroll height, the `<table>/<tbody>/<tr>`
 *   structure stays valid, and the column widths still come from the header row;
 * - `aria-rowcount` on the table states the total (header rows included, or -1 when unknown)
 *   and every rendered row carries its `aria-rowindex`, so a screen reader says "row 4,012 of
 *   100,001" rather than "row 12 of 30";
 * - a spacer is doubled when needed to keep `:nth-child(even)` striping attached to the same
 *   rows as you scroll.
 *
 * **What cannot survive it:** browser find-in-page (Ctrl+F) only sees rendered rows. Offer the
 * table's global search instead — it searches the whole row model, not the DOM.
 */

/* -------------------------------------------------------------------------------------------------
 * Virtualizer feature
 * -----------------------------------------------------------------------------------------------*/

export interface UseDataTableVirtualizerOptions {
  /** Estimated row height (px) before measuring. Default 44 (comfortable density). */
  estimateRowHeight?: number;
  /** Rows rendered beyond the visible window, each side. Default 8. */
  overscan?: number;
  /** Scroll back to the top when sorting / filters / search change. Default true. */
  resetScrollOnChange?: boolean;
  /**
   * Total rows for `aria-rowcount` when not every row is loaded (infinite / server).
   * Default: the row model's length. Pass -1 when the total is unknown.
   */
  totalRows?: number;
  /** Row ids that must stay mounted even when scrolled away (the grid's focused row). */
  keepMounted?: () => readonly string[];
  /** Passed through to TanStack Virtual (tests use it to fake a viewport). */
  virtualizerOptions?: Partial<VirtualizerOptions<HTMLDivElement, HTMLTableRowElement>>;
}

export interface DataTableVirtualizer<TData> extends DataTableFeature<TData> {
  /** Scroll a row into view by id. Resolves once the row is rendered (false: not in the model). */
  scrollToRow: (rowId: string, options?: { align?: "start" | "center" | "end" | "auto" }) => boolean;
  scrollToIndex: (index: number, options?: { align?: "start" | "center" | "end" | "auto" }) => void;
  /** Rows per visible page (PageUp / PageDown in grid mode). */
  getPageSize: () => number;
  /** The index range currently rendered (excluding force-mounted rows). */
  getRange: () => { start: number; end: number } | null;
  virtualizer: Virtualizer<HTMLDivElement, HTMLTableRowElement>;
}

/**
 * Virtualizes the DataTable's body inside its scroll container. Give the table a height
 * (`maxHeight="32rem"`, or `maxHeight="100%"` inside a parent with a height) so there is
 * something to scroll, and render every row (`useDataTable({ paginate: false })`).
 *
 * ```tsx
 * const virtual = useDataTableVirtualizer(table);
 * <DataTable table={table} maxHeight="32rem" stickyHeader features={[virtual]} />
 * ```
 */
export function useDataTableVirtualizer<TData>(
  table: TanStackTable<TData>,
  {
    estimateRowHeight = 44,
    overscan = 8,
    resetScrollOnChange = true,
    totalRows,
    keepMounted,
    virtualizerOptions,
  }: UseDataTableVirtualizerOptions = {},
): DataTableVirtualizer<TData> {
  const rows = table.getRowModel().rows;
  const [scrollElement, setScrollElement] = React.useState<HTMLDivElement | null>(null);
  const [headerHeight, setHeaderHeight] = React.useState(0);
  const keepRef = React.useRef(keepMounted);
  const rowsRef = React.useRef(rows);
  React.useEffect(() => {
    keepRef.current = keepMounted;
    rowsRef.current = rows;
  });

  const estimate = Number.isFinite(estimateRowHeight) && estimateRowHeight > 0 ? estimateRowHeight : 44;

  const virtualizer = useVirtualizer<HTMLDivElement, HTMLTableRowElement>({
    count: rows.length,
    getScrollElement: () => scrollElement,
    estimateSize: () => estimate,
    overscan: Math.max(0, Math.min(50, Math.round(overscan))),
    // Measurements follow the row, not the index: sorting keeps every measured height.
    getItemKey: (index) => rows[index]?.id ?? index,
    // The list starts below the header; the sticky header must not cover a scrolled-to row.
    scrollMargin: headerHeight,
    scrollPaddingStart: headerHeight,
    rangeExtractor: (range: Range) => {
      const base = defaultRangeExtractor(range);
      const ids = keepRef.current?.() ?? [];
      if (ids.length === 0) return base;
      const extra = new Set(base);
      const currentRows = rowsRef.current;
      for (const id of ids) {
        const index = currentRows.findIndex((row) => row.id === id);
        if (index !== -1) extra.add(index);
      }
      return [...extra].sort((a, b) => a - b);
    },
    ...virtualizerOptions,
  });

  // Track the header's height (it is the list's scroll margin).
  React.useEffect(() => {
    const head = scrollElement?.querySelector("thead");
    if (!head || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(() => setHeaderHeight(head.getBoundingClientRect().height));
    observer.observe(head);
    return () => observer.disconnect();
  }, [scrollElement]);

  // Reset to the top on a new result set; keep the position on a refetch of the same one.
  const state = table.getState();
  const resultKey = JSON.stringify([state.sorting, state.columnFilters, state.globalFilter, state.grouping]);
  const previousKey = React.useRef(resultKey);
  React.useEffect(() => {
    if (previousKey.current === resultKey) return;
    previousKey.current = resultKey;
    if (resetScrollOnChange) virtualizer.scrollToOffset(0);
  }, [resultKey, resetScrollOnChange, virtualizer]);

  // scrollToRow for a row that is not in the model yet (just inserted): retry after render.
  const pendingScroll = React.useRef<{ id: string; align: "start" | "center" | "end" | "auto" } | null>(null);
  React.useEffect(() => {
    const pending = pendingScroll.current;
    if (!pending) return;
    const index = rows.findIndex((row) => row.id === pending.id);
    if (index === -1) return;
    pendingScroll.current = null;
    virtualizer.scrollToIndex(index, { align: pending.align });
  });

  const scrollToIndex: DataTableVirtualizer<TData>["scrollToIndex"] = (index, options) => {
    if (!Number.isFinite(index)) return;
    const clamped = Math.max(0, Math.min(rowsRef.current.length - 1, Math.round(index)));
    virtualizer.scrollToIndex(clamped, { align: options?.align ?? "auto" });
  };

  const scrollToRow: DataTableVirtualizer<TData>["scrollToRow"] = (rowId, options) => {
    const index = rowsRef.current.findIndex((row) => row.id === rowId);
    if (index === -1) {
      pendingScroll.current = { id: rowId, align: options?.align ?? "auto" };
      return false;
    }
    virtualizer.scrollToIndex(index, { align: options?.align ?? "auto" });
    return true;
  };

  const getPageSize = () => {
    // The virtualizer's observed viewport (falls back to the element before the first measure).
    const height = virtualizer.scrollRect?.height ?? scrollElement?.clientHeight ?? 0;
    return Math.max(1, Math.floor((height - headerHeight) / estimate));
  };

  return {
    key: "virtualizer",
    virtualizer,
    scrollToRow,
    scrollToIndex,
    getPageSize,
    getRange: () => {
      const range = virtualizer.range;
      return range ? { start: range.startIndex, end: range.endIndex } : null;
    },
    getScrollerProps: () => ({ ref: setScrollElement }),
    getRowCount: (ctx) =>
      totalRows === -1 ? -1 : ctx.headerRowCount + Math.max(totalRows ?? 0, ctx.rows.length),
    renderRows: (ctx) => renderVirtualRows(ctx, virtualizer),
  };
}

/** Spacer row: keeps the scroll height and the valid table structure. Never announced. */
function Spacer({ height, colSpan }: { height: number; colSpan: number }) {
  return (
    <tr aria-hidden data-slot="data-table-spacer" className="border-0">
      <td colSpan={colSpan} style={{ height, padding: 0, border: 0 }} />
    </tr>
  );
}

function renderVirtualRows<TData>(
  ctx: DataTableRenderContext<TData>,
  virtualizer: Virtualizer<HTMLDivElement, HTMLTableRowElement>,
) {
  const items = virtualizer.getVirtualItems();
  const margin = virtualizer.options.scrollMargin;
  const colSpan = Math.max(1, ctx.columns.length);
  const out: React.ReactNode[] = [];
  let offset = 0; // list-relative position of the next DOM row
  let domRows = 0; // rows emitted so far (for striping parity)
  for (const item of items) {
    const row = ctx.rows[item.index];
    if (!row) continue;
    const start = item.start - margin;
    const gap = start - offset;
    // Row i must be the (i+1)th child for :nth-child striping: domRows ≡ i (mod 2).
    const mismatch = (domRows % 2) !== (item.index % 2);
    if (gap > 0.5 || mismatch) {
      out.push(<Spacer key={`gap-${item.index}`} height={Math.max(0, gap)} colSpan={colSpan} />);
      domRows++;
      if ((domRows % 2) !== (item.index % 2)) {
        out.push(<Spacer key={`gap2-${item.index}`} height={0} colSpan={colSpan} />);
        domRows++;
      }
    }
    out.push(
      ctx.renderRow(row, item.index, {
        ref: virtualizer.measureElement,
        "data-index": item.index,
        "aria-rowindex": ctx.headerRowCount + item.index + 1,
      } as Partial<React.ComponentProps<"tr">>),
    );
    domRows++;
    offset = item.end - margin;
  }
  const after = virtualizer.getTotalSize() - offset;
  if (after > 0.5) out.push(<Spacer key="after" height={after} colSpan={colSpan} />);
  return <>{out}</>;
}

/* -------------------------------------------------------------------------------------------------
 * Infinite loading
 * -----------------------------------------------------------------------------------------------*/

export interface InfinitePage<TItem, TCursor> {
  items: TItem[];
  /** Cursor for the next page; `undefined` / `null` = no more pages. */
  nextCursor?: TCursor | null;
  /** Total matching rows, when the server knows it (for aria-rowcount). */
  total?: number;
}

export type InfiniteStatus = "idle" | "loading" | "loading-more" | "error" | "done";

export interface UseInfiniteRowsOptions<TItem, TCursor> {
  /** Fetch one page. Reject with an AbortError when the signal aborts. */
  fetchPage: (cursor: TCursor | undefined, context: { signal: AbortSignal }) => Promise<InfinitePage<TItem, TCursor>>;
  /** Identity of an item (duplicates across pages are dropped). */
  getItemId: (item: TItem) => string;
  /**
   * The query the pages belong to (sorting, filters, search). A new key aborts the request in
   * flight, drops its result and starts again from the first page.
   */
  queryKey: string;
  enabled?: boolean;
}

function isAbortError(error: unknown) {
  return error instanceof DOMException ? error.name === "AbortError" : (error as { name?: string })?.name === "AbortError";
}

/**
 * Cursor / page fetching for an infinite table.
 *
 * - **No duplicate fetches:** one request at a time; `loadMore` while one is in flight is a
 *   no-op, and so is calling it after the last page.
 * - **Stale results are dropped:** every request carries a run id; a response for an old query
 *   (or arriving after a reset) is ignored, and its request is aborted.
 * - **Errors are recoverable:** the rows already loaded stay; `retry` re-requests the failed page.
 */
export function useInfiniteRows<TItem, TCursor = string>({
  fetchPage,
  getItemId,
  queryKey,
  enabled = true,
}: UseInfiniteRowsOptions<TItem, TCursor>) {
  const [state, setState] = React.useState<{
    key: string;
    items: TItem[];
    cursor: TCursor | undefined;
    status: InfiniteStatus;
    error: unknown;
    total: number | undefined;
  }>({ key: queryKey, items: [], cursor: undefined, status: "idle", error: null, total: undefined });

  // A new query starts over. Adjusted during render (not in an effect) so the stale rows are
  // never painted against the new query.
  if (state.key !== queryKey) {
    setState({ key: queryKey, items: [], cursor: undefined, status: "idle", error: null, total: undefined });
  }

  const runId = React.useRef(0);
  const inFlight = React.useRef<AbortController | null>(null);
  const latest = React.useRef({ fetchPage, getItemId, state });
  React.useEffect(() => {
    latest.current = { fetchPage, getItemId, state };
  });

  const load = React.useCallback((afterError = false) => {
    const { state: current, fetchPage: fetcher, getItemId: idOf } = latest.current;
    if (inFlight.current || current.status === "done") return;
    // After a failure only an explicit retry loads again: scrolling must not hammer the server.
    if (current.status === "error" && !afterError) return;
    const run = ++runId.current;
    const controller = new AbortController();
    inFlight.current = controller;
    const first = current.items.length === 0;
    const key = current.key;
    setState((previous) => ({ ...previous, status: first ? "loading" : "loading-more", error: null }));
    fetcher(current.cursor, { signal: controller.signal }).then(
      (page) => {
        if (run !== runId.current) return; // stale: a newer request or a reset happened
        inFlight.current = null;
        setState((previous) => {
          if (previous.key !== key) return previous;
          const seen = new Set(previous.items.map(idOf));
          const fresh = page.items.filter((item) => {
            const id = idOf(item);
            if (seen.has(id)) return false;
            seen.add(id);
            return true;
          });
          const more = page.nextCursor !== undefined && page.nextCursor !== null;
          return {
            ...previous,
            items: [...previous.items, ...fresh],
            cursor: more ? (page.nextCursor as TCursor) : undefined,
            status: more ? "idle" : "done",
            total: page.total ?? previous.total,
          };
        });
      },
      (error: unknown) => {
        if (run !== runId.current) return;
        inFlight.current = null;
        if (isAbortError(error)) return;
        setState((previous) => (previous.key === key ? { ...previous, status: "error", error } : previous));
      },
    );
  }, []);

  // Abort and invalidate on a new query and on unmount.
  React.useEffect(() => {
    return () => {
      runId.current++;
      inFlight.current?.abort();
      inFlight.current = null;
    };
  }, [queryKey]);

  // The first page loads by itself.
  React.useEffect(() => {
    if (enabled && state.status === "idle" && state.items.length === 0 && state.key === queryKey) load();
  }, [enabled, state.status, state.items.length, state.key, queryKey, load]);

  return {
    items: state.items,
    status: state.status,
    error: state.error,
    total: state.total,
    hasMore: state.status !== "done",
    loadMore: () => load(false),
    retry: () => load(true),
  };
}

export interface DataTableInfiniteMessages {
  loadingMore: string;
  error: string;
  retry: string;
  end: (count: number) => string;
}

export const DEFAULT_DATA_TABLE_INFINITE_MESSAGES: DataTableInfiniteMessages = {
  loadingMore: "Loading more rows…",
  error: "Couldn't load more rows.",
  retry: "Retry",
  end: (count) => `All ${count} row${count === 1 ? "" : "s"} loaded`,
};

export interface UseDataTableInfiniteOptions {
  infinite: Pick<ReturnType<typeof useInfiniteRows>, "status" | "hasMore" | "loadMore" | "retry">;
  /** With a virtualizer, load when the rendered range is this close to the end. Default 10 rows. */
  threshold?: number;
  virtualizer?: Pick<DataTableVirtualizer<unknown>, "getRange">;
  /** "Select all matching" is on: rows that arrive later are selected too. */
  allMatchingSelected?: boolean;
  messages?: Partial<DataTableInfiniteMessages>;
}

/**
 * The bottom of an infinite table: a loading row, an error row with Retry, an end-of-list row,
 * and the trigger that loads the next page (the virtual range when virtualized, otherwise the
 * loading row scrolling into view).
 */
export function useDataTableInfinite<TData>(
  table: TanStackTable<TData>,
  { infinite, threshold = 10, virtualizer, allMatchingSelected = false, messages: messagesProp }: UseDataTableInfiniteOptions,
): DataTableFeature<TData> {
  const messages = useMessages(DEFAULT_DATA_TABLE_INFINITE_MESSAGES, messagesProp);
  const rows = table.getRowModel().rows;
  const range = virtualizer?.getRange();
  const nearEnd = range ? range.end >= rows.length - 1 - Math.max(0, threshold) : false;

  React.useEffect(() => {
    if (virtualizer && nearEnd && infinite.status === "idle" && infinite.hasMore) infinite.loadMore();
  }, [virtualizer, nearEnd, infinite, rows.length]);

  // Keep "all matching" true for rows loaded after it was chosen.
  const rowIds = allMatchingSelected ? `${rows.length}:${rows.at(-1)?.id ?? ""}` : "";
  React.useEffect(() => {
    if (!allMatchingSelected) return;
    const selection = table.getState().rowSelection;
    const missing = table.getRowModel().rows.filter((row) => row.getCanSelect() && !selection[row.id]);
    if (missing.length === 0) return;
    table.setRowSelection((old) => {
      const next = { ...old };
      for (const row of missing) next[row.id] = true;
      return next;
    });
  }, [allMatchingSelected, rowIds, table]);

  return {
    key: "infinite",
    renderBodyEnd: (ctx) => (
      <InfiniteEndRow
        colSpan={Math.max(1, ctx.columns.length)}
        status={infinite.status}
        count={ctx.rows.length}
        messages={messages}
        onRetry={infinite.retry}
        onVisible={virtualizer ? undefined : () => infinite.status === "idle" && infinite.hasMore && infinite.loadMore()}
      />
    ),
  };
}

function InfiniteEndRow({
  colSpan,
  status,
  count,
  messages,
  onRetry,
  onVisible,
}: {
  colSpan: number;
  status: InfiniteStatus;
  count: number;
  messages: DataTableInfiniteMessages;
  onRetry: () => void;
  onVisible?: () => void;
}) {
  const { ref, inView } = useInView<HTMLTableRowElement>({ rootMargin: "0px 0px 240px 0px" });
  const onVisibleRef = React.useRef(onVisible);
  React.useEffect(() => {
    onVisibleRef.current = onVisible;
  });
  React.useEffect(() => {
    if (inView) onVisibleRef.current?.();
  }, [inView, status]);

  if (status === "loading" && count === 0) return null;
  return (
    <tr ref={ref} data-slot="data-table-infinite-row" data-state={status} className="hover:bg-transparent">
      <td colSpan={colSpan} className="px-4 py-3 text-center text-sm text-muted-foreground">
        {/* The live region exists from the first render so changes are announced. */}
        <div role="status" aria-live="polite" className="flex items-center justify-center gap-2">
          {status === "loading" || status === "loading-more" ? (
            <>
              <Loader2 aria-hidden className="size-4 animate-spin motion-reduce:animate-none" />
              <span>{messages.loadingMore}</span>
            </>
          ) : status === "error" ? (
            <>
              <AlertCircle aria-hidden className="size-4 text-destructive" />
              <span>{messages.error}</span>
            </>
          ) : status === "done" ? (
            <span>{messages.end(count)}</span>
          ) : null}
        </div>
        {status === "error" && (
          <button
            type="button"
            onClick={onRetry}
            className={cn(
              "mt-1 inline-flex items-center gap-1 rounded-sm text-sm font-medium text-foreground underline-offset-4 hover:underline",
              "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
            )}
          >
            <RefreshCw aria-hidden className="size-3.5" />
            {messages.retry}
          </button>
        )}
      </td>
    </tr>
  );
}
