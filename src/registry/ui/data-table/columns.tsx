import * as React from "react";
import type { ColumnDef, SortingFnOption } from "@tanstack/react-table";
import { cn } from "@/lib/utils";
import { emptyToUndefined } from "./use-data-table";

/**
 * Typed column presets.
 *
 * **Why these take render props.** A preset wants to draw a status with a Badge, a person with
 * an Avatar and a row menu with a DropdownMenu — but `check:registry` forbids one family
 * importing another, and for good reason: a user copying `data-table` must not silently need
 * four more families. So the presets own the *data* behaviour (how a type is read, formatted,
 * sorted, aligned and exported) and the consumer supplies the *markup* for the few presets
 * that need another family, exactly as `date-picker-core` takes a Calendar.
 *
 * Presets that need nothing but text (text, number, currency, percent, date, link) render
 * themselves; those that need a component (status, user, tags, boolean icon, actions) take a
 * `render` function.
 *
 * Formatting goes through `Intl` with the table's resolved locale, so a currency column reads
 * "1 234,56 €" in `fr-FR` and "$1,234.56" in `en-US` without per-column configuration.
 */

/* -------------------------------------------------------------------------------------------------
 * Shared
 * -----------------------------------------------------------------------------------------------*/

/** Alignment a preset asks the cell to use. Mirrors `TableCellAlign`. */
export type ColumnAlign = "start" | "center" | "end" | "numeric";

/** Logical pinning side: `start` is the left edge in LTR and the right edge in RTL. */
export type ColumnPin = "start" | "end";

/** Where a field appears on a mobile card (`responsiveLayout="cards"`). */
export type MobileFieldPlacement = "title" | "subtitle" | "meta" | "badge" | "hidden" | "detail";

/** Built-in aggregation functions for grouping and footer totals. */
export type AggregationKind = "sum" | "avg" | "min" | "max" | "count" | "uniqueCount";

/** A custom aggregation: receives the column's values for the group's leaf rows. */
export type AggregationFunction = (values: unknown[]) => unknown;

/* ---- Editing (types only: the behaviour lives in data-table-editing / data-table-grid) ---- */

/** A message, several messages, or nothing (valid). Same shape as the Form family's. */
export type CellValidationResult = string | readonly string[] | undefined | null | void;

/**
 * Sync cell validator. Structurally the same as the Form family's `Validator`, so its
 * built-ins (`required()`, `min(0)`, `maxLength(40)`) can be passed straight in.
 */
export type CellValidator<TValue = unknown, TData = unknown> = (
  value: TValue,
  row: TData,
) => CellValidationResult;

/** Async cell validator: aborted when the user edits again or leaves the cell. */
export type AsyncCellValidator<TValue = unknown, TData = unknown> = (
  value: TValue,
  context: { signal: AbortSignal; row: TData },
) => Promise<CellValidationResult>;

/** Any Standard Schema (Zod 3.24+, Valibot, ArkType), typed locally like the Form family. */
export interface StandardSchemaLike {
  readonly "~standard": {
    readonly version: 1;
    readonly vendor: string;
    readonly validate: (
      value: unknown,
    ) =>
      | { readonly value?: unknown; readonly issues?: readonly { readonly message: string }[] }
      | Promise<{
          readonly value?: unknown;
          readonly issues?: readonly { readonly message: string }[];
        }>;
  };
}

export interface CellEditorOption {
  value: string;
  label: string;
  disabled?: boolean;
}

/** Props every editor receives (built-in, injected through `editors`, or `type: "custom"`). */
export interface CellEditorRenderProps<TValue = unknown, TData = unknown> {
  value: TValue;
  onChange: (value: TValue) => void;
  /** Commit, optionally with a value (select / date editors commit on choose). */
  commit: (value?: TValue) => void;
  cancel: () => void;
  row: TData;
  columnId: string;
  /** Accessible name for the control: "Quantity, Widget". */
  label: string;
  invalid: boolean;
  /** Id of the error message element, for aria-describedby / aria-errormessage. */
  errorId?: string;
  /** The editor's own config from the column meta. */
  config: CellEditorConfig<TData>;
  /** Put this on the control: the grid focuses it when editing starts. */
  autoFocus: boolean;
  /** Set when editing started by typing a character (the draft already holds it). */
  startedByTyping: boolean;
}

