import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";
import { composeEventHandlers, dataAttr } from "@/lib/compose";
import { useMergedRefs } from "@/lib/use-merged-refs";

// Re-exported so variant files only need "./grid".
export { composeEventHandlers, dataAttr, type SlotClassNames } from "@/lib/compose";

/* -------------------------------------------------------------------------------------------------
 * Responsive values
 * -----------------------------------------------------------------------------------------------*/

/** Mobile-first breakpoints, matching Tailwind's defaults (sm 40rem, md 48rem, lg 64rem, xl 80rem). */
export const GRID_BREAKPOINTS = ["base", "sm", "md", "lg", "xl"] as const;
export type GridBreakpoint = (typeof GRID_BREAKPOINTS)[number];

/** A number, or one number per breakpoint (`{ base: 1, md: 2, xl: 4 }`); missing ones inherit the smaller. */
export type ResponsiveNumber = number | Partial<Record<GridBreakpoint, number>>;

export const MAX_GRID_COLUMNS = 12;
const DEFAULT_COLUMNS: ResponsiveNumber = { base: 1, sm: 2, lg: 3 };

/** Rounds and clamps; `undefined` for missing / non-finite input. */
export function clampInteger(value: number | undefined, min: number, max: number) {
  if (value === undefined || !Number.isFinite(value)) return undefined;
  return Math.min(Math.max(Math.round(value), min), max);
}

/** `12` → `"12px"`, non-empty strings pass through, negative / non-finite / empty → `undefined`. */
export function toCssLength(value: number | string | undefined) {
  if (typeof value === "number") {
    return Number.isFinite(value) && value >= 0 ? `${value}px` : undefined;
  }
  return value ? value : undefined;
}

/**
 * Resolves a responsive number into one CSS variable per breakpoint (`<prefix>-base`,
 * `<prefix>-sm`, …), each inheriting the next smaller one (mobile first). Invalid entries are
 * ignored; if nothing valid is given, `fallback` is used. Static classes such as
 * `md:[--grid-columns:var(--grid-columns-md)]` then pick the right one, so Tailwind never needs
 * dynamic class names.
 */
export function responsiveVars(
  prefix: string,
  value: ResponsiveNumber | undefined,
  fallback: ResponsiveNumber,
  min: number,
  max: number,
): Record<string, string> {
  const toMap = (v: ResponsiveNumber) => (typeof v === "number" ? { base: v } : v);
  const given = value === undefined ? {} : toMap(value);
  const valid = GRID_BREAKPOINTS.some((bp) => clampInteger(given[bp], min, max) !== undefined);
  const source = valid ? given : toMap(fallback);
  const vars: Record<string, string> = {};
  let current = min;
  for (const bp of GRID_BREAKPOINTS) {
    const next = clampInteger(source[bp], min, max);
    if (next !== undefined) current = next;
    vars[`${prefix}-${bp}`] = String(current);
  }
  return vars;
}

/* -------------------------------------------------------------------------------------------------
 * Keyboard navigation (roving tabindex over the items, in DOM order)
 * -----------------------------------------------------------------------------------------------*/

interface NavEntry {
  id: string;
  node: HTMLElement;
}

function byDomOrder(a: NavEntry, b: NavEntry) {
  return a.node.compareDocumentPosition(b.node) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1;
}

/** Number of explicit column tracks in a resolved `grid-template-columns` value ("120px 120px"). */
function countColumns(template: string) {
  const tracks = template.match(/-?\d*\.?\d+px/g);
  return Math.max(1, tracks?.length ?? 1);
}

/**
 * Tiny external store behind `useGridNavigation`. Items register from their ref callback
 * (commit phase); the tab stop is read with useSyncExternalStore, so no render reads a ref.
 * Registration is batched in a microtask, so mounting 1,000 items sorts once.
 */
