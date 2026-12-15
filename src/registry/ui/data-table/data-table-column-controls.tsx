import * as React from "react";
import { animate, useReducedMotionConfig } from "motion/react";
import type { Column, Header, Table as TanStackTable } from "@tanstack/react-table";
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  EyeOff,
  Filter,
  Group,
  MoreVertical,
  MoveHorizontal,
  Pin,
  PinOff,
  RotateCcw,
  Settings2,
  X,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { duration, ease } from "@/lib/motion";
import { useMessages } from "@/lib/locale";
import { useDrag } from "@/lib/use-drag";
import {
  MenuCheckboxItem,
  MenuContent,
  MenuGroup,
  MenuItem,
  MenuLabel,
  MenuRadioGroup,
  MenuRadioItem,
  MenuRoot,
  MenuSearch,
  MenuSeparator,
  MenuTrigger,
  matchesMenuQuery,
} from "@/lib/menu";
import { getColumnMeta } from "./columns";
import { getRenderedColumns } from "./use-data-table";
import { columnVars, type DataTableFeature } from "./data-table";
import type { TableDensity } from "./table-components";

/**
 * Column controls: the header menu, resize handles, drag-to-reorder, and the view options menu.
 *
 * Everything here is driven by the table's column state (visibility, order, sizing, pinning),
 * which `useDataTable` makes controllable piece by piece, so persistence and "saved views" are
 * just a matter of where that state lives.
 *
 * **Resizing never re-renders the body.** Widths are CSS variables on the `<table>`; while a
 * handle is dragged the DataTable freezes its body rows (`FrozenBody`), so a drag over a
 * 10,000-row table repaints columns without running a single cell renderer.
 */

/* -------------------------------------------------------------------------------------------------
 * Messages
 * -----------------------------------------------------------------------------------------------*/

export interface DataTableColumnMessages {
  columnOptions: (column: string) => string;
  sortAscending: string;
  sortDescending: string;
  clearSort: string;
  filter: string;
  pinStart: (dir: "ltr" | "rtl") => string;
  pinEnd: (dir: "ltr" | "rtl") => string;
  unpin: string;
  moveStart: (dir: "ltr" | "rtl") => string;
  moveEnd: (dir: "ltr" | "rtl") => string;
  hide: string;
  autosize: string;
  groupBy: string;
  ungroup: string;
  resize: (column: string) => string;
  moved: (column: string, position: number, total: number) => string;
  pinned: (column: string, side: "start" | "end" | false, dir: "ltr" | "rtl") => string;
  hidden: (column: string) => string;
  shown: (column: string) => string;
  resized: (column: string, width: number) => string;
  view: string;
  columns: string;
  density: string;
  densityCompact: string;
  densityComfortable: string;
  densitySpacious: string;
  reset: string;
  searchColumns: string;
  lastColumn: string;
}

const side = (dir: "ltr" | "rtl", logical: "start" | "end") =>
  (logical === "start") === (dir === "ltr") ? "left" : "right";

export const DEFAULT_DATA_TABLE_COLUMN_MESSAGES: DataTableColumnMessages = {
  columnOptions: (column) => `${column} column options`,
  sortAscending: "Sort ascending",
  sortDescending: "Sort descending",
  clearSort: "Clear sort",
  filter: "Filter…",
  pinStart: (dir) => `Pin to ${side(dir, "start")}`,
  pinEnd: (dir) => `Pin to ${side(dir, "end")}`,
  unpin: "Unpin",
  moveStart: (dir) => `Move ${side(dir, "start")}`,
  moveEnd: (dir) => `Move ${side(dir, "end")}`,
  hide: "Hide column",
  autosize: "Autosize",
  groupBy: "Group by this column",
  ungroup: "Stop grouping by this column",
  resize: (column) => `Resize ${column} column`,
  moved: (column, position, total) => `${column} moved to position ${position} of ${total}`,
  pinned: (column, pin, dir) =>
    pin ? `${column} pinned to the ${side(dir, pin)}` : `${column} unpinned`,
  hidden: (column) => `${column} hidden`,
  shown: (column) => `${column} shown`,
  resized: (column, width) => `${column} width ${width} pixels`,
  view: "View",
  columns: "Columns",
  density: "Density",
  densityCompact: "Compact",
  densityComfortable: "Comfortable",
  densitySpacious: "Spacious",
  reset: "Reset to default",
  searchColumns: "Search columns",
  lastColumn: "At least one column must stay visible",
};

/* -------------------------------------------------------------------------------------------------
 * Pure column operations (exported for tests and custom UIs)
 * -----------------------------------------------------------------------------------------------*/

