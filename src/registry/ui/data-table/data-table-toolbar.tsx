import * as React from "react";
import type { Table as TanStackTable } from "@tanstack/react-table";
import { cn } from "@/lib/utils";
import { type SlotClassNames } from "@/lib/compose";
import { useMessages } from "@/lib/locale";

/**
 * The toolbar slots.
 *
 * These are deliberately thin: layout containers and a search box, with the rest left to the
 * consumer's own components. A toolbar is the most app-specific part of a table — which
 * filters, in which order, next to which buttons — so the library's job is to give the
 * arrangement, the accessibility wiring and the state, not to guess the contents.
 *
 * Use `<DataTableToolbar>` for the default layout, or ignore it and place the pieces yourself.
 */

export interface DataTableToolbarMessages {
  searchLabel: string;
  searchPlaceholder: string;
  clearSearch: string;
  resultCount: (count: number) => string;
  selectedCount: (count: number) => string;
  clearSelection: string;
  toolbarLabel: string;
}

export const DEFAULT_DATA_TABLE_TOOLBAR_MESSAGES: DataTableToolbarMessages = {
  searchLabel: "Search",
  searchPlaceholder: "Search…",
  clearSearch: "Clear search",
  resultCount: (count) => `${count} result${count === 1 ? "" : "s"}`,
  selectedCount: (count) => `${count} selected`,
  clearSelection: "Clear selection",
  toolbarLabel: "Table actions",
};

/* -------------------------------------------------------------------------------------------------
 * Toolbar
 * -----------------------------------------------------------------------------------------------*/

export type DataTableToolbarSlot = "root" | "start" | "end";

export interface DataTableToolbarProps extends React.ComponentProps<"div"> {
  /** Right-hand side (view options, export, primary action). */
  actions?: React.ReactNode;
  messages?: Partial<DataTableToolbarMessages>;
  classNames?: SlotClassNames<DataTableToolbarSlot>;
}

/**
 * The bar above the table. A labelled `role="toolbar"` is deliberately **not** used: a toolbar
 * role implies arrow-key navigation between its controls, and this bar holds inputs, menus and
 * dialogs where arrow keys already mean something else. A labelled group keeps the name
 * without making that promise.
 */
export function DataTableToolbar({
  actions,
  messages: messagesProp,
  className,
  classNames,
  children,
  ...props
}: DataTableToolbarProps) {
  const messages = useMessages(DEFAULT_DATA_TABLE_TOOLBAR_MESSAGES, messagesProp);
  return (
    <div
      data-slot="data-table-toolbar"
      role="group"
      aria-label={messages.toolbarLabel}
      className={cn(
        "flex flex-wrap items-center justify-between gap-2 py-2",
        className,
        classNames?.root,
      )}
      {...props}
    >
      <div
        data-slot="data-table-toolbar-start"
        className={cn("flex min-w-0 flex-1 flex-wrap items-center gap-2", classNames?.start)}
      >
        {children}
      </div>
      {actions && (
        <div
          data-slot="data-table-toolbar-end"
          className={cn("flex shrink-0 flex-wrap items-center gap-2", classNames?.end)}
        >
          {actions}
        </div>
      )}
    </div>
  );
}

/* -------------------------------------------------------------------------------------------------
 * Search
 * -----------------------------------------------------------------------------------------------*/

export interface DataTableSearchProps
  extends Omit<React.ComponentProps<"input">, "value" | "onChange" | "type"> {
  value: string;
  onValueChange: (value: string) => void;
  /** Debounce in ms before `onValueChange` fires. Default 250. 0 disables it. */
  debounce?: number;
  /** Result count, announced politely once typing settles. */
  resultCount?: number;
  messages?: Partial<DataTableToolbarMessages>;
  containerClassName?: string;
}

/**
 * The global search box.
 *
 * Typing is **not** debounced in the input itself — the field updates on every keystroke so it
 * never feels laggy — only the callback is. The result count is announced politely after the
 * same delay, so a screen reader hears "12 results" once rather than after every letter.
 */
