import * as React from "react";
import {
  flexRender,
  type Cell,
  type Column,
  type Header,
  type Row,
  type Table as TanStackTable,
} from "@tanstack/react-table";
import { ArrowDown, ArrowUp, ChevronsUpDown, AlertCircle, RefreshCw } from "lucide-react";
import { cn } from "@/lib/utils";
import { type SlotClassNames } from "@/lib/compose";
import { useMessages } from "@/lib/locale";
import { mergeRefs } from "@/lib/use-merged-refs";
import { getColumnMeta, getTableMeta, sanitizeIdPart, type ColumnAlign } from "./columns";
import { getRenderedColumns, nextSortDirection, type SortCycle } from "./use-data-table";
import {
  defaultTableComponents,
  type TableComponents,
  type TableDensity,
  type TableRowLikeProps,
} from "./table-components";

/**
 * The table surface: headers, rows, and the four data states.
 *
 * This component renders a table instance; it does not create one. `useDataTable` owns the
 * state so a consumer can compose the toolbar, the table and the pagination in any
 * arrangement — or render only the parts they need.
 */

/* -------------------------------------------------------------------------------------------------
 * Messages
 * -----------------------------------------------------------------------------------------------*/

export interface DataTableMessages {
  sortAscending: (column: string) => string;
  sortDescending: (column: string) => string;
  sortClear: (column: string) => string;
  sortedBy: (column: string, direction: "ascending" | "descending") => string;
  sortCleared: (column: string) => string;
  sortPosition: (position: number) => string;
  loading: string;
  empty: string;
  emptyDescription: string;
  noResults: string;
  noResultsDescription: string;
  clearFilters: string;
  error: string;
  retry: string;
  rowsUpdating: string;
}

export const DEFAULT_DATA_TABLE_MESSAGES: DataTableMessages = {
  sortAscending: (column) => `Sort by ${column}, ascending`,
  sortDescending: (column) => `Sort by ${column}, descending`,
  sortClear: (column) => `Clear sorting on ${column}`,
  sortedBy: (column, direction) => `Sorted by ${column}, ${direction}`,
  sortCleared: (column) => `Sorting cleared on ${column}`,
  sortPosition: (position) => `sort position ${position}`,
  loading: "Loading data",
  empty: "No data yet",
  emptyDescription: "Nothing has been added here.",
  noResults: "No results match your filters",
  noResultsDescription: "Try removing or changing a filter.",
  clearFilters: "Clear filters",
  error: "Something went wrong",
  retry: "Retry",
  rowsUpdating: "Updating results",
};

/* -------------------------------------------------------------------------------------------------
 * Sortable header
 * -----------------------------------------------------------------------------------------------*/

const ALIGN_CLASS: Record<ColumnAlign, string> = {
  start: "justify-start text-start",
  center: "justify-center text-center",
  end: "justify-end text-end",
  numeric: "justify-end text-end",
};

export interface DataTableSortButtonProps<TData> {
  header: Header<TData, unknown>;
  cycle: SortCycle;
  messages: DataTableMessages;
  multiSort: boolean;
  /** How many columns are sorted: the order index only means something when it is > 1. */
  sortCount: number;
  onAnnounce: (message: string) => void;
  className?: string;
}

/**
 * The header's sort control: a real `<button>` inside the `<th>`.
 *
 * - The `<th>` carries `aria-sort`; the button carries the *action* in its accessible name
 *   ("Sort by Name, ascending" — what will happen, not what is), because a button's name
 *   should describe its effect.
 * - Shift+click adds the column to the sort instead of replacing it, and a small index shows
 *   the order. The hint is in the title and spoken name, not only in the icon.
 * - Every change is announced politely, since re-ordering rows gives no other feedback to a
 *   screen-reader user.
 */