interface CellEditorCommon<TData> {
  /**
   * Write the edited value into a row (immutable). Default: `{ ...row, [columnId]: value }`,
   * which only fits plain objects whose key matches the column id.
   */
  setValue?: (row: TData, value: unknown) => TData;
  /** Turn pasted text into a value. Default: per editor type. */
  parse?: (text: string) => unknown;
  /** Per-row edit permission for this column. */
  getCanEdit?: (row: TData) => boolean;
}

export type CellEditorConfig<TData = unknown> = CellEditorCommon<TData> &
  (
    | { type: "text"; placeholder?: string; maxLength?: number }
    | { type: "number"; min?: number; max?: number; step?: number }
    | { type: "select"; options: CellEditorOption[] }
    | {
        type: "combobox";
        options?: CellEditorOption[];
        /** Async options (aborted when the query changes). */
        loadOptions?: (query: string, context: { signal: AbortSignal }) => Promise<CellEditorOption[]>;
        /** Accept text that matches no option. */
        freeSolo?: boolean;
      }
    | { type: "date"; min?: string; max?: string }
    | { type: "boolean" }
    | { type: "custom"; render: (props: CellEditorRenderProps<unknown, TData>) => React.ReactNode }
  );

export type CellEditorType = CellEditorConfig["type"];

/** Extra per-column metadata the table reads (alignment, export, filter type). */
export interface MotifColumnMeta {
  align?: ColumnAlign;
  /** Filter control to offer for this column. Day 16 wires the UI; the type is set here. */
  filterType?: "text" | "select" | "multi-select" | "number-range" | "date-range" | "boolean";
  /** Plain value for CSV export. Falls back to the raw cell value. */
  exportValue?: (row: unknown) => string | number | null | undefined;
  /** Hide from the global search even when the column holds text. */
  excludeFromSearch?: boolean;
  /** Short label for the column, used by filter chips and the view menu. */
  label?: string;
  /**
   * Text for a value outside a cell renderer: aggregates, footer totals, copy ("formatted"),
   * cards. Presets set it to their own Intl formatter.
   */
  format?: (value: unknown, locale: string | undefined) => string;
  /** Default pin side when `useDataTable({ enableColumnPinning: true })`. */
  pin?: ColumnPin;
  /** A structural column (selection, actions): never reordered, hidden or unpinned. */
  fixed?: boolean;
  /** Show the column header menu (sort, pin, move, hide, autosize). Opt-in per column. */
  headerMenu?: boolean;
  /** Placement on a mobile card. Default: "meta" for the first few columns, "detail" after. */
  mobile?: MobileFieldPlacement;
  /** Aggregation for group rows and footer totals. */
  aggregation?: AggregationKind | AggregationFunction;
  /**
   * Make the column editable in grid mode. Stored untyped: prefer the presets' typed `editor`
   * / `validate` options, which write these fields for you.
   */
  editor?: CellEditorConfig<unknown>;
  validate?: CellValidator | readonly CellValidator[];
  validateAsync?: AsyncCellValidator;
  schema?: StandardSchemaLike;
}

/** Options every preset accepts. */
export interface BaseColumnOptions<TData, TValue> {
  /** Column id. Defaults to the accessor key when one is given. */
  id?: string;
  /** Header text. Plain strings get the sortable header button for free. */
  header: string;
  /** Read the value from the row. */
  accessor: (row: TData) => TValue;
  /** Disable sorting for this column. */
  enableSorting?: boolean;
  /** Fixed width, e.g. `"12rem"`. */
  width?: string;
  /** Shown when the value is empty. Default "—". */
  emptyText?: string;
  meta?: Partial<MotifColumnMeta>;
  /** Width in px for resizable / pinned layouts (TanStack `size`). */
  size?: number;
  minSize?: number;
  maxSize?: number;
  /** Allow hiding from the view options. Default true. */
  enableHiding?: boolean;
  /** Editing (grid mode). Typed against the row here; stored untyped in meta. */
  editor?: CellEditorConfig<TData>;
  validate?: CellValidator<TValue, TData> | readonly CellValidator<TValue, TData>[];
  validateAsync?: AsyncCellValidator<TValue, TData>;
  schema?: StandardSchemaLike;
  /** Group-row and footer aggregation. */
  aggregation?: AggregationKind | AggregationFunction;
  /** Mobile card placement. */
  mobile?: MobileFieldPlacement;
  /** Default pin side. */
  pin?: ColumnPin;
  /** Show the header menu. */
  headerMenu?: boolean;
}

