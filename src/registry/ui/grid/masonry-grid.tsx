import * as React from "react";
import { useReducedMotionConfig } from "motion/react";
import { cn } from "@/lib/utils";
import { useMergedRefs } from "@/lib/use-merged-refs";
import {
  clampInteger,
  MAX_GRID_COLUMNS,
  responsiveVars,
  toCssLength,
  type ResponsiveNumber,
  type SlotClassNames,
} from "./grid";

const DEFAULT_COLUMNS: ResponsiveNumber = { base: 1, sm: 2, lg: 3 };
/** A column must be this much shorter (px) to win over the one before it: keeps ties left-to-right. */
const TIE_TOLERANCE = 1;

/**
 * Layout engine, one per MasonryGrid (held in state, so instances never share anything). It
 * never touches React state: it reads cached heights and writes `transform` on each item plus
 * `height` on the root.
 *
 * - ONE ResizeObserver per grid watches a zero-height sentinel (container width) and every
 *   item's content box (height). The browser delivers all changes of a frame in one callback,
 *   so measurements are batched per frame, before paint (no flicker).
 * - Items sit one level deeper than the sentinel, so when a width change resizes the items the
 *   observer delivers their new heights in the same frame (no "ResizeObserver loop" errors).
 * - Reads happen in one pass, writes in a second pass (no layout thrashing).
 */
function createMasonryEngine() {
  let root: HTMLElement | null = null;
  let sentinel: HTMLElement | null = null;
  let observer: ResizeObserver | null = null;
  let width = 0;
  let minColumnWidth: number | undefined;
  let writtenColumns: string | null = null;
  const heights = new WeakMap<Element, number>();
  const transforms = new WeakMap<Element, string>();

  const layout = () => {
    if (!root) return;
    const w = width || sentinel?.getBoundingClientRect().width || root.clientWidth;
    if (w <= 0) return; // hidden (display: none) or not laid out yet

    const style = getComputedStyle(root);
    const gap = parseFloat(style.columnGap) || 0;
    const rowGap = parseFloat(style.rowGap) || 0;
    let columns: number;
    if (minColumnWidth !== undefined) {
      columns =
        clampInteger(Math.floor((w + gap) / (minColumnWidth + gap)), 1, MAX_GRID_COLUMNS) ?? 1;
      const value = String(columns);
      if (value !== writtenColumns) {
        root.style.setProperty("--masonry-columns", value);
        writtenColumns = value;
      }
    } else {
      if (writtenColumns !== null) {
        root.style.removeProperty("--masonry-columns");
        writtenColumns = null;
      }
      // The computed style object is live, so it reflects the removal above.
      const parsed = parseInt(style.getPropertyValue("--masonry-columns"), 10);
      columns = clampInteger(parsed, 1, MAX_GRID_COLUMNS) ?? 1;
    }

    // Switch from the no-JS grid fallback to absolute positioning (before measuring).
    if (root.dataset.layout !== "ready") root.dataset.layout = "ready";

    const items = Array.from(
      root.querySelectorAll<HTMLElement>(':scope > [data-slot="masonry-grid-item"]'),
    );

    // Pass 1: read. Only items the observer hasn't reported yet (just mounted) are measured.
    const measured: Array<{ item: HTMLElement; height: number }> = [];
    for (const item of items) {
      const content = item.firstElementChild ?? item;
      let height = heights.get(content);
      if (height === undefined) {
        height = content.getBoundingClientRect().height;
        heights.set(content, height);
      }
      measured.push({ item, height });
    }

    // Pass 2: shortest-column placement in source order, then write.
    const rtl = style.direction === "rtl";
    const columnWidth = (w - gap * (columns - 1)) / columns;
    const columnHeights = new Array<number>(columns).fill(0);
    const fresh: HTMLElement[] = [];
    for (const { item, height } of measured) {
      let target = 0;
      for (let c = 1; c < columns; c += 1) {
        if ((columnHeights[c] ?? 0) < (columnHeights[target] ?? 0) - TIE_TOLERANCE) target = c;
      }
      const x = target * (columnWidth + gap);
      const y = columnHeights[target] ?? 0;
      const transform = `translate3d(${rtl ? -x : x}px,${y}px,0)`;
      const previous = transforms.get(item);
      if (previous !== transform) {
        // First placement never animates (it would fly in from the corner).
        if (previous === undefined) {
          item.style.transition = "none";
          fresh.push(item);
        }
        item.style.transform = transform;
        transforms.set(item, transform);
      }
      columnHeights[target] = y + height + rowGap;
    }
    const tallest = Math.max(0, ...columnHeights);
    root.style.height = `${Math.max(0, tallest - (measured.length > 0 ? rowGap : 0))}px`;

    if (fresh.length > 0) {
      root.getBoundingClientRect(); // commit the un-transitioned position, then re-enable
      for (const item of fresh) item.style.transition = "";
    }
  };

  const onResize = (entries: ResizeObserverEntry[]) => {
    let changed = false;
    for (const entry of entries) {
      if (entry.target === sentinel) {
        if (entry.contentRect.width !== width) {
          width = entry.contentRect.width;
          changed = true;
        }
        continue;
      }
      const height = entry.borderBoxSize?.[0]?.blockSize ?? entry.contentRect.height;
      if (heights.get(entry.target) !== height) {
        heights.set(entry.target, height);
        changed = true;
      }
    }
    if (changed) layout();
  };

  const ensureObserver = () => {
    if (!observer && typeof ResizeObserver !== "undefined") observer = new ResizeObserver(onResize);
    return observer;
  };

  return {
    rootRef(node: HTMLElement | null) {
      if (!node) return;
      root = node;
      return () => {
        if (root !== node) return;
        root = null;
        width = 0;
        writtenColumns = null;
        observer?.disconnect();
        observer = null;
      };
    },
    sentinelRef(node: HTMLElement | null) {
      if (!node) return;
      sentinel = node;
      ensureObserver()?.observe(node);
      return () => {
        observer?.unobserve(node);
        if (sentinel === node) sentinel = null;
      };
    },
    contentRef(node: HTMLElement | null) {
      if (!node) return;
      ensureObserver()?.observe(node);
      return () => {
        observer?.unobserve(node);
        heights.delete(node);
      };
    },
    update(nextMinColumnWidth: number | undefined) {
      minColumnWidth = nextMinColumnWidth;
      layout();
    },
  };
}

