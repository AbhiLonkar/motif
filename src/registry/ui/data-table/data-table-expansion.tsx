import * as React from "react";
import type { ColumnDef, Row, Table as TanStackTable } from "@tanstack/react-table";
import { AlertCircle, ChevronRight, ChevronsDownUp, ChevronsUpDown, Loader2, RefreshCw } from "lucide-react";
import { cn } from "@/lib/utils";
import { useMessages } from "@/lib/locale";
import { Collapsible } from "@/lib/collapsible";
import { getColumnMeta, getRowLabel, getTableMeta, sanitizeIdPart, type MotifColumnMeta } from "./columns";
import { getRenderedColumns } from "./use-data-table";
import type { DataTableFeature, DataTableRenderContext } from "./data-table";

/**
 * Expandable rows and tree data.
 *
 * - **Detail rows** (`renderDetail`): an expander button per row opens a full-width row under
 *   it, animated with `Collapsible` (instant under reduced motion). Its content may load lazily
 *   (`loadDetail`): skeleton while loading, an error with Retry, and a per-row cache so
 *   reopening is instant.
 * - **Tree data** (`useDataTable({ getSubRows })`): the expander column is indented by depth,
 *   leaves get a spacer so labels line up, and grid mode adds `role="treegrid"` with
 *   `aria-level` / `aria-setsize` / `aria-posinset` and ← / → (see data-table-grid). Children
 *   can load on first expand with `useLazyTreeChildren`.
 *
 * The expander is a real `<button>` with `aria-expanded`, a name that says what it opens
 * ("Show details for Zoë Ames"), and `aria-controls` pointing at the detail region while it
 * exists.
 */

/* -------------------------------------------------------------------------------------------------
 * Messages
 * -----------------------------------------------------------------------------------------------*/

export interface DataTableExpansionMessages {
  showDetails: (row: string) => string;
  hideDetails: (row: string) => string;
  expandRow: (row: string) => string;
  collapseRow: (row: string) => string;
  expandAll: string;
  collapseAll: string;
  detailsFor: (row: string) => string;
  loadingDetails: string;
  detailsFailed: string;
  loadingChildren: string;
  childrenFailed: string;
  retry: string;
}

export const DEFAULT_DATA_TABLE_EXPANSION_MESSAGES: DataTableExpansionMessages = {
  showDetails: (row) => `Show details for ${row}`,
  hideDetails: (row) => `Hide details for ${row}`,
  expandRow: (row) => `Expand ${row}`,
  collapseRow: (row) => `Collapse ${row}`,
  expandAll: "Expand all rows",
  collapseAll: "Collapse all rows",
  detailsFor: (row) => `Details for ${row}`,
  loadingDetails: "Loading details…",
  detailsFailed: "Couldn't load the details.",
  loadingChildren: "Loading…",
  childrenFailed: "Couldn't load the rows.",
  retry: "Retry",
};

/* -------------------------------------------------------------------------------------------------
 * Expander column
 * -----------------------------------------------------------------------------------------------*/

/**
 * A narrow leading column that holds the expander (detail rows). Tree tables usually skip it
 * and indent their first data column instead (`expanderColumnId`).
 */
export function expanderColumn<TData>(options: { id?: string; header?: string } = {}): ColumnDef<TData, unknown> {
  return {
    id: options.id ?? "expand",
    // A 44px column has no room for a word: the name stays for screen readers.
    header: () => <span className="sr-only">{options.header ?? "Details"}</span>,
    enableSorting: false,
    enableHiding: false,
    enableGlobalFilter: false,
    enableGrouping: false,
    enableResizing: false,
    size: 44,
    cell: () => null,
    meta: {
      align: "center",
      label: options.header ?? "Details",
      excludeFromSearch: true,
      exportValue: () => null,
      fixed: true,
      mobile: "hidden",
    } satisfies MotifColumnMeta,
  } as ColumnDef<TData, unknown>;
}

/* -------------------------------------------------------------------------------------------------
 * Lazy tree children
 * -----------------------------------------------------------------------------------------------*/

export type LazyStatus = "idle" | "loading" | "error" | "loaded";