export function DataTableSearch({
  value,
  onValueChange,
  debounce = 250,
  resultCount,
  messages: messagesProp,
  className,
  containerClassName,
  id,
  ...props
}: DataTableSearchProps) {
  const messages = useMessages(DEFAULT_DATA_TABLE_TOOLBAR_MESSAGES, messagesProp);
  const reactId = React.useId();
  const inputId = id ?? `${reactId}-search`;

  // The input is the source of truth while typing; the callback catches up.
  const [draft, setDraft] = React.useState(value);
  const onChangeRef = React.useRef(onValueChange);
  React.useEffect(() => {
    onChangeRef.current = onValueChange;
  });

  // A change from outside (clearing filters, a URL back-navigation) wins over the draft.
  // Adjusted *during render* rather than in an effect: an effect would paint the stale draft
  // first and then immediately re-render, which is the cascading-render pattern React warns
  // about. Comparing against the previous prop is what makes this a one-shot sync.
  const [lastValue, setLastValue] = React.useState(value);
  if (value !== lastValue) {
    setLastValue(value);
    setDraft(value);
  }

  React.useEffect(() => {
    if (draft === value) return;
    if (debounce <= 0) {
      onChangeRef.current(draft);
      return;
    }
    const timer = window.setTimeout(() => onChangeRef.current(draft), debounce);
    return () => window.clearTimeout(timer);
    // `value` is intentionally excluded: it would restart the timer on the echo back.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draft, debounce]);

  /**
   * The polite "N results" message, published only once typing has settled.
   *
   * The timer sets it; nothing clears it synchronously. When there is nothing to announce the
   * effect simply never publishes, and the render below drops the stale text — so no effect
   * body calls setState directly.
   */
  const [announced, setAnnounced] = React.useState<{ count: number; text: string } | null>(null);
  const silent = resultCount === undefined || draft === "";
  React.useEffect(() => {
    if (silent) return;
    const timer = window.setTimeout(
      () => setAnnounced({ count: resultCount, text: messages.resultCount(resultCount) }),
      debounce + 300,
    );
    return () => window.clearTimeout(timer);
  }, [resultCount, draft, debounce, messages, silent]);

  // Only announce a count that still matches the current results.
  const announcement = !silent && announced?.count === resultCount ? announced.text : "";

  return (
    <div
      data-slot="data-table-search"
      className={cn("relative flex min-w-0 items-center", containerClassName)}
    >
      <label htmlFor={inputId} className="sr-only">
        {messages.searchLabel}
      </label>
      <input
        id={inputId}
        type="search"
        value={draft}
        onChange={(event) => setDraft(event.target.value)}
        placeholder={messages.searchPlaceholder}
        className={cn(
          "h-9 w-full min-w-0 rounded-md border border-input bg-background px-3 text-sm",
          "placeholder:text-muted-foreground",
          "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
          "focus-visible:ring-offset-2 focus-visible:ring-offset-background",
          "disabled:cursor-not-allowed disabled:opacity-50",
          className,
        )}
        {...props}
      />
      <span aria-live="polite" className="sr-only">
        {announcement}
      </span>
    </div>
  );
}

/* -------------------------------------------------------------------------------------------------
 * Pagination
 * -----------------------------------------------------------------------------------------------*/

export interface DataTablePaginationProps<TData> extends React.ComponentProps<"div"> {
  table: TanStackTable<TData>;
  /**
   * Render the controls with the Pagination family (which this file may not import):
   * receives the current page, page count and a `goTo` callback.
   */
  render: (props: {
    page: number;
    pageCount: number;
    pageSize: number;
    totalItems: number;
    goTo: (page: number) => void;
    setPageSize: (size: number) => void;
  }) => React.ReactNode;
}

/**
 * Binds the table's pagination state to the Pagination family.
 *
 * Pages are **1-based** here and 0-based in TanStack; the conversion happens once, in this
 * one place, so no consumer has to remember it.
 */
export function DataTablePagination<TData>({
  table,
  render,
  className,
  ...props
}: DataTablePaginationProps<TData>) {
  const { pageIndex, pageSize } = table.getState().pagination;
  return (
    <div
      data-slot="data-table-pagination"
      className={cn("flex flex-wrap items-center justify-between gap-2 py-2", className)}
      {...props}
    >
      {render({
        page: pageIndex + 1,
        pageCount: table.getPageCount(),
        pageSize,
        totalItems: table.getRowCount(),
        goTo: (page) => table.setPageIndex(page - 1),
        setPageSize: (size) => table.setPageSize(size),
      })}
    </div>
  );
}
