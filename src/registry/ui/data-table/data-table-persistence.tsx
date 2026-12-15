import * as React from "react";
import type { ColumnFiltersState, SortingState, VisibilityState, ColumnSizingState } from "@tanstack/react-table";
import { Bookmark, Trash2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { useMessages } from "@/lib/locale";
import { MenuContent, MenuGroup, MenuItem, MenuLabel, MenuRoot, MenuSeparator, MenuTrigger } from "@/lib/menu";
import type { DataTableColumnPinning } from "./use-data-table";
import type { TableDensity } from "./table-components";

/**
 * Column-state persistence and saved views.
 *
 * **Versioned, and suspicious of what it reads.** Saved state outlives the code that wrote it:
 * a column gets renamed, removed or added, a size unit changes. So every record carries the
 * consumer's `version`; a mismatch discards the record rather than guessing a migration, and
 * every field is sanitised on load (unknown column ids dropped, sizes clamped, pinning made
 * disjoint). A corrupt or hostile value can therefore never break the table — the worst case
 * is the default layout.
 *
 * Storage is wrapped in try/catch everywhere: private mode, a full quota and disabled storage
 * all throw, and none of them is worth an error screen.
 */

export interface PersistedColumnState {
  columnVisibility: VisibilityState;
  columnOrder: string[];
  columnSizing: ColumnSizingState;
  columnPinning: DataTableColumnPinning;
  density: TableDensity;
}

/** The part of `Storage` this file uses (localStorage, sessionStorage, or a test double). */
export interface StorageLike {
  getItem: (key: string) => string | null;
  setItem: (key: string, value: string) => void;
  removeItem: (key: string) => void;
}

const DENSITIES: readonly TableDensity[] = ["compact", "comfortable", "spacious"];
const MIN_SIZE = 24;
const MAX_SIZE = 4000;

function defaultStorage(): StorageLike | null {
  try {
    return typeof window !== "undefined" ? window.localStorage : null;
  } catch {
    return null;
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function uniqueKnown(value: unknown, known: Set<string>): string[] {
  if (!Array.isArray(value)) return [];
  const out: string[] = [];
  for (const id of value) {
    if (typeof id === "string" && known.has(id) && !out.includes(id)) out.push(id);
  }
  return out;
}

/**
 * Sanitises a stored column state against the columns that exist now. Anything unknown or
 * malformed is dropped; what survives is always a valid state for the current columns.
 */
export function sanitizeColumnState(
  raw: unknown,
  columnIds: readonly string[],
  defaults: PersistedColumnState,
): PersistedColumnState {
  if (!isRecord(raw)) return defaults;
  const known = new Set(columnIds);

  const columnVisibility: VisibilityState = {};
  if (isRecord(raw.columnVisibility)) {
    for (const [id, visible] of Object.entries(raw.columnVisibility)) {
      if (known.has(id) && typeof visible === "boolean") columnVisibility[id] = visible;
    }
  }
  // Never restore a state that hides every column.
  const allHidden = columnIds.length > 0 && columnIds.every((id) => columnVisibility[id] === false);

  const columnSizing: ColumnSizingState = {};
  if (isRecord(raw.columnSizing)) {
    for (const [id, size] of Object.entries(raw.columnSizing)) {
      if (known.has(id) && typeof size === "number" && Number.isFinite(size)) {
        columnSizing[id] = Math.round(Math.min(MAX_SIZE, Math.max(MIN_SIZE, size)));
      }
    }
  }

  const pinningRaw = isRecord(raw.columnPinning) ? raw.columnPinning : {};
  const start = uniqueKnown(pinningRaw.start, known);
  const end = uniqueKnown(pinningRaw.end, known).filter((id) => !start.includes(id));

  return {
    columnVisibility: allHidden ? defaults.columnVisibility : columnVisibility,
    columnOrder: uniqueKnown(raw.columnOrder, known),
    columnSizing,
    columnPinning: Array.isArray(pinningRaw.start) || Array.isArray(pinningRaw.end) ? { start, end } : defaults.columnPinning,
    density: DENSITIES.includes(raw.density as TableDensity) ? (raw.density as TableDensity) : defaults.density,
  };
}

interface Envelope<T> {
  version: number;
  state: T;
}

/** Reads a versioned record. Returns null for a missing, corrupt or other-version record. */
export function readVersioned(storage: StorageLike | null, key: string, version: number): unknown {
  if (!storage) return null;
  try {
    const text = storage.getItem(key);
    if (!text) return null;
    const parsed = JSON.parse(text) as Partial<Envelope<unknown>>;
    if (!isRecord(parsed) || parsed.version !== version) return null;
    return parsed.state ?? null;
  } catch {
    return null;
  }
}

export function writeVersioned(storage: StorageLike | null, key: string, version: number, state: unknown) {
  if (!storage) return;
  try {
    storage.setItem(key, JSON.stringify({ version, state } satisfies Envelope<unknown>));
  } catch {
    // Quota exceeded or storage disabled: persistence is a convenience, never an error.
  }
}

/* -------------------------------------------------------------------------------------------------
 * useDataTablePersistence
 * -----------------------------------------------------------------------------------------------*/

export interface UseDataTablePersistenceOptions {
  /** Storage key. Include something that identifies the table ("users-table"). */
  storageKey: string;
  /** Bump when the columns change shape: an older record is discarded, not migrated. */
  version: number;
  /** Ids of the columns that exist now (unknown ids in a record are dropped). */
  columnIds: readonly string[];
  defaults?: Partial<PersistedColumnState>;
  /** Persist at all. Default true (toggle it off and the state stays in memory). */
  enabled?: boolean;
  /** Default `window.localStorage`. */
  storage?: StorageLike | null;
}

/**
 * Controlled column state that survives reloads. Spread `tableOptions` into `useDataTable` and
 * pass `density` / `setDensity` to the DataTable and the view options:
 *
 * ```tsx
 * const persisted = useDataTablePersistence({ storageKey: "users", version: 1, columnIds });
 * const { table } = useDataTable({ data, columns, getRowId, ...persisted.tableOptions });
 * <DataTable table={table} density={persisted.density} />
 * <DataTableViewOptions table={table} density={persisted.density}
 *   onDensityChange={persisted.setDensity} onReset={persisted.reset} />
 * ```
 */
export function useDataTablePersistence({
  storageKey,
  version,
  columnIds,
  defaults: defaultsProp,
  enabled = true,
  storage: storageProp,
}: UseDataTablePersistenceOptions) {
  const storage = storageProp === undefined ? defaultStorage() : storageProp;
  const defaults: PersistedColumnState = {
    columnVisibility: defaultsProp?.columnVisibility ?? {},
    columnOrder: defaultsProp?.columnOrder ?? [],
    columnSizing: defaultsProp?.columnSizing ?? {},
    columnPinning: defaultsProp?.columnPinning ?? { start: [], end: [] },
    density: defaultsProp?.density ?? "comfortable",
  };
  const defaultsRef = React.useRef(defaults);
  React.useEffect(() => {
    defaultsRef.current = defaults;
  });

  // Read once, on mount. A version or key change remounts by design (pass `key` to reset).
  const [state, setState] = React.useState<PersistedColumnState>(() =>
    enabled ? sanitizeColumnState(readVersioned(storage, storageKey, version), columnIds, defaults) : defaults,
  );

  React.useEffect(() => {
    if (enabled) writeVersioned(storage, storageKey, version, state);
  }, [enabled, storage, storageKey, version, state]);

  const update = React.useCallback(<K extends keyof PersistedColumnState>(key: K, value: PersistedColumnState[K]) => {
    setState((previous) => (previous[key] === value ? previous : { ...previous, [key]: value }));
  }, []);

  const reset = React.useCallback(() => setState(defaultsRef.current), []);
  const clear = React.useCallback(() => {
    try {
      storage?.removeItem(storageKey);
    } catch {
      // ignore
    }
    setState(defaultsRef.current);
  }, [storage, storageKey]);

  return {
    state,
    density: state.density,
    setDensity: (density: TableDensity) => update("density", density),
    /** Replace the whole column state at once (saved views). Sanitised first. */
    apply: (next: unknown) => setState(sanitizeColumnState(next, columnIds, defaultsRef.current)),
    reset,
    clear,
    /** Spread into useDataTable. */
    tableOptions: {
      columnVisibility: state.columnVisibility,
      onColumnVisibilityChange: (value: VisibilityState) => update("columnVisibility", value),
      columnOrder: state.columnOrder,
      onColumnOrderChange: (value: string[]) => update("columnOrder", value),
      columnSizing: state.columnSizing,
      onColumnSizingChange: (value: ColumnSizingState) => update("columnSizing", value),
      columnPinning: state.columnPinning,
      onColumnPinningChange: (value: DataTableColumnPinning) => update("columnPinning", value),
    },
  };
}

/* -------------------------------------------------------------------------------------------------
 * Saved views (stretch)
 * -----------------------------------------------------------------------------------------------*/

export interface DataTableView {
  id: string;
  name: string;
  columns: PersistedColumnState;
  sorting: SortingState;
  columnFilters: ColumnFiltersState;
  globalFilter: string;
}

export interface UseDataTableSavedViewsOptions {
  storageKey: string;
  version: number;
  storage?: StorageLike | null;
  /** Cap on stored views. Default 20. */
  max?: number;
}

function sanitizeViews(raw: unknown, max: number): DataTableView[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter(
      (view): view is DataTableView =>
        isRecord(view) &&
        typeof view.id === "string" &&
        typeof view.name === "string" &&
        view.name.trim() !== "",
    )
    .map((view) => ({
      ...view,
      sorting: Array.isArray(view.sorting) ? view.sorting : [],
      columnFilters: Array.isArray(view.columnFilters) ? view.columnFilters : [],
      globalFilter: typeof view.globalFilter === "string" ? view.globalFilter : "",
    }))
    .slice(0, max);
}

/**
 * Named views: column state + sorting + filters, saved under one key. Applying a view goes
 * through the same sanitiser as persistence, so a view saved before a column was removed still
 * applies cleanly.
 */
export function useDataTableSavedViews({
  storageKey,
  version,
  storage: storageProp,
  max = 20,
}: UseDataTableSavedViewsOptions) {
  const storage = storageProp === undefined ? defaultStorage() : storageProp;
  const [views, setViews] = React.useState<DataTableView[]>(() =>
    sanitizeViews(readVersioned(storage, storageKey, version), max),
  );
  React.useEffect(() => {
    writeVersioned(storage, storageKey, version, views);
  }, [storage, storageKey, version, views]);

  return {
    views,
    save: (name: string, view: Omit<DataTableView, "id" | "name">) => {
      const trimmed = name.trim();
      if (!trimmed) return null;
      const id = `view-${Date.now().toString(36)}-${views.length}`;
      setViews((previous) => [
        ...previous.filter((existing) => existing.name !== trimmed),
        { id, name: trimmed, ...view },
      ].slice(-max));
      return id;
    },
    remove: (id: string) => setViews((previous) => previous.filter((view) => view.id !== id)),
    get: (id: string) => views.find((view) => view.id === id),
  };
}

export interface DataTableSavedViewsMessages {
  trigger: string;
  saved: string;
  none: string;
  nameLabel: string;
  save: string;
  remove: (name: string) => string;
}

export const DEFAULT_DATA_TABLE_SAVED_VIEWS_MESSAGES: DataTableSavedViewsMessages = {
  trigger: "Views",
  saved: "Saved views",
  none: "No saved views",
  nameLabel: "New view name",
  save: "Save current view",
  remove: (name) => `Delete view ${name}`,
};

export interface DataTableSavedViewsMenuProps {
  views: DataTableView[];
  onApply: (view: DataTableView) => void;
  onSave: (name: string) => void;
  onRemove: (id: string) => void;
  messages?: Partial<DataTableSavedViewsMessages>;
  className?: string;
}

/**
 * A small menu to apply, save and delete views. The name field sits in the menu's header,
 * outside `role="menu"` (which may only contain items), like MenuSearch.
 */
export function DataTableSavedViewsMenu({
  views,
  onApply,
  onSave,
  onRemove,
  messages: messagesProp,
  className,
}: DataTableSavedViewsMenuProps) {
  const messages = useMessages(DEFAULT_DATA_TABLE_SAVED_VIEWS_MESSAGES, messagesProp);
  const [name, setName] = React.useState("");
  const inputId = React.useId();
  const submit = () => {
    if (!name.trim()) return;
    onSave(name);
    setName("");
  };
  return (
    <MenuRoot>
      <MenuTrigger
        data-slot="data-table-saved-views"
        className={cn(
          "inline-flex h-9 items-center gap-2 rounded-md border border-border bg-background px-3 text-sm font-medium",
          "hover:bg-accent hover:text-accent-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
          className,
        )}
      >
        <Bookmark aria-hidden className="size-4" />
        {messages.trigger}
      </MenuTrigger>
      <MenuContent
        align="end"
        className="min-w-60"
        header={
          <form
            className="flex gap-1 p-1"
            onSubmit={(event) => {
              event.preventDefault();
              submit();
            }}
          >
            <label htmlFor={inputId} className="sr-only">
              {messages.nameLabel}
            </label>
            <input
              id={inputId}
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder={messages.nameLabel}
              className="h-8 min-w-0 flex-1 rounded-sm border border-input bg-background px-2 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
            />
            <button
              type="submit"
              disabled={!name.trim()}
              className="h-8 rounded-sm bg-primary px-2 text-xs font-medium text-primary-foreground disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              {messages.save}
            </button>
          </form>
        }
      >
        <MenuGroup>
          <MenuLabel>{messages.saved}</MenuLabel>
          {views.length === 0 ? (
            <MenuItem disabled>{messages.none}</MenuItem>
          ) : (
            views.map((view) => (
              <MenuItem key={view.id} textValue={view.name} onSelect={() => onApply(view)}>
                {view.name}
              </MenuItem>
            ))
          )}
        </MenuGroup>
        {views.length > 0 && (
          <>
            <MenuSeparator />
            {views.map((view) => (
              <MenuItem
                key={`remove-${view.id}`}
                variant="destructive"
                icon={<Trash2 />}
                closeOnSelect={false}
                onSelect={() => onRemove(view.id)}
              >
                {messages.remove(view.name)}
              </MenuItem>
            ))}
          </>
        )}
      </MenuContent>
    </MenuRoot>
  );
}