function createGridNavigationStore() {
  const nodes = new Map<string, HTMLElement>();
  const idByNode = new Map<HTMLElement, string>();
  const listeners = new Set<() => void>();
  let ordered: NavEntry[] = [];
  let dirty = false;
  let scheduled = false;
  let tabStop: string | null = null;
  let activeId: string | null = null;
  let activeIndex = 0;
  /** Index of an item that unregistered while it (or something inside it) had focus. */
  let lostIndex: number | null = null;
  let focusWithin = false;
  let root: HTMLElement | null = null;

  const getOrdered = () => {
    if (dirty) {
      ordered = [...nodes].map(([id, node]) => ({ id, node })).sort(byDomOrder);
      dirty = false;
    }
    return ordered;
  };

  const update = () => {
    const list = getOrdered();
    const next =
      activeId !== null && nodes.has(activeId)
        ? activeId
        : (list[Math.min(activeIndex, list.length - 1)]?.id ?? null);
    if (next === tabStop) return;
    tabStop = next;
    for (const listener of listeners) listener();
  };

  const schedule = () => {
    if (scheduled) return;
    scheduled = true;
    queueMicrotask(() => {
      scheduled = false;
      update();
    });
  };

  const setActive = (id: string) => {
    activeId = id;
    activeIndex = Math.max(
      0,
      getOrdered().findIndex((entry) => entry.id === id),
    );
    update();
  };

  return {
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    getTabStop: () => tabStop,

    /** Root ref callback. */
    setRoot(node: HTMLElement | null) {
      root = node;
      return () => {
        if (root === node) root = null;
      };
    },

    register(id: string, node: HTMLElement) {
      nodes.set(id, node);
      idByNode.set(node, id);
      dirty = true;
      schedule();
      return () => {
        if (nodes.get(id) === node) {
          // Ref cleanups run before the node leaves the DOM, so focus can still be checked.
          const focused = document.activeElement;
          if (focused && node.contains(focused)) {
            lostIndex =
              activeId === id
                ? activeIndex
                : Math.max(
                    0,
                    getOrdered().findIndex((entry) => entry.id === id),
                  );
          }
          nodes.delete(id);
        }
        idByNode.delete(node);
        dirty = true;
        schedule();
      };
    },

    /**
     * Called after every commit of the grid. If the focused item disappeared (filtered out,
     * exiting) focus moves to the item now at the same index, else the last one, else the
     * grid itself. If a reorder moved the focused node (browsers drop focus when a node is
     * re-inserted), focus returns to it.
     */
    restoreFocus() {
      if (!root) return;
      const lost = lostIndex;
      lostIndex = null;
      const focused = document.activeElement;
      const focusLeft = focusWithin && !(focused instanceof Node && root.contains(focused));
      if (lost === null && !focusLeft) return;
      if (lost !== null && focused instanceof HTMLElement && root.contains(focused)) {
        // Focus already sits on another registered item: leave it there.
        let el: HTMLElement | null = focused;
        while (el && el !== root) {
          const id = idByNode.get(el);
          if (id !== undefined && nodes.has(id)) return;
          el = el.parentElement;
        }
      }
      const list = getOrdered();
      const target =
        (activeId !== null ? nodes.get(activeId) : undefined) ??
        list[Math.min(lost ?? activeIndex, list.length - 1)]?.node;
      if (target?.isConnected) target.focus();
      else if (root.isConnected) root.focus();
    },

    onFocus(event: React.FocusEvent<HTMLElement>) {
      focusWithin = true;
      let el: Element | null = event.target instanceof Element ? event.target : null;
      while (el && el !== root) {
        const id = el instanceof HTMLElement ? idByNode.get(el) : undefined;
        if (id !== undefined && nodes.has(id)) {
          setActive(id);
          return;
        }
        el = el.parentElement;
      }
    },

    onBlur(event: React.FocusEvent<HTMLElement>) {
      const next = event.relatedTarget;
      if (next instanceof Node && root?.contains(next)) return;
      if (next !== null) {
        focusWithin = false;
        return;
      }
      // No related target: either the user clicked something non-focusable (the target stays
      // connected) or the focused node is being removed / moved (restoreFocus handles that).
      const target = event.target;
      queueMicrotask(() => {
        const focused = document.activeElement;
        if (target.isConnected && !(focused instanceof Node && root?.contains(focused))) {
          focusWithin = false;
        }
      });
    },

    onKeyDown(event: React.KeyboardEvent<HTMLElement>) {
      if (!root || event.altKey || event.metaKey) return;
      const list = getOrdered();
      // Only when an item itself is focused: arrows inside inputs / menus in an item stay native.
      const index = list.findIndex((entry) => entry.node === event.target);
      if (index === -1) return;
      // Read layout only here, in the handler (never during render).
      const style = getComputedStyle(root);
      const columns = countColumns(style.gridTemplateColumns);
      const rtl = style.direction === "rtl";
      const last = list.length - 1;
      const rowStart = index - (index % columns);
      let next: number;
      switch (event.key) {
        case "ArrowRight":
          next = rtl ? index - 1 : index + 1;
          break;
        case "ArrowLeft":
          next = rtl ? index + 1 : index - 1;
          break;
        case "ArrowDown":
          // Into a shorter last row: land on its last item.
          next =
            index + columns <= last ? index + columns : rowStart + columns <= last ? last : index;
          break;
        case "ArrowUp":
          next = index - columns >= 0 ? index - columns : index;
          break;
        case "Home":
          next = event.ctrlKey ? 0 : rowStart;
          break;
        case "End":
          next = event.ctrlKey ? last : Math.min(rowStart + columns - 1, last);
          break;
        default:
          return;
      }
      event.preventDefault();
      if (next < 0 || next > last || next === index) return;
      list[next]?.node.focus();
    },
  };
}