export type MasonryGridSlot = "item" | "content";

export type MasonryGridProps = React.ComponentProps<"div"> & {
  /**
   * Columns per breakpoint, 1–12 (`3` or `{ base: 1, sm: 2, lg: 4 }`). Default
   * `{ base: 1, sm: 2, lg: 3 }`. Ignored when `minColumnWidth` is set.
   */
  columns?: ResponsiveNumber;
  /** As many columns as fit, each at least this many px wide (computed from the measured width). */
  minColumnWidth?: number;
  /** Gap between items, both axes (number = px, or any CSS length). Sets `--masonry-gap`. */
  gap?: number | string;
  /** Animate items to their new place when the layout changes (transform only; off with reduced motion). */
  animate?: boolean;
  /** Class names for `item` (positioned wrapper) and `content` (measured box). */
  classNames?: SlotClassNames<MasonryGridSlot>;
};

/**
 * Balanced masonry that keeps **DOM, reading and tab order = source order** (unlike CSS
 * columns, which read top-to-bottom per column).
 *
 * Algorithm: each child goes, in source order, into the currently shortest column (ties go to the
 * leftmost / start-most column), positioned with `translate3d` inside a `relative` root whose
 * height is set to the tallest column. Heights come from one ResizeObserver for all items,
 * batched per frame, so images loading or content changing re-balances without flicker. No React
 * state is involved: resizing never re-renders the grid. RTL mirrors the columns.
 *
 * Without JavaScript (SSR, before hydration) it renders as a plain CSS grid in source order.
 *
 * Limits: layout is O(items × columns) per change, about 1 ms for 1,000 items; the first mount
 * reads every item once. Several thousand items work; for tens of thousands use VirtualGrid
 * (masonry itself is not virtualised). Item margins are not measured (use `gap`); don't set
 * `height` on the root.
 *
 * Semantics: `role="list"` with `listitem` wrappers by default (pass another `role` to opt out).
 *
 * CSS variables: `--masonry-gap` (default `1rem`), `--masonry-columns` (resolved per breakpoint
 * from `--masonry-columns-base | -sm | -md | -lg | -xl`, set inline from `columns`; written by
 * the engine with `minColumnWidth`).
 */