/** A column's label: meta.label, then a string header, then its id. */
export function columnLabel<TData>(column: Column<TData, unknown>): string {
  const meta = getColumnMeta(column);
  if (meta.label) return meta.label;
  const header = column.columnDef.header;
  return typeof header === "string" ? header : column.id;
}

/** Whether a column can be hidden now (never the last visible data column, never fixed). */
export function canHideColumn<TData>(table: TanStackTable<TData>, column: Column<TData, unknown>) {
  if (!column.getCanHide() || getColumnMeta(column).fixed) return false;
  if (!column.getIsVisible()) return true;
  const visibleData = table
    .getVisibleLeafColumns()
    .filter((c) => !getColumnMeta(c).fixed);
  return visibleData.length > 1;
}

/** Which rendered region a column is in. */
function regionOf<TData>(column: Column<TData, unknown>): "left" | "center" | "right" {
  return column.getIsPinned() || "center";
}

/**
 * The columns a column may swap with: same pinned region, visible, never fixed. Moving across a
 * pinned boundary would silently change what is pinned, so it is not offered.
 */
function regionPeers<TData>(table: TanStackTable<TData>, column: Column<TData, unknown>) {
  const region = regionOf(column);
  return getRenderedColumns(table).filter(
    (c) => regionOf(c) === region && !getColumnMeta(c).fixed,
  );
}

/** Whether `column` can move one place towards the logical start (-1) or end (+1). */
export function canMoveColumn<TData>(
  table: TanStackTable<TData>,
  column: Column<TData, unknown>,
  delta: -1 | 1,
) {
  if (getColumnMeta(column).fixed) return false;
  const peers = regionPeers(table, column);
  const index = peers.findIndex((c) => c.id === column.id);
  return index !== -1 && peers[index + delta] !== undefined;
}

/**
 * Moves a column one place within its region. Pinned columns reorder their pinning list
 * (that is the order the engine draws them in); centre columns reorder `columnOrder`.
 * Returns the new 1-based position among all visible columns, or null when it cannot move.
 */
export function moveColumn<TData>(
  table: TanStackTable<TData>,
  columnId: string,
  delta: -1 | 1,
): number | null {
  const column = table.getColumn(columnId);
  if (!column || !canMoveColumn(table, column, delta)) return null;
  const peers = regionPeers(table, column);
  const index = peers.findIndex((c) => c.id === columnId);
  const neighbour = peers[index + delta];
  if (!neighbour) return null;
  return moveColumnTo(table, columnId, neighbour.id, delta === 1 ? "after" : "before");
}

/** Moves a column before / after another in the same region (drag and drop). */
export function moveColumnTo<TData>(
  table: TanStackTable<TData>,
  columnId: string,
  targetId: string,
  position: "before" | "after",
): number | null {
  const column = table.getColumn(columnId);
  const target = table.getColumn(targetId);
  if (!column || !target || columnId === targetId) return null;
  if (regionOf(column) !== regionOf(target) || getColumnMeta(column).fixed) return null;
  const place = (list: string[]) => {
    const without = list.filter((id) => id !== columnId);
    const at = without.indexOf(targetId);
    if (at === -1) return list;
    without.splice(position === "before" ? at : at + 1, 0, columnId);
    return without;
  };
  const region = regionOf(column);
  if (region === "center") {
    const current = table.getAllLeafColumns().map((c) => c.id);
    table.setColumnOrder(place(current));
  } else {
    const pinning = table.getState().columnPinning;
    const key = region === "left" ? "left" : "right";
    table.setColumnPinning({ ...pinning, [key]: place(pinning[key] ?? []) });
  }
  // Position after the move: read back through the order the engine will draw.
  const order = predictRenderedOrder(table, columnId, targetId, position);
  return order.indexOf(columnId) + 1;
}

/** The rendered order after a move, computed without waiting for a re-render. */
function predictRenderedOrder<TData>(
  table: TanStackTable<TData>,
  columnId: string,
  targetId: string,
  position: "before" | "after",
) {
  const ids = getRenderedColumns(table).map((c) => c.id).filter((id) => id !== columnId);
  const at = ids.indexOf(targetId);
  ids.splice(position === "before" ? at : at + 1, 0, columnId);
  return ids;
}

/** Pin a column to the logical start / end, or unpin it. Fixed columns are never touched. */
export function pinColumn<TData>(
  table: TanStackTable<TData>,
  columnId: string,
  pin: "start" | "end" | false,
) {
  const column = table.getColumn(columnId);
  if (!column || getColumnMeta(column).fixed || !column.getCanPin()) return;
  column.pin(pin === "start" ? "left" : pin === "end" ? "right" : false);
}