export interface UseLazyTreeChildrenOptions<TData> {
  /** The top-level rows. */
  data: TData[];
  /** Load a row's children (aborted when the row collapses or the table unmounts). */
  loadChildren: (row: TData, context: { signal: AbortSignal }) => Promise<TData[]>;
  getRowId: (row: TData) => string;
  /** Children already present on the row (loaded eagerly). */
  getChildren?: (row: TData) => TData[] | undefined;
  /** Whether a row has children to load (show an expander before they are known). */
  hasChildren: (row: TData) => boolean;
}

export interface LazyTreeChildren<TData> {
  /**
   * Pass to `useDataTable({ data })`. The same rows, as a new array whenever children arrive:
   * the engine only rebuilds its row model when `data` changes identity.
   */
  data: TData[];
  /** Pass to `useDataTable({ getSubRows })`. */
  getSubRows: (row: TData) => TData[] | undefined;
  /** Pass to `useDataTable({ getRowCanExpand })`. */
  getRowCanExpand: (row: Row<TData>) => boolean;
  /** Start loading a row's children (the expansion feature calls it on expand). */
  load: (row: TData) => void;
  status: (rowId: string) => LazyStatus;
}

/**
 * Lazy children for tree data. Call it **before** `useDataTable` and pass its `data`,
 * `getSubRows` and `getRowCanExpand` in; then pass it to `useDataTableExpansion({ lazyChildren })`, which loads
 * a row's children the first time it expands and shows a spinner, or an error with Retry.
 */
export function useLazyTreeChildren<TData>({
  data,
  loadChildren,
  getRowId,
  getChildren,
  hasChildren,
}: UseLazyTreeChildrenOptions<TData>): LazyTreeChildren<TData> {
  const [entries, setEntries] = React.useState<Record<string, { status: LazyStatus; children?: TData[] }>>({});
  const inFlight = React.useRef(new Map<string, AbortController>());

  React.useEffect(() => {
    const controllers = inFlight.current;
    return () => {
      for (const controller of controllers.values()) controller.abort();
      controllers.clear();
    };
  }, []);

  const load = (row: TData) => {
    const id = getRowId(row);
    const current = entries[id];
    if (current?.status === "loading" || current?.status === "loaded" || getChildren?.(row)) return;
    const controller = new AbortController();
    inFlight.current.get(id)?.abort();
    inFlight.current.set(id, controller);
    setEntries((all) => ({ ...all, [id]: { status: "loading" } }));
    loadChildren(row, { signal: controller.signal }).then(
      (children) => {
        if (controller.signal.aborted) return;
        inFlight.current.delete(id);
        setEntries((all) => ({ ...all, [id]: { status: "loaded", children } }));
      },
      () => {
        if (controller.signal.aborted) return;
        inFlight.current.delete(id);
        setEntries((all) => ({ ...all, [id]: { status: "error" } }));
      },
    );
  };

  // A new array identity per loaded batch, so the engine re-reads getSubRows.
  const tree = React.useMemo(() => {
    void entries; // rebuilt when children arrive
    return [...data];
  }, [data, entries]);

  return {
    data: tree,
    getSubRows: (row) => getChildren?.(row) ?? entries[getRowId(row)]?.children,
    getRowCanExpand: (row) => hasChildren(row.original) || row.subRows.length > 0,
    load,
    status: (rowId) => entries[rowId]?.status ?? "idle",
  };
}

/* -------------------------------------------------------------------------------------------------
 * Hook
 * -----------------------------------------------------------------------------------------------*/

interface DetailEntry<TDetail> {
  status: "loading" | "error" | "loaded";
  data?: TDetail;
  error?: unknown;
}

export interface DataTableDetailContext<TDetail> {
  rowId: string;
  /** The loaded detail (with `loadDetail`). */
  data: TDetail | undefined;
}