/** TanStack's built-in aggregation names, keyed by ours. */
const AGGREGATION_FN: Record<AggregationKind, string> = {
  sum: "sum",
  avg: "mean",
  min: "min",
  max: "max",
  count: "count",
  uniqueCount: "uniqueCount",
};

/** The column-def fields a preset contributes for aggregation. */
function aggregationDef<TData>(
  aggregation: AggregationKind | AggregationFunction | undefined,
): Partial<ColumnDef<TData, unknown>> {
  if (!aggregation) return {};
  if (typeof aggregation === "function") {
    return {
      aggregationFn: (columnId, leafRows) =>
        aggregation(leafRows.map((row) => row.getValue(columnId))),
    } as Partial<ColumnDef<TData, unknown>>;
  }
  return { aggregationFn: AGGREGATION_FN[aggregation] } as Partial<ColumnDef<TData, unknown>>;
}

const EMPTY = "—";

/**
 * The placeholder for a missing value.
 *
 * `aria-label` on a bare `<span>` is prohibited (no role to label) and is ignored by some
 * screen readers, so the spoken word is a visually hidden text node and the dash itself is
 * hidden — which also keeps a copied cell free of the em dash.
 */
function Empty({ text = EMPTY, label = "Empty" }: { text?: string; label?: string }) {
  return (
    <span data-slot="data-table-empty-value" className="text-muted-foreground">
      <span aria-hidden>{text}</span>
      <span className="absolute h-px w-px overflow-hidden border-0 p-0 whitespace-nowrap [clip-path:inset(50%)]">
        {label}
      </span>
    </span>
  );
}

function baseColumn<TData, TValue>(
  options: BaseColumnOptions<TData, TValue>,
  extra: Partial<ColumnDef<TData, unknown>>,
  meta: Partial<MotifColumnMeta>,
): ColumnDef<TData, unknown> {
  // Day 16 options are copied into meta only when given, so a Day 15 column def is unchanged.
  const day16: Partial<MotifColumnMeta> = {};
  if (options.editor) day16.editor = options.editor as unknown as CellEditorConfig<unknown>;
  if (options.validate) day16.validate = options.validate as unknown as CellValidator;
  if (options.validateAsync) day16.validateAsync = options.validateAsync as unknown as AsyncCellValidator;
  if (options.schema) day16.schema = options.schema;
  if (options.aggregation) day16.aggregation = options.aggregation;
  if (options.mobile) day16.mobile = options.mobile;
  if (options.pin) day16.pin = options.pin;
  if (options.headerMenu !== undefined) day16.headerMenu = options.headerMenu;

  const sizing: Partial<ColumnDef<TData, unknown>> = {};
  if (options.size !== undefined) sizing.size = options.size;
  if (options.minSize !== undefined) sizing.minSize = options.minSize;
  if (options.maxSize !== undefined) sizing.maxSize = options.maxSize;
  if (options.enableHiding !== undefined) sizing.enableHiding = options.enableHiding;

  return {
    id: options.id ?? options.header,
    header: options.header,
    // Empty values become `undefined` so the engine can place them at one end in both
    // sort directions (see emptyToUndefined).
    accessorFn: (row: TData) => emptyToUndefined(options.accessor(row)),
    enableSorting: options.enableSorting ?? true,
    meta: { label: options.header, ...meta, ...day16, ...options.meta } satisfies MotifColumnMeta,
    ...aggregationDef<TData>(options.aggregation ?? options.meta?.aggregation),
    ...sizing,
    ...extra,
  } as ColumnDef<TData, unknown>;
}

/** Plain text for any value: what copy, cards and aggregates fall back to. */
export function formatPlainValue(value: unknown): string {
  if (value === undefined || value === null) return "";
  if (Array.isArray(value)) return value.map(formatPlainValue).join(", ");
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? "" : value.toISOString();
  if (typeof value === "object") {
    const named = value as { name?: unknown };
    return typeof named.name === "string" ? named.name : JSON.stringify(value);
  }
  return String(value);
}

/**
 * A column's value as display text, through its preset formatter when it has one
 * (`meta.format`), else plain text. Used for aggregates, footer totals, cards and copy.
 */
export function formatColumnValue(
  column: { columnDef: { meta?: unknown } },
  value: unknown,
  locale: string | undefined,
): string {
  if (value === undefined || value === null || value === "") return "";
  const format = getColumnMeta(column).format;
  return format ? format(value, locale) : formatPlainValue(value);
}

