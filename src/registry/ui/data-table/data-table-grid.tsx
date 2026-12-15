import * as React from "react";
import type { Cell, Column, Row, Table as TanStackTable } from "@tanstack/react-table";
import { AlertCircle, Loader2, RotateCcw } from "lucide-react";
import { cn } from "@/lib/utils";
import { useMessages } from "@/lib/locale";
import { getOpenLayerCount } from "@/lib/floating";
import {
  formatColumnValue,
  formatPlainValue,
  getColumnMeta,
  getRowLabel,
  getTableMeta,
  sanitizeIdPart,
  type CellEditorConfig,
  type CellEditorRenderProps,
} from "./columns";
import { getRenderedColumns } from "./use-data-table";
import type { DataTableFeature } from "./data-table";

/**
 * Grid mode: the APG **Data Grid** pattern on top of the DataTable.
 *
 * The default DataTable is a plain semantic table — the right choice for reading data, and
 * what screen readers handle best. Grid mode is for *working* in a table: spreadsheet-style
 * editing, cell-by-cell keyboard movement. It changes the contract:
 *
 * - `role="grid"` (`"treegrid"` with tree data), **one tab stop**: Tab enters the grid on the
 *   last focused cell and the next Tab leaves it. Interactive content inside cells is taken out
 *   of the tab order and reached with Enter (or F2), and left with Escape (APG).
 * - Focus is a **cell**, remembered by row id + column id, so it survives sorting, filtering,
 *   virtualization and data updates. When its row disappears, focus falls back to the row now
 *   at the same position (else the last row), never to `<body>`.
 * - Keys (RTL-aware): arrows, Home / End (row), Ctrl+Home / Ctrl+End (grid), PageUp / PageDown
 *   (a visible page; with virtualization the target row is scrolled to and kept mounted),
 *   Enter / F2 to edit or enter a cell, typing to start editing, Escape to cancel, Enter /
 *   Tab to commit and move, Ctrl+C / Ctrl+V for the focused cell, Ctrl+Z / Ctrl+Y to undo.
 */

/* -------------------------------------------------------------------------------------------------
 * Editing contract (implemented by useDataTableEditing)
 * -----------------------------------------------------------------------------------------------*/

export type GridCellStatus = "pending" | "saved" | "error" | "dirty" | "invalid";

export interface GridCellState {
  status: GridCellStatus;
  errors: string[];
}

export interface GridCommitResult {
  ok: boolean;
  errors?: string[];
}

/**
 * What the grid needs from an editing controller. `useDataTableEditing` returns one; a custom
 * controller can implement it directly (the grid does not import the editing file, so a
 * read-only grid ships without it).
 */
export interface DataTableGridEditing<TData> {
  mode: "cell" | "batch";
  getEditor: (columnId: string) => CellEditorConfig<unknown> | undefined;
  canEdit: (row: Row<TData>, columnId: string) => boolean;
  renderEditor: (props: CellEditorRenderProps<unknown, TData>) => React.ReactNode;
  validateSync: (row: Row<TData>, columnId: string, value: unknown) => string[];
  /** Validate + apply (optimistic save in cell mode, draft in batch mode). */
  commit: (row: Row<TData>, columnId: string, value: unknown) => Promise<GridCommitResult>;
  getCellState: (rowId: string, columnId: string) => GridCellState | undefined;
  retry: (rowId: string, columnId: string) => void;
  parsePaste: (columnId: string, text: string) => { ok: true; value: unknown } | { ok: false; error: string };
  undo: () => boolean;
  redo: () => boolean;
  /** The batch Save / Discard bar, or anything else to draw under the grid. */
  renderBar?: () => React.ReactNode;
  /** Polite status for the grid's live region (saves, failures, undo). */
  announcement: string;
}

/* -------------------------------------------------------------------------------------------------
 * Messages
 * -----------------------------------------------------------------------------------------------*/

export interface DataTableGridMessages {
  copied: string;
  pasted: (column: string) => string;
  pasteRejected: (column: string, reason: string) => string;
  readOnly: string;
  saving: string;
  saveFailed: string;
  retry: string;
  editing: (column: string, row: string) => string;
  editorLabel: (column: string, row: string) => string;
  validating: string;
  unsaved: string;
}

export const DEFAULT_DATA_TABLE_GRID_MESSAGES: DataTableGridMessages = {
  copied: "Copied",
  pasted: (column) => `Pasted into ${column}`,
  pasteRejected: (column, reason) => `Couldn't paste into ${column}: ${reason}`,
  readOnly: "Read only",
  saving: "Saving…",
  saveFailed: "Not saved",
  retry: "Retry saving",
  editing: (column, row) => `Editing ${column}, ${row}`,
  editorLabel: (column, row) => `${column}, ${row}`,
  validating: "Checking…",
  unsaved: "unsaved change",
};