export function DataTableSortButton<TData>({
  header,
  cycle,
  messages,
  multiSort,
  sortCount,
  onAnnounce,
  className,
}: DataTableSortButtonProps<TData>) {
  const { column } = header;
  const sorted = column.getIsSorted();
  const label = String(getColumnMeta(column).label ?? column.id);
  const next = nextSortDirection(sorted, cycle);
  const sortIndex = column.getSortIndex();
  const multiSorted = multiSort && sortCount > 1;

  const actionLabel =
    next === "asc"
      ? messages.sortAscending(label)
      : next === "desc"
        ? messages.sortDescending(label)
        : messages.sortClear(label);

  const handleClick = (event: React.MouseEvent) => {
    const additive = multiSort && event.shiftKey;
    if (next === null) column.clearSorting();
    else column.toggleSorting(next === "desc", additive);
    onAnnounce(
      next === null
        ? messages.sortCleared(label)
        : messages.sortedBy(label, next === "asc" ? "ascending" : "descending"),
    );
  };

  const Icon = sorted === "asc" ? ArrowUp : sorted === "desc" ? ArrowDown : ChevronsUpDown;

  return (
    <button
      type="button"
      data-slot="data-table-sort-button"
      data-state={sorted === false ? "none" : sorted}
      onClick={handleClick}
      aria-label={actionLabel}
      className={cn(
        "group/sort -mx-1 inline-flex w-full items-center gap-1.5 rounded-sm px-1 py-0.5",
        "font-medium transition-colors duration-motion-fast ease-motion-out",
        "hover:text-foreground focus-visible:outline-none focus-visible:ring-2",
        "focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
        "data-[state=asc]:text-foreground data-[state=desc]:text-foreground",
        className,
      )}
    >
      <span className="truncate">
        {flexRender(column.columnDef.header, header.getContext())}
      </span>
      <Icon
        aria-hidden
        className={cn(
          "size-3.5 shrink-0 transition-opacity duration-motion-fast",
          sorted === false && "opacity-0 group-hover/sort:opacity-50 group-focus-visible/sort:opacity-50",
        )}
      />
      {multiSorted && sortIndex > -1 && (
        <>
          <span
            aria-hidden
            data-slot="data-table-sort-index"
            className="rounded-xs bg-muted px-1 text-[0.625rem] leading-4 tabular-nums"
          >
            {sortIndex + 1}
          </span>
          <span className="sr-only">{messages.sortPosition(sortIndex + 1)}</span>
        </>
      )}
    </button>
  );
}

/** `aria-sort` for a header cell. Only the sorted column may report a direction. */
function ariaSortFor(sorted: false | "asc" | "desc"): "ascending" | "descending" | "none" {
  return sorted === "asc" ? "ascending" : sorted === "desc" ? "descending" : "none";
}

/* -------------------------------------------------------------------------------------------------
 * DataTable
 * -----------------------------------------------------------------------------------------------*/

export type DataTableSlot =
  | "root"
  | "table"
  | "header"
  | "body"
  | "row"
  | "head"
  | "cell"
  | "state"
  | "progress";

export type DataTableStatus = "idle" | "loading" | "refetching" | "error";

/* -------------------------------------------------------------------------------------------------
 * Features (Day 16)
 * -----------------------------------------------------------------------------------------------*/

/** What a feature sees while the table renders. */
export interface DataTableRenderContext<TData> {
  table: TanStackTable<TData>;
  components: TableComponents;
  messages: DataTableMessages;
  /** The table's id base (from useDataTable): derive every ARIA id from it. */
  idBase: string;
  /** Visible leaf columns in rendered order (start-pinned, centre, end-pinned). */
  columns: Column<TData, unknown>[];
  /** The row model being drawn. */
  rows: Row<TData>[];
  headerRowCount: number;
  density: TableDensity;
  /** Polite announcement in the table's live region. */
  announce: (message: string) => void;
  /** Draws one body row exactly as the table would. Virtualizers call it per item. */
  renderRow: (row: Row<TData>, index: number, extra?: Partial<TableRowLikeProps>) => React.ReactNode;
  /** Draws one body cell with every feature's props and content (custom rows: group rows). */
  renderCell: (cell: Cell<TData, unknown>, row: Row<TData>, index: number) => React.ReactNode;
  /** Every feature's merged row props (custom rows spread them on their `<tr>`). */
  getRowFeatureProps: (row: Row<TData>, index: number) => Record<string, unknown>;
  /** True while a column resize drag is active: body rendering is frozen. */
  resizing: boolean;
  /** The table's data state and empty-state inputs (for features that replace the table). */
  status: DataTableStatus;
  filtered: boolean;
  onClearFilters?: () => void;
  onRetry?: () => void;
}

type FeatureProps = Record<string, unknown>;

