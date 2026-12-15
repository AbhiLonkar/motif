import * as React from "react";
import type { ColumnDef, Row } from "@tanstack/react-table";
import { Loader2, Redo2, Undo2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { useMessages } from "@/lib/locale";
import type {
  CellEditorConfig,
  CellEditorOption,
  CellEditorRenderProps,
  CellEditorType,
  CellValidationResult,
  CellValidator,
  MotifColumnMeta,
} from "./columns";
import type { DataTableGridEditing, GridCellState, GridCellStatus, GridCommitResult } from "./data-table-grid";

/**
 * Editing for grid mode: the controller behind `useDataTableGrid({ editing })`.
 *
 * It owns the *edited* data. Pass your rows in, build the table from `editing.data`, and the
 * controller layers optimistic saves (cell mode) or drafts (batch mode) on top, so your source
 * array is never mutated:
 *
 * ```tsx
 * const editing = useDataTableEditing({ data, columns, getRowId, onCellEdit: save });
 * const { table } = useDataTable({ data: editing.data, columns, getRowId });
 * const grid = useDataTableGrid(table, { editing });
 * ```
 *
 * - **Cell mode** (default): a commit shows the new value at once with a pending spinner, calls
 *   `onCellEdit`, and on failure rolls the value back and leaves the cell in an error state with
 *   a Retry button. Raise a toast from `onCellEditError` (registry components never depend on
 *   Toast).
 * - **Batch mode**: commits are drafts. Dirty cells are marked, a sticky bar offers Save /
 *   Discard with the count, `onSave(changes)` may return per-row errors that are mapped back to
 *   their cells, Ctrl+Z / Ctrl+Shift+Z / Ctrl+Y undo and redo, and leaving the page with unsaved
 *   drafts asks first.
 * - **Validation** runs in this order: the editor's own coercion (a number column rejects
 *   "abc"), the column's sync `validate` (the Form family's validators fit), its Standard
 *   `schema`, then `validateAsync` (aborted when the user edits again).
 */

/* -------------------------------------------------------------------------------------------------
 * Types
 * -----------------------------------------------------------------------------------------------*/

export interface DataTableCellEdit<TData> {
  rowId: string;
  columnId: string;
  value: unknown;
  previousValue: unknown;
  /** The row with the edit applied. */
  row: TData;
  /** The row before the edit. */
  original: TData;
}

export type DataTableChange<TData> =
  | { type: "update"; rowId: string; row: TData; original: TData; values: Record<string, unknown> }
  | { type: "create"; rowId: string; row: TData }
  | { type: "delete"; rowId: string; row: TData };

/**
 * What `onSave` may resolve with. A row's error is a message for the whole row (shown on its
 * first changed cell) or messages per column id.
 */
export interface DataTableSaveResult {
  rowErrors?: Record<string, string | Record<string, string | readonly string[]>>;
}

export type DataTableCellEditorRenderer<TData> = (props: CellEditorRenderProps<unknown, TData>) => React.ReactNode;

export interface DataTableEditingMessages {
  notANumber: string;
  notADate: string;
  notAnOption: string;
  tooSmall: (min: number | string) => string;
  tooLarge: (max: number | string) => string;
  tooLong: (max: number) => string;
  saved: (column: string) => string;
  saveFailed: (column: string) => string;
  unsavedChanges: (count: number) => string;
  rowsFailed: (count: number) => string;
  save: string;
  saving: string;
  discard: string;
  undo: string;
  redo: string;
  undone: string;
  redone: string;
  nothingToUndo: string;
  changesSaved: (count: number) => string;
  changesDiscarded: string;
  saveAllFailed: string;
  rowAdded: string;
  rowDeleted: string;
  addFailed: string;
  deleteFailed: string;
  barLabel: string;
  options: string;
  loadingOptions: string;
}

export const DEFAULT_DATA_TABLE_EDITING_MESSAGES: DataTableEditingMessages = {
  notANumber: "Enter a number",
  notADate: "Enter a date as YYYY-MM-DD",
  notAnOption: "Choose one of the options",
  tooSmall: (min) => `Must be at least ${min}`,
  tooLarge: (max) => `Must be at most ${max}`,
  tooLong: (max) => `Must be ${max} characters or fewer`,
  saved: (column) => `${column} saved`,
  saveFailed: (column) => `Couldn't save ${column}`,
  unsavedChanges: (count) => (count === 1 ? "1 unsaved change" : `${count} unsaved changes`),
  rowsFailed: (count) => (count === 1 ? "1 row couldn't be saved" : `${count} rows couldn't be saved`),
  save: "Save changes",
  saving: "Saving…",
  discard: "Discard",
  undo: "Undo",
  redo: "Redo",
  undone: "Change undone",
  redone: "Change redone",
  nothingToUndo: "Nothing to undo",
  changesSaved: (count) => (count === 1 ? "1 change saved" : `${count} changes saved`),
  changesDiscarded: "Changes discarded",
  saveAllFailed: "Couldn't save your changes",
  rowAdded: "Row added",
  rowDeleted: "Row deleted",
  addFailed: "Couldn't add the row",
  deleteFailed: "Couldn't delete the row",
  barLabel: "Unsaved changes",
  options: "Options",
  loadingOptions: "Loading options…",
};

export interface UseDataTableEditingOptions<TData> {
  data: TData[];
  columns: ColumnDef<TData, unknown>[];
  getRowId: (row: TData) => string;
  /** `"cell"` (default): save each commit. `"batch"`: collect drafts until Save. */
  mode?: "cell" | "batch";
  /** Cell mode: persist one edit. Reject (or throw) to roll it back. */
  onCellEdit?: (edit: DataTableCellEdit<TData>) => void | Promise<unknown>;
  /** Cell mode: a save failed (raise a toast here). */
  onCellEditError?: (error: unknown, edit: DataTableCellEdit<TData>) => void;
  /** Batch mode: persist every change. Resolve with `rowErrors` for rows that failed. */
  onSave?: (changes: DataTableChange<TData>[]) => void | DataTableSaveResult | Promise<void | DataTableSaveResult>;
  onSaveError?: (error: unknown) => void;
  /** Cell mode: persist a new row. */
  onRowAdd?: (row: TData) => void | Promise<unknown>;
  /** Cell mode: delete a row. */
  onRowDelete?: (row: TData) => void | Promise<unknown>;
  onRowError?: (error: unknown, action: "add" | "delete", row: TData) => void;
  /** Ask before deleting (open an AlertDialog and resolve with the answer). */
  confirmDelete?: (row: TData) => boolean | Promise<boolean>;
  /** Ask before discarding drafts. */
  confirmDiscard?: () => boolean | Promise<boolean>;
  /** Per-row / per-cell permission on top of each column's editor. */
  getCanEdit?: (row: TData, columnId: string) => boolean;
  /** Batch mode with invalid drafts: `"block"` Save (default) or `"keep"` (send the valid rows). */
  batchInvalid?: "block" | "keep";
  /** Batch mode: warn before leaving the page with drafts. Default true. */
  guardUnload?: boolean;
  /** Replace a built-in editor by type (pass your Select, Combobox or DatePicker here). */
  editors?: Partial<Record<CellEditorType, DataTableCellEditorRenderer<TData>>>;
  /** Undo history size. Default 100. */
  historyLimit?: number;
  messages?: Partial<DataTableEditingMessages>;
}

export interface DataTableRowCommitResult {
  ok: boolean;
  errors: Record<string, string[]>;
}

export interface DataTableEditing<TData> extends DataTableGridEditing<TData> {
  /** Your data with optimistic saves and drafts applied. Build the table from this. */
  data: TData[];
  dirtyCount: number;
  isDirty: boolean;
  isSaving: boolean;
  /** Rows whose last batch save failed. */
  errorCount: number;
  canUndo: boolean;
  canRedo: boolean;
  save: () => Promise<boolean>;
  discard: () => Promise<boolean>;
  /** Add a row; returns its id. Focus it with `grid.focusCell(id, undefined, { edit: true })`. */
  addRow: (row: TData, options?: { position?: "start" | "end" }) => string;
  /** Delete a row (after `confirmDelete`). Resolves with whether it was deleted. */
  deleteRow: (rowId: string) => Promise<boolean>;
  /** Validate and commit several columns of one row at once (the card layout's edit sheet). */
  commitRow: (rowId: string, values: Record<string, unknown>) => Promise<DataTableRowCommitResult>;
  /** Column ids this row may edit, in column order. */
  getEditableColumnIds: (row: TData) => string[];
  /** The row's pending state: a draft add / delete, or a save in flight. */
  getRowState: (rowId: string) => "added" | "deleted" | "pending" | undefined;
  /** Validate one value without committing it (sync, then schema and async). */
  validate: (row: TData, columnId: string, value: unknown, signal?: AbortSignal) => Promise<{ value: unknown; errors: string[] }>;
  getColumnLabel: (columnId: string) => string;
}

/* -------------------------------------------------------------------------------------------------
 * Internal state
 * -----------------------------------------------------------------------------------------------*/

interface RowPatch<TData> {
  /** The source row the values apply to; a saved patch is dropped when the source changes. */
  base: TData;
  values: Record<string, unknown>;
}

type ChangeStatus = "draft" | "pending" | "committed";

interface AddedRow<TData> {
  row: TData;
  position: "start" | "end";
  status: ChangeStatus;
}

interface CellEntry {
  status: GridCellStatus;
  errors: string[];
  /** The value to retry with (cell mode). */
  value?: unknown;
}

type HistoryEntry<TData> =
  | { kind: "edit"; rowId: string; columnId: string; before: { has: boolean; value: unknown }; after: unknown }
  | { kind: "add"; added: AddedRow<TData> }
  | { kind: "delete"; rowId: string };

interface EditingState<TData> {
  /** Cell mode saves (pending or done), and batch rows after a successful save. */
  saved: Record<string, RowPatch<TData>>;
  /** Batch drafts. Kept even when the source row changes: drafts are the user's work. */
  drafts: Record<string, RowPatch<TData>>;
  added: AddedRow<TData>[];
  deleted: Record<string, ChangeStatus>;
  cells: Record<string, CellEntry>;
  past: HistoryEntry<TData>[];
  future: HistoryEntry<TData>[];
}

const cellKey = (rowId: string, columnId: string) => `${rowId}\u0000${columnId}`;

function emptyState<TData>(): EditingState<TData> {
  return { saved: {}, drafts: {}, added: [], deleted: {}, cells: {}, past: [], future: [] };
}

function toErrors(result: CellValidationResult): string[] {
  if (!result) return [];
  if (typeof result === "string") return [result];
  return result.filter((message): message is string => Boolean(message));
}

function isBlank(value: unknown) {
  return value === undefined || value === null || value === "";
}

function sameValue(a: unknown, b: unknown) {
  if (isBlank(a) && isBlank(b)) return true;
  if (a instanceof Date && b instanceof Date) return a.getTime() === b.getTime();
  return Object.is(a, b);
}

function errorMessage(error: unknown, fallback: string) {
  if (error instanceof Error && error.message) return error.message;
  if (typeof error === "string" && error) return error;
  return fallback;
}

/** Column id → meta, walking group columns; ids resolved the way TanStack resolves them. */
function collectColumns<TData>(columns: ColumnDef<TData, unknown>[]) {
  const metas = new Map<string, MotifColumnMeta>();
  const walk = (defs: ColumnDef<TData, unknown>[]) => {
    for (const def of defs) {
      const nested = (def as { columns?: ColumnDef<TData, unknown>[] }).columns;
      if (nested) walk(nested);
      const accessorKey = (def as { accessorKey?: unknown }).accessorKey;
      const id =
        def.id ??
        (typeof accessorKey === "string" ? accessorKey.replace(".", "_") : undefined) ??
        (typeof def.header === "string" ? def.header : undefined);
      if (id) metas.set(id, (def.meta ?? {}) as MotifColumnMeta);
    }
  };
  walk(columns);
  return metas;
}

function defaultSetValue<TData>(row: TData, columnId: string, value: unknown): TData {
  return { ...(row as object), [columnId]: value } as TData;
}

/** Writes edited values into a row through each column's `setValue` (immutable). */
function applyValuesWith<TData>(metas: Map<string, MotifColumnMeta>, row: TData, values: Record<string, unknown>): TData {
  let next = row;
  for (const columnId of Object.keys(values)) {
    const setValue = metas.get(columnId)?.editor?.setValue;
    next = setValue ? (setValue(next, values[columnId]) as TData) : defaultSetValue(next, columnId, values[columnId]);
  }
  return next;
}

/** A pasted / typed number: "1 234,5" is ambiguous, so only `,` thousands separators are dropped. */
function parseNumberText(text: string): number | null | undefined {
  const trimmed = text.trim().replace(/[\s_]/g, "");
  if (trimmed === "") return null;
  const plain = /^[-+]?\d{1,3}(,\d{3})+(\.\d+)?$/.test(trimmed) ? trimmed.replace(/,/g, "") : trimmed;
  const number = Number(plain);
  return Number.isFinite(number) ? number : undefined;
}

function isISODate(text: string) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text);
  if (!match) return false;
  const month = Number(match[2]);
  const day = Number(match[3]);
  const year = Number(match[1]);
  const days = [31, year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0) ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  return month >= 1 && month <= 12 && day >= 1 && day <= (days[month - 1] ?? 31);
}