/* -------------------------------------------------------------------------------------------------
 * Sizing
 * -----------------------------------------------------------------------------------------------*/

export function columnSizeBounds<TData>(column: Column<TData, unknown>) {
  const min = Math.max(24, column.columnDef.minSize ?? 64);
  const rawMax = column.columnDef.maxSize ?? 800;
  const max = Math.max(min, Number.isFinite(rawMax) ? Math.min(rawMax, 4000) : 800);
  return { min, max };
}

export function clampSize(value: number, min: number, max: number) {
  if (!Number.isFinite(value)) return min;
  return Math.round(Math.min(max, Math.max(min, value)));
}

function setSize<TData>(table: TanStackTable<TData>, columnId: string, width: number) {
  table.setColumnSizing((old) => (old[columnId] === width ? old : { ...old, [columnId]: width }));
}

/**
 * Rewrites the width / offset variables on the `<table>` from a size map, without React. Used
 * by `"onEnd"` resizing, which commits to state only on release.
 */
function writeLayoutVars<TData>(
  element: HTMLTableElement,
  table: TanStackTable<TData>,
  override: Record<string, number>,
) {
  const sizeOf = (column: Column<TData, unknown>) => override[column.id] ?? column.getSize();
  let total = 0;
  for (const column of getRenderedColumns(table)) {
    const width = sizeOf(column);
    total += width;
    element.style.setProperty(columnVars(column.id).size, `${width}px`);
  }
  let start = 0;
  for (const column of table.getLeftVisibleLeafColumns()) {
    element.style.setProperty(columnVars(column.id).start, `${start}px`);
    start += sizeOf(column);
  }
  let end = 0;
  for (const column of [...table.getRightVisibleLeafColumns()].reverse()) {
    element.style.setProperty(columnVars(column.id).end, `${end}px`);
    end += sizeOf(column);
  }
  element.style.width = `${total}px`;
}

/** Width of a cell's content laid out on one line, plus its padding. */
function measureCell(cell: HTMLElement): number {
  const style = getComputedStyle(cell);
  const padding = (parseFloat(style.paddingInlineStart) || 0) + (parseFloat(style.paddingInlineEnd) || 0);
  const previous = cell.style.whiteSpace;
  cell.style.whiteSpace = "nowrap";
  let width = 0;
  const range = document.createRange();
  range.selectNodeContents(cell);
  if (typeof range.getBoundingClientRect === "function") width = range.getBoundingClientRect().width;
  if (!width) width = cell.scrollWidth - padding;
  cell.style.whiteSpace = previous;
  return Math.ceil(width + padding);
}

/**
 * Autosize: measures the header and the rendered rows (capped at `sampleRows`), then clamps to
 * the column's bounds and `cap`. Only rendered rows can be measured; with virtualization that
 * is the visible window, which is what the user is looking at anyway.
 */
export function autosizeColumn<TData>(
  table: TanStackTable<TData>,
  columnId: string,
  element: HTMLTableElement | null,
  { sampleRows = 50, cap = 600 }: { sampleRows?: number; cap?: number } = {},
): number | null {
  const column = table.getColumn(columnId);
  if (!column || !element) return null;
  const selector = `[data-column-id="${columnId.replace(/["\\]/g, "\\$&")}"]`;
  const head = element.querySelector<HTMLElement>(`thead ${selector}`);
  const cells = Array.from(element.querySelectorAll<HTMLElement>(`tbody ${selector}`)).slice(
    0,
    Math.max(1, sampleRows),
  );
  let widest = head ? measureCell(head) + 32 : 0; // room for the menu button and the handle
  for (const cell of cells) widest = Math.max(widest, measureCell(cell));
  const { min, max } = columnSizeBounds(column);
  const width = clampSize(widest, min, Math.min(max, Math.max(min, cap)));
  setSize(table, columnId, width);
  return width;
}

/* -------------------------------------------------------------------------------------------------
 * Feature hook
 * -----------------------------------------------------------------------------------------------*/

export interface UseDataTableColumnControlsOptions {
  /** Resize handles. Default: the table's `enableColumnResizing`. */
  resizable?: boolean;
  /** Drag headers to reorder (mouse / pen; touch and keyboard use the header menu). Default true. */
  reorderable?: boolean;
  /** Show the header menu on every column, not only those with `meta.headerMenu`. */
  headerMenu?: boolean;
  /** Offer "Group by" in the header menu. */
  groupable?: boolean;
  /** The menu's "Filter…" item. Omit to hide it. */
  onFilterRequest?: (columnId: string) => void;
  /** Keyboard resize steps (px). Default 10, Shift 50. */
  step?: number;
  largeStep?: number;
  /** Autosize cap (px) and how many rendered rows to measure. */
  autosizeCap?: number;
  autosizeSampleRows?: number;
  messages?: Partial<DataTableColumnMessages>;
}