/* -------------------------------------------------------------------------------------------------
 * Text
 * -----------------------------------------------------------------------------------------------*/

export interface TextColumnOptions<TData> extends BaseColumnOptions<TData, string | null | undefined> {
  /** Cut long text off with a tooltip (render with TruncatedCell in your cell renderer). */
  truncate?: boolean;
  /** Render the text yourself (to highlight search matches, for example). */
  render?: (value: string, row: TData) => React.ReactNode;
}

/** Text, sorted with the locale's collator (`numeric: true`, so "Item 2" precedes "Item 10"). */
export function textColumn<TData>(options: TextColumnOptions<TData>): ColumnDef<TData, unknown> {
  return baseColumn(
    options,
    {
      sortingFn: "motifText" as SortingFnOption<TData>,
      cell: ({ getValue, row }) => {
        const value = getValue<string | undefined>();
        if (value === undefined) return <Empty text={options.emptyText} />;
        return options.render ? options.render(value, row.original) : value;
      },
    },
    { align: "start", filterType: "text" },
  );
}

/* -------------------------------------------------------------------------------------------------
 * Numbers
 * -----------------------------------------------------------------------------------------------*/

export interface NumberColumnOptions<TData> extends BaseColumnOptions<TData, number | null | undefined> {
  /** Any Intl.NumberFormat options. */
  format?: Intl.NumberFormatOptions;
  locale?: string;
}

/**
 * A number, right-aligned with tabular figures so digits line up, and sorted numerically
 * (never as text, where "10" sorts before "9").
 */
export function numberColumn<TData>(options: NumberColumnOptions<TData>): ColumnDef<TData, unknown> {
  return numericLike(options, options.format ?? {});
}

export interface CurrencyColumnOptions<TData> extends NumberColumnOptions<TData> {
  /** ISO 4217 code, e.g. "USD". Per row when the table mixes currencies. */
  currency: string | ((row: TData) => string);
}

/** Money. Formatted with the locale's own placement and separators. */
export function currencyColumn<TData>(
  options: CurrencyColumnOptions<TData>,
): ColumnDef<TData, unknown> {
  return numericLike(options, { style: "currency", currency: "USD", ...options.format }, (row) =>
    typeof options.currency === "function" ? options.currency(row) : options.currency,
  );
}

/**
 * A percentage. **The stored value is a fraction** (0.42 → "42%"), matching
 * `Intl.NumberFormat`'s `style: "percent"`; pass `format: { style: "decimal" }` with your own
 * suffix if your data is already 0–100.
 */
export function percentColumn<TData>(
  options: NumberColumnOptions<TData>,
): ColumnDef<TData, unknown> {
  return numericLike(options, { style: "percent", maximumFractionDigits: 1, ...options.format });
}

function numericLike<TData>(
  options: NumberColumnOptions<TData>,
  format: Intl.NumberFormatOptions,
  currencyFor?: (row: TData) => string,
): ColumnDef<TData, unknown> {
  return baseColumn(
    options,
    {
      sortingFn: "motifNumber" as SortingFnOption<TData>,
      cell: ({ getValue, row, table }) => {
        const value = getValue<number | undefined>();
        if (value === undefined || Number.isNaN(value)) return <Empty text={options.emptyText} />;
        const locale = options.locale ?? resolveTableLocale(table);
        const resolved = currencyFor
          ? { ...format, currency: currencyFor(row.original) }
          : format;
        return new Intl.NumberFormat(locale, resolved).format(value);
      },
    },
    {
      align: "numeric",
      filterType: "number-range",
      // Aggregates have no row, so a per-row currency falls back to the column format's own.
      format: (value, locale) => {
        const n = typeof value === "number" ? value : Number(value);
        return Number.isFinite(n) ? new Intl.NumberFormat(options.locale ?? locale, format).format(n) : "";
      },
    },
  );
}

/* -------------------------------------------------------------------------------------------------
 * Dates
 * -----------------------------------------------------------------------------------------------*/

export interface DateColumnOptions<TData>
  extends BaseColumnOptions<TData, string | Date | null | undefined> {
  /** Intl.DateTimeFormat options. Default: a medium date, no time. */
  format?: Intl.DateTimeFormatOptions;
  locale?: string;
  timeZone?: string;
}

