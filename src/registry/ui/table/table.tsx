import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";
import { dataAttr, type SlotClassNames } from "@/lib/compose";
import { useMergedRefs } from "@/lib/use-merged-refs";

/**
 * Styled semantic table primitives.
 *
 * Every part is the real element (`<table>`, `<thead>`, `<tr>`, `<th>`, `<td>`), so screen
 * readers get the table model for free: row / column counts, header association and
 * navigation keys. Nothing here is a `<div role="table">`.
 *
 * Shared options (density, striping, borders, hover, sticky header) are set once on the root
 * and reach the parts through CSS variables and `data-*` attributes rather than context, so a
 * part still renders correctly if a consumer lifts it out of the default arrangement.
 */

/* -------------------------------------------------------------------------------------------------
 * Density
 * -----------------------------------------------------------------------------------------------*/

export type TableDensity = "compact" | "comfortable" | "spacious";

/**
 * Cell padding per density. `comfortable` is `px-4 py-3`, which is what SkeletonTable draws,
 * so a loading table and a loaded one line up to the pixel.
 */
const DENSITY_PADDING: Record<TableDensity, string> = {
  compact: "0.375rem 0.75rem",
  comfortable: "0.75rem 1rem",
  spacious: "1rem 1.25rem",
};

const DENSITIES = new Set<TableDensity>(["compact", "comfortable", "spacious"]);

function resolveDensity(density: TableDensity | undefined): TableDensity {
  return density && DENSITIES.has(density) ? density : "comfortable";
}

/* -------------------------------------------------------------------------------------------------
 * Root
 * -----------------------------------------------------------------------------------------------*/

export const tableVariants = cva("w-full caption-bottom border-collapse text-sm", {
  variants: {
    /** `auto` sizes to content; `fixed` keeps columns stable while data changes. */
    layout: {
      auto: "table-auto",
      fixed: "table-fixed",
    },
  },
  defaultVariants: { layout: "auto" },
});

export type TableSlot =
  | "scroller"
  | "table"
  | "caption"
  | "header"
  | "body"
  | "footer"
  | "row"
  | "head"
  | "cell";

export type TableProps = Omit<React.ComponentProps<"table">, "children"> &
  VariantProps<typeof tableVariants> & {
    children?: React.ReactNode;
    /** Row padding. Default `"comfortable"` (matches SkeletonTable's `px-4 py-3`). */
    density?: TableDensity;
    /** Zebra-stripe body rows. */
    striped?: boolean;
    /** Vertical rules between cells (horizontal row rules are always drawn). */
    bordered?: boolean;
    /** Highlight body rows on hover and focus-within. Default true. */
    hoverable?: boolean;
    /**
     * Pin the header while the body scrolls. Works against this component's own scroll
     * container and, with `maxHeight` unset, against the page.
     */
    stickyHeader?: boolean;
    /**
     * Cap the scroll container's height (any CSS length). The header stays visible with
     * `stickyHeader`.
     */
    maxHeight?: string;
    /**
     * Wrap the table in the horizontal scroll container. Default true: a table must never
     * widen the page. Pass false only when an ancestor already scrolls.
     */
    scrollable?: boolean;
    /**
     * Accessible name for the scroll region. Only used when the table actually overflows,
     * because a labelled `tabIndex={0}` region that never scrolls is an empty tab stop.
     */
    scrollAreaLabel?: string;
    classNames?: SlotClassNames<TableSlot>;
    /** Props for the scroll container (ref, onScroll, …). */
    scrollerProps?: React.ComponentProps<"div">;
  };

/**
 * A styled semantic `<table>`, wrapped by default in a horizontal scroll container.
 *
 * - **Scrolling is the wrapper's job, never the page's.** When the table is wider than the
 *   wrapper, the wrapper becomes a labelled, keyboard-scrollable region (`tabIndex={0}`) and
 *   fades appear at whichever edges have content beyond them. When it fits, the region is not
 *   focusable and carries no label, so it adds no empty tab stop (WCAG 2.1.1 / 2.4.3).
 * - **Options reach the parts as CSS variables and data attributes**, so `TableCell` picks up
 *   the density even if it is rendered outside this root.
 * - **RTL** is handled with logical properties: the shadows follow the inline start / end
 *   edges, not left / right.
 *
 * CSS: `--table-cell-padding-x`, `--table-cell-padding-y`, `--table-max-height`,
 * `--table-stripe`, `--table-row-hover`, `--table-shadow-size`.
 */