interface ControlsShared<TData> {
  table: TanStackTable<TData>;
  options: UseDataTableColumnControlsOptions;
  messages: DataTableColumnMessages;
  announce: (message: string) => void;
  /** Header content positions captured before a reorder (FLIP). */
  flip: React.RefObject<Map<string, number>>;
}

/**
 * Column controls as a DataTable feature: per-header menus, resize handles and drag-reorder.
 *
 * ```tsx
 * const controls = useDataTableColumnControls(table, { onFilterRequest: openFilter });
 * <DataTable table={table} features={[controls]} />
 * ```
 */
export function useDataTableColumnControls<TData>(
  table: TanStackTable<TData>,
  options: UseDataTableColumnControlsOptions = {},
): DataTableFeature<TData> {
  const messages = useMessages(DEFAULT_DATA_TABLE_COLUMN_MESSAGES, options.messages);
  const flip = React.useRef(new Map<string, number>());
  const resizable = options.resizable ?? table.options.enableColumnResizing === true;

  return {
    key: "column-controls",
    sized: resizable,
    getHeaderCellProps: () => ({
      className: "relative group/header",
    }),
    renderHeaderContent: (header, content, ctx) => {
      if (header.isPlaceholder) return content;
      return (
        <HeaderControls
          header={header}
          shared={{ table, options: { ...options, resizable }, messages, announce: ctx.announce, flip }}
        >
          {content}
        </HeaderControls>
      );
    },
  };
}

function readDir(node: Element | null): "ltr" | "rtl" {
  if (!node || typeof getComputedStyle === "undefined") return "ltr";
  return getComputedStyle(node).direction === "rtl" ? "rtl" : "ltr";
}

function HeaderControls<TData>({
  header,
  shared,
  children,
}: {
  header: Header<TData, unknown>;
  shared: ControlsShared<TData>;
  children: React.ReactNode;
}) {
  const { table, options, messages, announce, flip } = shared;
  const column = header.column;
  const meta = getColumnMeta(column);
  const label = columnLabel(column);
  const reduceMotion = useReducedMotionConfig();
  const contentRef = React.useRef<HTMLDivElement>(null);
  const reorderable = options.reorderable !== false && !meta.fixed;
  const showMenu = options.headerMenu === true || meta.headerMenu === true;

  // FLIP after a reorder: slide from where this header was. Only runs when an entry exists.
  React.useLayoutEffect(() => {
    const node = contentRef.current;
    const before = flip.current.get(column.id);
    if (!node || before === undefined) return;
    flip.current.delete(column.id);
    const delta = before - node.getBoundingClientRect().left;
    if (!delta || reduceMotion) return;
    const controls = animate(node, { x: [delta, 0] }, { duration: duration.base, ease: ease.out });
    return () => controls.stop();
  });

  const captureFlip = () => {
    const row = contentRef.current?.closest("tr");
    if (!row) return;
    for (const node of row.querySelectorAll<HTMLElement>("[data-header-content]")) {
      const id = node.getAttribute("data-header-content");
      if (id) flip.current.set(id, node.getBoundingClientRect().left);
    }
  };

  /* ---- drag to reorder (mouse / pen) ---- */
  const target = React.useRef<{ id: string; position: "before" | "after" } | null>(null);
  const clearIndicator = () => {
    const row = contentRef.current?.closest("tr");
    row?.querySelectorAll("[data-drop]").forEach((node) => node.removeAttribute("data-drop"));
  };
  const drag = useDrag({
    axis: "x",
    touch: false,
    enabled: reorderable,
    onDrag: (state, event) => {
      const node = contentRef.current;
      const row = node?.closest("tr");
      if (!node || !row) return;
      // Per-move work writes to the DOM only: no React state while dragging.
      node.style.transform = `translateX(${state.dx}px)`;
      node.style.zIndex = "4";
      clearIndicator();
      target.current = null;
      const region = regionOf(column);
      for (const cell of row.querySelectorAll<HTMLElement>("th[data-column-id]")) {
        const id = cell.getAttribute("data-column-id");
        const other = id ? table.getColumn(id) : undefined;
        if (!other || other.id === column.id || regionOf(other) !== region || getColumnMeta(other).fixed) {
          continue;
        }
        const rect = cell.getBoundingClientRect();
        if (event.clientX < rect.left || event.clientX > rect.right) continue;
        const firstHalf = event.clientX < rect.left + rect.width / 2;
        const rtl = state.dir === "rtl";
        const position = firstHalf !== rtl ? "before" : "after";
        cell.setAttribute("data-drop", position);
        target.current = { id: other.id, position };
      }
    },
    onDragEnd: () => {
      const node = contentRef.current;
      if (node) {
        node.style.transform = "";
        node.style.zIndex = "";
      }
      clearIndicator();
      const drop = target.current;
      target.current = null;
      if (!drop) return;
      captureFlip();
      const position = moveColumnTo(table, column.id, drop.id, drop.position);
      if (position !== null) {
        announce(messages.moved(label, position, getRenderedColumns(table).length));
      }
    },
    onDragCancel: () => {
      const node = contentRef.current;
      if (node) {
        node.style.transform = "";
        node.style.zIndex = "";
      }
      clearIndicator();
      target.current = null;
    },
  });

  return (
    <>
      <div
        ref={contentRef}
        data-header-content={column.id}
        data-slot="data-table-header-content"
        {...drag.bind}
        className={cn(
          "relative flex min-w-0 items-center gap-1",
          reorderable && "cursor-grab active:cursor-grabbing",
        )}
      >
        <div className="min-w-0 flex-1">{children}</div>
        {showMenu && (
          <ColumnHeaderMenu
            header={header}
            shared={shared}
            onBeforeMove={captureFlip}
            className="opacity-60 group-hover/header:opacity-100 focus-visible:opacity-100 data-[state=open]:opacity-100"
          />
        )}
      </div>
      {options.resizable && column.getCanResize() && (
        <ColumnResizeHandle header={header} shared={shared} />
      )}
      {/* Drop indicator, shown on the th the pointer is over. */}
      <span
        aria-hidden
        className={cn(
          "pointer-events-none absolute inset-y-1 w-0.5 rounded-full bg-primary opacity-0",
          "in-data-[drop=before]:start-0 in-data-[drop=before]:opacity-100",
          "in-data-[drop=after]:end-0 in-data-[drop=after]:opacity-100",
        )}
      />
    </>
  );
}