export interface UseDataTableExpansionOptions<TData, TDetail = unknown> {
  /** Render a full-width detail row under each expanded row. */
  renderDetail?: (row: TData, context: DataTableDetailContext<TDetail>) => React.ReactNode;
  /** Load the detail when a row first expands; cached per row id. */
  loadDetail?: (row: TData, context: { signal: AbortSignal }) => Promise<TDetail>;
  /** Only one row expanded at a time. */
  single?: boolean;
  /** Column that holds the expander (and the tree indent). Default: the first non-structural column. */
  expanderColumnId?: string;
  /** Indent per tree level in px. Default: `--data-table-indent` if set on an ancestor, else 20px. */
  indent?: number;
  /** An "Expand all / Collapse all" button in the expander column's header. */
  expandAllButton?: boolean;
  lazyChildren?: LazyTreeChildren<TData>;
  messages?: Partial<DataTableExpansionMessages>;
}

export interface DataTableExpansion<TData> extends DataTableFeature<TData> {
  /** Drop cached details (all, or one row's), e.g. after an edit. */
  invalidate: (rowId?: string) => void;
  toggleRow: (row: Row<TData>, expanded?: boolean) => void;
  expandAll: () => void;
  collapseAll: () => void;
}

/** The id of a row's detail region (the expander's aria-controls). */
export function detailRegionId(idBase: string, rowId: string) {
  return `${idBase}-detail-${sanitizeIdPart(rowId)}`;
}

