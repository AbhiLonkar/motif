import * as React from "react";

/**
 * The table primitives `DataTable` renders with.
 *
 * **Why this indirection exists.** A registry component may import `@/lib/*` and its own
 * folder, never another family — so a user who copies `data-table` gets a working table
 * without also being forced to copy `table`, and the two families stay independently
 * installable. It is the same reason `date-picker-core` takes a Calendar as a child.
 *
 * The defaults below are plain semantic elements with minimal styling, so `DataTable` works
 * on its own. Pass the `table` family's components to get density, striping, the sticky
 * header and the scroll container:
 *
 * ```tsx
 * import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell, TableCaption } from "@/components/ui/table";
 *
 * <DataTable table={table} components={{ Table, TableHeader, TableBody, TableRow, TableHead, TableCell, TableCaption }} />
 * ```
 */

export type TableDensity = "compact" | "comfortable" | "spacious";

export type TableCellAlign = "start" | "center" | "end" | "numeric";

/** Props the root receives. A replacement may ignore any it does not support. */
export interface TableRootProps extends Omit<React.ComponentProps<"table">, "children"> {
  children?: React.ReactNode;
  density?: TableDensity;
  striped?: boolean;
  bordered?: boolean;
  stickyHeader?: boolean;
  maxHeight?: string;
  scrollAreaLabel?: string;
  /**
   * Props for the scroll container (Day 16: the virtualizer's ref and scroll listener). The
   * `table` family's Table already accepts this prop under the same name.
   */
  scrollerProps?: React.ComponentProps<"div">;
}

export interface TableRowLikeProps extends React.ComponentProps<"tr"> {
  selected?: boolean;
  disabled?: boolean;
  highlighted?: boolean;
}

export interface TableCellLikeProps extends Omit<React.ComponentProps<"td">, "align"> {
  align?: TableCellAlign;
  truncate?: boolean;
  clamp?: number;
}

export interface TableHeadLikeProps extends Omit<React.ComponentProps<"th">, "align"> {
  align?: TableCellAlign;
  truncate?: boolean;
  clamp?: number;
}

export interface TableCaptionLikeProps extends React.ComponentProps<"caption"> {
  visuallyHidden?: boolean;
}

export interface TableComponents {
  Table: React.ComponentType<TableRootProps>;
  TableHeader: React.ComponentType<React.ComponentProps<"thead">>;
  TableBody: React.ComponentType<React.ComponentProps<"tbody">>;
  TableRow: React.ComponentType<TableRowLikeProps>;
  TableHead: React.ComponentType<TableHeadLikeProps>;
  TableCell: React.ComponentType<TableCellLikeProps>;
  TableCaption: React.ComponentType<TableCaptionLikeProps>;
  /** Optional (a feature's `renderFooter` rows). Defaults to a plain `<tfoot>`. */
  TableFooter?: React.ComponentType<React.ComponentProps<"tfoot">>;
}

const ALIGN: Record<TableCellAlign, string> = {
  start: "text-start",
  center: "text-center",
  end: "text-end",
  numeric: "text-end tabular-nums",
};

const SR_ONLY =
  "absolute h-px w-px overflow-hidden border-0 p-0 whitespace-nowrap [clip-path:inset(50%)]";

/** Minimal, unstyled-but-semantic defaults so DataTable renders on its own. */
export const defaultTableComponents: TableComponents = {
  Table: ({
    children,
    density,
    striped,
    bordered,
    stickyHeader,
    maxHeight,
    scrollAreaLabel,
    scrollerProps,
    className,
    ...props
  }) => (
    <div
      className="relative w-full overflow-x-auto"
      style={maxHeight ? { maxHeight, overflowY: "auto" } : undefined}
      {...(scrollAreaLabel ? { role: "region", "aria-label": scrollAreaLabel, tabIndex: 0 } : {})}
      {...scrollerProps}
    >
      <table
        data-slot="table"
        data-density={density}
        data-striped={striped ? "" : undefined}
        data-bordered={bordered ? "" : undefined}
        data-sticky-header={stickyHeader ? "" : undefined}
        className={["w-full caption-bottom border-collapse text-sm", className]
          .filter(Boolean)
          .join(" ")}
        {...props}
      >
        {children}
      </table>
    </div>
  ),
  TableHeader: (props) => <thead data-slot="table-header" {...props} />,
  TableFooter: (props) => <tfoot data-slot="table-footer" {...props} />,
  TableBody: (props) => <tbody data-slot="table-body" {...props} />,
  TableRow: ({ selected, disabled, highlighted, className, ...props }) => (
    <tr
      data-slot="table-row"
      data-selected={selected ? "" : undefined}
      data-disabled={disabled ? "" : undefined}
      data-highlighted={highlighted ? "" : undefined}
      aria-selected={selected}
      aria-disabled={disabled || undefined}
      className={["border-b border-border", className].filter(Boolean).join(" ")}
      {...props}
    />
  ),
  // `clamp` is dropped rather than destructured into an unused binding: these defaults do not
  // implement line clamping (the `table` family does), and it must not reach the DOM.
  TableHead: ({ align = "start", scope = "col", className, ...rest }) => {
    const { truncate: _t, clamp: _c, ...props } = rest;
    void _t;
    void _c;
    return (
      <th
        data-slot="table-head"
        scope={scope}
        data-align={align}
        className={["px-4 py-3 font-medium text-muted-foreground", ALIGN[align], className]
          .filter(Boolean)
          .join(" ")}
        {...props}
      />
    );
  },
  TableCell: ({ align = "start", truncate, className, ...rest }) => {
    const { clamp: _c, ...props } = rest;
    void _c;
    return (
      <td
        data-slot="table-cell"
        data-align={align}
        className={[
          "px-4 py-3 align-middle",
          ALIGN[align],
          truncate && "max-w-0 truncate",
          className,
        ]
          .filter(Boolean)
          .join(" ")}
        {...props}
      />
    );
  },
  TableCaption: ({ visuallyHidden, className, ...props }) => (
    <caption
      data-slot="table-caption"
      className={[visuallyHidden ? SR_ONLY : "mt-4 text-sm text-muted-foreground", className]
        .filter(Boolean)
        .join(" ")}
      {...props}
    />
  ),
};
