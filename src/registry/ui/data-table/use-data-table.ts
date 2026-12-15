import * as React from "react";
import {
  useReactTable,
  getCoreRowModel,
  getSortedRowModel,
  getPaginationRowModel,
  getFilteredRowModel,
  getExpandedRowModel,
  getGroupedRowModel,
  type ColumnDef,
  type SortingState,
  type PaginationState,
  type RowSelectionState,
  type ColumnFiltersState,
  type VisibilityState,
  type ColumnSizingState,
  type ColumnPinningState,
  type ExpandedState,
  type GroupingState,
  type OnChangeFn,
  type Table as TanStackTable,
  type Row,
  type SortingFn,
} from "@tanstack/react-table";
import { useControllableState } from "@/lib/use-controllable-state";
import { useResolvedLocale } from "@/lib/locale";

/**
 * The few meta fields this file reads. Declared here rather than imported from `./columns`,
 * because columns already imports from this file and a cycle would be fragile.
 */
interface EngineColumnMeta {
  pin?: "start" | "end";
  excludeFromSearch?: boolean;
}

function engineMeta(def: unknown): EngineColumnMeta {
  return ((def as { meta?: unknown }).meta as EngineColumnMeta | undefined) ?? {};
}

function columnIdOf(def: unknown): string | undefined {
  const withKey = def as { id?: string; accessorKey?: string };
  return withKey.id ?? withKey.accessorKey;
}

/**
 * The DataTable's state and engine.
 *
 * **Why TanStack Table.** Sorting, pagination, filtering and row models are a well-tested
 * headless engine with no markup and no styling of its own, so every element, class, ARIA
 * attribute and keyboard behaviour below is still ours. Writing that engine again would add
 * risk without adding any of the things this library is actually for.
 *
 * **Every piece of state is independently controllable.** `sorting`, `pagination`,
 * `rowSelection`, `columnFilters` and `globalFilter` each take `value` / `defaultValue` /
 * `onChange`, and `onStateChange` reports the whole object. Mixing is allowed: a consumer may
 * control sorting from the URL and leave pagination uncontrolled.
 */

/* -------------------------------------------------------------------------------------------------
 * Sorting
 * -----------------------------------------------------------------------------------------------*/

/** What a header click cycles through. */
export type SortCycle = "asc-desc-none" | "asc-desc" | "desc-asc-none" | "desc-asc";

/**
 * Where empty values go. Default `"last"`: a blank cell is the absence of an answer, so it is
 * noise at the top of either direction. `"auto"` is TanStack's behaviour (they sort as a
 * value, so they flip with the direction).
 */
export type NullsPosition = "last" | "first" | "auto";

/**
 * Normalises "no value" to `undefined` for sorting.
 *
 * **This is load-bearing, and the reason it exists is worth stating.** Keeping empty values at
 * one end *in both directions* cannot be done from inside a comparator: the engine negates
 * whatever a comparator returns for a descending sort, so a comparator that puts nulls last
 * ascending necessarily puts them first descending. The engine instead handles placement
 * itself, **before** calling the comparator and **outside** the inversion (it returns early
 * for `sortUndefined: "first" | "last"`), which is the only place the asymmetry can live.
 *
 * That check is `value === undefined` exactly, so `null` and `""` have to arrive as
 * `undefined` — which is what `emptyToUndefined` is for. Column presets run their accessor
 * through it; a hand-written accessor that skips it gets values sorted as ordinary strings.
 */
export function emptyToUndefined<T>(value: T): T | undefined {
  return value === null || value === undefined || value === "" ? undefined : value;
}

/**
 * A locale-aware text sort.
 *
 * Uses `Intl.Collator` with `numeric: true`, so "Item 2" sorts before "Item 10" and accented
 * text collates by the locale's rules rather than by code point ("Ä" next to "A" in Swedish,
 * after "Z" in German phone-book order). The collator is built once per locale per table, not
 * per comparison: constructing one loads locale data, and a sort does thousands of compares.
 *
 * Empty values never reach here — see `emptyToUndefined`.
 */
export function createTextSortingFn<TData>(locale: string | undefined): SortingFn<TData> {
  const collator = new Intl.Collator(locale, { numeric: true, sensitivity: "variant" });
  return (rowA, rowB, columnId) =>
    collator.compare(String(rowA.getValue(columnId) ?? ""), String(rowB.getValue(columnId) ?? ""));
}