/**
 * A date, displayed in the locale's format and **sorted chronologically**, never as the string
 * it is displayed as ("1 April" before "2 March" is the classic bug).
 *
 * Accepts an ISO `"YYYY-MM-DD"` string, a full ISO timestamp or a `Date`. A date-only string is
 * compared as text, which is already chronological for ISO, and is never put through `Date`,
 * so no time zone can shift it to the previous day.
 */
export function dateColumn<TData>(options: DateColumnOptions<TData>): ColumnDef<TData, unknown> {
  return baseColumn(
    options,
    {
      sortingFn: "motifText" as SortingFnOption<TData>,
      cell: ({ getValue, table }) => {
        const raw = getValue<string | Date | undefined>();
        if (raw === undefined) return <Empty text={options.emptyText} />;
        const locale = options.locale ?? resolveTableLocale(table);
        const formatted = formatDateValue(raw, locale, options.format, options.timeZone);
        return formatted ?? <Empty text={options.emptyText} />;
      },
    },
    {
      align: "start",
      filterType: "date-range",
      format: (value, locale) =>
        typeof value === "string" || value instanceof Date
          ? (formatDateValue(value, options.locale ?? locale, options.format, options.timeZone) ?? "")
          : "",
    },
  );
}

/** ISO date-only, e.g. "2026-12-08". */
const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;

function formatDateValue(
  value: string | Date,
  locale: string | undefined,
  format: Intl.DateTimeFormatOptions | undefined,
  timeZone: string | undefined,
): string | null {
  const options: Intl.DateTimeFormatOptions = { dateStyle: "medium", ...format };
  if (typeof value === "string") {
    const match = ISO_DATE.exec(value);
    if (match) {
      // A date-only value has no instant: format it as UTC noon so no zone can move the day.
      const [, y, m, d] = match;
      const utc = new Date(Date.UTC(Number(y), Number(m) - 1, Number(d), 12));
      return new Intl.DateTimeFormat(locale, { ...options, timeZone: "UTC" }).format(utc);
    }
  }
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return new Intl.DateTimeFormat(locale, timeZone ? { ...options, timeZone } : options).format(date);
}

export interface DateTimeColumnOptions<TData> extends DateColumnOptions<TData> {
  /** Render with your own TimeDisplay / RelativeTime instead of the built-in formatter. */
  render?: (value: string | Date, row: TData) => React.ReactNode;
}

/**
 * A timestamp. Zone-aware: pass the `timeZone` the data is *about*, or supply `render` to use
 * the TimeDisplay family (which this file may not import).
 */
export function dateTimeColumn<TData>(
  options: DateTimeColumnOptions<TData>,
): ColumnDef<TData, unknown> {
  return baseColumn(
    options,
    {
      sortingFn: "motifText" as SortingFnOption<TData>,
      cell: ({ getValue, row, table }) => {
        const raw = getValue<string | Date | undefined>();
        if (raw === undefined) return <Empty text={options.emptyText} />;
        if (options.render) return options.render(raw, row.original);
        const locale = options.locale ?? resolveTableLocale(table);
        const formatted = formatDateValue(
          raw,
          locale,
          { dateStyle: "medium", timeStyle: "short", ...options.format },
          options.timeZone,
        );
        return formatted ?? <Empty text={options.emptyText} />;
      },
    },
    {
      align: "start",
      filterType: "date-range",
      format: (value, locale) =>
        typeof value === "string" || value instanceof Date
          ? (formatDateValue(
              value,
              options.locale ?? locale,
              { dateStyle: "medium", timeStyle: "short", ...options.format },
              options.timeZone,
            ) ?? "")
          : "",
    },
  );
}

/* -------------------------------------------------------------------------------------------------
 * Boolean
 * -----------------------------------------------------------------------------------------------*/

export interface BooleanColumnOptions<TData>
  extends BaseColumnOptions<TData, boolean | null | undefined> {
  /** Spoken and exported text. Default "Yes" / "No". */
  labels?: { true: string; false: string };
  /** Draw an icon. The accessible text is rendered alongside it either way. */
  render?: (value: boolean, label: string) => React.ReactNode;
}

/**
 * A yes / no column. The icon is decorative: the text is always present for assistive tech, so
 * a check mark never carries meaning on its own (WCAG 1.1.1).
 */