/**
 * A Day 16 feature plugs into the table through these hooks. Feature hooks
 * (`useDataTableColumnControls`, `useDataTableVirtualizer`, `useDataTableGrid`,
 * `useDataTableExpansion`, `useDataTableGrouping`, `useDataTableCards`) return one, and the
 * consumer passes them in `features`.
 *
 * **Why a plugin list rather than more boolean props.** Each feature lives in its own registry
 * file, so a simple table never pays for virtualization, grid editing or grouping code it does
 * not use: the surface only knows these hooks, not the features behind them.
 *
 * Props returned by several features are merged: classes joined, styles merged, refs merged,
 * event handlers chained in feature order; anything else, the last feature wins.
 */
export interface DataTableFeature<TData> {
  key: string;
  /** Use explicit column widths (resizing): `table-layout: fixed`, widths from CSS variables. */
  sized?: boolean;
  getTableProps?: (ctx: DataTableRenderContext<TData>) => FeatureProps;
  getScrollerProps?: (ctx: DataTableRenderContext<TData>) => FeatureProps;
  getHeaderCellProps?: (header: Header<TData, unknown>, ctx: DataTableRenderContext<TData>) => FeatureProps;
  renderHeaderContent?: (
    header: Header<TData, unknown>,
    content: React.ReactNode,
    ctx: DataTableRenderContext<TData>,
  ) => React.ReactNode;
  getRowProps?: (row: Row<TData>, index: number, ctx: DataTableRenderContext<TData>) => FeatureProps;
  getCellProps?: (
    cell: Cell<TData, unknown>,
    row: Row<TData>,
    index: number,
    ctx: DataTableRenderContext<TData>,
  ) => FeatureProps;
  renderCellContent?: (
    cell: Cell<TData, unknown>,
    content: React.ReactNode,
    ctx: DataTableRenderContext<TData>,
  ) => React.ReactNode;
  /** Replace a row's whole rendering (group rows). Return undefined to keep the default. */
  renderRow?: (row: Row<TData>, index: number, ctx: DataTableRenderContext<TData>) => React.ReactNode;
  /** Rows drawn after a row (detail panels). */
  renderAfterRow?: (row: Row<TData>, index: number, ctx: DataTableRenderContext<TData>) => React.ReactNode;
  /** Draw the body rows yourself (virtualization). The first feature that defines it wins. */
  renderRows?: (ctx: DataTableRenderContext<TData>) => React.ReactNode;
  /** Rows after the body (infinite loading, end of list). */
  renderBodyEnd?: (ctx: DataTableRenderContext<TData>) => React.ReactNode;
  /** `<tfoot>` rows (totals). */
  renderFooter?: (ctx: DataTableRenderContext<TData>) => React.ReactNode;
  renderBefore?: (ctx: DataTableRenderContext<TData>) => React.ReactNode;
  renderAfter?: (ctx: DataTableRenderContext<TData>) => React.ReactNode;
  /** Render something else instead of the table (the mobile card list), or null to keep it. */
  renderInstead?: (ctx: DataTableRenderContext<TData>) => React.ReactNode | null;
  /** `aria-rowcount`: total rows including the header, or -1 when unknown. */
  getRowCount?: (ctx: DataTableRenderContext<TData>) => number | undefined;
}

/**
 * Merges props from the table and its features: classes joined, styles merged, refs merged,
 * `on*` handlers chained in order; any other key, the last value wins.
 */
export function mergeFeatureProps(...sources: (FeatureProps | undefined)[]): FeatureProps {
  const out: FeatureProps = {};
  for (const source of sources) {
    if (!source) continue;
    for (const key of Object.keys(source)) {
      const value = source[key];
      if (value === undefined) continue;
      const previous = out[key];
      if (previous === undefined) {
        out[key] = value;
      } else if (key === "className") {
        out[key] = cn(previous as string, value as string);
      } else if (key === "style") {
        out[key] = { ...(previous as object), ...(value as object) };
      } else if (key === "ref") {
        out[key] = mergeRefs(previous as React.Ref<unknown>, value as React.Ref<unknown>);
      } else if (/^on[A-Z]/.test(key) && typeof previous === "function" && typeof value === "function") {
        const first = previous as (...args: unknown[]) => void;
        const second = value as (...args: unknown[]) => void;
        out[key] = (...args: unknown[]) => {
          first(...args);
          second(...args);
        };
      } else {
        out[key] = value;
      }
    }
  }
  return out;
}