/* -------------------------------------------------------------------------------------------------
 * Header menu
 * -----------------------------------------------------------------------------------------------*/

export interface ColumnHeaderMenuProps<TData> {
  header: Header<TData, unknown>;
  shared: ControlsShared<TData>;
  onBeforeMove?: () => void;
  className?: string;
}

/**
 * The per-column menu: sort, filter, pin, move (the keyboard alternative to dragging), hide,
 * autosize and group. Built on the shared menu engine, so it has the APG menu keyboard map,
 * typeahead and layer-stack dismissal of every other Motif menu.
 */
export function ColumnHeaderMenu<TData>({
  header,
  shared,
  onBeforeMove,
  className,
}: ColumnHeaderMenuProps<TData>) {
  const { table, options, messages, announce } = shared;
  const column = header.column;
  const meta = getColumnMeta(column);
  const label = columnLabel(column);
  const triggerRef = React.useRef<HTMLButtonElement>(null);
  const [dir, setDir] = React.useState<"ltr" | "rtl">("ltr");
  const sorted = column.getIsSorted();
  const pinned = column.getIsPinned();
  const canPin = column.getCanPin() && !meta.fixed;

  const move = (delta: -1 | 1) => {
    onBeforeMove?.();
    const position = moveColumn(table, column.id, delta);
    if (position !== null) announce(messages.moved(label, position, getRenderedColumns(table).length));
  };

  return (
    <MenuRoot
      onOpenChange={(open) => {
        if (open) setDir(readDir(triggerRef.current));
      }}
    >
      <MenuTrigger
        ref={triggerRef}
        aria-label={messages.columnOptions(label)}
        data-slot="data-table-column-menu-trigger"
        // A press on the trigger must not start a header drag.
        onPointerDown={(event) => event.stopPropagation()}
        className={cn(
          "inline-flex size-6 shrink-0 items-center justify-center rounded-sm text-muted-foreground",
          "transition-opacity duration-motion-fast ease-motion-out hover:bg-accent hover:text-accent-foreground",
          "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
          "[@media(hover:none)]:opacity-100",
          className,
        )}
      >
        <MoreVertical aria-hidden className="size-3.5" />
      </MenuTrigger>
      <MenuContent data-slot="data-table-column-menu" align="end" className="min-w-48">
        {column.getCanSort() && (
          <>
            <MenuItem
              icon={<ArrowUp />}
              disabled={sorted === "asc"}
              onSelect={() => column.toggleSorting(false, false)}
            >
              {messages.sortAscending}
            </MenuItem>
            <MenuItem
              icon={<ArrowDown />}
              disabled={sorted === "desc"}
              onSelect={() => column.toggleSorting(true, false)}
            >
              {messages.sortDescending}
            </MenuItem>
            {sorted !== false && (
              <MenuItem icon={<X />} onSelect={() => column.clearSorting()}>
                {messages.clearSort}
              </MenuItem>
            )}
          </>
        )}
        {options.onFilterRequest && column.getCanFilter() && (
          <MenuItem icon={<Filter />} onSelect={() => options.onFilterRequest?.(column.id)}>
            {messages.filter}
          </MenuItem>
        )}
        {options.groupable && column.getCanGroup() && (
          <MenuItem icon={<Group />} onSelect={() => column.toggleGrouping()}>
            {column.getIsGrouped() ? messages.ungroup : messages.groupBy}
          </MenuItem>
        )}
        {canPin && (
          <>
            <MenuSeparator />
            {pinned !== "left" && (
              <MenuItem
                icon={<Pin />}
                onSelect={() => {
                  pinColumn(table, column.id, "start");
                  announce(messages.pinned(label, "start", dir));
                }}
              >
                {messages.pinStart(dir)}
              </MenuItem>
            )}
            {pinned !== "right" && (
              <MenuItem
                icon={<Pin className="rotate-90" />}
                onSelect={() => {
                  pinColumn(table, column.id, "end");
                  announce(messages.pinned(label, "end", dir));
                }}
              >
                {messages.pinEnd(dir)}
              </MenuItem>
            )}
            {pinned && (
              <MenuItem
                icon={<PinOff />}
                onSelect={() => {
                  pinColumn(table, column.id, false);
                  announce(messages.pinned(label, false, dir));
                }}
              >
                {messages.unpin}
              </MenuItem>
            )}
          </>
        )}
        {options.reorderable !== false && !meta.fixed && (
          <>
            <MenuSeparator />
            <MenuItem
              icon={dir === "rtl" ? <ArrowRight /> : <ArrowLeft />}
              disabled={!canMoveColumn(table, column, -1)}
              onSelect={() => move(-1)}
            >
              {messages.moveStart(dir)}
            </MenuItem>
            <MenuItem
              icon={dir === "rtl" ? <ArrowLeft /> : <ArrowRight />}
              disabled={!canMoveColumn(table, column, 1)}
              onSelect={() => move(1)}
            >
              {messages.moveEnd(dir)}
            </MenuItem>
          </>
        )}
        <MenuSeparator />
        {options.resizable && column.getCanResize() && (
          <MenuItem
            icon={<MoveHorizontal />}
            onSelect={() => {
              const element = triggerRef.current?.closest("table") ?? null;
              const width = autosizeColumn(table, column.id, element, {
                cap: options.autosizeCap,
                sampleRows: options.autosizeSampleRows,
              });
              if (width !== null) announce(messages.resized(label, width));
            }}
          >
            {messages.autosize}
          </MenuItem>
        )}
        <MenuItem
          icon={<EyeOff />}
          disabled={!canHideColumn(table, column)}
          description={canHideColumn(table, column) ? undefined : messages.lastColumn}
          onSelect={() => {
            column.toggleVisibility(false);
            announce(messages.hidden(label));
          }}
        >
          {messages.hide}
        </MenuItem>
      </MenuContent>
    </MenuRoot>
  );
}

