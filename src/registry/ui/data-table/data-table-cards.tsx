import * as React from "react";
import { flexRender, type Column, type Row, type Table as TanStackTable } from "@tanstack/react-table";
import { ChevronDown, Pencil, SlidersHorizontal, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { useMessages } from "@/lib/locale";
import { useMediaQuery } from "@/lib/use-media-query";
import { Collapsible } from "@/lib/collapsible";
import { OverlayDepthProvider, OverlayPortal, useOverlay } from "@/lib/overlay";
import {
  IndeterminateCheckbox,
  getColumnMeta,
  getRowLabel,
  getTableMeta,
  sanitizeIdPart,
  type CellEditorConfig,
  type CellEditorRenderProps,
  type MobileFieldPlacement,
} from "./columns";
import { getRenderedColumns } from "./use-data-table";
import type { DataTableFeature, DataTableRenderContext } from "./data-table";

/**
 * The mobile card layout. Below a breakpoint the table becomes a list of cards — a `<ul>` of
 * `<li>`s, each with a heading — because a wide table on a 375px screen is a horizontal
 * scrolling puzzle. The table **state** (sort, filters, selection, page, expansion) lives in
 * `useDataTable`, so crossing the breakpoint keeps all of it.
 *
 * Each column's `mobile` meta places it: `title` (the card heading), `subtitle`, `meta` (a
 * label / value list), `badge` (top end), `detail` (behind "Show more"), or `hidden`.
 * Without it: the first data column is the title, the second the subtitle, the next three are
 * meta and the rest are detail. Structural columns (selection, actions) become the card's
 * checkbox and its action slot.
 *
 * The table controls adapt too: `DataTableCardControls` is a native Sort-by `<select>` plus a
 * Filters button that opens a bottom sheet, and a sticky bulk bar appears while rows are
 * selected. Editing opens the row in a sheet form with the same validation as the grid.
 */

/* -------------------------------------------------------------------------------------------------
 * Messages
 * -----------------------------------------------------------------------------------------------*/

export interface DataTableCardsMessages {
  list: string;
  selectRow: (row: string) => string;
  showMore: string;
  showLess: string;
  edit: (row: string) => string;
  editTitle: (row: string) => string;
  save: string;
  saving: string;
  cancel: string;
  close: string;
  fixErrors: (count: number) => string;
  sortBy: string;
  sortNone: string;
  sortOption: (column: string, direction: "ascending" | "descending") => string;
  filters: string;
  filtersTitle: string;
  activeFilters: (count: number) => string;
  selected: (count: number) => string;
  clearSelection: string;
  loading: string;
  empty: string;
  noResults: string;
  clearFilters: string;
  error: string;
  retry: string;
}

export const DEFAULT_DATA_TABLE_CARDS_MESSAGES: DataTableCardsMessages = {
  list: "Rows",
  selectRow: (row) => `Select ${row}`,
  showMore: "Show more",
  showLess: "Show less",
  edit: (row) => `Edit ${row}`,
  editTitle: (row) => `Edit ${row}`,
  save: "Save",
  saving: "Saving…",
  cancel: "Cancel",
  close: "Close",
  fixErrors: (count) => (count === 1 ? "Fix 1 field to continue." : `Fix ${count} fields to continue.`),
  sortBy: "Sort by",
  sortNone: "Default order",
  sortOption: (column, direction) => `${column}, ${direction}`,
  filters: "Filters",
  filtersTitle: "Filters",
  activeFilters: (count) => (count === 1 ? "1 active" : `${count} active`),
  selected: (count) => (count === 1 ? "1 selected" : `${count} selected`),
  clearSelection: "Clear selection",
  loading: "Loading data",
  empty: "No data yet",
  noResults: "No results match your filters",
  clearFilters: "Clear filters",
  error: "Something went wrong",
  retry: "Retry",
};

/* -------------------------------------------------------------------------------------------------
 * Field placement
 * -----------------------------------------------------------------------------------------------*/

export interface CardFieldLayout<TData> {
  title?: Column<TData, unknown>;
  subtitle?: Column<TData, unknown>;
  badge: Column<TData, unknown>[];
  meta: Column<TData, unknown>[];
  detail: Column<TData, unknown>[];
}

/** Places visible columns on a card from their `mobile` meta, with sensible defaults. */
export function getCardFieldLayout<TData>(columns: Column<TData, unknown>[]): CardFieldLayout<TData> {
  const layout: CardFieldLayout<TData> = { badge: [], meta: [], detail: [] };
  const unplaced: Column<TData, unknown>[] = [];
  for (const column of columns) {
    const meta = getColumnMeta(column);
    if (meta.fixed) continue;
    const placement: MobileFieldPlacement | undefined = meta.mobile;
    if (placement === "hidden") continue;
    if (placement === "title" && !layout.title) layout.title = column;
    else if (placement === "subtitle" && !layout.subtitle) layout.subtitle = column;
    else if (placement === "badge") layout.badge.push(column);
    else if (placement === "meta") layout.meta.push(column);
    else if (placement === "detail") layout.detail.push(column);
    else unplaced.push(column);
  }
  for (const column of unplaced) {
    if (!layout.title) layout.title = column;
    else if (!layout.subtitle) layout.subtitle = column;
    else if (layout.meta.length < 3) layout.meta.push(column);
    else layout.detail.push(column);
  }
  return layout;
}

function columnLabel<TData>(column: Column<TData, unknown>) {
  const header = column.columnDef.header;
  return getColumnMeta(column).label ?? (typeof header === "string" ? header : column.id);
}

/* -------------------------------------------------------------------------------------------------
 * Editing contract (DataTableEditing satisfies it; the cards file never imports editing)
 * -----------------------------------------------------------------------------------------------*/

export interface DataTableCardEditing<TData> {
  getEditableColumnIds: (row: TData) => string[];
  getEditor: (columnId: string) => CellEditorConfig<unknown> | undefined;
  renderEditor: (props: CellEditorRenderProps<unknown, TData>) => React.ReactNode;
  commitRow: (rowId: string, values: Record<string, unknown>) => Promise<{ ok: boolean; errors: Record<string, string[]> }>;
}

/* -------------------------------------------------------------------------------------------------
 * Hook
 * -----------------------------------------------------------------------------------------------*/

export interface UseDataTableCardsOptions<TData> {
  /** `"cards"` (default) switches below the breakpoint; `"scroll"` keeps the scrolling table. */
  responsiveLayout?: "scroll" | "cards";
  /** Width in px below which cards are shown. Default 640. */
  breakpoint?: number;
  /** Always show cards (a narrow container, tests). */
  force?: boolean;
  /** The card heading's level. Default 3. */
  headingLevel?: 2 | 3 | 4 | 5 | 6;
  /** A link for the whole card (stretched over it; buttons and the checkbox stay clickable). */
  getRowHref?: (row: TData) => string | undefined;
  /** The row's actions (your DropdownMenu). Defaults to the actions column's cell. */
  renderActions?: (row: TData) => React.ReactNode;
  /** Extra content behind "Show more", after the detail fields. */
  renderDetail?: (row: TData) => React.ReactNode;
  /** Edit rows in a sheet form (pass `useDataTableEditing`'s result). */
  editing?: DataTableCardEditing<TData>;
  messages?: Partial<DataTableCardsMessages>;
}

export interface DataTableCards<TData> extends DataTableFeature<TData> {
  /** True while the card layout is showing. */
  active: boolean;
}

export function useDataTableCards<TData>(
  table: TanStackTable<TData>,
  {
    responsiveLayout = "cards",
    breakpoint = 640,
    force = false,
    headingLevel = 3,
    getRowHref,
    renderActions,
    renderDetail,
    editing,
    messages: messagesProp,
  }: UseDataTableCardsOptions<TData> = {},
): DataTableCards<TData> {
  const messages = useMessages(DEFAULT_DATA_TABLE_CARDS_MESSAGES, messagesProp);
  const narrow = useMediaQuery(`(max-width: ${Math.max(0, breakpoint - 0.02)}px)`);
  const active = responsiveLayout === "cards" && (force || narrow);
  const [editingRowId, setEditingRowId] = React.useState<string | null>(null);

  return {
    key: "cards",
    active,
    renderInstead: active
      ? (ctx) => (
          <>
            <CardList
              ctx={ctx}
              headingLevel={headingLevel}
              getRowHref={getRowHref}
              renderActions={renderActions}
              renderDetail={renderDetail}
              canEdit={editing ? (row) => editing.getEditableColumnIds(row).length > 0 : undefined}
              onEdit={(rowId) => setEditingRowId(rowId)}
              messages={messages}
            />
            {editing && (
              <CardEditSheet
                table={table}
                editing={editing}
                rowId={editingRowId}
                onClose={() => setEditingRowId(null)}
                messages={messages}
              />
            )}
          </>
        )
      : undefined,
  };
}

/* -------------------------------------------------------------------------------------------------
 * Card list
 * -----------------------------------------------------------------------------------------------*/

function CardList<TData>({
  ctx,
  headingLevel,
  getRowHref,
  renderActions,
  renderDetail,
  canEdit,
  onEdit,
  messages,
}: {
  ctx: DataTableRenderContext<TData>;
  headingLevel: 2 | 3 | 4 | 5 | 6;
  getRowHref?: (row: TData) => string | undefined;
  renderActions?: (row: TData) => React.ReactNode;
  renderDetail?: (row: TData) => React.ReactNode;
  canEdit?: (row: TData) => boolean;
  onEdit: (rowId: string) => void;
  messages: DataTableCardsMessages;
}) {
  const { table, rows, status } = ctx;
  const columns = getRenderedColumns(table);
  const layout = getCardFieldLayout(columns);
  const actionsColumn = columns.find((column) => column.id === "actions" || (getColumnMeta(column).fixed && getColumnMeta(column).pin === "end"));
  const selectable = table.options.enableRowSelection !== false && columns.some((column) => column.id === "select");

  if (status === "loading") {
    return (
      <div data-slot="data-table-cards" data-state="loading" className="flex flex-col gap-3">
        <span role="status" className="sr-only">
          {messages.loading}
        </span>
        {Array.from({ length: 3 }, (_, i) => (
          <div key={i} aria-hidden className="flex flex-col gap-2 rounded-lg border border-border p-4">
            <span className="h-5 w-1/2 animate-pulse rounded-sm bg-muted" />
            <span className="h-4 w-1/3 animate-pulse rounded-sm bg-muted" />
            <span className="h-4 w-2/3 animate-pulse rounded-sm bg-muted" />
          </div>
        ))}
      </div>
    );
  }

  if (rows.length === 0) {
    const failed = status === "error";
    return (
      <div
        data-slot="data-table-cards"
        data-state={failed ? "error" : ctx.filtered ? "no-results" : "empty"}
        role={failed ? "alert" : undefined}
        className="flex flex-col items-center gap-2 rounded-lg border border-dashed border-border px-4 py-10 text-center"
      >
        <p className="font-medium">{failed ? messages.error : ctx.filtered ? messages.noResults : messages.empty}</p>
        {failed && ctx.onRetry && (
          <button type="button" onClick={ctx.onRetry} className={linkButton}>
            {messages.retry}
          </button>
        )}
        {!failed && ctx.filtered && ctx.onClearFilters && (
          <button type="button" onClick={ctx.onClearFilters} className={linkButton}>
            {messages.clearFilters}
          </button>
        )}
      </div>
    );
  }

  return (
    <ul
      // `role="list"`: Safari drops list semantics from a list styled with list-style: none.
      role="list"
      aria-label={messages.list}
      aria-busy={status === "refetching" || undefined}
      data-slot="data-table-cards"
      className="flex flex-col gap-3"
    >
      {rows.map((row) => (
        <DataTableCard
          key={row.id}
          row={row}
          ctx={ctx}
          layout={layout}
          headingLevel={headingLevel}
          href={getRowHref?.(row.original)}
          actions={
            renderActions
              ? renderActions(row.original)
              : actionsColumn
                ? (() => {
                    const cell = row.getAllCells().find((c) => c.column.id === actionsColumn.id);
                    return cell ? flexRender(cell.column.columnDef.cell, cell.getContext()) : null;
                  })()
                : null
          }
          selectable={selectable}
          detail={renderDetail?.(row.original)}
          onEdit={canEdit?.(row.original) ? () => onEdit(row.id) : undefined}
          messages={messages}
        />
      ))}
    </ul>
  );
}

const linkButton =
  "rounded-sm text-sm font-medium underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background";

const iconButton =
  "relative z-1 inline-flex size-9 shrink-0 items-center justify-center rounded-md text-muted-foreground transition-colors duration-motion-fast hover:bg-accent hover:text-accent-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

function cellContent<TData>(row: Row<TData>, column: Column<TData, unknown>) {
  const cell = row.getAllCells().find((candidate) => candidate.column.id === column.id);
  return cell ? flexRender(cell.column.columnDef.cell, cell.getContext()) : null;
}

function DataTableCard<TData>({
  row,
  ctx,
  layout,
  headingLevel,
  href,
  actions,
  selectable,
  detail,
  onEdit,
  messages,
}: {
  row: Row<TData>;
  ctx: DataTableRenderContext<TData>;
  layout: CardFieldLayout<TData>;
  headingLevel: 2 | 3 | 4 | 5 | 6;
  href?: string;
  actions: React.ReactNode;
  selectable: boolean;
  detail: React.ReactNode;
  onEdit?: () => void;
  messages: DataTableCardsMessages;
}) {
  const [open, setOpen] = React.useState(false);
  const Heading = `h${headingLevel}` as "h3";
  const idPart = sanitizeIdPart(row.id);
  const headingId = `${ctx.idBase}-card-${idPart}`;
  const detailId = `${ctx.idBase}-card-detail-${idPart}`;
  const label = getRowLabel(ctx.table, row.original, row.id);
  const hasDetail = layout.detail.length > 0 || (detail !== undefined && detail !== null);
  const title = layout.title ? cellContent(row, layout.title) : label;

  return (
    <li
      data-slot="data-table-card"
      data-row-id={row.id}
      data-selected={row.getIsSelected() ? "" : undefined}
      className={cn(
        "relative flex flex-col gap-3 rounded-lg border border-border bg-card p-4 text-card-foreground",
        "transition-colors duration-motion-fast data-selected:border-primary/60 data-selected:bg-primary/5",
        href && "focus-within:ring-2 focus-within:ring-ring hover:border-foreground/30",
      )}
    >
      <div className="flex items-start gap-3">
        {selectable && (
          // Above the stretched link; the label pads the 16px box out to a 44px touch target.
          <label className="relative z-1 -m-3.5 flex shrink-0 cursor-pointer p-3.5">
            <IndeterminateCheckbox
              checked={row.getIsSelected()}
              indeterminate={row.getIsSomeSelected()}
              disabled={!row.getCanSelect()}
              onCheckedChange={(checked) => row.toggleSelected(checked)}
              aria-label={messages.selectRow(label)}
              className="mt-1"
            />
          </label>
        )}
        <div className="min-w-0 flex-1">
          <Heading id={headingId} className="truncate text-base leading-snug font-semibold">
            {href ? (
              <a
                href={href}
                data-slot="data-table-card-link"
                className="rounded-sm after:absolute after:inset-0 after:rounded-lg after:content-[''] focus-visible:outline-none"
              >
                {title}
              </a>
            ) : (
              title
            )}
          </Heading>
          {layout.subtitle && (
            <div className="truncate text-sm text-muted-foreground">{cellContent(row, layout.subtitle)}</div>
          )}
        </div>
        {layout.badge.length > 0 && (
          <div className="flex shrink-0 flex-wrap justify-end gap-1">
            {layout.badge.map((column) => (
              <span key={column.id}>{cellContent(row, column)}</span>
            ))}
          </div>
        )}
        {(onEdit || actions) && (
          <div className="relative z-1 -me-2 -mt-1 flex shrink-0 items-center">
            {onEdit && (
              <button type="button" aria-label={messages.edit(label)} onClick={onEdit} className={iconButton}>
                <Pencil aria-hidden className="size-4" />
              </button>
            )}
            {actions}
          </div>
        )}
      </div>

      {layout.meta.length > 0 && <FieldList row={row} columns={layout.meta} />}

      {hasDetail && (
        <>
          <Collapsible
            open={open}
            contentProps={{ id: detailId, role: "region", "aria-labelledby": headingId }}
          >
            <div className="flex flex-col gap-3 pt-1">
              {layout.detail.length > 0 && <FieldList row={row} columns={layout.detail} />}
              {detail}
            </div>
          </Collapsible>
          <button
            type="button"
            aria-expanded={open}
            aria-controls={detailId}
            onClick={() => setOpen((value) => !value)}
            className="relative z-1 -mb-1 inline-flex items-center gap-1 self-start rounded-sm text-sm font-medium text-primary underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            {open ? messages.showLess : messages.showMore}
            <ChevronDown
              aria-hidden
              className={cn("size-4 transition-transform duration-motion-fast motion-reduce:transition-none", open && "rotate-180")}
            />
          </button>
        </>
      )}
    </li>
  );
}

function FieldList<TData>({ row, columns }: { row: Row<TData>; columns: Column<TData, unknown>[] }) {
  return (
    <dl className="grid grid-cols-[minmax(0,auto)_minmax(0,1fr)] gap-x-4 gap-y-1.5 text-sm">
      {columns.map((column) => (
        <React.Fragment key={column.id}>
          <dt className="text-muted-foreground">{columnLabel(column)}</dt>
          <dd className="min-w-0 text-end break-words">{cellContent(row, column)}</dd>
        </React.Fragment>
      ))}
    </dl>
  );
}

/* -------------------------------------------------------------------------------------------------
 * Sheet (bottom sheet on the shared overlay foundation)
 * -----------------------------------------------------------------------------------------------*/

export interface DataTableSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: React.ReactNode;
  children: React.ReactNode;
  footer?: React.ReactNode;
  closeLabel?: string;
  /** Intercept closing (unsaved form): return false to stay open. */
  onDismissAttempt?: () => boolean | Promise<boolean>;
  className?: string;
}