export function Table({
  layout,
  density,
  striped = false,
  bordered = false,
  hoverable = true,
  stickyHeader = false,
  maxHeight,
  scrollable = true,
  scrollAreaLabel,
  className,
  classNames,
  style,
  scrollerProps,
  children,
  ...props
}: TableProps) {
  const resolved = resolveDensity(density);
  const { ref: edgesRef, overflowing, start, end } = useScrollEdges(scrollable);
  // `scrollerProps` is spread after our own props, so its `ref` must be merged rather than
  // allowed to replace the edge tracker's.
  const scrollerRef = useMergedRefs<HTMLDivElement>(edgesRef, scrollerProps?.ref);

  const table = (
    <table
      data-slot="table"
      data-density={resolved}
      data-striped={dataAttr(striped)}
      data-bordered={dataAttr(bordered)}
      data-hoverable={dataAttr(hoverable)}
      data-sticky-header={dataAttr(stickyHeader)}
      className={cn(tableVariants({ layout }), classNames?.table, className)}
      style={
        {
          "--table-cell-padding": DENSITY_PADDING[resolved],
          ...style,
        } as React.CSSProperties
      }
      {...props}
    >
      {children}
    </table>
  );

  if (!scrollable) return table;

  return (
    <div
      ref={scrollerRef}
      data-slot="table-scroller"
      // Only a scrollable region is a tab stop, and only then does it need a name.
      {...(overflowing ? { tabIndex: 0, role: "region", "aria-label": scrollAreaLabel } : {})}
      data-overflowing={dataAttr(overflowing)}
      data-scrolled-start={dataAttr(start)}
      data-scrolled-end={dataAttr(end)}
      className={cn(
        "relative w-full overflow-x-auto overscroll-x-contain",
        "[--table-shadow-size:1.5rem]",
        maxHeight && "overflow-y-auto",
        // Edge fades: inline-start / inline-end so they flip in RTL.
        "before:pointer-events-none before:absolute before:inset-y-0 before:start-0 before:z-1",
        "before:w-(--table-shadow-size) before:opacity-0 before:transition-opacity",
        "before:duration-motion-fast before:ease-motion-out",
        "before:bg-[linear-gradient(to_right,var(--color-foreground)/8%,transparent)]",
        "data-scrolled-start:before:opacity-100 rtl:before:rotate-180",
        "after:pointer-events-none after:absolute after:inset-y-0 after:end-0 after:z-1",
        "after:w-(--table-shadow-size) after:opacity-0 after:transition-opacity",
        "after:duration-motion-fast after:ease-motion-out",
        "after:bg-[linear-gradient(to_left,var(--color-foreground)/8%,transparent)]",
        "data-scrolled-end:after:opacity-100 rtl:after:rotate-180",
        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
        "focus-visible:ring-offset-2 focus-visible:ring-offset-background",
        classNames?.scroller,
      )}
      style={
        maxHeight ? ({ "--table-max-height": maxHeight, maxHeight } as React.CSSProperties) : undefined
      }
      {...scrollerProps}
      ref={scrollerRef}
    >
      {table}
    </div>
  );
}

/* -------------------------------------------------------------------------------------------------
 * Scroll edges
 * -----------------------------------------------------------------------------------------------*/

/**
 * Tracks whether an element scrolls horizontally and which edges have content beyond them.
 *
 * Reads layout only on scroll and on resize (both already-batched events), and stores the
 * result as three booleans, so a scroll produces at most one render and only when an edge
 * actually crosses. `ResizeObserver` covers the table growing or the container shrinking;
 * the scroll listener is passive.
 */
function useScrollEdges(enabled: boolean) {
  const [node, setNode] = React.useState<HTMLDivElement | null>(null);
  const [state, setState] = React.useState({ overflowing: false, start: false, end: false });

  React.useEffect(() => {
    if (!node || !enabled) return;

    const measure = () => {
      const { scrollWidth, clientWidth, scrollLeft } = node;
      // scrollLeft is negative in RTL in most engines; the distance is what matters.
      const offset = Math.abs(scrollLeft);
      const overflowing = scrollWidth - clientWidth > 1;
      const next = {
        overflowing,
        start: overflowing && offset > 1,
        end: overflowing && offset < scrollWidth - clientWidth - 1,
      };
      setState((prev) =>
        prev.overflowing === next.overflowing && prev.start === next.start && prev.end === next.end
          ? prev
          : next,
      );
    };

    measure();
    node.addEventListener("scroll", measure, { passive: true });
    let observer: ResizeObserver | undefined;
    if (typeof ResizeObserver !== "undefined") {
      observer = new ResizeObserver(measure);
      observer.observe(node);
      // The table itself growing matters as much as the container shrinking.
      const table = node.querySelector("table");
      if (table) observer.observe(table);
    }
    return () => {
      node.removeEventListener("scroll", measure);
      observer?.disconnect();
    };
  }, [node, enabled]);

  const ref = React.useCallback((element: HTMLDivElement | null) => setNode(element), []);
  return { ref, ...state } as const;
}