/** Numeric sort. NaN is not an ordering, so it is treated as missing rather than compared. */
export function createNumberSortingFn<TData>(): SortingFn<TData> {
  return (rowA, rowB, columnId) => {
    const na = Number(rowA.getValue(columnId));
    const nb = Number(rowB.getValue(columnId));
    if (Number.isNaN(na) && Number.isNaN(nb)) return 0;
    if (Number.isNaN(na)) return 1;
    if (Number.isNaN(nb)) return -1;
    return na < nb ? -1 : na > nb ? 1 : 0;
  };
}

/** Translates `nullsPosition` into the per-column option the engine actually reads. */
export function sortUndefinedFor(nulls: NullsPosition): "first" | "last" | undefined {
  return nulls === "auto" ? undefined : nulls;
}

/** The next sorting direction for a header, given the cycle. `null` = unsorted. */
export function nextSortDirection(
  current: false | "asc" | "desc",
  cycle: SortCycle,
): "asc" | "desc" | null {
  const first = cycle.startsWith("asc") ? "asc" : "desc";
  const second = first === "asc" ? "desc" : "asc";
  const clearable = cycle.endsWith("none");
  if (current === false) return first;
  if (current === first) return second;
  return clearable ? null : first;
}

/* -------------------------------------------------------------------------------------------------
 * Options
 * -----------------------------------------------------------------------------------------------*/

export interface DataTableStateOptions {
  sorting?: SortingState;
  defaultSorting?: SortingState;
  onSortingChange?: (sorting: SortingState) => void;

  pagination?: PaginationState;
  defaultPagination?: PaginationState;
  onPaginationChange?: (pagination: PaginationState) => void;

  rowSelection?: RowSelectionState;
  defaultRowSelection?: RowSelectionState;
  onRowSelectionChange?: (selection: RowSelectionState) => void;

  columnFilters?: ColumnFiltersState;
  defaultColumnFilters?: ColumnFiltersState;
  onColumnFiltersChange?: (filters: ColumnFiltersState) => void;

  globalFilter?: string;
  defaultGlobalFilter?: string;
  onGlobalFilterChange?: (value: string) => void;
}

/** Logical column pinning: `start` is left in LTR and right in RTL. */
export interface DataTableColumnPinning {
  start: string[];
  end: string[];
}

/**
 * Day 16 column and row-structure state. Each piece is controllable exactly like the Day 15
 * ones (`value` / `defaultValue` / `onChange`), and all of it is opt-in: a table that passes
 * none of these renders and behaves as before.
 */
export interface DataTableColumnStateOptions {
  columnVisibility?: VisibilityState;
  defaultColumnVisibility?: VisibilityState;
  onColumnVisibilityChange?: (visibility: VisibilityState) => void;

  columnOrder?: string[];
  defaultColumnOrder?: string[];
  onColumnOrderChange?: (order: string[]) => void;

  columnSizing?: ColumnSizingState;
  defaultColumnSizing?: ColumnSizingState;
  onColumnSizingChange?: (sizing: ColumnSizingState) => void;

  columnPinning?: DataTableColumnPinning;
  defaultColumnPinning?: DataTableColumnPinning;
  onColumnPinningChange?: (pinning: DataTableColumnPinning) => void;

  expanded?: ExpandedState;
  defaultExpanded?: ExpandedState;
  onExpandedChange?: (expanded: ExpandedState) => void;

  grouping?: GroupingState;
  defaultGrouping?: GroupingState;
  onGroupingChange?: (grouping: GroupingState) => void;
}

/** The whole state, for the `onStateChange` convenience callback and the URL helpers. */
export interface DataTableState {
  sorting: SortingState;
  pagination: PaginationState;
  rowSelection: RowSelectionState;
  columnFilters: ColumnFiltersState;
  globalFilter: string;
}

/** Column and structure state (Day 16), reported through `onColumnStateChange`. */
export interface DataTableColumnState {
  columnVisibility: VisibilityState;
  columnOrder: string[];
  columnSizing: ColumnSizingState;
  columnPinning: DataTableColumnPinning;
  expanded: ExpandedState;
  grouping: GroupingState;
}

const EMPTY_PINNING: DataTableColumnPinning = { start: [], end: [] };

/** Logical → TanStack (`left` is always the *start* side here; the renderer maps it in RTL). */
export function toEnginePinning(pinning: DataTableColumnPinning): ColumnPinningState {
  return { left: pinning.start, right: pinning.end };
}