export function booleanColumn<TData>(
  options: BooleanColumnOptions<TData>,
): ColumnDef<TData, unknown> {
  const labels = options.labels ?? { true: "Yes", false: "No" };
  return baseColumn(
    options,
    {
      sortingFn: "basic",
      cell: ({ getValue }) => {
        const value = getValue<boolean | undefined>();
        if (value === undefined) return <Empty text={options.emptyText} />;
        const label = value ? labels.true : labels.false;
        return options.render ? options.render(value, label) : label;
      },
    },
    {
      align: "center",
      filterType: "boolean",
      exportValue: undefined,
      format: (value) => (value ? labels.true : labels.false),
    },
  );
}

/* -------------------------------------------------------------------------------------------------
 * Status, user, tags (render props: these need other families)
 * -----------------------------------------------------------------------------------------------*/

export interface StatusColumnOptions<TData> extends BaseColumnOptions<TData, string | null | undefined> {
  /** Render the status, usually as a Badge. */
  render: (value: string, row: TData) => React.ReactNode;
  /** Sort order for the statuses. Without it they sort alphabetically. */
  order?: string[];
}

/**
 * A status. Sorted by `order` when given — "pending, active, archived" is a lifecycle, and
 * sorting it alphabetically tells the reader nothing.
 */
export function statusColumn<TData>(
  options: StatusColumnOptions<TData>,
): ColumnDef<TData, unknown> {
  const rank = new Map(options.order?.map((value, index) => [value, index]));
  return baseColumn(
    options,
    {
      sortingFn: options.order
        ? (rowA, rowB, columnId) => {
            const a = rank.get(String(rowA.getValue(columnId))) ?? Number.MAX_SAFE_INTEGER;
            const b = rank.get(String(rowB.getValue(columnId))) ?? Number.MAX_SAFE_INTEGER;
            return a - b;
          }
        : ("motifText" as SortingFnOption<TData>),
      cell: ({ getValue, row }) => {
        const value = getValue<string | undefined>();
        if (value === undefined) return <Empty text={options.emptyText} />;
        return options.render(value, row.original);
      },
    },
    { align: "start", filterType: "multi-select" },
  );
}

export interface UserColumnValue {
  name: string;
  email?: string;
  image?: string;
}

export interface UserColumnOptions<TData>
  extends BaseColumnOptions<TData, UserColumnValue | null | undefined> {
  /** Render the person, usually Avatar + name + email. */
  render: (value: UserColumnValue, row: TData) => React.ReactNode;
}

/** A person. Sorted by name with the locale's collator. */
export function userColumn<TData>(options: UserColumnOptions<TData>): ColumnDef<TData, unknown> {
  return baseColumn(
    options,
    {
      sortingFn: (rowA, rowB, columnId) => {
        const a = rowA.getValue<UserColumnValue | undefined>(columnId);
        const b = rowB.getValue<UserColumnValue | undefined>(columnId);
        return (a?.name ?? "").localeCompare(b?.name ?? "", undefined, { numeric: true });
      },
      cell: ({ getValue, row }) => {
        const value = getValue<UserColumnValue | undefined>();
        if (value === undefined) return <Empty text={options.emptyText} />;
        return options.render(value, row.original);
      },
    },
    {
      align: "start",
      filterType: "text",
      exportValue: (row) => {
        const value = options.accessor(row as TData);
        return value ? (value.email ? `${value.name} <${value.email}>` : value.name) : null;
      },
    },
  );
}

export interface TagsColumnOptions<TData> extends BaseColumnOptions<TData, string[] | null | undefined> {
  /** Render the visible tags and the "+N" overflow. */
  render: (visible: string[], overflow: number, row: TData) => React.ReactNode;
  /** How many to show before collapsing into "+N". Default 3. */
  max?: number;
}

/** A list of tags, with an overflow count. Not sortable by default: a set has no order. */
export function tagsColumn<TData>(options: TagsColumnOptions<TData>): ColumnDef<TData, unknown> {
  const max = Math.max(1, options.max ?? 3);
  return baseColumn(
    { ...options, enableSorting: options.enableSorting ?? false },
    {
      cell: ({ getValue, row }) => {
        const value = getValue<string[] | undefined>();
        if (!value || value.length === 0) return <Empty text={options.emptyText} />;
        return options.render(value.slice(0, max), Math.max(0, value.length - max), row.original);
      },
    },
    {
      align: "start",
      filterType: "multi-select",
      exportValue: (row) => (options.accessor(row as TData) ?? []).join(", "),
    },
  );
}

/* -------------------------------------------------------------------------------------------------
 * Link
 * -----------------------------------------------------------------------------------------------*/