/** CSS custom property names for a column (sanitised: column ids are user data). */
export function columnVars(columnId: string) {
  const id = sanitizeIdPart(columnId);
  return {
    size: `--col-${id}-size`,
    start: `--col-${id}-start`,
    end: `--col-${id}-end`,
  };
}

/**
 * Sticky positioning for a pinned column's cells. The offset is a CSS variable set on the
 * table, so a memoized body still follows a resize: only the variable changes. Exported for
 * features that draw their own cells (footer totals); pass `header: true` for header-like cells.
 */
export function pinnedCellProps<TData>(column: Column<TData, unknown>, header: boolean): FeatureProps | undefined {
  const side = column.getIsPinned();
  if (!side) return undefined;
  const logical = side === "left" ? "start" : "end";
  const vars = columnVars(column.id);
  const edge = side === "left" ? column.getIsLastColumn("left") : column.getIsFirstColumn("right");
  return {
    "data-pinned": logical,
    "data-pinned-edge": edge ? logical : undefined,
    style:
      side === "left"
        ? { position: "sticky", insetInlineStart: `var(${vars.start})` }
        : { position: "sticky", insetInlineEnd: `var(${vars.end})` },
    className: cn(
      header ? "z-3" : "z-1",
      "bg-(--data-table-pinned-bg)",
      !header &&
        "in-data-selected:bg-[color-mix(in_oklab,var(--color-primary)_10%,var(--data-table-pinned-bg))]",
      // The edge shadow appears once content scrolls under the pinned column.
      "data-pinned-edge:after:pointer-events-none data-pinned-edge:after:absolute data-pinned-edge:after:inset-y-0",
      "data-pinned-edge:after:w-3 data-pinned-edge:after:opacity-0 data-pinned-edge:after:content-['']",
      "data-pinned-edge:after:transition-opacity data-pinned-edge:after:duration-motion-fast",
      "data-[pinned-edge=start]:after:-end-3 data-[pinned-edge=end]:after:-start-3",
      "data-[pinned-edge=start]:after:bg-[linear-gradient(to_right,color-mix(in_oklab,var(--color-foreground)_12%,transparent),transparent)]",
      "data-[pinned-edge=end]:after:bg-[linear-gradient(to_left,color-mix(in_oklab,var(--color-foreground)_12%,transparent),transparent)]",
      "rtl:data-pinned-edge:after:-scale-x-100",
      "in-data-scrolled-start:data-[pinned-edge=start]:after:opacity-100",
      "in-data-scrolled-end:data-[pinned-edge=end]:after:opacity-100",
    ),
  };
}

/**
 * The body rows, memoized **only while a column is being resized**: a drag then changes CSS
 * variables and the header, never the (possibly thousands of) body cells. At any other time it
 * re-renders with its parent, so nothing can go stale.
 */
const FrozenBody = React.memo(
  function FrozenBody({ render }: { render: () => React.ReactNode; frozen: boolean; rows: unknown }) {
    return <>{render()}</>;
  },
  (previous, next) => next.frozen && previous.rows === next.rows,
);

export interface DataTableProps<TData> {
  table: TanStackTable<TData>;
  /**
   * The table primitives to render with. Defaults to plain semantic elements; pass the
   * `table` family's components for density, striping, sticky headers and the scroll
   * container. (A registry family may not import another, hence the prop.)
   */
  components?: Partial<TableComponents>;
  /** Visible or visually hidden caption. A table should always have one. */
  caption?: React.ReactNode;
  captionHidden?: boolean;
  density?: TableDensity;
  striped?: boolean;
  bordered?: boolean;
  stickyHeader?: boolean;
  maxHeight?: string;
  /**
   * `"loading"` on first load shows skeleton rows; `"refetching"` keeps the current rows and
   * shows a progress bar instead, so refreshing never flashes skeletons over real data.
   */
  status?: DataTableStatus;
  error?: unknown;
  onRetry?: () => void;
  /** Skeleton rows to draw during the first load. Default: the page size. */
  skeletonRows?: number;
  /** True when any filter or search is active: picks "no results" over "no data yet". */
  filtered?: boolean;
  onClearFilters?: () => void;
  /** Replaces the whole empty state. */
  renderEmpty?: (filtered: boolean) => React.ReactNode;
  /** Action shown in the "no data yet" state (a "New item" button). */
  emptyAction?: React.ReactNode;
  /** Row id → true for rows that should look highlighted (a failed bulk action). */
  highlightedRows?: Record<string, boolean>;
  sortCycle?: SortCycle;
  multiSort?: boolean;
  messages?: Partial<DataTableMessages>;
  className?: string;
  classNames?: SlotClassNames<DataTableSlot>;
  /** Accessible name for the horizontal scroll region, when the table overflows. */
  scrollAreaLabel?: string;
  /**
   * Day 16 features, from their hooks: column controls, virtualization, grid mode / editing,
   * expansion, grouping, card layout. Order matters only for merged event handlers.
   */
  features?: (DataTableFeature<TData> | null | undefined | false)[];
}