export type GridNavigationStore = ReturnType<typeof createGridNavigationStore>;

const GridNavigationContext = React.createContext<GridNavigationStore | null>(null);

const noopSubscribe = () => () => {};

export interface UseGridNavigationOptions {
  /** Turns the roving tabindex on. Default true. */
  enabled?: boolean;
}

/**
 * Roving-tabindex keyboard model for any CSS grid whose items each take one cell, in DOM order.
 * Spread `rootProps` on the grid element (merge your own ref / handlers) and wrap the items in
 * `<GridNavigationProvider store={store}>`; each item calls `useGridItem()`. Used by `Grid`
 * (`keyboardNavigation`), FilterableGrid and InfiniteGrid.
 *
 * Keys (only while an item itself is focused): ←/→ previous / next item in reading order (flipped
 * in RTL), ↑/↓ same column in the previous / next row (column count read from the computed
 * `grid-template-columns` in the handler), Home / End first / last item of the row,
 * Ctrl+Home / Ctrl+End first / last item. Exactly one item is in the tab order.
 */
export function useGridNavigation({ enabled = true }: UseGridNavigationOptions = {}) {
  const [store] = React.useState(createGridNavigationStore);

  // After every commit: re-focus if the focused item vanished or was moved by a reorder.
  React.useLayoutEffect(() => {
    if (enabled) store.restoreFocus();
  });

  const ref = React.useCallback((node: HTMLElement | null) => store.setRoot(node), [store]);

  // Handlers are inert while disabled: no item registers without a provided store.
  return {
    store,
    enabled,
    rootProps: {
      ref,
      onKeyDown: store.onKeyDown,
      onFocus: store.onFocus,
      onBlur: store.onBlur,
    },
  } as const;
}

/** Provides a navigation store to `useGridItem` calls below. `store={null}` turns it off. */
export function GridNavigationProvider({
  store,
  children,
}: {
  store: GridNavigationStore | null;
  children?: React.ReactNode;
}) {
  return <GridNavigationContext value={store}>{children}</GridNavigationContext>;
}