/**
 * A small modal bottom sheet built on `@/lib/overlay` (focus trap, scroll lock, inert
 * background, Escape / outside press through the layer stack). The Sheet family is richer;
 * this keeps the card layout free of a cross-family import.
 */
export function DataTableSheet({
  open,
  onOpenChange,
  title,
  children,
  footer,
  closeLabel = "Close",
  onDismissAttempt,
  className,
}: DataTableSheetProps) {
  const [element, setElement] = React.useState<HTMLDivElement | null>(null);
  const [root, setRoot] = React.useState<HTMLDivElement | null>(null);
  const titleId = React.useId();
  const { requestClose } = useOverlay({
    open,
    onClose: () => onOpenChange(false),
    element,
    root,
    onDismissAttempt: onDismissAttempt ? () => onDismissAttempt() : undefined,
  });
  if (!open) return null;
  return (
    <OverlayPortal>
      <div ref={setRoot} data-slot="data-table-sheet-root">
        <div
          aria-hidden
          data-slot="data-table-sheet-backdrop"
          className="fixed inset-0 z-(--z-overlay,1300) bg-foreground/30"
        />
        <div
          ref={setElement}
          role="dialog"
          aria-modal="true"
          aria-labelledby={titleId}
          data-slot="data-table-sheet"
          className={cn(
            "fixed inset-x-0 bottom-0 z-(--z-modal,1400) flex max-h-[min(85dvh,var(--visual-viewport-height,85dvh))] flex-col",
            "rounded-t-xl border-t border-border bg-background text-foreground shadow-lg",
            "pb-[env(safe-area-inset-bottom)]",
            className,
          )}
        >
          <OverlayDepthProvider>
            <div className="flex items-center gap-2 border-b border-border px-4 py-3">
              <h2 id={titleId} className="min-w-0 flex-1 truncate text-base font-semibold">
                {title}
              </h2>
              <button
                type="button"
                aria-label={closeLabel}
                onClick={() => void requestClose("close-button")}
                className={cn(iconButton, "z-auto")}
              >
                <X aria-hidden className="size-4" />
              </button>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4">{children}</div>
            {footer && <div className="flex justify-end gap-2 border-t border-border px-4 py-3">{footer}</div>}
          </OverlayDepthProvider>
        </div>
      </div>
    </OverlayPortal>
  );
}