export function DataTable<TData>({
  table,
  components,
  caption,
  captionHidden = true,
  density = "comfortable",
  striped,
  bordered,
  stickyHeader,
  maxHeight,
  status = "idle",
  error,
  onRetry,
  skeletonRows,
  filtered = false,
  onClearFilters,
  renderEmpty,
  emptyAction,
  highlightedRows,
  sortCycle = "asc-desc-none",
  multiSort = true,
  messages: messagesProp,
  className,
  classNames,
  scrollAreaLabel,
  features: featuresProp,
}: DataTableProps<TData>) {
  const messages = useMessages(DEFAULT_DATA_TABLE_MESSAGES, messagesProp);
  const [announcement, setAnnouncement] = React.useState("");
  const resolved = React.useMemo<TableComponents>(
    () => ({ ...defaultTableComponents, ...components }),
    [components],
  );
  const { Table, TableHeader, TableBody, TableRow, TableHead, TableCell, TableCaption } = resolved;
  const TableFooter = resolved.TableFooter ?? DefaultTableFooter;

  const features = (featuresProp ?? []).filter((f): f is DataTableFeature<TData> => Boolean(f));
  const rows = table.getRowModel().rows;
  const columnCount = table.getVisibleLeafColumns().length;
  const loading = status === "loading";
  const refetching = status === "refetching";
  const failed = status === "error";
  // An error with rows already on screen is a banner over stale data, not a blank table.
  const errorIsFatal = failed && rows.length === 0;

  const sortCount = table.getState().sorting.length;
  const pageSize = table.getState().pagination.pageSize;
  const skeletonCount = Math.max(1, skeletonRows ?? Math.min(pageSize, 10));

  /* ---- Day 16: layout ---- */
  const headerGroups = table.getHeaderGroups();
  const renderedColumns = getRenderedColumns(table);
  const pinning = table.getState().columnPinning;
  const hasPinned = (pinning.left?.length ?? 0) > 0 || (pinning.right?.length ?? 0) > 0;
  // Explicit widths only when something needs them, so a Day 15 table lays out as before.
  const sized = hasPinned || features.some((f) => f.sized);
  const resizing = Boolean(table.getState().columnSizingInfo.isResizingColumn);

  const layoutStyle: Record<string, string> = {};
  if (sized) {
    for (const column of renderedColumns) {
      const vars = columnVars(column.id);
      layoutStyle[vars.size] = `${column.getSize()}px`;
      const side = column.getIsPinned();
      if (side === "left") layoutStyle[vars.start] = `${column.getStart("left")}px`;
      if (side === "right") layoutStyle[vars.end] = `${column.getAfter("right")}px`;
    }
    layoutStyle.width = `${table.getTotalSize()}px`;
    layoutStyle.tableLayout = "fixed";
  }

  const ctx: DataTableRenderContext<TData> = {
    table,
    components: resolved,
    messages,
    idBase: getTableMeta(table).idBase ?? "data-table",
    columns: renderedColumns,
    rows,
    headerRowCount: headerGroups.length,
    density,
    announce: setAnnouncement,
    renderRow: (row, index, extra) => renderBodyRow(row, index, extra),
    renderCell: (cell, row, index) => renderCell(cell, row, index),
    getRowFeatureProps: (row, index) => mergeFeatureProps(...collect("getRowProps").map((get) => get(row, index, ctx))),
    resizing,
    status,
    filtered,
    onClearFilters,
    onRetry,
  };

  const collect = <K extends keyof DataTableFeature<TData>>(key: K) =>
    features.map((feature) => feature[key]).filter(Boolean) as NonNullable<DataTableFeature<TData>[K]>[];

  function renderCell(cell: Cell<TData, unknown>, row: Row<TData>, index: number) {
    const meta = getColumnMeta(cell.column);
    let content: React.ReactNode = flexRender(cell.column.columnDef.cell, cell.getContext());
    for (const wrap of collect("renderCellContent")) content = wrap(cell, content, ctx);
    const props = mergeFeatureProps(
      { className: classNames?.cell },
      pinnedCellProps(cell.column, false),
      ...collect("getCellProps").map((get) => get(cell, row, index, ctx)),
    );
    return (
      <TableCell key={cell.id} align={meta.align} data-column-id={cell.column.id} {...props}>
        {content}
      </TableCell>
    );
  }

  function renderDefaultRow(row: Row<TData>, index: number, extra?: Partial<TableRowLikeProps>) {
    const props = mergeFeatureProps(
      { className: cn("relative", classNames?.row) },
      ...collect("getRowProps").map((get) => get(row, index, ctx)),
      extra as FeatureProps | undefined,
    );
    return (
      <TableRow
        key={row.id}
        data-row-id={row.id}
        selected={row.getIsSelected()}
        disabled={!row.getCanSelect() && table.options.enableRowSelection !== true}
        highlighted={highlightedRows?.[row.id]}
        // A stretched link in a cell positions against the row.
        {...props}
      >
        {row.getVisibleCells().map((cell) => renderCell(cell, row, index))}
      </TableRow>
    );
  }

  function renderBodyRow(row: Row<TData>, index: number, extra?: Partial<TableRowLikeProps>) {
    let replaced: React.ReactNode = undefined;
    for (const render of collect("renderRow")) {
      replaced = render(row, index, ctx);
      if (replaced !== undefined) break;
    }
    const after = collect("renderAfterRow").map((render) => render(row, index, ctx));
    const main = replaced !== undefined ? replaced : renderDefaultRow(row, index, extra);
    if (after.every((node) => node === null || node === undefined || node === false)) return main;
    return (
      <React.Fragment key={row.id}>
        {main}
        {after}
      </React.Fragment>
    );
  }

  const instead = collect("renderInstead")
    .map((render) => render(ctx))
    .find((node) => node !== null && node !== undefined);
  const renderRows = collect("renderRows")[0];
  const rowCountValues = collect("getRowCount").map((get) => get(ctx));
  const ariaRowCount = rowCountValues.find((value) => value !== undefined);
  const tableProps = mergeFeatureProps(
    sized ? { style: layoutStyle } : undefined,
    ...collect("getTableProps").map((get) => get(ctx)),
  );
  const scrollerProps = mergeFeatureProps(...collect("getScrollerProps").map((get) => get(ctx)));
  const footers = collect("renderFooter").map((render) => render(ctx));
  const hasFooter = footers.some((node) => node !== null && node !== undefined && node !== false);
  const bodyEnd = collect("renderBodyEnd").map((render, i) => (
    <React.Fragment key={`end-${i}`}>{render(ctx)}</React.Fragment>
  ));

  const header = (
    <TableHeader className={classNames?.header}>
      {headerGroups.map((group, groupIndex) => (
        <TableRow key={group.id} {...(ariaRowCount !== undefined ? { "aria-rowindex": groupIndex + 1 } : {})}>
          {group.headers.map((header) => {
            const meta = getColumnMeta(header.column);
            const sortable = header.column.getCanSort();
            const sorted = header.column.getIsSorted();
            let content: React.ReactNode = header.isPlaceholder ? null : sortable ? (
              <span className={cn("flex items-center", ALIGN_CLASS[meta.align ?? "start"])}>
                <DataTableSortButton
                  header={header}
                  cycle={sortCycle}
                  messages={messages}
                  multiSort={multiSort}
                  sortCount={sortCount}
                  onAnnounce={setAnnouncement}
                />
              </span>
            ) : (
              flexRender(header.column.columnDef.header, header.getContext())
            );
            for (const wrap of collect("renderHeaderContent")) content = wrap(header, content, ctx);
            const props = mergeFeatureProps(
              {
                className: classNames?.head,
                // Day 15: a pixel width hint. Sized layouts read the column's CSS variable.
                style: sized
                  ? { width: `var(${columnVars(header.column.id).size})` }
                  : header.getSize()
                    ? { width: `${header.getSize()}px` }
                    : undefined,
              },
              pinnedCellProps(header.column, true),
              ...collect("getHeaderCellProps").map((get) => get(header, ctx)),
            );
            return (
              <TableHead
                key={header.id}
                colSpan={header.colSpan}
                align={meta.align}
                // Only a sortable column may carry aria-sort at all.
                aria-sort={sortable ? ariaSortFor(sorted) : undefined}
                data-column-id={header.column.id}
                {...props}
              >
                {content}
              </TableHead>
            );
          })}
        </TableRow>
      ))}
    </TableHeader>
  );

  return (
    <div
      data-slot="data-table"
      data-status={status}
      className={cn(
        "relative w-full min-w-0",
        features.length > 0 && "[--data-table-pinned-bg:var(--color-background)]",
        className,
        classNames?.root,
      )}
    >
      {/* Announcements for sorting and background updates: polite, never moves focus. */}
      <div aria-live="polite" aria-atomic className="sr-only" data-slot="data-table-status">
        {announcement}
      </div>
      {refetching && <span className="sr-only">{messages.rowsUpdating}</span>}

      {refetching && (
        <div
          aria-hidden
          data-slot="data-table-progress"
          className={cn(
            "absolute inset-x-0 top-0 z-3 h-0.5 overflow-hidden bg-primary/20",
            classNames?.progress,
          )}
        >
          <div className="h-full w-1/3 animate-[motif-data-table-progress_1.2s_ease-in-out_infinite] bg-primary" />
          <style href="motif-data-table-keyframes" precedence="motif">
            {PROGRESS_KEYFRAMES}
          </style>
        </div>
      )}

      {failed && !errorIsFatal && (
        <div
          role="alert"
          data-slot="data-table-error-banner"
          className="mb-2 flex items-center gap-2 rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm"
        >
          <AlertCircle aria-hidden className="size-4 shrink-0 text-destructive" />
          <span className="min-w-0 flex-1">{messages.error}</span>
          {onRetry && (
            <button
              type="button"
              onClick={onRetry}
              className="inline-flex items-center gap-1 rounded-sm font-medium underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <RefreshCw aria-hidden className="size-3.5" />
              {messages.retry}
            </button>
          )}
        </div>
      )}

      {collect("renderBefore").map((render, i) => (
        <React.Fragment key={`before-${i}`}>{render(ctx)}</React.Fragment>
      ))}

      {instead ?? (
      <Table
        density={density}
        striped={striped}
        bordered={bordered}
        stickyHeader={stickyHeader}
        maxHeight={maxHeight}
        scrollAreaLabel={scrollAreaLabel}
        // Rows are still the previous ones while refetching; tell AT they are stale.
        aria-busy={loading || refetching || undefined}
        {...(ariaRowCount !== undefined ? { "aria-rowcount": ariaRowCount } : {})}
        {...(Object.keys(scrollerProps).length > 0 ? { scrollerProps } : {})}
        {...tableProps}
        className={cn(classNames?.table, tableProps.className as string | undefined)}
      >
        {caption && <TableCaption visuallyHidden={captionHidden}>{caption}</TableCaption>}

        {header}

        <TableBody className={classNames?.body}>
          {loading ? (
            <SkeletonRows
              rows={skeletonCount}
              columns={columnCount}
              label={messages.loading}
              components={resolved}
            />
          ) : errorIsFatal ? (
            <StateRow colSpan={columnCount} className={classNames?.state} components={resolved}>
              <ErrorState messages={messages} onRetry={onRetry} error={error} />
            </StateRow>
          ) : rows.length === 0 ? (
            <StateRow colSpan={columnCount} className={classNames?.state} components={resolved}>
              {renderEmpty ? (
                renderEmpty(filtered)
              ) : (
                <EmptyState
                  filtered={filtered}
                  messages={messages}
                  onClearFilters={onClearFilters}
                  action={emptyAction}
                />
              )}
            </StateRow>
          ) : (
            <FrozenBody
              frozen={resizing}
              rows={rows}
              render={() =>
                renderRows ? renderRows(ctx) : rows.map((row, index) => renderBodyRow(row, index))
              }
            />
          )}
          {!loading && bodyEnd}
        </TableBody>
        {hasFooter && <TableFooter>{footers}</TableFooter>}
      </Table>
      )}

      {collect("renderAfter").map((render, i) => (
        <React.Fragment key={`after-${i}`}>{render(ctx)}</React.Fragment>
      ))}
    </div>
  );
}