/* -------------------------------------------------------------------------------------------------
 * Resize handle
 * -----------------------------------------------------------------------------------------------*/

const DOUBLE_TAP_MS = 300;

/**
 * The column resize handle: a focusable `role="separator"` with the width as its value.
 *
 * - Pointer: drag with pointer capture (no window listeners); double-click or double-tap
 *   autosizes. RTL drags the other way, because the handle sits on the left edge there.
 * - Keyboard: ←/→ by `step` (Shift: `largeStep`), Home / End to the bounds, Enter autosizes.
 *   ← shrinks in LTR and grows in RTL, again because the edge being moved is on the left.
 * - `"onEnd"` mode writes CSS variables while dragging and commits once; `"onChange"` commits
 *   on every move. Either way the body rows are not re-rendered (they are frozen).
 */
export function ColumnResizeHandle<TData>({
  header,
  shared,
}: {
  header: Header<TData, unknown>;
  shared: ControlsShared<TData>;
}) {
  const { table, options, messages, announce } = shared;
  const column = header.column;
  const label = columnLabel(column);
  const { min, max } = columnSizeBounds(column);
  const width = clampSize(column.getSize(), min, max);
  const step = options.step ?? 10;
  const largeStep = options.largeStep ?? 50;
  const live = table.options.columnResizeMode !== "onEnd";
  const drag = React.useRef<{ x: number; width: number; current: number; id: number } | null>(null);
  const lastTap = React.useRef(0);

  const tableElement = (node: Element) => node.closest("table");

  const autosize = (node: Element) => {
    const next = autosizeColumn(table, column.id, tableElement(node), {
      cap: options.autosizeCap,
      sampleRows: options.autosizeSampleRows,
    });
    if (next !== null) announce(messages.resized(label, next));
  };

  const endResize = () => {
    table.setColumnSizingInfo((old) => ({ ...old, isResizingColumn: false, deltaOffset: null, startOffset: null }));
  };

  const onPointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
    if (event.button !== 0) return;
    event.preventDefault();
    event.stopPropagation();
    event.currentTarget.setPointerCapture?.(event.pointerId);
    drag.current = { x: event.clientX, width, current: width, id: event.pointerId };
    table.setColumnSizingInfo((old) => ({
      ...old,
      isResizingColumn: column.id,
      startOffset: event.clientX,
      startSize: width,
      deltaOffset: 0,
      deltaPercentage: 0,
      columnSizingStart: [[column.id, width]],
    }));
  };

  const onPointerMove = (event: React.PointerEvent<HTMLDivElement>) => {
    const state = drag.current;
    if (!state || state.id !== event.pointerId) return;
    const rtl = readDir(event.currentTarget) === "rtl";
    const delta = (event.clientX - state.x) * (rtl ? -1 : 1);
    const next = clampSize(state.width + delta, min, max);
    if (next === state.current) return;
    state.current = next;
    if (live) {
      setSize(table, column.id, next);
    } else {
      const element = tableElement(event.currentTarget);
      if (element) writeLayoutVars(element, table, { [column.id]: next });
    }
  };

  const finish = (event: React.PointerEvent<HTMLDivElement>, commit: boolean) => {
    const state = drag.current;
    if (!state || state.id !== event.pointerId) return;
    drag.current = null;
    if (commit) {
      if (state.current !== state.width) {
        setSize(table, column.id, state.current);
        announce(messages.resized(label, state.current));
      }
    } else if (live) {
      setSize(table, column.id, state.width);
    } else {
      const element = tableElement(event.currentTarget);
      if (element) writeLayoutVars(element, table, {});
    }
    endResize();
    // Double-tap autosizes on touch (a double-click does it with a mouse).
    if (commit && event.pointerType === "touch" && state.current === state.width) {
      const now = event.timeStamp;
      if (now - lastTap.current < DOUBLE_TAP_MS) {
        lastTap.current = 0;
        autosize(event.currentTarget);
      } else {
        lastTap.current = now;
      }
    }
  };

  const onKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    const rtl = readDir(event.currentTarget) === "rtl";
    const amount = event.shiftKey ? largeStep : step;
    let next: number | null = null;
    if (event.key === "ArrowRight") next = width + (rtl ? -amount : amount);
    else if (event.key === "ArrowLeft") next = width + (rtl ? amount : -amount);
    else if (event.key === "Home") next = min;
    else if (event.key === "End") next = max;
    else if (event.key === "Enter") {
      event.preventDefault();
      autosize(event.currentTarget);
      return;
    }
    if (next === null) return;
    event.preventDefault();
    const clamped = clampSize(next, min, max);
    if (clamped !== width) setSize(table, column.id, clamped);
  };

  return (
    <div
      role="separator"
      aria-orientation="vertical"
      aria-label={messages.resize(label)}
      aria-valuenow={width}
      aria-valuemin={min}
      aria-valuemax={max}
      tabIndex={0}
      data-slot="data-table-resize-handle"
      data-resizing={table.getState().columnSizingInfo.isResizingColumn === column.id ? "" : undefined}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={(event) => finish(event, true)}
      onPointerCancel={(event) => finish(event, false)}
      onLostPointerCapture={(event) => finish(event, true)}
      onDoubleClick={(event) => autosize(event.currentTarget)}
      onKeyDown={onKeyDown}
      onClick={(event) => event.stopPropagation()}
      className={cn(
        "group/resize absolute inset-y-0 -end-1.5 z-4 flex w-3 cursor-col-resize touch-none select-none justify-center",
        "focus-visible:outline-none",
      )}
    >
      <span
        aria-hidden
        className={cn(
          "h-full w-0.5 rounded-full bg-border opacity-0 transition-opacity duration-motion-fast",
          "group-hover/header:opacity-100 group-hover/resize:bg-primary group-focus-visible/resize:bg-ring",
          "group-focus-visible/resize:opacity-100 group-data-resizing/resize:bg-primary group-data-resizing/resize:opacity-100",
          "[@media(hover:none)]:opacity-60",
        )}
      />
    </div>
  );
}