export interface UseGridItemOptions {
  /** False while the item is leaving (e.g. exit animation): it leaves the tab sequence at once. */
  present?: boolean;
}

/**
 * Item half of `useGridNavigation`. Returns a ref callback (merge it with yours) and the props
 * to spread: `role="listitem"`, the roving `tabIndex` and `data-grid-item`. Outside a navigable
 * grid it returns empty props, so items work in both modes.
 */
export function useGridItem({ present = true }: UseGridItemOptions = {}) {
  const store = React.useContext(GridNavigationContext);
  const id = React.useId();
  const isTabStop = React.useSyncExternalStore(
    store ? store.subscribe : noopSubscribe,
    () => (store ? store.getTabStop() === id : false),
    () => false,
  );

  const ref = React.useCallback(
    (node: HTMLElement | null) => {
      if (!node || !store || !present) return;
      return store.register(id, node);
    },
    [store, id, present],
  );

  const navigable = store !== null;
  const props: {
    role?: "listitem";
    tabIndex?: number;
    "data-grid-item"?: "";
  } = navigable
    ? { role: "listitem", tabIndex: present && isTabStop ? 0 : -1, "data-grid-item": "" }
    : {};

  return { ref, navigable, props } as const;
}

/** Focus ring for navigable items (they are focusable themselves). */
export const gridItemFocusClassName =
  "rounded-xl outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background";

/* -------------------------------------------------------------------------------------------------
 * Grid
 * -----------------------------------------------------------------------------------------------*/

export const gridVariants = cva(["grid max-w-full min-w-0 gap-(--grid-gap) [--grid-gap:1rem]"], {
  variants: {
    layout: {
      columns: [
        "grid-cols-[repeat(var(--grid-columns),minmax(0,1fr))]",
        "[--grid-columns:var(--grid-columns-base,1)] sm:[--grid-columns:var(--grid-columns-sm,var(--grid-columns-base,1))]",
        "md:[--grid-columns:var(--grid-columns-md,var(--grid-columns-base,1))] lg:[--grid-columns:var(--grid-columns-lg,var(--grid-columns-base,1))]",
        "xl:[--grid-columns:var(--grid-columns-xl,var(--grid-columns-base,1))]",
      ],
      "auto-fill": [
        "[--grid-min-item-width:16rem]",
        "grid-cols-[repeat(auto-fill,minmax(min(var(--grid-min-item-width),100%),1fr))]",
      ],
      "auto-fit": [
        "[--grid-min-item-width:16rem]",
        "grid-cols-[repeat(auto-fit,minmax(min(var(--grid-min-item-width),100%),1fr))]",
      ],
    },
  },
  defaultVariants: { layout: "columns" },
});

export type GridLayout = NonNullable<VariantProps<typeof gridVariants>["layout"]>;

export interface GridLayoutProps {
  /**
   * Columns per breakpoint, 1–12 (`3` or `{ base: 1, sm: 2, lg: 4 }`; missing breakpoints inherit
   * the smaller one). Default `{ base: 1, sm: 2, lg: 3 }`. Ignored when `minItemWidth` is set.
   */
  columns?: ResponsiveNumber;
  /**
   * Auto mode: as many columns as fit, each at least this wide (number = px, or any CSS length).
   * Never wider than the grid, so a single item can't overflow at 375px.
   */
  minItemWidth?: number | string;
  /** Auto mode: `auto-fit` stretches items to fill empty tracks. Default false (`auto-fill`). */
  autoFit?: boolean;
  /** Gap between items (number = px, or any CSS length). Sets `--grid-gap` (default `1rem`). */
  gap?: number | string;
}