function DefaultTableFooter(props: React.ComponentProps<"tfoot">) {
  return (
    <tfoot
      data-slot="table-footer"
      {...props}
      className={cn("border-t border-border bg-muted/50 font-medium", props.className)}
    />
  );
}

const PROGRESS_KEYFRAMES = `@keyframes motif-data-table-progress{0%{transform:translateX(-100%)}100%{transform:translateX(400%)}}
@media (prefers-reduced-motion: reduce){[data-slot="data-table-progress"]>div{animation:none;width:100%;opacity:.6}}`;

/* -------------------------------------------------------------------------------------------------
 * States
 * -----------------------------------------------------------------------------------------------*/

/** One full-width row holding a state message, so the table keeps its shape. */
function StateRow({
  colSpan,
  className,
  components,
  children,
}: {
  colSpan: number;
  className?: string;
  components: TableComponents;
  children: React.ReactNode;
}) {
  const { TableRow, TableCell } = components;
  return (
    <TableRow className="hover:bg-transparent">
      <TableCell colSpan={colSpan} className={cn("h-48 text-center", className)}>
        {children}
      </TableCell>
    </TableRow>
  );
}

/**
 * Skeleton rows that match the real column count and density, so the table does not resize
 * when the data arrives. Decorative: the loading state is announced once, by the live region.
 */