const sheetButton =
  "inline-flex h-10 items-center justify-center gap-2 rounded-md px-4 text-sm font-medium transition-colors duration-motion-fast focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background";

/* -------------------------------------------------------------------------------------------------
 * Edit sheet
 * -----------------------------------------------------------------------------------------------*/

function CardEditSheet<TData>({
  table,
  editing,
  rowId,
  onClose,
  messages,
}: {
  table: TanStackTable<TData>;
  editing: DataTableCardEditing<TData>;
  rowId: string | null;
  onClose: () => void;
  messages: DataTableCardsMessages;
}) {
  const row = rowId === null ? undefined : table.getRowModel().rowsById[rowId] ?? table.getCoreRowModel().rowsById[rowId];
  const formId = React.useId();
  const [values, setValues] = React.useState<Record<string, unknown>>({});
  const [errors, setErrors] = React.useState<Record<string, string[]>>({});
  const [saving, setSaving] = React.useState(false);
  // Reset the draft when another row opens (adjusted during render, not in an effect).
  const [openedFor, setOpenedFor] = React.useState<string | null>(null);
  if (rowId !== openedFor) {
    setOpenedFor(rowId);
    setErrors({});
    setValues(
      row
        ? Object.fromEntries(editing.getEditableColumnIds(row.original).map((id) => [id, row.getValue(id)]))
        : {},
    );
  }
  const formRef = React.useRef<HTMLFormElement>(null);
  const label = row ? getRowLabel(table, row.original, row.id) : "";
  const columnIds = row ? editing.getEditableColumnIds(row.original) : [];
  const errorCount = Object.keys(errors).length;

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!row || saving) return;
    setSaving(true);
    const result = await editing.commitRow(row.id, values);
    setSaving(false);
    if (result.ok) {
      onClose();
      return;
    }
    setErrors(result.errors);
    // Focus the first invalid field (DOM order).
    requestAnimationFrame(() => {
      formRef.current?.querySelector<HTMLElement>("[aria-invalid='true']")?.focus();
    });
  };

  return (
    <DataTableSheet
      open={row !== undefined}
      onOpenChange={(open) => !open && onClose()}
      title={messages.editTitle(label)}
      closeLabel={messages.close}
      footer={
        <>
          <button type="button" onClick={onClose} className={cn(sheetButton, "border border-border hover:bg-accent")}>
            {messages.cancel}
          </button>
          <button
            type="submit"
            form={formId}
            aria-busy={saving || undefined}
            className={cn(sheetButton, "bg-primary text-primary-foreground hover:bg-primary/90")}
          >
            {saving ? messages.saving : messages.save}
          </button>
        </>
      }
    >
      <form id={formId} ref={formRef} noValidate onSubmit={(event) => void submit(event)} className="flex flex-col gap-4">
        <div aria-live="polite" className="sr-only">
          {errorCount > 0 ? messages.fixErrors(errorCount) : ""}
        </div>
        {row &&
          columnIds.map((columnId, index) => {
            const config = editing.getEditor(columnId);
            const column = table.getColumn(columnId);
            if (!config || !column) return null;
            const fieldErrors = errors[columnId] ?? [];
            const errorId = fieldErrors.length > 0 ? `${formId}-${sanitizeIdPart(columnId)}-error` : undefined;
            const name = columnLabel(column);
            return (
              <div key={columnId} className="flex flex-col gap-1.5" data-slot="data-table-sheet-field">
                <span aria-hidden className="text-sm font-medium">
                  {name}
                </span>
                <div
                  className={cn(
                    "overflow-hidden rounded-md border border-border focus-within:ring-2 focus-within:ring-ring",
                    fieldErrors.length > 0 && "border-destructive",
                  )}
                >
                  {editing.renderEditor({
                    value: values[columnId],
                    onChange: (value) => {
                      setValues((current) => ({ ...current, [columnId]: value }));
                      if (errors[columnId]) {
                        setErrors((current) => {
                          const next = { ...current };
                          delete next[columnId];
                          return next;
                        });
                      }
                    },
                    commit: (value) => {
                      if (value !== undefined) setValues((current) => ({ ...current, [columnId]: value }));
                    },
                    cancel: () => undefined,
                    row: row.original,
                    columnId,
                    label: name,
                    invalid: fieldErrors.length > 0,
                    errorId,
                    config: config as CellEditorConfig<TData>,
                    autoFocus: index === 0,
                    startedByTyping: false,
                  })}
                </div>
                {errorId && (
                  <p id={errorId} className="text-sm text-destructive">
                    {fieldErrors.join(". ")}
                  </p>
                )}
              </div>
            );
          })}
      </form>
    </DataTableSheet>
  );
}