export function fromEnginePinning(pinning: ColumnPinningState): DataTableColumnPinning {
  return { start: pinning.left ?? [], end: pinning.right ?? [] };
}

/** Default pinning from column meta (`pin`): selection at the start, actions at the end. */
export function pinningFromColumns<TData>(columns: ColumnDef<TData, unknown>[]): DataTableColumnPinning {
  const start: string[] = [];
  const end: string[] = [];
  for (const def of columns) {
    const id = columnIdOf(def);
    const pin = engineMeta(def).pin;
    if (!id || !pin) continue;
    (pin === "start" ? start : end).push(id);
  }
  return { start, end };
}

export interface UseDataTableOptions<TData>
  extends DataTableStateOptions,
    DataTableColumnStateOptions {
  data: TData[];
  columns: ColumnDef<TData, unknown>[];
  /**
   * Stable row identity. **Required**: selection, optimistic updates and "which rows changed"
   * are all keyed by it, and an index would silently re-point at a different record whenever
   * the data is sorted, filtered or refetched.
   */
  getRowId: (row: TData, index: number) => string;
  /** Called with the whole state whenever any part of it changes. */
  onStateChange?: (state: DataTableState) => void;
  /** Header click cycle. Default `"asc-desc-none"`. */
  sortCycle?: SortCycle;
  /** Allow Shift+click multi-sort. Default true. */
  multiSort?: boolean;
  /** Cap on simultaneously sorted columns. Default 3. */
  maxMultiSortColCount?: number;
  /** Where empty values go in a sort. Default `"last"`. */
  nullsPosition?: NullsPosition;
  /** Rows per page when uncontrolled. Default 10. */
  pageSize?: number;
  /** Which rows may be selected. Default: all. */
  getCanSelectRow?: (row: TData) => boolean;
  /** `"server"` makes sorting / filtering / pagination manual (Day 16 wires the fetcher). */
  mode?: "client" | "server";
  /** Server mode: total rows matching the query, for the page count. */
  totalCount?: number;
  locale?: string;

  /* ---- Day 16 (all opt-in) ---- */

  /** Called with the column / structure state whenever any part of it changes. */
  onColumnStateChange?: (state: DataTableColumnState) => void;
  /**
   * Paginate client rows. Default true (Day 15). Pass false for virtualized or infinite
   * tables, which render every row of the model.
   */
  paginate?: boolean;
  /**
   * Filter client rows by `columnFilters` / `globalFilter`. Default true in client mode. The
   * global search skips columns with `meta.excludeFromSearch`.
   */
  clientFiltering?: boolean;
  /** Enable resize handles. Default false. */
  enableColumnResizing?: boolean;
  /** `"onChange"`: sizes update live while dragging; `"onEnd"`: committed on release. */
  columnResizeMode?: "onChange" | "onEnd";
  /** Apply each column's `meta.pin` as the initial pinning. Default false. */
  enableColumnPinning?: boolean;
  /** Tree data: a row's children. */
  getSubRows?: (row: TData, index: number) => TData[] | undefined;
  /** Rows that can expand without sub-rows (detail panels, lazily loaded children). */
  getRowCanExpand?: (row: Row<TData>) => boolean;
  /** Tree selection: selecting a parent selects its children. Default true. */
  selectSubRows?: boolean;
  /** Group rows by `grouping` (client mode). Default: on when grouping state is used. */
  enableGrouping?: boolean;
  /** Paginate only top-level rows, so a page never splits a parent from its children. */
  paginateExpandedRows?: boolean;
  /** A row's spoken name, used in "Select …", "Show details for …" and editor labels. */
  getRowLabel?: (row: TData) => string;
  /**
   * Reset to page 1 when the data or sort changes (the engine default). Pass false for
   * editable tables, so saving a cell does not jump back to the first page.
   */
  autoResetPageIndex?: boolean;
}

/* -------------------------------------------------------------------------------------------------
 * Hook
 * -----------------------------------------------------------------------------------------------*/

const DEFAULT_PAGE_SIZE = 10;

/**
 * Builds the TanStack table instance from independently controllable state.
 *
 * Pagination resets to the first page whenever the filters or the search change, because a
 * page number is only meaningful against a given result set — staying on page 7 of a set that
 * now has two pages shows an empty table. Sorting deliberately does **not** reset the page:
 * the same rows are still there, in a different order.
 */
