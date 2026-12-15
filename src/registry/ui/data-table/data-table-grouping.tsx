import * as React from "react";
import type { Column, Row, Table as TanStackTable } from "@tanstack/react-table";
import { ChevronRight, ChevronsDownUp, ChevronsUpDown, Group, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { useMessages } from "@/lib/locale";
import {
  MenuCheckboxItem,
  MenuContent,
  MenuGroup,
  MenuItem,
  MenuLabel,
  MenuRoot,
  MenuSeparator,
  MenuTrigger,
} from "@/lib/menu";
import { formatColumnValue, getColumnMeta, getTableMeta, type AggregationKind } from "./columns";
import { getRenderedColumns } from "./use-data-table";
import { pinnedCellProps, type DataTableFeature } from "./data-table";

/**
 * Grouping and totals.
 *
 * Turn it on with `useDataTable({ enableGrouping: true })` (the grouped row model) and pass
 * `useDataTableGrouping(table)` in `features`. Group by columns from `DataTableGroupByMenu` or
 * the column header menu.
 *
 * - **Group rows** show the column, the value and the row count in a real toggle button
 *   (`aria-expanded`), and each column's **aggregate** (`aggregation: "sum" | "avg" | "min" |
 *   "max" | "count" | "uniqueCount" | fn` on the column) formatted with the column's own
 *   formatter — a currency column's sum is money, a date column's max is a date. Counts are
 *   always plain numbers.
 * - **Footer totals** (`totals`) aggregate the rows that match the filters (default) or only the
 *   current page (`totalsScope: "page"`), in a `<tfoot>` that can stick to the bottom of the
 *   scroll container.
 *
 * **Server grouping (contract only).** With `mode: "server"` the engine does not group: send
 * `grouping` (column ids, outermost first) and `expanded` to the server and return rows whose
 * `getSubRows` yields each group's children. A group row must carry its grouping value under
 * the grouping column's accessor, its aggregates under the aggregated columns' accessors, and a
 * leaf count the table reads through `getGroupCount`. Footer totals come from the server too
 * (`totals: { values }`), because the client only sees one page.
 */

/* -------------------------------------------------------------------------------------------------
 * Messages
 * -----------------------------------------------------------------------------------------------*/

export interface DataTableGroupingMessages {
  groupBy: string;
  groupedBy: (columns: string) => string;
  clearGrouping: string;
  expandAllGroups: string;
  collapseAllGroups: string;
  group: (column: string, value: string, count: number) => string;
  rowCount: (count: number) => string;
  total: string;
  aggregateLabel: (kind: string, column: string) => string;
  emptyValue: string;
  noGroupableColumns: string;
}

export const DEFAULT_DATA_TABLE_GROUPING_MESSAGES: DataTableGroupingMessages = {
  groupBy: "Group by",
  groupedBy: (columns) => `Grouped by ${columns}`,
  clearGrouping: "Clear grouping",
  expandAllGroups: "Expand all groups",
  collapseAllGroups: "Collapse all groups",
  group: (column, value, count) => `${column}: ${value}, ${count === 1 ? "1 row" : `${count} rows`}`,
  rowCount: (count) => (count === 1 ? "1 row" : `${count} rows`),
  total: "Total",
  aggregateLabel: (kind, column) => `${kind} of ${column}`,
  emptyValue: "(empty)",
  noGroupableColumns: "No columns can be grouped",
};

const AGGREGATE_NAME: Record<AggregationKind, string> = {
  sum: "Sum",
  avg: "Average",
  min: "Minimum",
  max: "Maximum",
  count: "Count",
  uniqueCount: "Unique",
};

/* -------------------------------------------------------------------------------------------------
 * Aggregation (footer totals; group rows use the engine's own)
 * -----------------------------------------------------------------------------------------------*/

function compare(a: unknown, b: unknown) {
  if (typeof a === "number" && typeof b === "number") return a - b;
  if (a instanceof Date && b instanceof Date) return a.getTime() - b.getTime();
  return String(a).localeCompare(String(b));
}

/** Aggregates values the way the group rows do. Empty values are skipped (except by count). */
export function aggregateValues(
  aggregation: AggregationKind | ((values: unknown[]) => unknown),
  values: unknown[],
): unknown {
  if (typeof aggregation === "function") return aggregation(values);
  const present = values.filter((value) => value !== undefined && value !== null && value !== "");
  switch (aggregation) {
    case "count":
      return values.length;
    case "uniqueCount":
      return new Set(present.map((value) => (value instanceof Date ? value.getTime() : value))).size;
    case "sum":
    case "avg": {
      const numbers = present.filter((value): value is number => typeof value === "number" && Number.isFinite(value));
      if (numbers.length === 0) return undefined;
      const sum = numbers.reduce((total, value) => total + value, 0);
      return aggregation === "sum" ? sum : sum / numbers.length;
    }
    case "min":
    case "max": {
      if (present.length === 0) return undefined;
      return present.reduce((best, value) =>
        (aggregation === "min" ? compare(value, best) < 0 : compare(value, best) > 0) ? value : best,
      );
    }
    default:
      return undefined;
  }
}

/** An aggregate as text: counts as plain numbers, everything else through the column's formatter. */
export function formatAggregate<TData>(
  column: Column<TData, unknown>,
  value: unknown,
  locale: string | undefined,
): string {
  const aggregation = getColumnMeta(column).aggregation;
  if (value === undefined || value === null) return "";
  if (aggregation === "count" || aggregation === "uniqueCount") {
    return typeof value === "number" ? new Intl.NumberFormat(locale).format(value) : String(value);
  }
  return formatColumnValue(column, value, locale);
}

/* -------------------------------------------------------------------------------------------------
 * Hook
 * -----------------------------------------------------------------------------------------------*/

export interface UseDataTableGroupingOptions {
  /** Show a totals row in the footer. `{ values }` supplies server-computed totals by column id. */
  totals?: boolean | { values: Record<string, unknown> };
  /** Totals over every row matching the filters (default) or only the current page. */
  totalsScope?: "filtered" | "page";
  /** Keep the totals row visible at the bottom of the scroll container. */
  stickyFooter?: boolean;
  /** Indent per nesting level, px. Default: `--data-table-indent` or 20px. */
  indent?: number;
  /** Server grouping: a group row's leaf count. */
  getGroupCount?: (row: Row<unknown>) => number;
  messages?: Partial<DataTableGroupingMessages>;
}

export function useDataTableGrouping<TData>(
  table: TanStackTable<TData>,
  {
    totals = false,
    totalsScope = "filtered",
    stickyFooter = false,
    indent,
    getGroupCount,
    messages: messagesProp,
  }: UseDataTableGroupingOptions = {},
): DataTableFeature<TData> {
  const messages = useMessages(DEFAULT_DATA_TABLE_GROUPING_MESSAGES, messagesProp);
  const locale = getTableMeta(table).locale;
  const grouping = table.getState().grouping;
  const columns = getRenderedColumns(table);
  // The group label sits in the first data column (structural ones — selection, expander —
  // stay empty on a group row).
  const labelColumnId = columns.find((column) => !getColumnMeta(column).fixed)?.id ?? columns[0]?.id;

  const label = (column: Column<TData, unknown>) => {
    const header = column.columnDef.header;
    return getColumnMeta(column).label ?? (typeof header === "string" ? header : column.id);
  };

  const groupCount = (row: Row<TData>) =>
    getGroupCount ? getGroupCount(row as Row<unknown>) : row.getLeafRows().filter((leaf) => !leaf.getIsGrouped()).length;

  const totalsRow = () => {
    if (!totals) return null;
    const serverValues = typeof totals === "object" ? totals.values : undefined;
    const source =
      totalsScope === "page"
        ? table.getPaginationRowModel().rows.flatMap((row) =>
            row.getIsGrouped() ? row.getLeafRows().filter((leaf) => !leaf.getIsGrouped()) : [row],
          )
        : table.getFilteredRowModel().rows;
    return (
      <tr data-slot="data-table-totals-row" className="border-t border-border">
        {columns.map((column) => {
          const meta = getColumnMeta(column);
          let text = "";
          if (column.id === labelColumnId) {
            text = messages.total;
          } else if (serverValues && column.id in serverValues) {
            text = formatAggregate(column, serverValues[column.id], locale);
          } else if (meta.aggregation) {
            text = formatAggregate(
              column,
              aggregateValues(meta.aggregation, source.map((row) => row.getValue(column.id))),
              locale,
            );
          }
          const pinned = pinnedCellProps(column, true);
          return (
            <td
              key={column.id}
              data-column-id={column.id}
              data-slot="data-table-total"
              {...pinned}
              style={{
                ...(pinned?.style as React.CSSProperties | undefined),
                ...(stickyFooter ? { position: "sticky", bottom: 0 } : {}),
              }}
              className={cn(
                "px-(--table-cell-px,1rem) py-(--table-cell-py,0.75rem) font-medium tabular-nums",
                "bg-[color-mix(in_oklab,var(--color-muted)_60%,var(--color-background))]",
                stickyFooter && "z-2",
                meta.align === "end" || meta.align === "numeric" ? "text-end" : meta.align === "center" ? "text-center" : "text-start",
                pinned?.className as string | undefined,
              )}
            >
              {column.id === labelColumnId ? <span>{text}</span> : text}
            </td>
          );
        })}
      </tr>
    );
  };

  return {
    key: "grouping",
    getRowProps: (row) =>
      row.getIsGrouped()
        ? {
            "data-slot": "data-table-group-row",
            "data-group-depth": row.depth,
            className: "bg-muted/40 font-medium hover:bg-muted/60",
          }
        : {},
    renderCellContent: (cell, content) => {
      const row = cell.row;
      if (!row.getIsGrouped()) return content;
      const column = cell.column;
      if (column.id === labelColumnId) {
        const groupColumnId = row.groupingColumnId ?? grouping[row.depth];
        const groupColumn = groupColumnId ? table.getColumn(groupColumnId) : undefined;
        const value = row.groupingValue;
        const valueText =
          value === undefined || value === null || value === ""
            ? messages.emptyValue
            : groupColumn
              ? formatColumnValue(groupColumn, value, locale)
              : String(value);
        const columnText = groupColumn ? label(groupColumn) : "";
        const count = groupCount(row);
        const expanded = row.getIsExpanded();
        return (
          <span
            className="flex min-w-0 items-center gap-1"
            style={{
              ...(indent !== undefined ? { "--data-table-indent": `${indent}px` } : {}),
              paddingInlineStart: `calc(var(--data-table-indent, 20px) * ${row.depth})`,
            } as React.CSSProperties}
          >
            <button
              type="button"
              aria-expanded={expanded}
              aria-label={messages.group(columnText, valueText, count)}
              data-slot="data-table-group-toggle"
              data-state={expanded ? "open" : "closed"}
              onClick={() => row.toggleExpanded()}
              className="-ms-1 inline-flex min-w-0 items-center gap-1.5 rounded-sm px-1 py-0.5 text-start hover:bg-accent hover:text-accent-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <ChevronRight
                aria-hidden
                className={cn(
                  "size-4 shrink-0 transition-transform duration-motion-fast ease-motion-out motion-reduce:transition-none rtl:-scale-x-100",
                  expanded && "rotate-90 rtl:-rotate-90",
                )}
              />
              <span aria-hidden className="text-muted-foreground">
                {columnText}:
              </span>
              <span aria-hidden className="truncate">
                {valueText}
              </span>
              <span
                aria-hidden
                data-slot="data-table-group-count"
                className="rounded-full bg-muted px-1.5 text-xs font-normal tabular-nums text-muted-foreground"
              >
                {new Intl.NumberFormat(locale).format(count)}
              </span>
            </button>
          </span>
        );
      }
      const meta = getColumnMeta(column);
      if (meta.fixed || !meta.aggregation) return null;
      const text = formatAggregate(column, row.getValue(column.id), locale);
      if (!text) return null;
      const kind = typeof meta.aggregation === "string" ? AGGREGATE_NAME[meta.aggregation] : "";
      return (
        <span data-slot="data-table-aggregate" className="tabular-nums">
          {kind && <span className="sr-only">{messages.aggregateLabel(kind, label(column))}: </span>}
          {text}
        </span>
      );
    },
    renderFooter: totals ? () => totalsRow() : undefined,
  };
}

/* -------------------------------------------------------------------------------------------------
 * Group-by menu
 * -----------------------------------------------------------------------------------------------*/

export interface DataTableGroupByMenuProps<TData> {
  table: TanStackTable<TData>;
  /** Expand every group when grouping changes. Default false (groups start collapsed). */
  expandOnGroup?: boolean;
  messages?: Partial<DataTableGroupingMessages>;
  className?: string;
}

/** Toolbar control: pick grouping columns (in order), clear, expand / collapse every group. */
export function DataTableGroupByMenu<TData>({
  table,
  expandOnGroup = false,
  messages: messagesProp,
  className,
}: DataTableGroupByMenuProps<TData>) {
  const messages = useMessages(DEFAULT_DATA_TABLE_GROUPING_MESSAGES, messagesProp);
  const grouping = table.getState().grouping;
  const columns = table.getAllLeafColumns().filter((column) => column.getCanGroup() && !getColumnMeta(column).fixed);
  const labelOf = (column: Column<TData, unknown>) => {
    const header = column.columnDef.header;
    return getColumnMeta(column).label ?? (typeof header === "string" ? header : column.id);
  };
  const groupedLabels = grouping
    .map((id) => table.getColumn(id))
    .filter((column): column is Column<TData, unknown> => Boolean(column))
    .map(labelOf);

  const setGrouping = (next: string[]) => {
    table.setGrouping(next);
    if (expandOnGroup && next.length > 0) table.setExpanded(true);
  };

  return (
    <MenuRoot>
      <MenuTrigger
        data-slot="data-table-group-by"
        data-state={grouping.length > 0 ? "active" : "inactive"}
        className={cn(
          "inline-flex h-9 items-center gap-2 rounded-md border border-border bg-background px-3 text-sm font-medium",
          "transition-colors duration-motion-fast ease-motion-out hover:bg-accent hover:text-accent-foreground",
          "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
          "data-[state=active]:border-primary/50",
          className,
        )}
      >
        <Group aria-hidden className="size-4" />
        {messages.groupBy}
        {grouping.length > 0 && (
          <>
            <span aria-hidden className="rounded-full bg-primary px-1.5 text-xs text-primary-foreground tabular-nums">
              {grouping.length}
            </span>
            <span className="sr-only">{messages.groupedBy(groupedLabels.join(", "))}</span>
          </>
        )}
      </MenuTrigger>
      <MenuContent align="end" className="min-w-52">
        <MenuGroup>
          <MenuLabel>{messages.groupBy}</MenuLabel>
          {columns.length === 0 && <MenuItem disabled>{messages.noGroupableColumns}</MenuItem>}
          {columns.map((column) => {
            const index = grouping.indexOf(column.id);
            return (
              <MenuCheckboxItem
                key={column.id}
                checked={index > -1}
                closeOnSelect={false}
                textValue={labelOf(column)}
                onCheckedChange={(checked) =>
                  setGrouping(checked ? [...grouping, column.id] : grouping.filter((id) => id !== column.id))
                }
              >
                <span className="flex-1">{labelOf(column)}</span>
                {index > -1 && grouping.length > 1 && (
                  <span aria-hidden className="ms-2 text-xs text-muted-foreground tabular-nums">
                    {index + 1}
                  </span>
                )}
              </MenuCheckboxItem>
            );
          })}
        </MenuGroup>
        {grouping.length > 0 && (
          <>
            <MenuSeparator />
            <MenuItem icon={<ChevronsUpDown />} onSelect={() => table.toggleAllRowsExpanded(true)}>
              {messages.expandAllGroups}
            </MenuItem>
            <MenuItem icon={<ChevronsDownUp />} onSelect={() => table.toggleAllRowsExpanded(false)}>
              {messages.collapseAllGroups}
            </MenuItem>
            <MenuItem icon={<X />} onSelect={() => setGrouping([])}>
              {messages.clearGrouping}
            </MenuItem>
          </>
        )}
      </MenuContent>
    </MenuRoot>
  );
}