/* -------------------------------------------------------------------------------------------------
 * Helpers
 * -----------------------------------------------------------------------------------------------*/

// No NUL or other special characters: CSS selectors replace NUL with U+FFFD, so it would never match.
const HEADER_ROW = "__motif-grid-header__";

interface CellPosition {
  rowId: string;
  columnId: string;
}

interface EditSession {
  rowId: string;
  columnId: string;
  draft: unknown;
  startedByTyping: boolean;
  errors: string[];
  validating: boolean;
  /** Open layers when editing began: more than this means an editor overlay is open. */
  layerBase: number;
}

const TABBABLE =
  'a[href], button, input, select, textarea, [tabindex], [contenteditable="true"], [contenteditable="plaintext-only"]';

/** Interactive elements inside a cell (excluding the cell itself). */
function cellWidgets(cell: Element): HTMLElement[] {
  return Array.from(cell.querySelectorAll<HTMLElement>(TABBABLE)).filter(
    (node) =>
      !node.hasAttribute("disabled") &&
      node.getAttribute("aria-hidden") !== "true" &&
      !node.closest("[hidden]") &&
      node.getAttribute("data-grid-cell") === null,
  );
}

function isPrintable(event: React.KeyboardEvent) {
  return event.key.length === 1 && !event.ctrlKey && !event.metaKey && !event.altKey;
}

function readDir(node: Element | null): "ltr" | "rtl" {
  if (!node || typeof getComputedStyle === "undefined") return "ltr";
  return getComputedStyle(node).direction === "rtl" ? "rtl" : "ltr";
}