export function MasonryGrid({
  className,
  classNames,
  style,
  columns,
  minColumnWidth,
  gap,
  animate = false,
  role = "list",
  ref,
  children,
  ...props
}: MasonryGridProps) {
  const reduceMotion = Boolean(useReducedMotionConfig());
  const [engine] = React.useState(createMasonryEngine);
  const mergedRef = useMergedRefs(ref, engine.rootRef);
  const minWidth =
    minColumnWidth !== undefined && Number.isFinite(minColumnWidth) && minColumnWidth > 0
      ? minColumnWidth
      : undefined;

  // After every commit (children added / removed / reordered, props changed): place items.
  React.useLayoutEffect(() => {
    engine.update(minWidth);
  });

  const gapLength = toCssLength(gap);
  const vars: Record<string, string> = {
    ...responsiveVars("--masonry-columns", columns, DEFAULT_COLUMNS, 1, MAX_GRID_COLUMNS),
    ...(gapLength ? { "--masonry-gap": gapLength } : {}),
  };
  const itemRole = role === "list" ? "listitem" : undefined;
  const transition = animate && !reduceMotion;

  return (
    <div
      data-slot="masonry-grid"
      role={role}
      className={cn(
        "[--masonry-gap:1rem]",
        "[--masonry-columns:var(--masonry-columns-base,1)] sm:[--masonry-columns:var(--masonry-columns-sm,var(--masonry-columns-base,1))]",
        "md:[--masonry-columns:var(--masonry-columns-md,var(--masonry-columns-base,1))] lg:[--masonry-columns:var(--masonry-columns-lg,var(--masonry-columns-base,1))]",
        "xl:[--masonry-columns:var(--masonry-columns-xl,var(--masonry-columns-base,1))]",
        "relative max-w-full min-w-0 gap-(--masonry-gap)",
        // No-JS fallback: a plain grid in source order. The engine then switches to `block`.
        "grid grid-cols-[repeat(var(--masonry-columns),minmax(0,1fr))] items-start data-[layout=ready]:block",
        className,
      )}
      style={{ ...(vars as React.CSSProperties), ...style }}
      {...props}
      ref={mergedRef}
    >
      <div
        ref={engine.sentinelRef}
        aria-hidden
        data-slot="masonry-grid-sentinel"
        className="pointer-events-none invisible absolute inset-x-0 top-0 h-0"
      />
      {React.Children.toArray(children).map((child, index) => (
        <div
          key={React.isValidElement(child) ? (child.key ?? index) : index}
          role={itemRole}
          data-slot="masonry-grid-item"
          className={cn(
            "min-w-0",
            "[[data-layout=ready]>&]:absolute [[data-layout=ready]>&]:start-0 [[data-layout=ready]>&]:top-0",
            "[[data-layout=ready]>&]:w-[calc((100%_-_(var(--masonry-columns)_-_1)_*_var(--masonry-gap))_/_var(--masonry-columns))]",
            transition && "transition-transform duration-motion-base ease-motion-out",
            classNames?.item,
          )}
        >
          <div
            ref={engine.contentRef}
            data-slot="masonry-grid-item-content"
            className={cn("flow-root", classNames?.content)}
          >
            {child}
          </div>
        </div>
      ))}
    </div>
  );
}