/* -------------------------------------------------------------------------------------------------
 * Caption
 * -----------------------------------------------------------------------------------------------*/

export type TableCaptionProps = React.ComponentProps<"caption"> & {
  /** Keep the caption for assistive tech but hide it visually. */
  visuallyHidden?: boolean;
};

/**
 * The table's caption. A table should always have one: it is the accessible name, and
 * `visuallyHidden` keeps that name without showing it.
 */
export function TableCaption({ visuallyHidden, className, ...props }: TableCaptionProps) {
  return (
    <caption
      data-slot="table-caption"
      className={cn(
        visuallyHidden
          ? "absolute h-px w-px overflow-hidden border-0 p-0 whitespace-nowrap [clip-path:inset(50%)]"
          : "mt-4 text-sm text-muted-foreground",
        className,
      )}
      {...props}
    />
  );
}

/* -------------------------------------------------------------------------------------------------
 * Sections
 * -----------------------------------------------------------------------------------------------*/

export type TableHeaderProps = React.ComponentProps<"thead">;

/**
 * `<thead>`. Sticks to the top of the scroll container when the root sets `stickyHeader`
 * (`position: sticky` on the cells, since a sticky `<thead>` is unreliable across engines).
 */
export function TableHeader({ className, ...props }: TableHeaderProps) {
  return (
    <thead
      data-slot="table-header"
      className={cn("[&_tr]:border-b [&_tr]:border-border", className)}
      {...props}
    />
  );
}

export type TableBodyProps = React.ComponentProps<"tbody">;

export function TableBody({ className, ...props }: TableBodyProps) {
  return (
    <tbody
      data-slot="table-body"
      className={cn("[&_tr:last-child]:border-0", className)}
      {...props}
    />
  );
}

export type TableFooterProps = React.ComponentProps<"tfoot">;

/** `<tfoot>` for totals. Sticks to the bottom of a capped scroll container. */
export function TableFooter({ className, ...props }: TableFooterProps) {
  return (
    <tfoot
      data-slot="table-footer"
      className={cn(
        "border-t border-border bg-muted/50 font-medium [&>tr]:last:border-b-0",
        "in-data-[sticky-header]:sticky in-data-[sticky-header]:bottom-0 in-data-[sticky-header]:z-2",
        className,
      )}
      {...props}
    />
  );
}

/* -------------------------------------------------------------------------------------------------
 * Row
 * -----------------------------------------------------------------------------------------------*/

export type TableRowProps = React.ComponentProps<"tr"> & {
  /** Selected row: sets `data-selected` and `aria-selected`. */
  selected?: boolean;
  /** Non-interactive row: dims it and marks it for descendant controls. */
  disabled?: boolean;
  /** Draws attention without implying selection (a search hit, a just-changed row). */
  highlighted?: boolean;
};

/**
 * A table row.
 *
 * `selected` sets both `data-selected` (styling) and `aria-selected` (announced). Striping,
 * hover and borders are inherited from the root's data attributes, so a row keeps the table's
 * look wherever it is rendered.
 */
export function TableRow({
  selected,
  disabled,
  highlighted,
  className,
  ...props
}: TableRowProps) {
  return (
    <tr
      data-slot="table-row"
      data-selected={dataAttr(selected)}
      data-disabled={dataAttr(disabled)}
      data-highlighted={dataAttr(highlighted)}
      aria-selected={selected}
      aria-disabled={disabled || undefined}
      className={cn(
        "border-b border-border transition-colors duration-motion-fast ease-motion-out",
        "[--table-stripe:var(--color-muted)/40] [--table-row-hover:var(--color-muted)/60]",
        // Striping and hover are opt-in from the root, so a bare <TableRow> stays plain.
        "in-data-[striped]:even:bg-(--table-stripe)",
        "in-data-[hoverable]:hover:bg-(--table-row-hover)",
        "in-data-[hoverable]:focus-within:bg-(--table-row-hover)",
        "data-selected:bg-primary/10 data-selected:hover:bg-primary/15",
        "data-highlighted:bg-accent/40",
        "data-disabled:opacity-60",
        className,
      )}
      {...props}
    />
  );
}

/* -------------------------------------------------------------------------------------------------
 * Cells
 * -----------------------------------------------------------------------------------------------*/