/* -------------------------------------------------------------------------------------------------
 * Card controls: sort select, filter sheet, bulk bar
 * -----------------------------------------------------------------------------------------------*/

export interface DataTableCardControlsProps<TData> {
  table: TanStackTable<TData>;
  /** The filter controls, shown in a bottom sheet. */
  renderFilters?: () => React.ReactNode;
  /** Active filter count for the Filters button. Default: column filters + search. */
  activeFilterCount?: number;
  /** Bulk actions for the selected rows (sticky bar while any are selected). */
  renderBulkActions?: (rows: Row<TData>[]) => React.ReactNode;
  messages?: Partial<DataTableCardsMessages>;
  className?: string;
}

/**
 * The card layout's toolbar. A table sorts from its headers; a card list has none, so this
 * offers a native Sort-by `<select>` (one option per sortable column and direction) and moves
 * the filters into a bottom sheet.
 */
export function DataTableCardControls<TData>({
  table,
  renderFilters,
  activeFilterCount,
  renderBulkActions,
  messages: messagesProp,
  className,
}: DataTableCardControlsProps<TData>) {
  const messages = useMessages(DEFAULT_DATA_TABLE_CARDS_MESSAGES, messagesProp);
  const [filtersOpen, setFiltersOpen] = React.useState(false);
  const selectId = React.useId();
  const sorting = table.getState().sorting;
  const first = sorting[0];
  const value = first ? `${first.id}:${first.desc ? "desc" : "asc"}` : "";
  const sortable = getRenderedColumns(table).filter((column) => column.getCanSort());
  const filters =
    activeFilterCount ?? table.getState().columnFilters.length + (table.getState().globalFilter ? 1 : 0);
  const selected = table.getSelectedRowModel().rows;
  const locale = getTableMeta(table).locale;

  return (
    <>
      <div data-slot="data-table-card-controls" className={cn("flex flex-wrap items-end gap-2", className)}>
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <label htmlFor={selectId} className="text-xs font-medium text-muted-foreground">
            {messages.sortBy}
          </label>
          <select
            id={selectId}
            value={value}
            onChange={(event) => {
              const [id, direction] = event.target.value.split(":");
              if (!id) table.setSorting([]);
              else table.setSorting([{ id, desc: direction === "desc" }]);
            }}
            className="h-10 w-full min-w-0 rounded-md border border-border bg-background px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <option value="">{messages.sortNone}</option>
            {sortable.flatMap((column) => [
              <option key={`${column.id}:asc`} value={`${column.id}:asc`}>
                {messages.sortOption(columnLabel(column), "ascending")}
              </option>,
              <option key={`${column.id}:desc`} value={`${column.id}:desc`}>
                {messages.sortOption(columnLabel(column), "descending")}
              </option>,
            ])}
          </select>
        </div>
        {renderFilters && (
          <button
            type="button"
            aria-haspopup="dialog"
            aria-expanded={filtersOpen}
            onClick={() => setFiltersOpen(true)}
            className={cn(sheetButton, "border border-border bg-background hover:bg-accent")}
          >
            <SlidersHorizontal aria-hidden className="size-4" />
            {messages.filters}
            {filters > 0 && (
              <>
                <span aria-hidden className="rounded-full bg-primary px-1.5 text-xs text-primary-foreground tabular-nums">
                  {new Intl.NumberFormat(locale).format(filters)}
                </span>
                <span className="sr-only">, {messages.activeFilters(filters)}</span>
              </>
            )}
          </button>
        )}
      </div>
      {renderFilters && (
        <DataTableSheet open={filtersOpen} onOpenChange={setFiltersOpen} title={messages.filtersTitle} closeLabel={messages.close}>
          <div className="flex flex-col gap-4">{renderFilters()}</div>
        </DataTableSheet>
      )}
      {renderBulkActions && selected.length > 0 && (
        <div
          role="region"
          aria-label={messages.selected(selected.length)}
          data-slot="data-table-card-bulk-bar"
          className="sticky bottom-[max(0.5rem,env(safe-area-inset-bottom))] z-(--z-sticky,1100) order-last mt-3 flex items-center gap-2 rounded-lg border border-border bg-popover px-3 py-2 text-popover-foreground shadow-lg"
        >
          <span className="min-w-0 flex-1 text-sm font-medium">{messages.selected(selected.length)}</span>
          {renderBulkActions(selected)}
          <button
            type="button"
            aria-label={messages.clearSelection}
            onClick={() => table.resetRowSelection()}
            className={cn(iconButton, "z-auto")}
          >
            <X aria-hidden className="size-4" />
          </button>
        </div>
      )}
    </>
  );
}