/* -------------------------------------------------------------------------------------------------
 * View options
 * -----------------------------------------------------------------------------------------------*/

export interface DataTableViewOptionsProps<TData> {
  table: TanStackTable<TData>;
  density?: TableDensity;
  onDensityChange?: (density: TableDensity) => void;
  /** Restore the default columns (from the persistence helper). Default: show all, natural order, natural widths. */
  onReset?: () => void;
  /** Show a search box from this many columns. Default 8. */
  searchThreshold?: number;
  messages?: Partial<DataTableColumnMessages>;
  className?: string;
}

/**
 * The "View" menu: a checkbox per hideable column (with a search box for wide tables), the
 * density switch and "Reset to default". The last visible data column cannot be unchecked, and
 * columns with `enableHiding: false` are listed but disabled, so the menu still tells the user
 * the column exists.
 */
export function DataTableViewOptions<TData>({
  table,
  density,
  onDensityChange,
  onReset,
  searchThreshold = 8,
  messages: messagesProp,
  className,
}: DataTableViewOptionsProps<TData>) {
  const messages = useMessages(DEFAULT_DATA_TABLE_COLUMN_MESSAGES, messagesProp);
  const [query, setQuery] = React.useState("");
  const columns = table.getAllLeafColumns().filter((column) => !getColumnMeta(column).fixed);
  const searchable = columns.length >= searchThreshold;

  return (
    <MenuRoot onOpenChange={(open) => !open && setQuery("")}>
      <MenuTrigger
        data-slot="data-table-view-options"
        className={cn(
          "inline-flex h-9 items-center gap-2 rounded-md border border-border bg-background px-3 text-sm font-medium",
          "transition-colors duration-motion-fast ease-motion-out hover:bg-accent hover:text-accent-foreground",
          "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
          "data-[state=open]:bg-accent",
          className,
        )}
      >
        <Settings2 aria-hidden className="size-4" />
        {messages.view}
      </MenuTrigger>
      <MenuContent
        align="end"
        className="min-w-56"
        header={
          searchable ? (
            <MenuSearch
              value={query}
              onValueChange={setQuery}
              aria-label={messages.searchColumns}
              placeholder={messages.searchColumns}
            />
          ) : undefined
        }
      >
        <MenuGroup>
          <MenuLabel>{messages.columns}</MenuLabel>
          {columns
            .filter((column) => matchesMenuQuery(columnLabel(column), query))
            .map((column) => {
              const visible = column.getIsVisible();
              const disabled = visible ? !canHideColumn(table, column) : !column.getCanHide();
              return (
                <MenuCheckboxItem
                  key={column.id}
                  checked={visible}
                  disabled={disabled}
                  closeOnSelect={false}
                  textValue={columnLabel(column)}
                  description={visible && disabled && column.getCanHide() ? messages.lastColumn : undefined}
                  onCheckedChange={(checked) => column.toggleVisibility(checked)}
                >
                  {columnLabel(column)}
                </MenuCheckboxItem>
              );
            })}
        </MenuGroup>
        {onDensityChange && (
          <>
            <MenuSeparator />
            <MenuRadioGroup
              value={density ?? "comfortable"}
              onValueChange={(value) => onDensityChange(value as TableDensity)}
            >
              <MenuLabel>{messages.density}</MenuLabel>
              <MenuRadioItem value="compact" closeOnSelect={false}>
                {messages.densityCompact}
              </MenuRadioItem>
              <MenuRadioItem value="comfortable" closeOnSelect={false}>
                {messages.densityComfortable}
              </MenuRadioItem>
              <MenuRadioItem value="spacious" closeOnSelect={false}>
                {messages.densitySpacious}
              </MenuRadioItem>
            </MenuRadioGroup>
          </>
        )}
        <MenuSeparator />
        <MenuItem
          icon={<RotateCcw />}
          onSelect={() => {
            if (onReset) {
              onReset();
              return;
            }
            table.setColumnVisibility({});
            table.setColumnOrder([]);
            table.setColumnSizing({});
          }}
        >
          {messages.reset}
        </MenuItem>
      </MenuContent>
    </MenuRoot>
  );
}