/** Layout class + CSS variables for a grid; shared by Grid and the grids built on it. */
export function getGridLayout({ columns, minItemWidth, autoFit = false, gap }: GridLayoutProps) {
  const min = toCssLength(minItemWidth);
  const gapLength = toCssLength(gap);
  const layout: GridLayout = min ? (autoFit ? "auto-fit" : "auto-fill") : "columns";
  const vars: Record<string, string> = {
    ...(layout === "columns"
      ? responsiveVars("--grid-columns", columns, DEFAULT_COLUMNS, 1, MAX_GRID_COLUMNS)
      : {}),
    ...(min ? { "--grid-min-item-width": min } : {}),
    ...(gapLength ? { "--grid-gap": gapLength } : {}),
  };
  return { layout, className: gridVariants({ layout }), style: vars as React.CSSProperties };
}

export type GridProps = React.ComponentProps<"div"> &
  GridLayoutProps & {
    /**
     * Arrow-key navigation between items with a roving tabindex (see `useGridNavigation`). The
     * grid becomes `role="list"` and every direct child must be a `GridItem` (one cell each).
     * Give the grid an `aria-label`.
     */
    keyboardNavigation?: boolean;
  };

/**
 * Responsive CSS grid. No JavaScript measuring: columns come from static classes reading one
 * CSS variable per breakpoint, or from `repeat(auto-fill, minmax(min(--grid-min-item-width, 100%), 1fr))`.
 *
 * Keyboard mode (`keyboardNavigation`) is a **list with arrow navigation**, not an ARIA `grid`:
 * the responsive column count means DOM rows can't exist, so the full grid pattern
 * (`row` / `gridcell`) would be wrong. Screen readers hear a list of N items; sighted keyboard
 * users get 2D arrows. Focus survives filtering and reordering.
 *
 * CSS variables: `--grid-gap` (default `1rem`), `--grid-columns` (resolved per breakpoint from
 * `--grid-columns-base | -sm | -md | -lg | -xl`, set inline from `columns`),
 * `--grid-min-item-width` (auto mode, default `16rem`).
 */
export function Grid({
  className,
  style,
  columns,
  minItemWidth,
  autoFit,
  gap,
  keyboardNavigation = false,
  ref,
  onKeyDown,
  onFocus,
  onBlur,
  children,
  ...props
}: GridProps) {
  const nav = useGridNavigation({ enabled: keyboardNavigation });
  const mergedRef = useMergedRefs(ref, nav.rootProps.ref);
  const grid = getGridLayout({ columns, minItemWidth, autoFit, gap });

  return (
    <div
      data-slot="grid"
      data-layout={grid.layout}
      data-keyboard-navigation={dataAttr(keyboardNavigation)}
      role={keyboardNavigation ? "list" : undefined}
      tabIndex={keyboardNavigation ? -1 : undefined}
      className={cn(grid.className, keyboardNavigation && "outline-none", className)}
      style={{ ...grid.style, ...style }}
      {...props}
      ref={mergedRef}
      onKeyDown={composeEventHandlers(onKeyDown, nav.rootProps.onKeyDown)}
      onFocus={composeEventHandlers(onFocus, nav.rootProps.onFocus)}
      onBlur={composeEventHandlers(onBlur, nav.rootProps.onBlur)}
    >
      <GridNavigationProvider store={keyboardNavigation ? nav.store : null}>
        {children}
      </GridNavigationProvider>
    </div>
  );
}

export type GridItemProps = React.ComponentProps<"div">;

/**
 * A grid cell. Plain `div` normally; inside a `keyboardNavigation` grid it becomes a focusable
 * `listitem` with the roving tabindex and a focus ring. Inner buttons / links stay reachable
 * with Tab after the item.
 */
export function GridItem({ className, ref, ...props }: GridItemProps) {
  const item = useGridItem();
  const mergedRef = useMergedRefs(ref, item.ref);
  return (
    <div
      data-slot="grid-item"
      {...item.props}
      className={cn("min-w-0", item.navigable && gridItemFocusClassName, className)}
      {...props}
      ref={mergedRef}
    />
  );
}