export function useDataTableExpansion<TData, TDetail = unknown>(
  table: TanStackTable<TData>,
  {
    renderDetail,
    loadDetail,
    single = false,
    expanderColumnId,
    indent,
    expandAllButton = false,
    lazyChildren,
    messages: messagesProp,
  }: UseDataTableExpansionOptions<TData, TDetail> = {},
): DataTableExpansion<TData> {
  const messages = useMessages(DEFAULT_DATA_TABLE_EXPANSION_MESSAGES, messagesProp);
  const idBase = getTableMeta(table).idBase ?? "data-table";
  const [details, setDetails] = React.useState<Record<string, DetailEntry<TDetail>>>({});
  const inFlight = React.useRef(new Map<string, AbortController>());
  // Detail rows mount on first expand and then stay (closed), so closing animates and a
  // reopened row keeps its state. Grown during render, never in an effect.
  const [mounted, setMounted] = React.useState<ReadonlySet<string>>(() => new Set());

  const rows = table.getRowModel().rows;
  const hasDetail = Boolean(renderDetail);
  if (hasDetail) {
    let grown: Set<string> | null = null;
    for (const row of rows) {
      if (row.getIsExpanded() && !mounted.has(row.id)) {
        grown ??= new Set(mounted);
        grown.add(row.id);
      }
    }
    if (grown) setMounted(grown);
  }

  React.useEffect(() => {
    const controllers = inFlight.current;
    return () => {
      for (const controller of controllers.values()) controller.abort();
      controllers.clear();
    };
  }, []);

  const startLoad = (row: Row<TData>) => {
    if (!loadDetail) return;
    const current = details[row.id];
    if (current && current.status !== "error") return;
    inFlight.current.get(row.id)?.abort();
    const controller = new AbortController();
    inFlight.current.set(row.id, controller);
    setDetails((all) => ({ ...all, [row.id]: { status: "loading" } }));
    loadDetail(row.original, { signal: controller.signal }).then(
      (data) => {
        if (controller.signal.aborted) return;
        inFlight.current.delete(row.id);
        setDetails((all) => ({ ...all, [row.id]: { status: "loaded", data } }));
      },
      (error: unknown) => {
        if (controller.signal.aborted) return;
        inFlight.current.delete(row.id);
        setDetails((all) => ({ ...all, [row.id]: { status: "error", error } }));
      },
    );
  };

  const toggleRow = (row: Row<TData>, expanded = !row.getIsExpanded()) => {
    if (expanded) {
      if (single) table.setExpanded({ [row.id]: true });
      else row.toggleExpanded(true);
      startLoad(row);
      if (lazyChildren && row.subRows.length === 0) lazyChildren.load(row.original);
    } else {
      row.toggleExpanded(false);
    }
  };

  const columns = getRenderedColumns(table);
  const expanderId =
    expanderColumnId ??
    columns.find((column) => !getColumnMeta(column).fixed)?.id ??
    columns[0]?.id;
  const isTree = rows.some((row) => row.depth > 0 || row.subRows.length > 0) || Boolean(lazyChildren);

  const anyExpanded = table.getIsSomeRowsExpanded();

  const feature: DataTableExpansion<TData> = {
    key: "expansion",
    invalidate: (rowId) =>
      setDetails((all) => {
        if (rowId === undefined) return {};
        const next = { ...all };
        delete next[rowId];
        return next;
      }),
    toggleRow,
    expandAll: () => {
      if (single) return;
      table.toggleAllRowsExpanded(true);
      for (const row of rows) if (row.getCanExpand()) startLoad(row);
    },
    collapseAll: () => table.toggleAllRowsExpanded(false),
    renderHeaderContent: (header, content) => {
      if (header.column.id !== expanderId || !expandAllButton || single) return content;
      const label = anyExpanded ? messages.collapseAll : messages.expandAll;
      const Icon = anyExpanded ? ChevronsDownUp : ChevronsUpDown;
      return (
        <span className="flex items-center gap-1">
          <button
            type="button"
            aria-label={label}
            title={label}
            data-slot="data-table-expand-all"
            onClick={() => (anyExpanded ? feature.collapseAll() : feature.expandAll())}
            className={expanderButton}
          >
            <Icon aria-hidden className="size-4" />
          </button>
          {content}
        </span>
      );
    },
    renderCellContent: (cell, content) => {
      if (cell.column.id !== expanderId) return content;
      const row = cell.row;
      if (row.getIsGrouped()) return content;
      const label = getRowLabel(table, row.original, row.id);
      const expanded = row.getIsExpanded();
      const canExpand = row.getCanExpand();
      const lazyStatus = lazyChildren?.status(row.id) ?? "idle";
      const regionMounted = hasDetail && mounted.has(row.id);
      const name = hasDetail
        ? expanded
          ? messages.hideDetails(label)
          : messages.showDetails(label)
        : expanded
          ? messages.collapseRow(label)
          : messages.expandRow(label);
      const button = canExpand ? (
        <button
          type="button"
          aria-label={name}
          aria-expanded={expanded}
          aria-controls={regionMounted ? detailRegionId(idBase, row.id) : undefined}
          aria-busy={lazyStatus === "loading" || undefined}
          data-slot="data-table-expander"
          data-state={expanded ? "open" : "closed"}
          onClick={() => toggleRow(row)}
          className={expanderButton}
        >
          {lazyStatus === "loading" ? (
            <Loader2 aria-hidden className="size-4 animate-spin motion-reduce:animate-none" />
          ) : (
            <ChevronRight
              aria-hidden
              className={cn(
                "size-4 transition-transform duration-motion-fast ease-motion-out motion-reduce:transition-none rtl:-scale-x-100",
                expanded && "rotate-90 rtl:-rotate-90",
              )}
            />
          )}
        </button>
      ) : isTree ? (
        // A leaf: keep labels aligned with their expandable siblings.
        <span aria-hidden className="inline-block size-7 shrink-0" />
      ) : null;
      if (!isTree) {
        return button && content === null ? (
          button
        ) : (
          <span className="flex items-center gap-1">
            {button}
            {content}
          </span>
        );
      }
      return (
        <span
          data-slot="data-table-tree-cell"
          className="flex min-w-0 items-center gap-1"
          style={{
            // Read with a fallback (not declared as a class) so a theme can set it on any ancestor.
            ...(indent !== undefined ? { "--data-table-indent": `${indent}px` } : {}),
            paddingInlineStart: `calc(var(--data-table-indent, 20px) * ${row.depth})`,
          } as React.CSSProperties}
        >
          {button}
          <span className="min-w-0 flex-1">{content}</span>
          {lazyStatus === "error" && (
            <button
              type="button"
              onClick={() => lazyChildren?.load(row.original)}
              className="inline-flex shrink-0 items-center gap-1 rounded-sm text-xs font-medium text-destructive underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <AlertCircle aria-hidden className="size-3.5" />
              {messages.childrenFailed} {messages.retry}
            </button>
          )}
        </span>
      );
    },
    renderAfterRow: hasDetail
      ? (row, _index, ctx) => {
          if (!mounted.has(row.id) || row.getIsGrouped()) return null;
          return (
            <DetailRow
              key={`${row.id}-detail`}
              row={row}
              ctx={ctx}
              open={row.getIsExpanded()}
              entry={details[row.id]}
              loads={Boolean(loadDetail)}
              onNeedLoad={() => startLoad(row)}
              renderDetail={renderDetail as NonNullable<typeof renderDetail>}
              messages={messages}
            />
          );
        }
      : undefined,
  };

  return feature;
}

