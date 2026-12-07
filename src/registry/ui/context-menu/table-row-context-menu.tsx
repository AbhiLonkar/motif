import * as React from "react";
import { cn } from "@/lib/utils";
import { RovingFocusProvider, useRovingFocus, useRovingFocusItem } from "@/lib/use-roving-focus";
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuSeparator,
  useContextMenuTarget,
  useContextMenuTrigger,
  type ContextMenuContentProps,
} from "./context-menu";

export interface TableRowAction<Row> {
  id: string;
  label: string;
  icon?: React.ReactNode;
  shortcut?: string;
  destructive?: boolean;
  disabled?: (row: Row) => boolean;
  onSelect: (row: Row) => unknown;
}

export interface TableColumn<Row> {
  key: string;
  header: string;
  cell: (row: Row) => React.ReactNode;
  className?: string;
}

export type TableRowContextMenuProps<Row extends { id: string }> = Omit<
  React.ComponentProps<"table">,
  "children"
> & {
  rows: readonly Row[];
  columns: readonly TableColumn<Row>[];
  actions: readonly TableRowAction<Row>[];
  /** Accessible name of the table (also used as the caption). */
  caption: string;
  /** Visually hide the caption. Default true. */
  hideCaption?: boolean;
  /** Row label in the menu name: "Actions for {label}". */
  getRowLabel: (row: Row) => string;
  /** Props for the portalled menu surface (e.g. a theme `className` from an outer scope). */
  contentProps?: Pick<ContextMenuContentProps, "className" | "container">;
};

function Row<R extends { id: string }>({
  row,
  columns,
}: {
  row: R;
  columns: readonly TableColumn<R>[];
}) {
  const roving = useRovingFocusItem({ value: row.id });
  return (
    <tr
      ref={roving.ref as React.Ref<HTMLTableRowElement>}
      tabIndex={roving.tabIndex}
      onFocus={roving.onFocus}
      data-row-id={row.id}
      data-slot="table-row-context-menu-row"
      className="border-b border-border outline-none last:border-0 hover:bg-muted/50 focus-visible:bg-accent focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
    >
      {columns.map((column) => (
        <td key={column.key} className={cn("px-3 py-2", column.className)}>
          {column.cell(row)}
        </td>
      ))}
    </tr>
  );
}

function RowMenu<R extends { id: string }>({
  rows,
  actions,
  getRowLabel,
  contentProps,
}: Pick<TableRowContextMenuProps<R>, "rows" | "actions" | "getRowLabel" | "contentProps">) {
  const target = useContextMenuTarget();
  const id = target?.closest("[data-row-id]")?.getAttribute("data-row-id");
  const row = id ? rows.find((r) => r.id === id) : undefined;
  if (!row) return <ContextMenuContent aria-label="Table actions" {...contentProps} />;
  const regular = actions.filter((a) => !a.destructive);
  const destructive = actions.filter((a) => a.destructive);
  const render = (action: TableRowAction<R>) => (
    <ContextMenuItem
      key={action.id}
      icon={action.icon}
      shortcut={action.shortcut}
      variant={action.destructive ? "destructive" : "default"}
      disabled={action.disabled?.(row)}
      onSelect={() => action.onSelect(row)}
    >
      {action.label}
    </ContextMenuItem>
  );
  return (
    <ContextMenuContent aria-label={`Actions for ${getRowLabel(row)}`} {...contentProps}>
      {regular.map(render)}
      {regular.length > 0 && destructive.length > 0 ? <ContextMenuSeparator /> : null}
      {destructive.map(render)}
    </ContextMenuContent>
  );
}

function RowsBody<R extends { id: string }>({
  rows,
  columns,
}: Pick<TableRowContextMenuProps<R>, "rows" | "columns">) {
  const trigger = useContextMenuTrigger();
  const roving = useRovingFocus({ orientation: "vertical" });
  return (
    <tbody
      ref={trigger.ref}
      data-context-menu-trigger=""
      onContextMenu={trigger.onContextMenu}
      onKeyDown={(event) => {
        trigger.onKeyDown(event);
        roving.onKeyDown(event);
      }}
      onBlur={roving.onBlur}
      onPointerDown={trigger.onPointerDown}
      onPointerMove={trigger.onPointerMove}
      onPointerUp={trigger.onPointerUp}
      onPointerCancel={trigger.onPointerCancel}
      onClickCapture={trigger.onClickCapture}
      className="pointer-coarse:select-none"
    >
      <RovingFocusProvider value={roving}>
        {rows.map((row) => (
          <Row key={row.id} row={row} columns={columns} />
        ))}
      </RovingFocusProvider>
    </tbody>
  );
}

/**
 * Data table with a context menu per row: right-click or long-press a row, or focus it
 * (one tab stop, ↑ / ↓ move between rows) and press Shift+F10 / the ContextMenu key. The menu is
 * named after the row ("Actions for Invoice 42"); destructive actions come last.
 */
export function TableRowContextMenu<Row extends { id: string }>({
  rows,
  columns,
  actions,
  caption,
  hideCaption = true,
  getRowLabel,
  contentProps,
  className,
  ...props
}: TableRowContextMenuProps<Row>) {
  return (
    <ContextMenu>
      <table
        data-slot="table-row-context-menu"
        className={cn("w-full border-collapse text-start text-sm", className)}
        {...props}
      >
        <caption className={cn("pb-2 text-start text-sm font-medium", hideCaption && "sr-only")}>
          {caption}
        </caption>
        <thead>
          <tr className="border-b border-border text-xs text-muted-foreground">
            {columns.map((column) => (
              <th key={column.key} scope="col" className="px-3 py-2 text-start font-medium">
                {column.header}
              </th>
            ))}
          </tr>
        </thead>
        <RowsBody rows={rows} columns={columns} />
      </table>
      <RowMenu
        rows={rows}
        actions={actions}
        getRowLabel={getRowLabel}
        contentProps={contentProps}
      />
    </ContextMenu>
  );
}