function SkeletonRows({
  rows,
  columns,
  label,
  components,
}: {
  rows: number;
  columns: number;
  label: string;
  components: TableComponents;
}) {
  const { TableRow, TableCell } = components;
  return (
    <>
      <tr className="sr-only">
        <td colSpan={columns}>{label}</td>
      </tr>
      {Array.from({ length: rows }, (_, r) => (
        <TableRow key={r} aria-hidden data-slot="data-table-skeleton-row">
          {Array.from({ length: columns }, (_, c) => (
            <TableCell key={c}>
              <span
                className="block h-4 animate-pulse rounded-sm bg-muted"
                style={{ width: `${[75, 50, 85, 60][(r + c) % 4]}%` }}
              />
            </TableCell>
          ))}
        </TableRow>
      ))}
    </>
  );
}

function EmptyState({
  filtered,
  messages,
  onClearFilters,
  action,
}: {
  filtered: boolean;
  messages: DataTableMessages;
  onClearFilters?: () => void;
  action?: React.ReactNode;
}) {
  return (
    <div
      data-slot="data-table-empty"
      data-state={filtered ? "no-results" : "empty"}
      className="flex flex-col items-center justify-center gap-2 py-6"
    >
      <p className="font-medium">{filtered ? messages.noResults : messages.empty}</p>
      <p className="text-sm text-muted-foreground">
        {filtered ? messages.noResultsDescription : messages.emptyDescription}
      </p>
      {filtered
        ? onClearFilters && (
            <button
              type="button"
              onClick={onClearFilters}
              className="mt-1 rounded-sm text-sm font-medium underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
            >
              {messages.clearFilters}
            </button>
          )
        : action}
    </div>
  );
}

function ErrorState({
  messages,
  onRetry,
}: {
  messages: DataTableMessages;
  onRetry?: () => void;
  error?: unknown;
}) {
  return (
    <div
      role="alert"
      data-slot="data-table-error"
      className="flex flex-col items-center justify-center gap-2 py-6"
    >
      <AlertCircle aria-hidden className="size-5 text-destructive" />
      <p className="font-medium">{messages.error}</p>
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="mt-1 inline-flex items-center gap-1.5 rounded-sm text-sm font-medium underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
        >
          <RefreshCw aria-hidden className="size-3.5" />
          {messages.retry}
        </button>
      )}
    </div>
  );
}