export function useDataTable<TData>({
  data,
  columns,
  getRowId,
  onStateChange,
  sortCycle = "asc-desc-none",
  multiSort = true,
  maxMultiSortColCount = 3,
  nullsPosition = "last",
  pageSize = DEFAULT_PAGE_SIZE,
  getCanSelectRow,
  mode = "client",
  totalCount,
  locale: localeProp,
  onColumnStateChange,
  paginate = true,
  clientFiltering = true,
  enableColumnResizing = false,
  columnResizeMode = "onChange",
  enableColumnPinning = false,
  getSubRows,
  getRowCanExpand,
  selectSubRows = true,
  enableGrouping,
  paginateExpandedRows = false,
  getRowLabel,
  autoResetPageIndex,
  ...state
}: UseDataTableOptions<TData>) {
  const locale = useResolvedLocale(localeProp);
  const server = mode === "server";
  const idBase = React.useId();

  const [sorting, setSorting] = useControllableState<SortingState>({
    value: state.sorting,
    defaultValue: state.defaultSorting ?? [],
    onChange: state.onSortingChange,
  });
  const [pagination, setPagination] = useControllableState<PaginationState>({
    value: state.pagination,
    defaultValue: state.defaultPagination ?? { pageIndex: 0, pageSize },
    onChange: state.onPaginationChange,
  });
  const [rowSelection, setRowSelection] = useControllableState<RowSelectionState>({
    value: state.rowSelection,
    defaultValue: state.defaultRowSelection ?? {},
    onChange: state.onRowSelectionChange,
  });
  const [columnFilters, setColumnFilters] = useControllableState<ColumnFiltersState>({
    value: state.columnFilters,
    defaultValue: state.defaultColumnFilters ?? [],
    onChange: state.onColumnFiltersChange,
  });
  const [globalFilter, setGlobalFilter] = useControllableState<string>({
    value: state.globalFilter,
    defaultValue: state.defaultGlobalFilter ?? "",
    onChange: state.onGlobalFilterChange,
  });

  /* ---- Day 16 state (each piece controllable) ---- */
  const [columnVisibility, setColumnVisibility] = useControllableState<VisibilityState>({
    value: state.columnVisibility,
    defaultValue: state.defaultColumnVisibility ?? {},
    onChange: state.onColumnVisibilityChange,
  });
  const [columnOrder, setColumnOrder] = useControllableState<string[]>({
    value: state.columnOrder,
    defaultValue: state.defaultColumnOrder ?? [],
    onChange: state.onColumnOrderChange,
  });
  const [columnSizing, setColumnSizing] = useControllableState<ColumnSizingState>({
    value: state.columnSizing,
    defaultValue: state.defaultColumnSizing ?? {},
    onChange: state.onColumnSizingChange,
  });
  const [columnPinning, setColumnPinning] = useControllableState<DataTableColumnPinning>({
    value: state.columnPinning,
    // Computed once, on mount: meta pins are a starting point the user can change.
    defaultValue:
      state.defaultColumnPinning ?? (enableColumnPinning ? pinningFromColumns(columns) : EMPTY_PINNING),
    onChange: state.onColumnPinningChange,
  });
  const [expanded, setExpanded] = useControllableState<ExpandedState>({
    value: state.expanded,
    defaultValue: state.defaultExpanded ?? {},
    onChange: state.onExpandedChange,
  });
  const [grouping, setGrouping] = useControllableState<GroupingState>({
    value: state.grouping,
    defaultValue: state.defaultGrouping ?? [],
    onChange: state.onGroupingChange,
  });

  const columnState: DataTableColumnState = {
    columnVisibility,
    columnOrder,
    columnSizing,
    columnPinning,
    expanded,
    grouping,
  };
  const columnStateRef = React.useRef(columnState);
  const onColumnStateChangeRef = React.useRef(onColumnStateChange);
  React.useEffect(() => {
    columnStateRef.current = columnState;
    onColumnStateChangeRef.current = onColumnStateChange;
  });

  // Latest state for onStateChange, so the callback never closes over a stale snapshot.
  const current: DataTableState = { sorting, pagination, rowSelection, columnFilters, globalFilter };
  const currentRef = React.useRef(current);
  currentRef.current = current;
  const onStateChangeRef = React.useRef(onStateChange);
  React.useEffect(() => {
    onStateChangeRef.current = onStateChange;
  });

  /** Same as `bind`, for the column / structure state. */
  function bindColumn<K extends keyof DataTableColumnState>(
    key: K,
    set: (next: DataTableColumnState[K]) => void,
  ): OnChangeFn<DataTableColumnState[K]> {
    return (updater) => {
      const previous = columnStateRef.current[key];
      const next =
        typeof updater === "function"
          ? (updater as (old: DataTableColumnState[K]) => DataTableColumnState[K])(previous)
          : updater;
      if (Object.is(next, previous)) return;
      // Several updates can land in one event (pin + reorder): chain them through the ref.
      columnStateRef.current = { ...columnStateRef.current, [key]: next };
      set(next);
      onColumnStateChangeRef.current?.(columnStateRef.current);
    };
  }

  const onPinningChange = bindColumn("columnPinning", setColumnPinning);
  const enginePinning = React.useMemo(() => toEnginePinning(columnPinning), [columnPinning]);

  /** Wraps a setter so TanStack's updater form works and onStateChange fires once. */
  function bind<K extends keyof DataTableState>(
    key: K,
    set: (next: DataTableState[K]) => void,
  ): OnChangeFn<DataTableState[K]> {
    return (updater) => {
      const previous = currentRef.current[key];
      const next =
        typeof updater === "function"
          ? (updater as (old: DataTableState[K]) => DataTableState[K])(previous)
          : updater;
      if (Object.is(next, previous)) return;
      set(next);
      onStateChangeRef.current?.({ ...currentRef.current, [key]: next });
    };
  }

  /**
   * Reset to page 1 when the result set changes identity.
   *
   * Keyed on the serialized filters rather than on a change handler, so it also fires when a
   * controlled consumer changes the filters from outside (a URL back-navigation).
   */
  const filterKey = JSON.stringify([columnFilters, globalFilter]);
  const previousFilterKey = React.useRef(filterKey);
  React.useEffect(() => {
    if (previousFilterKey.current === filterKey) return;
    previousFilterKey.current = filterKey;
    if (currentRef.current.pagination.pageIndex !== 0) {
      bind("pagination", setPagination)((old) => ({ ...old, pageIndex: 0 }));
    }
    // `bind` and the setters are stable for this purpose; the key is the real dependency.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filterKey]);

  const sortingFns = React.useMemo(
    () => ({
      motifText: createTextSortingFn<TData>(locale),
      motifNumber: createNumberSortingFn<TData>(),
    }),
    [locale],
  );

  // React Compiler warns "Compilation Skipped: Use of incompatible library" here: TanStack
  // returns fresh function identities each render, which it cannot safely memoize. That is
  // expected and harmless — the engine keeps its own caches keyed by state, so the work is
  // not repeated; only the compiler's extra memoization is skipped for this hook.
  const filtering = clientFiltering && !server;
  const grouped = !server && enableGrouping !== false;
  // The shape `DataTableMeta` in ./columns describes (not imported: see EngineColumnMeta).
  const meta = {
    locale,
    idBase,
    getRowLabel: getRowLabel as ((row: unknown) => string) | undefined,
  };

  const table = useReactTable<TData>({
    data,
    columns,
    getRowId,
    state: {
      sorting,
      pagination,
      rowSelection,
      columnFilters,
      globalFilter,
      columnVisibility,
      columnOrder,
      columnSizing,
      columnPinning: enginePinning,
      expanded,
      grouping,
    },
    onSortingChange: bind("sorting", setSorting),
    onPaginationChange: bind("pagination", setPagination),
    onRowSelectionChange: bind("rowSelection", setRowSelection),
    onColumnFiltersChange: bind("columnFilters", setColumnFilters),
    onGlobalFilterChange: bind("globalFilter", setGlobalFilter),
    onColumnVisibilityChange: bindColumn("columnVisibility", setColumnVisibility),
    onColumnOrderChange: bindColumn("columnOrder", setColumnOrder),
    onColumnSizingChange: bindColumn("columnSizing", setColumnSizing),
    onColumnPinningChange: (updater) =>
      onPinningChange((old) =>
        fromEnginePinning(
          typeof updater === "function" ? updater(toEnginePinning(old)) : updater,
        ),
      ),
    onExpandedChange: bindColumn("expanded", setExpanded),
    onGroupingChange: bindColumn("grouping", setGrouping),
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: server ? undefined : getSortedRowModel(),
    getPaginationRowModel: server || !paginate ? undefined : getPaginationRowModel(),
    // Filtering, grouping and expansion are pass-throughs while their state is empty, so a
    // Day 15 table produces exactly the same rows.
    getFilteredRowModel: filtering ? getFilteredRowModel() : undefined,
    getGroupedRowModel: grouped ? getGroupedRowModel() : undefined,
    getExpandedRowModel: server ? undefined : getExpandedRowModel(),
    globalFilterFn: motifGlobalFilter,
    getColumnCanGlobalFilter: (column) =>
      column.columnDef.enableGlobalFilter !== false && !engineMeta(column.columnDef).excludeFromSearch,
    manualSorting: server,
    manualFiltering: server,
    manualPagination: server,
    manualGrouping: server,
    manualExpanding: server,
    rowCount: server ? totalCount : undefined,
    getSubRows,
    getRowCanExpand,
    enableSubRowSelection: selectSubRows,
    paginateExpandedRows,
    // Keep column order stable when grouping: group rows are drawn by the renderer instead.
    groupedColumnMode: false,
    // Editing a row (a data change) must not collapse every open group or tree branch.
    autoResetExpanded: false,
    // Undefined keeps the engine's default (Day 15 behaviour); editable tables pass false so
    // saving a cell on page 3 does not jump back to page 1.
    autoResetPageIndex,
    enableColumnResizing,
    columnResizeMode,
    // Column presets read the resolved locale from here: a cell renderer gets the table but
    // not the React context it was built in. Day 16 adds the id base and the row label.
    meta,
    enableMultiSort: multiSort,
    maxMultiSortColCount,
    isMultiSortEvent: (event) => (event as React.MouseEvent).shiftKey,
    enableRowSelection: getCanSelectRow ? (row: Row<TData>) => getCanSelectRow(row.original) : true,
    // Empty-value placement has to be the engine's job, not a comparator's: it runs before the
    // comparator and outside the descending inversion, so nulls stay at one end both ways.
    // A column may still override this.
    defaultColumn: enableColumnResizing
      ? { sortUndefined: sortUndefinedFor(nullsPosition), minSize: 64, maxSize: 800 }
      : { sortUndefined: sortUndefinedFor(nullsPosition) },
    sortingFns: sortingFns as never,
  });

  /** Clamp the page when the data shrinks (after a delete, or a filter that narrows it). */
  const pageCount = table.getPageCount();
  React.useEffect(() => {
    if (pageCount === 0) return;
    const { pageIndex } = currentRef.current.pagination;
    if (pageIndex > pageCount - 1) {
      bind("pagination", setPagination)((old) => ({ ...old, pageIndex: pageCount - 1 }));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pageCount]);

  return {
    table,
    state: current,
    columnState,
    sortCycle,
    setSorting,
    setPagination,
    setRowSelection,
    setColumnFilters,
    setGlobalFilter,
    setColumnVisibility,
    setColumnOrder,
    setColumnSizing,
    setColumnPinning,
    setExpanded,
    setGrouping,
  };
}

export type DataTableInstance<TData> = TanStackTable<TData>;

/* -------------------------------------------------------------------------------------------------
 * Global search
 * -----------------------------------------------------------------------------------------------*/

/** Searchable text for a value: objects by `name`, arrays joined, never "[object Object]". */
function searchText(value: unknown): string {
  if (value === undefined || value === null) return "";
  if (Array.isArray(value)) return value.map(searchText).join(" ");
  if (typeof value === "object") {
    const named = value as { name?: unknown; email?: unknown };
    return [named.name, named.email].filter((part) => typeof part === "string").join(" ");
  }
  return String(value);
}

/** Case-insensitive "contains" over every searchable column (the global search box). */
function motifGlobalFilter<TData>(row: Row<TData>, columnId: string, filterValue: unknown) {
  const query = String(filterValue ?? "").trim().toLowerCase();
  if (!query) return true;
  return searchText(row.getValue(columnId)).toLowerCase().includes(query);
}

/* -------------------------------------------------------------------------------------------------
 * Column helpers (used by the Day 16 feature files)
 * -----------------------------------------------------------------------------------------------*/

/**
 * Visible leaf columns in **rendered** order: start-pinned, centre, end-pinned. TanStack's
 * `getVisibleLeafColumns()` ignores pinning, so anything that maps a visual position to a
 * column (keyboard navigation, reorder, autosize) must use this instead.
 */
export function getRenderedColumns<TData>(table: TanStackTable<TData>) {
  return [
    ...table.getLeftVisibleLeafColumns(),
    ...table.getCenterVisibleLeafColumns(),
    ...table.getRightVisibleLeafColumns(),
  ];
}