const expanderButton =
  "inline-flex size-7 shrink-0 items-center justify-center rounded-sm text-muted-foreground transition-colors duration-motion-fast hover:bg-accent hover:text-accent-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

/* -------------------------------------------------------------------------------------------------
 * Detail row
 * -----------------------------------------------------------------------------------------------*/

function DetailRow<TData, TDetail>({
  row,
  ctx,
  open,
  entry,
  loads,
  onNeedLoad,
  renderDetail,
  messages,
}: {
  row: Row<TData>;
  ctx: DataTableRenderContext<TData>;
  open: boolean;
  entry: DetailEntry<TDetail> | undefined;
  loads: boolean;
  onNeedLoad: () => void;
  renderDetail: (row: TData, context: DataTableDetailContext<TDetail>) => React.ReactNode;
  messages: DataTableExpansionMessages;
}) {
  // Open one frame after mounting so the first expand animates too.
  const [armed, setArmed] = React.useState(false);
  React.useEffect(() => {
    if (!open || armed) return;
    const frame = requestAnimationFrame(() => setArmed(true));
    return () => cancelAnimationFrame(frame);
  }, [open, armed]);

  // Expanded from outside (controlled state, expand all): make sure the detail loads.
  React.useEffect(() => {
    if (open && loads && !entry) onNeedLoad();
  }, [open, loads, entry, onNeedLoad]);

  const label = getRowLabel(ctx.table, row.original, row.id);
  const regionId = detailRegionId(ctx.idBase, row.id);
  let body: React.ReactNode;
  if (loads && (!entry || entry.status === "loading")) {
    body = (
      <div role="status" aria-label={messages.loadingDetails} className="flex flex-col gap-2 py-1" data-slot="data-table-detail-skeleton">
        <span aria-hidden className="block h-4 w-2/3 animate-pulse rounded-sm bg-muted" />
        <span aria-hidden className="block h-4 w-1/2 animate-pulse rounded-sm bg-muted" />
        <span aria-hidden className="block h-4 w-3/5 animate-pulse rounded-sm bg-muted" />
      </div>
    );
  } else if (entry?.status === "error") {
    body = (
      <div role="alert" className="flex items-center gap-2 text-sm">
        <AlertCircle aria-hidden className="size-4 text-destructive" />
        <span>{messages.detailsFailed}</span>
        <button
          type="button"
          onClick={onNeedLoad}
          className="inline-flex items-center gap-1 rounded-sm font-medium underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <RefreshCw aria-hidden className="size-3.5" />
          {messages.retry}
        </button>
      </div>
    );
  } else {
    body = renderDetail(row.original, { rowId: row.id, data: entry?.data });
  }

  const { TableRow, TableCell } = ctx.components;
  return (
    <>
      <TableRow
        data-slot="data-table-detail-row"
        data-state={open ? "open" : "closed"}
        className="hover:bg-transparent data-[state=closed]:border-0"
      >
        <TableCell colSpan={ctx.columns.length} className={cn("p-0", !open && "border-0")}>
          <Collapsible
            open={open && armed}
            contentProps={{
              id: regionId,
              role: "region",
              "aria-label": messages.detailsFor(label),
            }}
          >
            <div className="px-4 py-3" data-slot="data-table-detail">
              {body}
            </div>
          </Collapsible>
        </TableCell>
      </TableRow>
      {/* Keeps the zebra striping (`:nth-child(even)`) of the rows below unchanged. */}
      <tr hidden aria-hidden data-slot="data-table-parity-row" />
    </>
  );
}