export interface LinkColumnOptions<TData> extends BaseColumnOptions<TData, string | null | undefined> {
  href: (row: TData) => string;
  /** Render with your router's Link. Receives the href and the content. */
  render?: (props: { href: string; children: React.ReactNode; className: string }) => React.ReactNode;
  /**
   * Make the whole row clickable by stretching this link across it. The row must be
   * `position: relative`; nested buttons and checkboxes stay clickable because they sit above
   * it. Only one column per table may do this.
   */
  stretch?: boolean;
}

/**
 * A real `<a href>`, never an `onClick` on the row.
 *
 * That is the whole point of this preset: a link can be opened in a new tab, middle-clicked,
 * copied, focused and read out as a link, and it keeps working when JavaScript fails. The
 * `stretch` option makes the row feel clickable without giving up any of that.
 */
export function linkColumn<TData>(options: LinkColumnOptions<TData>): ColumnDef<TData, unknown> {
  return baseColumn(
    options,
    {
      sortingFn: "motifText" as SortingFnOption<TData>,
      cell: ({ getValue, row }) => {
        const value = getValue<string | undefined>();
        if (value === undefined) return <Empty text={options.emptyText} />;
        const href = options.href(row.original);
        const className = cn(
          "rounded-sm font-medium underline-offset-4 hover:underline",
          "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
          "focus-visible:ring-offset-2 focus-visible:ring-offset-background",
          options.stretch && "after:absolute after:inset-0 after:content-['']",
        );
        if (options.render) return options.render({ href, children: value, className });
        return (
          <a data-slot="data-table-link" href={href} className={className}>
            {value}
          </a>
        );
      },
    },
    { align: "start", filterType: "text" },
  );
}

/* -------------------------------------------------------------------------------------------------
 * Actions
 * -----------------------------------------------------------------------------------------------*/

export interface ActionsColumnOptions<TData> {
  id?: string;
  /** Visually hidden header text. Default "Actions". */
  header?: string;
  /** Render the row's menu (a DropdownMenu, supplied by the consumer). */
  render: (row: TData) => React.ReactNode;
  width?: string;
}

/**
 * The trailing row-actions column. Never sortable, never part of the search or the export,
 * and its header is visually hidden but present, so the column still has an accessible name.
 */
export function actionsColumn<TData>(
  options: ActionsColumnOptions<TData>,
): ColumnDef<TData, unknown> {
  return {
    id: options.id ?? "actions",
    header: options.header ?? "Actions",
    enableSorting: false,
    enableGlobalFilter: false,
    // Day 16: a structural column. These only take effect when the matching features are on
    // (pinning, hiding, grouping), so a Day 15 table renders exactly as before.
    enableHiding: false,
    enableGrouping: false,
    enableResizing: false,
    cell: ({ row }) => options.render(row.original),
    meta: {
      align: "end",
      label: options.header ?? "Actions",
      excludeFromSearch: true,
      exportValue: () => null,
      pin: "end",
      fixed: true,
      mobile: "hidden",
    } satisfies MotifColumnMeta,
  } as ColumnDef<TData, unknown>;
}

/* -------------------------------------------------------------------------------------------------
 * Selection
 * -----------------------------------------------------------------------------------------------*/

export interface SelectionCheckboxProps {
  checked: boolean;
  indeterminate: boolean;
  disabled: boolean;
  onCheckedChange: (checked: boolean) => void;
  "aria-label": string;
}

export interface SelectionColumnOptions<TData> {
  id?: string;
  /** Header checkbox name. Default "Select all rows on this page". */
  headerLabel?: string;
  /** Row checkbox name. Default `Select ${rowLabel}` (rowLabel from useDataTable's getRowLabel). */
  rowLabel?: (row: TData, rowLabel: string) => string;
  /** `"page"` (default) toggles the visible page; `"all"` every row matching the filters. */
  scope?: "page" | "all";
  /** Render the Checkbox family instead of the native input. */
  render?: (props: SelectionCheckboxProps) => React.ReactNode;
}

/**
 * A native checkbox with `indeterminate` (which has no attribute: it is a DOM property, so it
 * is set through a ref). `aria-checked="mixed"` is implied by the property in every engine.
 */