function matchOption(options: readonly CellEditorOption[] | undefined, text: string) {
  const needle = text.trim().toLocaleLowerCase();
  return options?.find(
    (option) => option.value.toLocaleLowerCase() === needle || option.label.toLocaleLowerCase() === needle,
  );
}

/**
 * The editor's own coercion: what any value of this editor type must satisfy before the
 * column's validators run. Returns the typed value or one error.
 */
function coerceValue(
  config: CellEditorConfig<unknown>,
  value: unknown,
  messages: DataTableEditingMessages,
): { value: unknown; error?: string } {
  switch (config.type) {
    case "number": {
      const number = typeof value === "number" ? value : isBlank(value) ? null : parseNumberText(String(value));
      if (number === undefined || (typeof number === "number" && !Number.isFinite(number))) {
        return { value, error: messages.notANumber };
      }
      if (number !== null && config.min !== undefined && number < config.min) return { value: number, error: messages.tooSmall(config.min) };
      if (number !== null && config.max !== undefined && number > config.max) return { value: number, error: messages.tooLarge(config.max) };
      return { value: number };
    }
    case "date": {
      if (isBlank(value)) return { value: null };
      const text = String(value);
      if (!isISODate(text)) return { value, error: messages.notADate };
      if (config.min && text < config.min) return { value: text, error: messages.tooSmall(config.min) };
      if (config.max && text > config.max) return { value: text, error: messages.tooLarge(config.max) };
      return { value: text };
    }
    case "select": {
      if (isBlank(value)) return { value: null };
      const option = matchOption(config.options, String(value));
      return option ? { value: option.value } : { value, error: messages.notAnOption };
    }
    case "combobox": {
      if (isBlank(value)) return { value: null };
      const option = matchOption(config.options, String(value));
      if (option) return { value: option.value };
      // Async options can't be checked synchronously: accept text the server will validate.
      if (config.freeSolo || config.loadOptions) return { value: String(value) };
      return { value, error: messages.notAnOption };
    }
    case "text": {
      const text = isBlank(value) ? "" : String(value);
      if (config.maxLength !== undefined && text.length > config.maxLength) return { value: text, error: messages.tooLong(config.maxLength) };
      return { value: text };
    }
    case "boolean":
      return { value: value === true || value === "true" };
    default:
      return { value };
  }
}