/** Alignment shared by `TableHead` and `TableCell`. `numeric` is end + tabular figures. */
export type TableCellAlign = "start" | "center" | "end" | "numeric";

const ALIGN: Record<TableCellAlign, string> = {
  start: "text-start",
  center: "text-center",
  end: "text-end",
  // Tabular figures keep digits in a column; end alignment lines up the decimal point.
  numeric: "text-end tabular-nums",
};

type CellCommonProps = {
  align?: TableCellAlign;
  /**
   * Truncate to one line with an ellipsis. Needs a width constraint to bite: either
   * `layout="fixed"` on the root or a width on the column.
   */
  truncate?: boolean;
  /** Clamp to N lines (2–6). Overrides `truncate`. */
  clamp?: number;
};

const MIN_CLAMP = 2;
const MAX_CLAMP = 6;

function cellCommonClasses({ align = "start", truncate, clamp }: CellCommonProps) {
  const lines = typeof clamp === "number" && Number.isFinite(clamp) ? Math.round(clamp) : undefined;
  const clamped = lines !== undefined && lines >= MIN_CLAMP && lines <= MAX_CLAMP;
  return {
    className: cn(
      "p-(--table-cell-padding) align-middle",
      ALIGN[align] ?? ALIGN.start,
      "in-data-[bordered]:border-s in-data-[bordered]:border-border",
      "in-data-[bordered]:first:border-s-0",
      truncate && !clamped && "max-w-0 truncate",
      clamped && "overflow-hidden [display:-webkit-box] [-webkit-box-orient:vertical]",
    ),
    style: clamped ? ({ WebkitLineClamp: lines } as React.CSSProperties) : undefined,
  };
}

// `align` is a deprecated native attribute on <th> / <td> with its own narrow union, so it is
// omitted rather than intersected: without this, `align="numeric"` fails to typecheck.
export type TableHeadProps = Omit<React.ComponentProps<"th">, "align"> & CellCommonProps;

/**
 * A header cell. Always renders a real `<th>`; set `scope="col"` (default) or `"row"` so the
 * association is explicit rather than inferred.
 */
export function TableHead({
  align,
  truncate,
  clamp,
  scope = "col",
  className,
  style,
  ...props
}: TableHeadProps) {
  const common = cellCommonClasses({ align, truncate, clamp });
  return (
    <th
      data-slot="table-head"
      scope={scope}
      data-align={align ?? "start"}
      className={cn(
        "font-medium text-muted-foreground whitespace-nowrap",
        common.className,
        // Sticky lives on the cell: a sticky <thead> is not reliable across engines.
        "in-data-[sticky-header]:sticky in-data-[sticky-header]:top-0 in-data-[sticky-header]:z-2",
        "in-data-[sticky-header]:bg-background",
        className,
      )}
      style={{ ...common.style, ...style }}
      {...props}
    />
  );
}

export type TableCellProps = Omit<React.ComponentProps<"td">, "align"> & CellCommonProps;

export function TableCell({
  align,
  truncate,
  clamp,
  className,
  style,
  ...props
}: TableCellProps) {
  const common = cellCommonClasses({ align, truncate, clamp });
  return (
    <td
      data-slot="table-cell"
      data-align={align ?? "start"}
      className={cn(common.className, className)}
      style={{ ...common.style, ...style }}
      {...props}
    />
  );
}

/* -------------------------------------------------------------------------------------------------
 * Truncation detection
 * -----------------------------------------------------------------------------------------------*/

/**
 * Reports whether an element's text is actually being cut off.
 *
 * A tooltip repeating text that is fully visible is noise, so truncation-tooltip helpers gate
 * on this rather than on the `truncate` prop. Re-measured on resize and whenever the measured
 * text changes; comparison is `scrollWidth > clientWidth` (plus height for a line clamp), with
 * a pixel of slack for sub-pixel layout.
 */
export function useIsTruncated<T extends HTMLElement = HTMLElement>(text?: React.ReactNode) {
  const [node, setNode] = React.useState<T | null>(null);
  const [truncated, setTruncated] = React.useState(false);

  React.useEffect(() => {
    if (!node) return;
    const measure = () => {
      const next =
        node.scrollWidth - node.clientWidth > 1 || node.scrollHeight - node.clientHeight > 1;
      setTruncated((prev) => (prev === next ? prev : next));
    };
    measure();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(measure);
    observer.observe(node);
    return () => observer.disconnect();
  }, [node, text]);

  const ref = React.useCallback((element: T | null) => setNode(element), []);
  return { ref, truncated } as const;
}