export function IndeterminateCheckbox({
  checked,
  indeterminate,
  disabled,
  onCheckedChange,
  className,
  ...props
}: SelectionCheckboxProps & { className?: string }) {
  const ref = React.useRef<HTMLInputElement>(null);
  React.useEffect(() => {
    if (ref.current) ref.current.indeterminate = indeterminate && !checked;
  }, [indeterminate, checked]);
  return (
    <input
      ref={ref}
      type="checkbox"
      data-slot="data-table-checkbox"
      checked={checked}
      disabled={disabled}
      onChange={(event) => onCheckedChange(event.target.checked)}
      className={cn(
        "size-4 shrink-0 cursor-pointer rounded-xs accent-primary align-middle",
        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
        "focus-visible:ring-offset-2 focus-visible:ring-offset-background",
        "disabled:cursor-not-allowed disabled:opacity-50",
        className,
      )}
      {...props}
    />
  );
}

/**
 * The leading selection column: a header checkbox (page or all, with a mixed state) and one
 * checkbox per row. With tree data, a parent shows the mixed state when some of its children
 * are selected (`useDataTable({ selectSubRows })` decides whether selecting it selects them).
 *
 * Structural: pinned to the start by default, never hidden, reordered, sorted or exported.
 */
export function selectionColumn<TData>(
  options: SelectionColumnOptions<TData> = {},
): ColumnDef<TData, unknown> {
  const render = options.render ?? ((props) => <IndeterminateCheckbox {...props} />);
  return {
    id: options.id ?? "select",
    enableSorting: false,
    enableHiding: false,
    enableGlobalFilter: false,
    enableGrouping: false,
    enableResizing: false,
    size: 44,
    header: ({ table }) => {
      const all = options.scope === "all";
      const checked = all ? table.getIsAllRowsSelected() : table.getIsAllPageRowsSelected();
      const some = all ? table.getIsSomeRowsSelected() : table.getIsSomePageRowsSelected();
      return render({
        checked,
        indeterminate: some && !checked,
        disabled: false,
        onCheckedChange: (value) =>
          all ? table.toggleAllRowsSelected(value) : table.toggleAllPageRowsSelected(value),
        "aria-label": options.headerLabel ?? "Select all rows on this page",
      });
    },
    cell: ({ row, table }) => {
      const label = getRowLabel(table, row.original, row.id);
      return render({
        checked: row.getIsSelected(),
        indeterminate: row.getIsSomeSelected(),
        disabled: !row.getCanSelect(),
        onCheckedChange: (value) => row.toggleSelected(value),
        "aria-label": options.rowLabel ? options.rowLabel(row.original, label) : `Select ${label}`,
      });
    },
    meta: {
      align: "center",
      label: "Selection",
      excludeFromSearch: true,
      exportValue: () => null,
      pin: "start",
      fixed: true,
      mobile: "hidden",
    } satisfies MotifColumnMeta,
  } as ColumnDef<TData, unknown>;
}

/* -------------------------------------------------------------------------------------------------
 * Helpers
 * -----------------------------------------------------------------------------------------------*/

/** The locale the table was built with, stashed in table options by `useDataTable`. */
function resolveTableLocale(table: { options: { meta?: unknown } }): string | undefined {
  const meta = table.options.meta as { locale?: string } | undefined;
  return meta?.locale;
}

/** Reads a column's Motif metadata, with sane defaults. */
export function getColumnMeta(column: { columnDef: { meta?: unknown } }): MotifColumnMeta {
  return (column.columnDef.meta as MotifColumnMeta | undefined) ?? {};
}

/** What `useDataTable` stores in `table.options.meta`. */
export interface DataTableMeta {
  locale?: string;
  /** One `useId()` per table: the base for every derived ARIA id. */
  idBase?: string;
  getRowLabel?: (row: unknown) => string;
}

export function getTableMeta(table: { options: { meta?: unknown } }): DataTableMeta {
  return (table.options.meta as DataTableMeta | undefined) ?? {};
}

/** A row's spoken name ("Show details for Zoë Ames"). Falls back to its id. */
export function getRowLabel(
  table: { options: { meta?: unknown } },
  original: unknown,
  rowId: string,
): string {
  return getTableMeta(table).getRowLabel?.(original) ?? rowId;
}

/**
 * A value safe to put inside an id or a CSS custom property name. Ids derive from row and
 * column ids, which are user data: never put the raw string into an id (CLAUDE.md).
 */
export function sanitizeIdPart(value: string): string {
  let out = "";
  for (const char of value) {
    out += /[A-Za-z0-9_-]/.test(char) ? char : `_${char.codePointAt(0)?.toString(36) ?? ""}`;
  }
  return out || "_";
}