/** Pasted text → a value, per editor type. */
function parsePasteText(
  config: CellEditorConfig<unknown>,
  text: string,
  messages: DataTableEditingMessages,
): { ok: true; value: unknown } | { ok: false; error: string } {
  if (config.parse) return { ok: true, value: config.parse(text) };
  if (config.type === "boolean") {
    const word = text.trim().toLocaleLowerCase();
    if (["true", "yes", "1", "y", "on", "✓"].includes(word)) return { ok: true, value: true };
    if (["false", "no", "0", "n", "off", ""].includes(word)) return { ok: true, value: false };
    return { ok: false, error: messages.notAnOption };
  }
  const coerced = coerceValue(config, text.trim(), messages);
  return coerced.error ? { ok: false, error: coerced.error } : { ok: true, value: coerced.value };
}

/* -------------------------------------------------------------------------------------------------
 * Hook
 * -----------------------------------------------------------------------------------------------*/

export function useDataTableEditing<TData>({
  data,
  columns,
  getRowId,
  mode = "cell",
  onCellEdit,
  onCellEditError,
  onSave,
  onSaveError,
  onRowAdd,
  onRowDelete,
  onRowError,
  confirmDelete,
  confirmDiscard,
  getCanEdit,
  batchInvalid = "block",
  guardUnload = true,
  editors,
  historyLimit = 100,
  messages: messagesProp,
}: UseDataTableEditingOptions<TData>): DataTableEditing<TData> {
  const messages = useMessages(DEFAULT_DATA_TABLE_EDITING_MESSAGES, messagesProp);
  const [state, setState] = React.useState<EditingState<TData>>(emptyState);
  const [isSaving, setIsSaving] = React.useState(false);
  const [announcement, setAnnouncement] = React.useState("");
  /** Latest save run per cell: an older save's result never overwrites a newer edit. */
  const cellRuns = React.useRef(new Map<string, number>());
  const runCounter = React.useRef(0);
  const validators = React.useRef(new Map<string, AbortController>());

  const metas = collectColumns(columns);
  const columnOrder = Array.from(metas.keys());
  const getMeta = (columnId: string) => metas.get(columnId) ?? {};
  const getEditor = (columnId: string) => getMeta(columnId).editor;
  const getColumnLabel = (columnId: string) => getMeta(columnId).label ?? columnId;

  const announce = (message: string) =>
    setAnnouncement((previous) => (previous === message ? `${message}​` : message));

  const applyValues = (row: TData, values: Record<string, unknown>) => applyValuesWith(metas, row, values);

  /* ---- the edited data ---- */
  const sourceById = new Map<string, TData>();
  for (const row of data) sourceById.set(getRowId(row), row);
  for (const added of state.added) {
    const id = getRowId(added.row);
    if (!sourceById.has(id)) sourceById.set(id, added.row);
  }

  // Memoized because TanStack recomputes every row model when `data` changes identity — which
  // is also why `data`, `columns` and `getRowId` should be stable (module-level or memoized).
  const edited = React.useMemo(() => {
    const columnMetas = collectColumns(columns);
    const applyValues = (row: TData, values: Record<string, unknown>) => applyValuesWith(columnMetas, row, values);
    const present = new Set<string>();
    const patch = (row: TData, id: string) => {
      let next = row;
      const saved = state.saved[id];
      if (saved && saved.base === row) next = applyValues(next, saved.values);
      const draft = state.drafts[id];
      if (draft) next = applyValues(next, draft.values);
      return next;
    };
    const out: TData[] = [];
    for (const row of data) {
      const id = getRowId(row);
      present.add(id);
      if (state.deleted[id]) continue;
      out.push(patch(row, id));
    }
    // Added rows show until the source contains them (then the source's copy wins).
    const start: TData[] = [];
    for (const added of state.added) {
      const id = getRowId(added.row);
      if (present.has(id) || state.deleted[id]) continue;
      (added.position === "start" ? start : out).push(patch(added.row, id));
    }
    return start.length > 0 ? [...start, ...out] : out;
  }, [data, state.saved, state.drafts, state.added, state.deleted, columns, getRowId]);

  const editedById = new Map<string, TData>();
  for (const row of edited) editedById.set(getRowId(row), row);

  /* ---- counts ---- */
  let draftCells = 0;
  for (const id of Object.keys(state.drafts)) draftCells += Object.keys(state.drafts[id]?.values ?? {}).length;
  const draftAdds = state.added.filter((added) => added.status === "draft").length;
  const draftDeletes = Object.values(state.deleted).filter((status) => status === "draft").length;
  const dirtyCount = mode === "batch" ? draftCells + draftAdds + draftDeletes : 0;
  const errorRows = new Set<string>();
  for (const key of Object.keys(state.cells)) {
    const entry = state.cells[key];
    if (entry && (entry.status === "invalid" || entry.status === "error")) errorRows.add(key.split("\u0000")[0] ?? "");
  }

  /* ---- unsaved-changes guard ---- */
  const guardActive = mode === "batch" && guardUnload && dirtyCount > 0;
  React.useEffect(() => {
    if (!guardActive) return;
    const onBeforeUnload = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, [guardActive]);

  /* ---- permissions ---- */
  const canEditRow = (original: TData, rowId: string, columnId: string) => {
    const config = getEditor(columnId);
    if (!config) return false;
    if (state.deleted[rowId]) return false;
    if (config.getCanEdit && !config.getCanEdit(original)) return false;
    if (getCanEdit && !getCanEdit(original, columnId)) return false;
    return true;
  };

  /* ---- validation ---- */
  const validateSyncValue = (original: TData, columnId: string, raw: unknown) => {
    const config = getEditor(columnId);
    if (!config) return { value: raw, errors: [] as string[] };
    const coerced = coerceValue(config, raw, messages);
    if (coerced.error) return { value: coerced.value, errors: [coerced.error] };
    const meta = getMeta(columnId);
    const list: readonly CellValidator[] = meta.validate
      ? Array.isArray(meta.validate)
        ? (meta.validate as readonly CellValidator[])
        : [meta.validate as CellValidator]
      : [];
    const errors: string[] = [];
    for (const validator of list) {
      errors.push(...toErrors(validator(coerced.value, original)));
      if (errors.length > 0) break;
    }
    return { value: coerced.value, errors };
  };

  const validate = async (original: TData, columnId: string, raw: unknown, signal?: AbortSignal) => {
    const sync = validateSyncValue(original, columnId, raw);
    if (sync.errors.length > 0) return sync;
    const meta = getMeta(columnId);
    let value = sync.value;
    if (meta.schema) {
      const result = await meta.schema["~standard"].validate(value);
      if (result.issues?.length) return { value, errors: result.issues.map((issue) => issue.message) };
      if ("value" in result && result.value !== undefined) value = result.value;
    }
    if (meta.validateAsync) {
      const errors = toErrors(await meta.validateAsync(value, { signal: signal ?? new AbortController().signal, row: original }));
      if (errors.length > 0) return { value, errors };
    }
    return { value, errors: [] as string[] };
  };

  /* ---- applying ---- */
  const setPatch = (
    patches: Record<string, RowPatch<TData>>,
    rowId: string,
    base: TData,
    columnId: string,
    value: unknown,
    keepBase: boolean,
  ) => {
    const current = patches[rowId];
    const values = current && (keepBase || current.base === base) ? { ...current.values, [columnId]: value } : { [columnId]: value };
    return { ...patches, [rowId]: { base: keepBase && current ? current.base : base, values } };
  };

  const withoutValue = (patches: Record<string, RowPatch<TData>>, rowId: string, columnId: string) => {
    const current = patches[rowId];
    if (!current || !(columnId in current.values)) return patches;
    const values = { ...current.values };
    delete values[columnId];
    const next = { ...patches };
    if (Object.keys(values).length === 0) delete next[rowId];
    else next[rowId] = { ...current, values };
    return next;
  };

  const withoutCell = (cells: Record<string, CellEntry>, key: string) => {
    if (!(key in cells)) return cells;
    const next = { ...cells };
    delete next[key];
    return next;
  };

  const saveCell = (rowId: string, columnId: string, value: unknown, previousValue: unknown) => {
    const base = sourceById.get(rowId);
    const original = editedById.get(rowId) ?? base;
    if (!base || !original) return;
    const key = cellKey(rowId, columnId);
    const run = ++runCounter.current;
    cellRuns.current.set(key, run);
    const edit: DataTableCellEdit<TData> = {
      rowId,
      columnId,
      value,
      previousValue,
      row: applyValues(original, { [columnId]: value }),
      original,
    };
    setState((s) => ({
      ...s,
      saved: setPatch(s.saved, rowId, base, columnId, value, false),
      cells: { ...s.cells, [key]: { status: "pending", errors: [], value } },
    }));
    Promise.resolve()
      .then(() => onCellEdit?.(edit))
      .then(
        () => {
          if (cellRuns.current.get(key) !== run) return;
          cellRuns.current.delete(key);
          setState((s) => ({ ...s, cells: withoutCell(s.cells, key) }));
          announce(messages.saved(getColumnLabel(columnId)));
        },
        (error: unknown) => {
          if (cellRuns.current.get(key) !== run) return;
          cellRuns.current.delete(key);
          // Roll back to the value before this edit, and keep it for Retry.
          setState((s) => ({
            ...s,
            saved: withoutValue(s.saved, rowId, columnId),
            cells: {
              ...s.cells,
              [key]: { status: "error", errors: [errorMessage(error, messages.saveFailed(getColumnLabel(columnId)))], value },
            },
          }));
          announce(messages.saveFailed(getColumnLabel(columnId)));
          onCellEditError?.(error, edit);
        },
      );
  };

  const applyDraft = (rowId: string, columnId: string, value: unknown) => {
    const base = sourceById.get(rowId);
    if (!base) return;
    const key = cellKey(rowId, columnId);
    setState((s) => {
      const current = s.drafts[rowId];
      const before = current && columnId in current.values ? { has: true, value: current.values[columnId] } : { has: false, value: undefined };
      // Editing back to the source value removes the draft instead of storing a no-op change.
      const drafts = sameValue((base as Record<string, unknown>)[columnId], value)
        ? withoutValue(s.drafts, rowId, columnId)
        : setPatch(s.drafts, rowId, base, columnId, value, true);
      const entry: HistoryEntry<TData> = { kind: "edit", rowId, columnId, before, after: value };
      return {
        ...s,
        drafts,
        cells: withoutCell(s.cells, key),
        past: [...s.past, entry].slice(-historyLimit),
        future: [],
      };
    });
  };

  const commitValue = (rowId: string, columnId: string, value: unknown, current: unknown) => {
    if (mode === "batch") {
      applyDraft(rowId, columnId, value);
      return;
    }
    if (sameValue(current, value)) {
      // Nothing changed: clear a stale error, don't save.
      setState((s) => ({ ...s, cells: withoutCell(s.cells, cellKey(rowId, columnId)) }));
      return;
    }
    saveCell(rowId, columnId, value, current);
  };

  const commit = async (row: Row<TData>, columnId: string, raw: unknown): Promise<GridCommitResult> => {
    const key = cellKey(row.id, columnId);
    validators.current.get(key)?.abort();
    const controller = new AbortController();
    validators.current.set(key, controller);
    try {
      const result = await validate(row.original, columnId, raw, controller.signal);
      if (controller.signal.aborted) return { ok: false, errors: [] };
      if (result.errors.length > 0) return { ok: false, errors: result.errors };
      commitValue(row.id, columnId, result.value, row.getValue(columnId));
      return { ok: true };
    } catch (error) {
      if (controller.signal.aborted || (error instanceof DOMException && error.name === "AbortError")) {
        return { ok: false, errors: [] };
      }
      return { ok: false, errors: [errorMessage(error, messages.saveFailed(getColumnLabel(columnId)))] };
    } finally {
      if (validators.current.get(key) === controller) validators.current.delete(key);
    }
  };

  const commitRow = async (rowId: string, values: Record<string, unknown>): Promise<DataTableRowCommitResult> => {
    const original = editedById.get(rowId);
    if (!original) return { ok: false, errors: {} };
    const errors: Record<string, string[]> = {};
    const resolved: Record<string, unknown> = {};
    for (const columnId of Object.keys(values)) {
      if (!canEditRow(original, rowId, columnId)) continue;
      const result = await validate(original, columnId, values[columnId]);
      if (result.errors.length > 0) errors[columnId] = result.errors;
      else resolved[columnId] = result.value;
    }
    if (Object.keys(errors).length > 0) return { ok: false, errors };
    for (const columnId of Object.keys(resolved)) {
      commitValue(rowId, columnId, resolved[columnId], (original as Record<string, unknown>)[columnId]);
    }
    return { ok: true, errors: {} };
  };

  /* ---- undo / redo (batch drafts) ---- */
  const undoOrRedo = (direction: "undo" | "redo") => {
    if (mode !== "batch") return false;
    const stack = direction === "undo" ? state.past : state.future;
    const entry = stack[stack.length - 1];
    if (!entry) {
      if (direction === "undo") announce(messages.nothingToUndo);
      return false;
    }
    setState((s) => {
      const from = direction === "undo" ? s.past : s.future;
      const top = from[from.length - 1];
      if (!top) return s;
      let next: EditingState<TData> = { ...s };
      if (top.kind === "edit") {
        const base = sourceById.get(top.rowId);
        const target = direction === "undo" ? top.before : { has: true, value: top.after };
        if (base) {
          next.drafts = target.has
            ? setPatch(s.drafts, top.rowId, base, top.columnId, target.value, true)
            : withoutValue(s.drafts, top.rowId, top.columnId);
        }
        next.cells = withoutCell(s.cells, cellKey(top.rowId, top.columnId));
      } else if (top.kind === "add") {
        next.added =
          direction === "undo" ? s.added.filter((added) => added !== top.added) : [...s.added, top.added];
      } else {
        const deleted = { ...s.deleted };
        if (direction === "undo") delete deleted[top.rowId];
        else deleted[top.rowId] = "draft";
        next.deleted = deleted;
      }
      next =
        direction === "undo"
          ? { ...next, past: from.slice(0, -1), future: [...s.future, top] }
          : { ...next, future: from.slice(0, -1), past: [...s.past, top] };
      return next;
    });
    announce(direction === "undo" ? messages.undone : messages.redone);
    return true;
  };

  /* ---- batch save / discard ---- */
  const buildChanges = (): DataTableChange<TData>[] => {
    const changes: DataTableChange<TData>[] = [];
    for (const added of state.added) {
      if (added.status !== "draft") continue;
      const id = getRowId(added.row);
      if (state.deleted[id]) continue;
      changes.push({ type: "create", rowId: id, row: editedById.get(id) ?? added.row });
    }
    for (const rowId of Object.keys(state.drafts)) {
      const patch = state.drafts[rowId];
      if (!patch || state.deleted[rowId]) continue;
      if (state.added.some((added) => added.status === "draft" && getRowId(added.row) === rowId)) continue;
      changes.push({
        type: "update",
        rowId,
        row: editedById.get(rowId) ?? applyValues(patch.base, patch.values),
        original: sourceById.get(rowId) ?? patch.base,
        values: patch.values,
      });
    }
    for (const rowId of Object.keys(state.deleted)) {
      if (state.deleted[rowId] !== "draft") continue;
      const row = sourceById.get(rowId);
      if (row && !state.added.some((added) => added.status === "draft" && getRowId(added.row) === rowId)) {
        changes.push({ type: "delete", rowId, row });
      }
    }
    return changes;
  };

  const save = async () => {
    if (mode !== "batch" || isSaving || dirtyCount === 0) return false;
    // Re-validate every draft: a rule may depend on other columns that changed since.
    const cellErrors: Record<string, CellEntry> = {};
    for (const rowId of Object.keys(state.drafts)) {
      const patch = state.drafts[rowId];
      const row = editedById.get(rowId);
      if (!patch || !row) continue;
      for (const columnId of Object.keys(patch.values)) {
        const { errors } = validateSyncValue(row, columnId, patch.values[columnId]);
        if (errors.length > 0) cellErrors[cellKey(rowId, columnId)] = { status: "invalid", errors };
      }
    }
    const invalidRows = new Set(Object.keys(cellErrors).map((key) => key.split("\u0000")[0] ?? ""));
    if (invalidRows.size > 0 && batchInvalid === "block") {
      setState((s) => ({ ...s, cells: { ...s.cells, ...cellErrors } }));
      announce(messages.rowsFailed(invalidRows.size));
      return false;
    }
    const changes = buildChanges().filter((change) => !invalidRows.has(change.rowId));
    setIsSaving(true);
    try {
      const result = (await onSave?.(changes)) as DataTableSaveResult | undefined;
      const rowErrors = result?.rowErrors ?? {};
      const failed = new Set(Object.keys(rowErrors));
      for (const id of invalidRows) failed.add(id);
      setState((s) => {
        const next: EditingState<TData> = { ...s, drafts: { ...s.drafts }, saved: { ...s.saved }, cells: { ...cellErrors } };
        for (const change of changes) {
          if (failed.has(change.rowId)) continue;
          if (change.type === "update") {
            // Keep showing the saved values until the source row is replaced.
            const base = sourceById.get(change.rowId);
            const patch = s.drafts[change.rowId];
            if (base && patch) next.saved[change.rowId] = { base, values: patch.values };
            delete next.drafts[change.rowId];
          }
        }
        next.added = s.added.map((added) =>
          added.status === "draft" && !failed.has(getRowId(added.row)) ? { ...added, status: "committed" as const } : added,
        );
        const deleted = { ...s.deleted };
        for (const rowId of Object.keys(deleted)) {
          if (deleted[rowId] === "draft" && !failed.has(rowId)) deleted[rowId] = "committed";
        }
        next.deleted = deleted;
        for (const rowId of Object.keys(rowErrors)) {
          const error = rowErrors[rowId];
          const changed = Object.keys(s.drafts[rowId]?.values ?? {});
          if (typeof error === "string") {
            const columnId = changed[0] ?? columnOrder.find((id) => getEditor(id)) ?? "";
            next.cells[cellKey(rowId, columnId)] = { status: "invalid", errors: [error] };
          } else if (error) {
            for (const columnId of Object.keys(error)) {
              const messagesForCell = error[columnId];
              next.cells[cellKey(rowId, columnId)] = {
                status: "invalid",
                errors: typeof messagesForCell === "string" ? [messagesForCell] : [...(messagesForCell ?? [])],
              };
            }
          }
        }
        // Saved changes can't be undone locally: clear the history.
        next.past = [];
        next.future = [];
        return next;
      });
      const saved = changes.filter((change) => !failed.has(change.rowId)).length;
      announce(failed.size > 0 ? messages.rowsFailed(failed.size) : messages.changesSaved(saved));
      return failed.size === 0;
    } catch (error) {
      announce(messages.saveAllFailed);
      onSaveError?.(error);
      return false;
    } finally {
      setIsSaving(false);
    }
  };

  const discard = async () => {
    if (dirtyCount === 0 && errorRows.size === 0) return true;
    if (confirmDiscard && !(await confirmDiscard())) return false;
    setState((s) => ({
      ...s,
      drafts: {},
      added: s.added.filter((added) => added.status !== "draft"),
      deleted: Object.fromEntries(Object.entries(s.deleted).filter(([, status]) => status !== "draft")),
      cells: {},
      past: [],
      future: [],
    }));
    announce(messages.changesDiscarded);
    return true;
  };

  /* ---- rows ---- */
  const addRow = (row: TData, { position = "end" }: { position?: "start" | "end" } = {}) => {
    const id = getRowId(row);
    const added: AddedRow<TData> = { row, position, status: mode === "batch" ? "draft" : "pending" };
    setState((s) => ({
      ...s,
      added: [...s.added, added],
      past: mode === "batch" ? [...s.past, { kind: "add" as const, added }].slice(-historyLimit) : s.past,
      future: mode === "batch" ? [] : s.future,
    }));
    announce(messages.rowAdded);
    if (mode === "cell") {
      Promise.resolve()
        .then(() => onRowAdd?.(row))
        .then(
          () => setState((s) => ({ ...s, added: s.added.map((a) => (a === added ? { ...a, status: "committed" as const } : a)) })),
          (error: unknown) => {
            setState((s) => ({ ...s, added: s.added.filter((a) => a !== added) }));
            announce(messages.addFailed);
            onRowError?.(error, "add", row);
          },
        );
    }
    return id;
  };

  const deleteRow = async (rowId: string) => {
    const row = editedById.get(rowId);
    if (!row) return false;
    if (confirmDelete && !(await confirmDelete(row))) return false;
    const draftAdded = state.added.find((added) => added.status === "draft" && getRowId(added.row) === rowId);
    if (mode === "batch") {
      setState((s) =>
        draftAdded
          ? { ...s, added: s.added.filter((added) => added !== draftAdded), drafts: withoutRow(s.drafts, rowId), future: [] }
          : {
              ...s,
              deleted: { ...s.deleted, [rowId]: "draft" },
              past: [...s.past, { kind: "delete" as const, rowId }].slice(-historyLimit),
              future: [],
            },
      );
      announce(messages.rowDeleted);
      return true;
    }
    setState((s) => ({ ...s, deleted: { ...s.deleted, [rowId]: "pending" } }));
    try {
      await onRowDelete?.(row);
      setState((s) => ({ ...s, deleted: { ...s.deleted, [rowId]: "committed" } }));
      announce(messages.rowDeleted);
      return true;
    } catch (error) {
      setState((s) => {
        const deleted = { ...s.deleted };
        delete deleted[rowId];
        return { ...s, deleted };
      });
      announce(messages.deleteFailed);
      onRowError?.(error, "delete", row);
      return false;
    }
  };

  /* ---- grid contract ---- */
  const getCellState = (rowId: string, columnId: string): GridCellState | undefined => {
    const entry = state.cells[cellKey(rowId, columnId)];
    if (entry) return { status: entry.status, errors: entry.errors };
    if (mode === "batch" && state.drafts[rowId] && columnId in (state.drafts[rowId]?.values ?? {})) {
      return { status: "dirty", errors: [] };
    }
    const added = state.added.find((a) => a.status === "draft" && getRowId(a.row) === rowId);
    if (added && getEditor(columnId)) return { status: "dirty", errors: [] };
    return undefined;
  };

  const renderEditor = (props: CellEditorRenderProps<unknown, TData>) => {
    const custom = editors?.[props.config.type];
    if (custom) return custom(props);
    if (props.config.type === "custom") return props.config.render(props);
    return <DefaultCellEditor {...props} messages={messages} />;
  };

  const renderBar = () => {
    if (mode !== "batch" || (dirtyCount === 0 && errorRows.size === 0 && !isSaving)) return null;
    return (
      <DataTableBatchBar
        count={dirtyCount}
        errorCount={errorRows.size}
        saving={isSaving}
        canUndo={state.past.length > 0}
        canRedo={state.future.length > 0}
        onSave={() => void save()}
        onDiscard={() => void discard()}
        onUndo={() => undoOrRedo("undo")}
        onRedo={() => undoOrRedo("redo")}
        messages={messages}
      />
    );
  };

  return {
    mode,
    data: edited,
    getEditor,
    canEdit: (row, columnId) => !row.getIsGrouped() && canEditRow(row.original, row.id, columnId),
    renderEditor,
    validateSync: (row, columnId, value) => validateSyncValue(row.original, columnId, value).errors,
    commit,
    getCellState,
    retry: (rowId, columnId) => {
      const entry = state.cells[cellKey(rowId, columnId)];
      if (entry && entry.status === "error" && "value" in entry) {
        saveCell(rowId, columnId, entry.value, (editedById.get(rowId) as Record<string, unknown> | undefined)?.[columnId]);
      }
    },
    parsePaste: (columnId, text) => {
      const config = getEditor(columnId);
      return config ? parsePasteText(config, text, messages) : { ok: false, error: messages.notAnOption };
    },
    undo: () => undoOrRedo("undo"),
    redo: () => undoOrRedo("redo"),
    renderBar,
    announcement,
    dirtyCount,
    isDirty: dirtyCount > 0,
    isSaving,
    errorCount: errorRows.size,
    canUndo: mode === "batch" && state.past.length > 0,
    canRedo: mode === "batch" && state.future.length > 0,
    save,
    discard,
    addRow,
    deleteRow,
    commitRow,
    getEditableColumnIds: (row) => {
      const id = getRowId(row);
      return columnOrder.filter((columnId) => canEditRow(row, id, columnId));
    },
    getRowState: (rowId) => {
      if (state.deleted[rowId] === "draft") return "deleted";
      if (state.deleted[rowId] === "pending") return "pending";
      const added = state.added.find((a) => getRowId(a.row) === rowId);
      if (added?.status === "draft") return "added";
      if (added?.status === "pending") return "pending";
      return undefined;
    },
    validate,
    getColumnLabel,
  };
}

function withoutRow<TData>(patches: Record<string, RowPatch<TData>>, rowId: string) {
  if (!(rowId in patches)) return patches;
  const next = { ...patches };
  delete next[rowId];
  return next;
}

/* -------------------------------------------------------------------------------------------------
 * Batch bar
 * -----------------------------------------------------------------------------------------------*/

interface DataTableBatchBarProps {
  count: number;
  errorCount: number;
  saving: boolean;
  canUndo: boolean;
  canRedo: boolean;
  onSave: () => void;
  onDiscard: () => void;
  onUndo: () => void;
  onRedo: () => void;
  messages: DataTableEditingMessages;
}

const barButton =
  "inline-flex h-8 items-center justify-center gap-1.5 rounded-md px-3 text-sm font-medium transition-colors duration-motion-fast focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background disabled:pointer-events-none disabled:opacity-50";

/** The sticky Save / Discard bar of batch mode. A labelled region, reachable by Tab. */
export function DataTableBatchBar({
  count,
  errorCount,
  saving,
  canUndo,
  canRedo,
  onSave,
  onDiscard,
  onUndo,
  onRedo,
  messages,
}: DataTableBatchBarProps) {
  return (
    <div
      role="region"
      aria-label={messages.barLabel}
      data-slot="data-table-batch-bar"
      data-state={saving ? "saving" : errorCount > 0 ? "error" : "dirty"}
      className="sticky bottom-0 z-(--z-sticky,1100) mt-2 flex flex-wrap items-center gap-2 rounded-lg border border-border bg-popover px-3 py-2 text-popover-foreground shadow-lg"
    >
      <p className="min-w-0 flex-1 text-sm">
        <span className="font-medium">{messages.unsavedChanges(count)}</span>
        {errorCount > 0 && <span className="ms-2 text-destructive">{messages.rowsFailed(errorCount)}</span>}
      </p>
      <button
        type="button"
        onClick={onUndo}
        disabled={!canUndo || saving}
        aria-label={messages.undo}
        aria-keyshortcuts="Control+Z Meta+Z"
        className={cn(barButton, "w-8 px-0 hover:bg-accent hover:text-accent-foreground")}
      >
        <Undo2 aria-hidden className="size-4 rtl:-scale-x-100" />
      </button>
      <button
        type="button"
        onClick={onRedo}
        disabled={!canRedo || saving}
        aria-label={messages.redo}
        aria-keyshortcuts="Control+Shift+Z Control+Y Meta+Shift+Z"
        className={cn(barButton, "w-8 px-0 hover:bg-accent hover:text-accent-foreground")}
      >
        <Redo2 aria-hidden className="size-4 rtl:-scale-x-100" />
      </button>
      <button
        type="button"
        onClick={onDiscard}
        disabled={saving}
        className={cn(barButton, "border border-border hover:bg-accent hover:text-accent-foreground")}
      >
        {messages.discard}
      </button>
      <button
        type="button"
        onClick={onSave}
        aria-disabled={saving || count === 0 || undefined}
        aria-busy={saving || undefined}
        className={cn(barButton, "bg-primary text-primary-foreground hover:bg-primary/90 aria-disabled:opacity-60")}
      >
        {saving && <Loader2 aria-hidden className="size-4 animate-spin motion-reduce:animate-none" />}
        {saving ? messages.saving : messages.save}
      </button>
    </div>
  );
}

/* -------------------------------------------------------------------------------------------------
 * Built-in editors (native elements: small, accessible, no other family needed)
 * -----------------------------------------------------------------------------------------------*/

const editorInput =
  "h-full min-h-10 w-full min-w-0 rounded-none border-0 bg-background px-3 py-2 text-sm text-foreground outline-none placeholder:text-muted-foreground aria-invalid:bg-destructive/5";

function toText(value: unknown) {
  return value === undefined || value === null ? "" : String(value);
}

function DefaultCellEditor<TData>({
  value,
  onChange,
  commit,
  label,
  invalid,
  errorId,
  config,
  autoFocus,
  startedByTyping,
  messages,
}: CellEditorRenderProps<unknown, TData> & { messages: DataTableEditingMessages }) {
  const common = {
    "aria-label": label,
    "aria-invalid": invalid || undefined,
    "aria-describedby": errorId,
    "aria-errormessage": invalid ? errorId : undefined,
    autoFocus,
    "data-slot": "data-table-cell-input",
  };
  // Typing into a cell replaces its content: the caret goes after the typed character;
  // Enter / F2 selects the existing text so typing replaces it and arrows can refine it.
  const placeCaret = (event: React.FocusEvent<HTMLInputElement>) => {
    const input = event.currentTarget;
    if (startedByTyping) input.setSelectionRange(input.value.length, input.value.length);
    else input.select();
  };

  switch (config.type) {
    case "text":
      return (
        <input
          {...common}
          type="text"
          value={toText(value)}
          maxLength={config.maxLength}
          placeholder={config.placeholder}
          onChange={(event) => onChange(event.target.value)}
          onFocus={placeCaret}
          className={editorInput}
        />
      );
    case "number":
      // type="text" + inputMode: the draft may hold a half-typed "1." and the caret is placeable.
      return (
        <input
          {...common}
          type="text"
          inputMode="decimal"
          value={toText(value)}
          onChange={(event) => onChange(event.target.value)}
          onFocus={placeCaret}
          className={cn(editorInput, "text-end tabular-nums")}
        />
      );
    case "select":
      return (
        <select
          {...common}
          value={toText(value)}
          onChange={(event) => onChange(event.target.value)}
          className={cn(editorInput, "pe-8")}
        >
          {isBlank(value) && <option value="" />}
          {config.options.map((option) => (
            <option key={option.value} value={option.value} disabled={option.disabled}>
              {option.label}
            </option>
          ))}
        </select>
      );
    case "date":
      return (
        <input
          {...common}
          type="date"
          value={toText(value)}
          min={config.min}
          max={config.max}
          onChange={(event) => onChange(event.target.value)}
          className={editorInput}
        />
      );
    case "boolean":
      return (
        <span className="flex h-full min-h-10 items-center px-3">
          <input
            {...common}
            type="checkbox"
            checked={value === true}
            onChange={(event) => commit(event.target.checked)}
            className="size-4 accent-primary"
          />
        </span>
      );
    case "combobox":
      return (
        <ComboboxEditor
          {...common}
          value={value}
          onChange={onChange}
          options={config.options}
          loadOptions={config.loadOptions}
          onFocus={placeCaret}
          messages={messages}
        />
      );
    default:
      return null;
  }
}

/**
 * A native combobox (`<input list>` + `<datalist>`): typing filters, the browser draws the
 * list, and async options are fetched with debounce and abort. Pass the Combobox family through
 * `editors.combobox` for the full Motif experience.
 */
function ComboboxEditor({
  value,
  onChange,
  options: staticOptions,
  loadOptions,
  onFocus,
  messages,
  ...common
}: {
  value: unknown;
  onChange: (value: unknown) => void;
  options?: CellEditorOption[];
  loadOptions?: (query: string, context: { signal: AbortSignal }) => Promise<CellEditorOption[]>;
  onFocus: (event: React.FocusEvent<HTMLInputElement>) => void;
  messages: DataTableEditingMessages;
  "aria-label": string;
  "aria-invalid"?: boolean;
  "aria-describedby"?: string;
  "aria-errormessage"?: string;
  autoFocus: boolean;
  "data-slot": string;
}) {
  const listId = React.useId();
  const text = toText(value);
  const [loaded, setLoaded] = React.useState<CellEditorOption[] | null>(null);
  const [loading, setLoading] = React.useState(false);

  React.useEffect(() => {
    if (!loadOptions) return;
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      setLoading(true);
      loadOptions(text, { signal: controller.signal }).then(
        (options) => {
          if (controller.signal.aborted) return;
          setLoaded(options);
          setLoading(false);
        },
        () => {
          if (!controller.signal.aborted) setLoading(false);
        },
      );
    }, 200);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [loadOptions, text]);

  const options = loaded ?? staticOptions ?? [];
  // Show the option's label for a stored value.
  const shown = staticOptions?.find((option) => option.value === text)?.label ?? text;
  return (
    <>
      <input
        {...common}
        type="text"
        aria-autocomplete="list"
        aria-busy={loading || undefined}
        list={listId}
        value={shown}
        onChange={(event) => onChange(event.target.value)}
        onFocus={onFocus}
        className={editorInput}
      />
      <datalist id={listId} aria-label={messages.options}>
        {options.map((option) => (
          <option key={option.value} value={option.label} disabled={option.disabled} />
        ))}
      </datalist>
    </>
  );
}

/** For tests and custom controllers: the coercion and paste parsing the built-ins use. */
export const dataTableEditingInternals = { coerceValue, parsePasteText, parseNumberText };