function cellSelector(position: CellPosition) {
  const escape = (value: string) => value.replace(/["\\]/g, "\\$&");
  return `[data-grid-cell][data-grid-row="${escape(position.rowId)}"][data-column-id="${escape(position.columnId)}"]`;
}

/** Id of a cell's error message (for aria-describedby / aria-errormessage). */
export function gridErrorId(idBase: string, rowId: string, columnId: string) {
  return `${idBase}-error-${sanitizeIdPart(rowId)}-${sanitizeIdPart(columnId)}`;
}

/* -------------------------------------------------------------------------------------------------
 * Hook
 * -----------------------------------------------------------------------------------------------*/

export interface UseDataTableGridOptions<TData> {
  /** Editing controller (`useDataTableEditing`). Without it the grid is navigation-only. */
  editing?: DataTableGridEditing<TData>;
  /** The virtualizer, so PageUp / PageDown and focus work across unrendered rows. */
  virtualizer?: {
    scrollToIndex: (index: number, options?: { align?: "start" | "center" | "end" | "auto" }) => void;
    getPageSize: () => number;
  };
  /** After Enter commits: move down (default, spreadsheet-like) or stay. */
  enterBehavior?: "move-down" | "stay";
  /** What Ctrl+C copies: the raw value (default, pastes back cleanly) or the formatted text. */
  copyFormat?: "raw" | "formatted";
  /** `treegrid` semantics (aria-level / setsize / posinset, ← / → collapse and expand). Default: on when rows have sub-rows. */
  treegrid?: boolean;
  /** Focusable header cells. Default true. */
  focusableHeaders?: boolean;
  messages?: Partial<DataTableGridMessages>;
}

export interface DataTableGrid<TData> extends DataTableFeature<TData> {
  /** Move focus to a cell (by ids); optionally start editing it. Retries until the row renders. */
  focusCell: (rowId: string, columnId?: string, options?: { edit?: boolean }) => void;
  /** The focused cell. */
  focused: CellPosition | null;
  /** Row ids to keep mounted (pass to the virtualizer's `keepMounted`). */
  keepMounted: () => readonly string[];
  isEditing: boolean;
}

/**
 * Turns the DataTable into an APG data grid. Pass the result in `features`, and give the
 * virtualizer the grid's `keepMounted` so the focused row is never unmounted:
 *
 * ```tsx
 * const grid = useDataTableGrid(table, { editing, virtualizer });
 * const virtualizer = useDataTableVirtualizer(table, { keepMounted: () => grid.keepMounted() });
 * <DataTable table={table} features={[virtualizer, grid]} />
 * ```
 */
export function useDataTableGrid<TData>(
  table: TanStackTable<TData>,
  {
    editing,
    virtualizer,
    enterBehavior = "move-down",
    copyFormat = "raw",
    treegrid: treegridProp,
    focusableHeaders = true,
    messages: messagesProp,
  }: UseDataTableGridOptions<TData> = {},
): DataTableGrid<TData> {
  const messages = useMessages(DEFAULT_DATA_TABLE_GRID_MESSAGES, messagesProp);
  const rows = table.getRowModel().rows;
  const columns = getRenderedColumns(table);
  const idBase = getTableMeta(table).idBase ?? "data-table";
  const treegrid = treegridProp ?? rows.some((row) => row.subRows.length > 0 || row.depth > 0);

  // The focused cell, with the row's index when it was focused (the fallback position).
  const [focus, setFocusState] = React.useState<(CellPosition & { index: number }) | null>(null);
  const [session, setSession] = React.useState<EditSession | null>(null);
  const [announcement, setAnnouncement] = React.useState("");
  const gridRef = React.useRef<HTMLTableElement | null>(null);
  /** Set by keyboard / API moves: the next commit moves DOM focus to the focused cell. */
  const pendingDomFocus = React.useRef(false);
  /** focusCell() for a row that has not rendered yet. */
  const pendingTarget = React.useRef<{ position: CellPosition; edit: boolean } | null>(null);
  /** The grid held focus before this render (so a removed cell can hand focus back). */
  const hadFocus = React.useRef(false);
  const editRun = React.useRef(0);

  /* ---- resolve the focused cell against the current rows / columns ---- */
  const rowIndexById = new Map<string, number>();
  rows.forEach((row, index) => rowIndexById.set(row.id, index));
  const columnIds = columns.map((column) => column.id);

  const resolved: CellPosition | null = (() => {
    if (rows.length === 0 && !focusableHeaders) return null;
    const columnId =
      focus && columnIds.includes(focus.columnId) ? focus.columnId : (columnIds[0] ?? null);
    if (columnId === null) return null;
    if (focus?.rowId === HEADER_ROW && focusableHeaders) return { rowId: HEADER_ROW, columnId };
    if (focus && rowIndexById.has(focus.rowId)) return { rowId: focus.rowId, columnId };
    if (rows.length === 0) return focusableHeaders ? { rowId: HEADER_ROW, columnId } : null;
    // The row is gone (filtered, deleted, not loaded): the row now at its position, else the last.
    const fallback = rows[Math.min(Math.max(0, focus?.index ?? 0), rows.length - 1)] ?? rows[0];
    return fallback ? { rowId: fallback.id, columnId } : null;
  })();

  function setFocus(position: CellPosition) {
    setFocusState({ ...position, index: position.rowId === HEADER_ROW ? -1 : (rowIndexById.get(position.rowId) ?? 0) });
  }

  /* ---- DOM focus follows state after keyboard moves, and recovers from removed cells ---- */
  React.useLayoutEffect(() => {
    const grid = gridRef.current;
    if (!grid || !resolved) return;
    // Interactive content in cells leaves the tab order (APG): one tab stop for the grid.
    for (const cell of grid.querySelectorAll<HTMLElement>("[data-grid-cell]")) {
      const editingCell = cell.hasAttribute("data-editing");
      for (const widget of cellWidgets(cell)) {
        if (editingCell) continue;
        if (!widget.hasAttribute("data-grid-tabindex")) {
          widget.setAttribute("data-grid-tabindex", widget.getAttribute("tabindex") ?? "");
        }
        widget.tabIndex = -1;
      }
    }
    const active = document.activeElement;
    const lost = hadFocus.current && (!active || active === document.body);
    if (!pendingDomFocus.current && !lost) return;
    const target = grid.querySelector<HTMLElement>(cellSelector(resolved));
    if (!target) return;
    pendingDomFocus.current = false;
    if (session && session.rowId === resolved.rowId && session.columnId === resolved.columnId) {
      // Editing: focus the editor's control (an editor that honours autoFocus already has it).
      if (!target.contains(document.activeElement) || document.activeElement === target) {
        (cellWidgets(target)[0] ?? target).focus({ preventScroll: false });
      }
      return;
    }
    if (document.activeElement !== target) target.focus({ preventScroll: false });
  });

  // focusCell() targets that were not rendered yet.
  React.useEffect(() => {
    const pending = pendingTarget.current;
    if (!pending || !rowIndexById.has(pending.position.rowId)) return;
    pendingTarget.current = null;
    moveTo(pending.position, { edit: pending.edit });
  });

  /* ---- movement ---- */
  function moveTo(position: CellPosition, options: { edit?: boolean; typed?: string } = {}) {
    pendingDomFocus.current = true;
    setFocus(position);
    if (position.rowId !== HEADER_ROW) {
      const index = rowIndexById.get(position.rowId);
      if (index !== undefined) virtualizer?.scrollToIndex(index, { align: "auto" });
      if (options.edit) {
        const row = index !== undefined ? rows[index] : undefined;
        if (row) startEditing(row, position.columnId, options.typed);
      }
    }
  }

  function rowAt(index: number) {
    return rows[Math.max(0, Math.min(rows.length - 1, index))];
  }

  function move(dRow: number, dColumn: number, from: CellPosition) {
    const columnIndex = columnIds.indexOf(from.columnId);
    const nextColumn = columnIds[Math.max(0, Math.min(columnIds.length - 1, columnIndex + dColumn))];
    if (!nextColumn) return;
    if (from.rowId === HEADER_ROW) {
      if (dRow > 0 && rows[0]) moveTo({ rowId: rows[0].id, columnId: nextColumn });
      else moveTo({ rowId: HEADER_ROW, columnId: nextColumn });
      return;
    }
    const index = rowIndexById.get(from.rowId) ?? 0;
    if (dRow < 0 && index + dRow < 0) {
      if (focusableHeaders) moveTo({ rowId: HEADER_ROW, columnId: nextColumn });
      return;
    }
    const row = rowAt(index + dRow);
    if (row) moveTo({ rowId: row.id, columnId: nextColumn });
  }

  /** The next editable cell after (or before) a position, in reading order. */
  function nextEditable(from: CellPosition, direction: 1 | -1): CellPosition | null {
    if (!editing) return null;
    let rowIndex = rowIndexById.get(from.rowId) ?? 0;
    let columnIndex = columnIds.indexOf(from.columnId);
    for (let guard = 0; guard < rows.length * columnIds.length + 1; guard++) {
      columnIndex += direction;
      if (columnIndex >= columnIds.length) {
        columnIndex = 0;
        rowIndex++;
      } else if (columnIndex < 0) {
        columnIndex = columnIds.length - 1;
        rowIndex--;
      }
      const row = rows[rowIndex];
      const columnId = columnIds[columnIndex];
      if (!row || !columnId) return null;
      if (editing.canEdit(row, columnId)) return { rowId: row.id, columnId };
    }
    return null;
  }

  /* ---- editing ---- */
  function startEditing(row: Row<TData>, columnId: string, typed?: string) {
    if (!editing || !editing.canEdit(row, columnId)) return false;
    const config = editing.getEditor(columnId);
    if (!config) return false;
    pendingDomFocus.current = true;
    setFocus({ rowId: row.id, columnId });
    setSession({
      rowId: row.id,
      columnId,
      draft: typed !== undefined ? typed : row.getValue(columnId),
      startedByTyping: typed !== undefined,
      errors: [],
      validating: false,
      layerBase: getOpenLayerCount(),
    });
    return true;
  }

  function cancelEditing() {
    editRun.current++;
    pendingDomFocus.current = true;
    setSession(null);
  }

  async function commitEditing(
    after: "down" | "up" | "next" | "previous" | "stay" | "none",
    valueOverride?: { value: unknown },
  ) {
    if (!editing || !session) return;
    const row = rows.find((candidate) => candidate.id === session.rowId);
    if (!row) {
      setSession(null);
      return;
    }
    const value = valueOverride ? valueOverride.value : session.draft;
    const syncErrors = editing.validateSync(row, session.columnId, value);
    if (syncErrors.length > 0) {
      setSession({ ...session, draft: value, errors: syncErrors });
      announce(syncErrors.join(". "));
      return;
    }
    const run = ++editRun.current;
    setSession({ ...session, draft: value, errors: [], validating: true });
    const result = await editing.commit(row, session.columnId, value);
    if (run !== editRun.current) return; // cancelled or superseded while validating
    if (!result.ok) {
      setSession((current) => (current ? { ...current, validating: false, errors: result.errors ?? [] } : current));
      if (result.errors?.length) announce(result.errors.join(". "));
      return;
    }
    const from = { rowId: session.rowId, columnId: session.columnId };
    setSession(null);
    // Committed by clicking away: focus stays where the user put it.
    if (after === "none") return;
    pendingDomFocus.current = true;
    if (after === "down") move(1, 0, from);
    else if (after === "up") move(-1, 0, from);
    else if (after === "next" || after === "previous") {
      const target = nextEditable(from, after === "next" ? 1 : -1);
      if (target) moveTo(target, { edit: true });
      else setFocus(from);
    } else setFocus(from);
  }

  function announce(message: string) {
    // Re-announce identical text by toggling a zero-width suffix.
    setAnnouncement((previous) => (previous === message ? `${message}\u200b` : message));
  }

  /* ---- key handling ---- */
  function onKeyDown(event: React.KeyboardEvent<HTMLTableElement>) {
    const target = event.target as HTMLElement;
    const cell = target.closest<HTMLElement>("[data-grid-cell]");
    if (!cell || !gridRef.current?.contains(cell) || !resolved) return;
    const position: CellPosition = {
      rowId: cell.getAttribute("data-grid-row") ?? "",
      columnId: cell.getAttribute("data-column-id") ?? "",
    };
    const rtl = readDir(cell) === "rtl";
    const mod = event.ctrlKey || event.metaKey;

    // Edit mode: the editor owns the keys, except the commit / cancel / move keys.
    if (session && session.rowId === position.rowId && session.columnId === position.columnId) {
      // An editor overlay (select list, date picker) is open: it handles this key first.
      if (getOpenLayerCount() > session.layerBase) return;
      if (event.key === "Escape") {
        event.preventDefault();
        cancelEditing();
      } else if (event.key === "Enter" && !event.nativeEvent.isComposing) {
        event.preventDefault();
        void commitEditing(enterBehavior === "stay" ? "stay" : event.shiftKey ? "up" : "down");
      } else if (event.key === "Tab") {
        event.preventDefault();
        void commitEditing(event.shiftKey ? "previous" : "next");
      }
      return;
    }

    // Inside a cell's widget (entered with Enter / F2): Escape returns to the cell, and Tab
    // cycles through the cell's widgets (APG) instead of leaving the grid mid-cell.
    if (target !== cell) {
      if (event.key === "Escape" && !event.defaultPrevented) {
        event.preventDefault();
        cell.focus();
      } else if (event.key === "Tab" && !event.defaultPrevented) {
        const widgets = cellWidgets(cell);
        const index = widgets.indexOf(target);
        if (widgets.length > 1 && index >= 0) {
          event.preventDefault();
          const next = widgets[(index + (event.shiftKey ? -1 : 1) + widgets.length) % widgets.length];
          next?.focus();
        }
      }
      return;
    }

    const row = position.rowId === HEADER_ROW ? undefined : rows[rowIndexById.get(position.rowId) ?? -1];
    const firstColumn = columnIds[0] === position.columnId;

    switch (event.key) {
      case "ArrowRight":
      case "ArrowLeft": {
        event.preventDefault();
        const forward = (event.key === "ArrowRight") !== rtl;
        // Treegrid (APG): on the first column, → expands and ← collapses / goes to the parent.
        if (treegrid && row && firstColumn) {
          if (forward && row.getCanExpand() && !row.getIsExpanded()) {
            row.toggleExpanded(true);
            return;
          }
          if (!forward) {
            if (row.getIsExpanded()) {
              row.toggleExpanded(false);
              return;
            }
            const parent = row.getParentRow();
            if (parent && rowIndexById.has(parent.id)) {
              moveTo({ rowId: parent.id, columnId: position.columnId });
              return;
            }
          }
        }
        move(0, forward ? 1 : -1, position);
        return;
      }
      case "ArrowDown":
        event.preventDefault();
        move(1, 0, position);
        return;
      case "ArrowUp":
        event.preventDefault();
        move(-1, 0, position);
        return;
      case "Home":
        event.preventDefault();
        if (mod && rows[0]) moveTo({ rowId: rows[0].id, columnId: columnIds[0] ?? position.columnId });
        else moveTo({ rowId: position.rowId, columnId: columnIds[0] ?? position.columnId });
        return;
      case "End": {
        event.preventDefault();
        const lastColumn = columnIds[columnIds.length - 1] ?? position.columnId;
        const lastRow = rows[rows.length - 1];
        if (mod && lastRow) moveTo({ rowId: lastRow.id, columnId: lastColumn });
        else moveTo({ rowId: position.rowId, columnId: lastColumn });
        return;
      }
      case "PageDown":
      case "PageUp": {
        event.preventDefault();
        const page = virtualizer?.getPageSize() ?? visiblePageSize(gridRef.current);
        const index = position.rowId === HEADER_ROW ? -1 : (rowIndexById.get(position.rowId) ?? 0);
        const target = rowAt(index + (event.key === "PageDown" ? page : -page));
        if (target) moveTo({ rowId: target.id, columnId: position.columnId });
        return;
      }
      case "Enter":
      case "F2": {
        if (event.nativeEvent.isComposing) return;
        event.preventDefault();
        if (row && editing?.canEdit(row, position.columnId)) {
          const config = editing.getEditor(position.columnId);
          if (config?.type === "boolean") {
            toggleBoolean(row, position.columnId);
            return;
          }
          startEditing(row, position.columnId);
          return;
        }
        const widgets = cellWidgets(cell);
        if (event.key === "Enter" && widgets.length === 1) widgets[0]?.click();
        else widgets[0]?.focus();
        return;
      }
      case " ": {
        if (row && editing?.canEdit(row, position.columnId) && editing.getEditor(position.columnId)?.type === "boolean") {
          event.preventDefault();
          toggleBoolean(row, position.columnId);
          return;
        }
        const widgets = cellWidgets(cell);
        if (widgets.length === 1) {
          event.preventDefault();
          widgets[0]?.click();
        }
        return;
      }
      default:
        break;
    }

    if (mod && !event.altKey && (event.key === "z" || event.key === "Z" || event.key === "y")) {
      if (!editing) return;
      event.preventDefault();
      if (event.key === "y" || event.shiftKey) editing.redo();
      else editing.undo();
      return;
    }

    // Typing a character on an editable cell starts editing with that character.
    if (isPrintable(event) && row && editing?.canEdit(row, position.columnId)) {
      const config = editing.getEditor(position.columnId);
      if (config && config.type !== "boolean" && config.type !== "select" && config.type !== "date") {
        event.preventDefault();
        startEditing(row, position.columnId, event.key);
      }
    }
  }

  function toggleBoolean(row: Row<TData>, columnId: string) {
    if (!editing) return;
    const next = !row.getValue(columnId);
    void editing.commit(row, columnId, next).then((result) => {
      if (!result.ok && result.errors?.length) announce(result.errors.join(". "));
    });
  }

  /* ---- clipboard (single cell) ---- */
  function positionFromEvent(event: React.SyntheticEvent): { cell: HTMLElement; position: CellPosition } | null {
    const target = event.target as HTMLElement;
    const cell = target.closest<HTMLElement>("[data-grid-cell]");
    // Inside an editor or a widget, the native clipboard behaviour applies.
    if (!cell || target !== cell || session) return null;
    return {
      cell,
      position: {
        rowId: cell.getAttribute("data-grid-row") ?? "",
        columnId: cell.getAttribute("data-column-id") ?? "",
      },
    };
  }

  function onCopy(event: React.ClipboardEvent<HTMLTableElement>) {
    const hit = positionFromEvent(event);
    if (!hit || hit.position.rowId === HEADER_ROW) return;
    const row = rows[rowIndexById.get(hit.position.rowId) ?? -1];
    const column = table.getColumn(hit.position.columnId);
    if (!row || !column) return;
    const value = row.getValue(column.id);
    const text =
      copyFormat === "formatted"
        ? formatColumnValue(column, value, getTableMeta(table).locale)
        : formatPlainValue(value);
    event.preventDefault();
    event.clipboardData.setData("text/plain", text);
    announce(messages.copied);
  }

  function onPaste(event: React.ClipboardEvent<HTMLTableElement>) {
    const hit = positionFromEvent(event);
    if (!hit || hit.position.rowId === HEADER_ROW || !editing) return;
    const row = rows[rowIndexById.get(hit.position.rowId) ?? -1];
    const column = table.getColumn(hit.position.columnId);
    if (!row || !column) return;
    event.preventDefault();
    const label = columnLabelOf(column);
    if (!editing.canEdit(row, column.id)) {
      announce(messages.pasteRejected(label, messages.readOnly));
      return;
    }
    // One cell: a multi-line / tabbed paste uses only its first cell (range paste is not supported).
    const text = (event.clipboardData.getData("text/plain").split(/\r?\n/)[0] ?? "").split("\t")[0] ?? "";
    const parsed = editing.parsePaste(column.id, text);
    if (!parsed.ok) {
      announce(messages.pasteRejected(label, parsed.error));
      return;
    }
    const errors = editing.validateSync(row, column.id, parsed.value);
    if (errors.length > 0) {
      // Show the rejected value in the editor with its errors, so nothing typed is lost.
      startEditing(row, column.id);
      setSession((current) => (current ? { ...current, draft: parsed.value, errors } : current));
      announce(messages.pasteRejected(label, errors.join(". ")));
      return;
    }
    void editing.commit(row, column.id, parsed.value).then((result) => {
      announce(result.ok ? messages.pasted(label) : messages.pasteRejected(label, (result.errors ?? []).join(". ")));
    });
  }

  /* ---- treegrid structure ---- */
  const siblings = new Map<string, string[]>();
  if (treegrid) {
    for (const row of rows) {
      const parent = row.parentId ?? "";
      const list = siblings.get(parent);
      if (list) list.push(row.id);
      else siblings.set(parent, [row.id]);
    }
  }

  /* ---- feature ---- */
  const isFocusedCell = (rowId: string, columnId: string) =>
    resolved !== null && resolved.rowId === rowId && resolved.columnId === columnId;

  const feature: DataTableGrid<TData> = {
    key: "grid",
    focused: resolved,
    isEditing: session !== null,
    keepMounted: () => (resolved && resolved.rowId !== HEADER_ROW ? [resolved.rowId] : []),
    focusCell: (rowId, columnId, options) => {
      const position = { rowId, columnId: columnId ?? firstEditableColumn() ?? columnIds[0] ?? "" };
      if (!rowIndexById.has(rowId)) {
        pendingTarget.current = { position, edit: options?.edit === true };
        return;
      }
      moveTo(position, { edit: options?.edit });
    },
    getTableProps: (ctx) => ({
      ref: (node: HTMLTableElement | null) => {
        gridRef.current = node;
      },
      role: treegrid ? "treegrid" : "grid",
      "aria-colcount": ctx.columns.length,
      "data-grid": "",
      onKeyDown,
      onCopy,
      onPaste,
      onFocus: () => {
        hadFocus.current = true;
      },
      onBlur: (event: React.FocusEvent<HTMLTableElement>) => {
        const next = event.relatedTarget as Node | null;
        // Focus left for somewhere real: stop recovering it. Null = the cell was removed.
        if (next && !event.currentTarget.contains(next)) hadFocus.current = false;
      },
    }),
    // Rows carry aria-rowindex, so the table needs aria-rowcount (a virtualizer listed first wins).
    getRowCount: (ctx) => ctx.headerRowCount + ctx.rows.length,
    getHeaderCellProps: (header, ctx) =>
      focusableHeaders
        ? {
            "data-grid-cell": "",
            "data-grid-row": HEADER_ROW,
            "aria-colindex": ctx.columns.findIndex((column) => column.id === header.column.id) + 1,
            tabIndex: isFocusedCell(HEADER_ROW, header.column.id) ? 0 : -1,
            onFocus: (event: React.FocusEvent<HTMLElement>) => {
              if (event.target === event.currentTarget || event.currentTarget.contains(event.target)) {
                setFocus({ rowId: HEADER_ROW, columnId: header.column.id });
              }
            },
            className: "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring",
          }
        : {},
    getRowProps: (row, index, ctx) => {
      const props: Record<string, unknown> = {
        "aria-rowindex": ctx.headerRowCount + index + 1,
      };
      if (treegrid) {
        const list = siblings.get(row.parentId ?? "") ?? [row.id];
        props["aria-level"] = row.depth + 1;
        props["aria-setsize"] = list.length;
        props["aria-posinset"] = list.indexOf(row.id) + 1;
        if (row.getCanExpand()) props["aria-expanded"] = row.getIsExpanded();
      }
      return props;
    },
    getCellProps: (cell, row, _index, ctx) => {
      const columnId = cell.column.id;
      const state = editing?.getCellState(row.id, columnId);
      const editingHere = session?.rowId === row.id && session.columnId === columnId;
      const editable = editing ? editing.canEdit(row, columnId) : false;
      const invalid = (editingHere && session.errors.length > 0) || state?.status === "error" || state?.status === "invalid";
      const errorId = invalid ? gridErrorId(idBase, row.id, columnId) : undefined;
      return {
        role: "gridcell",
        "data-grid-cell": "",
        "data-grid-row": row.id,
        "aria-colindex": ctx.columns.findIndex((column) => column.id === columnId) + 1,
        tabIndex: isFocusedCell(row.id, columnId) ? 0 : -1,
        "aria-readonly": editing && !editable ? true : undefined,
        "aria-invalid": invalid || undefined,
        "aria-describedby": errorId,
        "aria-busy": state?.status === "pending" || (editingHere && session.validating) || undefined,
        "data-editing": editingHere ? "" : undefined,
        "data-editable": editable ? "" : undefined,
        "data-cell-state": state?.status,
        onFocus: () => {
          if (!isFocusedCell(row.id, columnId)) setFocus({ rowId: row.id, columnId });
        },
        onDoubleClick: () => {
          if (editable && !editingHere) {
            if (editing?.getEditor(columnId)?.type === "boolean") toggleBoolean(row, columnId);
            else startEditing(row, columnId);
          }
        },
        className: cn(
          "relative focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring",
          "data-editing:p-0 data-editing:ring-2 data-editing:ring-inset data-editing:ring-primary",
          "data-[cell-state=dirty]:bg-info/10 data-[cell-state=pending]:text-muted-foreground",
          "data-[cell-state=dirty]:before:absolute data-[cell-state=dirty]:before:inset-y-1 data-[cell-state=dirty]:before:start-0",
          "data-[cell-state=dirty]:before:w-0.5 data-[cell-state=dirty]:before:rounded-full data-[cell-state=dirty]:before:bg-info data-[cell-state=dirty]:before:content-['']",
          "aria-invalid:bg-destructive/10 aria-invalid:shadow-[inset_0_0_0_1px_var(--color-destructive)]",
        ),
      };
    },
    renderCellContent: (cell, content) => {
      const row = cell.row;
      const columnId = cell.column.id;
      const editingHere = session?.rowId === row.id && session.columnId === columnId;
      const state = editing?.getCellState(row.id, columnId);
      if (editingHere && editing) {
        return (
          <GridEditorCell
            cell={cell}
            session={session}
            editing={editing}
            idBase={idBase}
            messages={messages}
            onChange={(draft) => setSession((current) => (current ? { ...current, draft, errors: [] } : current))}
            onCommit={(value) => void commitEditing("stay", value === undefined ? undefined : { value })}
            onCancel={cancelEditing}
            onBlurCommit={() => {
              // Clicking or tabbing away commits (spreadsheet behaviour) — but not when focus went
              // into the editor's own overlay (a portalled list or calendar).
              if (session.validating || getOpenLayerCount() > session.layerBase) return;
              void commitEditing("none");
            }}
          />
        );
      }
      if (!state || state.status === "saved") return content;
      if (state.status === "dirty") {
        // Dirty is drawn with a tint and an edge bar; say it too.
        return (
          <>
            {content}
            <span className="sr-only">, {messages.unsaved}</span>
          </>
        );
      }
      return (
        <span className="flex min-w-0 items-center gap-1.5">
          <span className="min-w-0 flex-1">{content}</span>
          {state.status === "pending" && (
            <>
              <Loader2 aria-hidden className="size-3.5 shrink-0 animate-spin motion-reduce:animate-none" />
              <span className="sr-only">{messages.saving}</span>
            </>
          )}
          {(state.status === "error" || state.status === "invalid") && (
            <>
              <AlertCircle aria-hidden className="size-3.5 shrink-0 text-destructive" />
              <span id={gridErrorId(idBase, row.id, columnId)} className="sr-only">
                {state.status === "error" ? `${messages.saveFailed}: ` : ""}
                {state.errors.join(". ")}
              </span>
              {state.status === "error" && (
                <button
                  type="button"
                  aria-label={messages.retry}
                  onClick={() => editing?.retry(row.id, columnId)}
                  className="inline-flex size-6 shrink-0 items-center justify-center rounded-sm hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <RotateCcw aria-hidden className="size-3.5" />
                </button>
              )}
            </>
          )}
        </span>
      );
    },
    renderBefore: () => (
      <div aria-live="polite" aria-atomic className="sr-only" data-slot="data-table-grid-status">
        {announcement || editing?.announcement}
      </div>
    ),
    renderAfter: () => editing?.renderBar?.() ?? null,
  };

  function firstEditableColumn() {
    if (!editing) return undefined;
    return columnIds.find((id) => editing.getEditor(id) !== undefined);
  }

  return feature;
}

function columnLabelOf<TData>(column: Column<TData, unknown>) {
  const meta = getColumnMeta(column);
  const header = column.columnDef.header;
  return meta.label ?? (typeof header === "string" ? header : column.id);
}

/** Rows that fit in the scroll container (non-virtualized PageUp / PageDown). */
function visiblePageSize(grid: HTMLElement | null) {
  const row = grid?.querySelector<HTMLElement>("tbody tr");
  const scroller = grid?.parentElement;
  const rowHeight = row?.getBoundingClientRect().height || 44;
  const height = scroller?.clientHeight || 440;
  return Math.max(1, Math.floor(height / rowHeight) - 1);
}

/* -------------------------------------------------------------------------------------------------
 * Editor cell
 * -----------------------------------------------------------------------------------------------*/

function GridEditorCell<TData>({
  cell,
  session,
  editing,
  idBase,
  messages,
  onChange,
  onCommit,
  onCancel,
  onBlurCommit,
}: {
  cell: Cell<TData, unknown>;
  session: EditSession;
  editing: DataTableGridEditing<TData>;
  idBase: string;
  messages: DataTableGridMessages;
  onChange: (value: unknown) => void;
  onCommit: (value?: unknown) => void;
  onCancel: () => void;
  onBlurCommit: () => void;
}) {
  const config = editing.getEditor(cell.column.id);
  if (!config) return null;
  const rowLabel = getRowLabel(cell.getContext().table, cell.row.original, cell.row.id);
  const label = messages.editorLabel(columnLabelOf(cell.column), rowLabel);
  const errorId = session.errors.length > 0 ? gridErrorId(idBase, cell.row.id, cell.column.id) : undefined;
  return (
    <div
      data-slot="data-table-cell-editor"
      className="relative flex h-full min-h-full items-stretch"
      onBlur={(event) => {
        const next = event.relatedTarget as Node | null;
        if (!event.currentTarget.contains(next)) onBlurCommit();
      }}
    >
      {editing.renderEditor({
        value: session.draft,
        onChange,
        commit: (value?: unknown) => onCommit(value),
        cancel: onCancel,
        row: cell.row.original,
        columnId: cell.column.id,
        label,
        invalid: session.errors.length > 0,
        errorId,
        config: config as CellEditorConfig<TData>,
        autoFocus: true,
        startedByTyping: session.startedByTyping,
      })}
      {session.validating && (
        <span className="pointer-events-none absolute end-2 top-1/2 -translate-y-1/2">
          <Loader2 aria-hidden className="size-3.5 animate-spin text-muted-foreground motion-reduce:animate-none" />
          <span className="sr-only">{messages.validating}</span>
        </span>
      )}
      {errorId && (
        // Rendered inside the cell (not a floating layer, which would join the layer stack and
        // change what Escape closes). It may be clipped by the scroll container at the very
        // bottom edge; the message is also announced and linked with aria-describedby.
        <span
          id={errorId}
          data-slot="data-table-cell-error"
          className="absolute start-0 top-full z-5 mt-1 max-w-64 rounded-sm bg-destructive px-2 py-1 text-xs font-medium text-destructive-foreground shadow-md"
        >
          {session.errors.join(". ")}
        </span>
      )}
    </div>
  );
}

/* -------------------------------------------------------------------------------------------------
 * Types re-exported for custom editors
 * -----------------------------------------------------------------------------------------------*/

export type { CellPosition as DataTableCellPosition };
