import * as React from "react";
import { cn } from "@/lib/utils";
import { useControllableState } from "@/lib/use-controllable-state";
import { useMergedRefs } from "@/lib/use-merged-refs";
import { useResizeObserver } from "@/lib/use-resize-observer";
import { clampInteger, composeEventHandlers, toCssLength, type SlotClassNames } from "./grid";

export type VirtualGridSlot = "viewport" | "row" | "cell";

export type VirtualGridProps<T extends { id: React.Key }> = Omit<
  React.ComponentProps<"div">,
  "children" | "defaultValue" | "onChange"
> & {
  items: readonly T[];
  /** Cell content. Keep it non-interactive: focus stays on the grid (aria-activedescendant). */
  renderItem: (item: T, index: number, state: { active: boolean }) => React.ReactNode;
  /** Fixed row height in px (required for windowing). Default 160. */
  rowHeight?: number;
  /** Fixed column count, 1–24. Default 3. Ignored when `minItemWidth` is set. */
  columns?: number;
  /** As many columns as fit, each at least this many px wide. */
  minItemWidth?: number;
  /** Gap in px, both axes. Default 16. */
  gap?: number;
  /** Extra rows rendered above and below the viewport. Default 3. */
  overscan?: number;
  /** Viewport height (number = px, or any CSS length). Sets `--virtual-grid-height` (default `28rem`). */
  height?: number | string;
  /** Controlled active (keyboard-highlighted) index. */
  activeIndex?: number;
  defaultActiveIndex?: number;
  onActiveIndexChange?: (index: number) => void;
  /** Enter / Space on the active cell, or a click. */
  onItemActivate?: (item: T, index: number) => void;
  /** Shown when `items` is empty. */
  empty?: React.ReactNode;
  classNames?: SlotClassNames<VirtualGridSlot>;
};

const DEFAULT_ROW_HEIGHT = 160;
const DEFAULT_COLUMNS = 3;
const MAX_COLUMNS = 24;
const DEFAULT_GAP = 16;
const DEFAULT_OVERSCAN = 3;
/** Rows assumed visible before the viewport has been measured (first render / SSR). */
const INITIAL_VISIBLE_ROWS = 8;

function positive(value: number | undefined, fallback: number) {
  return value !== undefined && Number.isFinite(value) && value > 0 ? value : fallback;
}

/**
 * Windowed grid for very large lists (10,000+ items): only the visible rows (plus `overscan`) are
 * in the DOM, positioned with `translateY` inside a spacer of the full height. Rows have a fixed
 * height (`rowHeight`); columns are fixed or derived from `minItemWidth` and the measured width.
 *
 * Accessibility: the full ARIA **grid** pattern, possible here because rows are real DOM rows.
 * The scroll viewport is the single tab stop (`role="grid"`, `aria-rowcount`, `aria-colcount`)
 * and points at the active cell with `aria-activedescendant`, so focus is never lost when cells
 * are recycled. Keys: arrows (←/→ flipped in RTL), Home / End (row), Ctrl+Home / Ctrl+End,
 * PageUp / PageDown, Enter / Space → `onItemActivate`. The active row is always rendered.
 * Cells must not contain focusable controls.
 *
 * State updates happen only when the first visible row changes (not per scroll pixel) and when
 * the viewport is resized.
 *
 * CSS variables: `--virtual-grid-height` (default `28rem`).
 */
export function VirtualGrid<T extends { id: React.Key }>({
  className,
  classNames,
  style,
  items,
  renderItem,
  rowHeight: rowHeightProp,
  columns: columnsProp,
  minItemWidth,
  gap: gapProp,
  overscan: overscanProp,
  height,
  activeIndex: activeIndexProp,
  defaultActiveIndex,
  onActiveIndexChange,
  onItemActivate,
  empty,
  ref,
  onKeyDown,
  onScroll,
  ...props
}: VirtualGridProps<T>) {
  const id = React.useId();
  const viewportRef = React.useRef<HTMLDivElement>(null);
  const { ref: sizeRef, size } = useResizeObserver<HTMLDivElement>();
  const mergedRef = useMergedRefs(ref, viewportRef, sizeRef);
  const [scrollRow, setScrollRow] = React.useState(0);
  const [activeRaw, setActive] = useControllableState({
    value: activeIndexProp,
    defaultValue: defaultActiveIndex ?? 0,
    onChange: onActiveIndexChange,
  });

  const rowHeight = positive(rowHeightProp, DEFAULT_ROW_HEIGHT);
  const gap =
    gapProp !== undefined && Number.isFinite(gapProp) && gapProp >= 0 ? gapProp : DEFAULT_GAP;
  const overscan = clampInteger(overscanProp, 0, 50) ?? DEFAULT_OVERSCAN;
  const minWidth = positive(minItemWidth, 0);
  const columns =
    minWidth > 0 && size.width > 0
      ? (clampInteger(Math.floor((size.width + gap) / (minWidth + gap)), 1, MAX_COLUMNS) ?? 1)
      : (clampInteger(columnsProp, 1, MAX_COLUMNS) ?? DEFAULT_COLUMNS);

  const count = items.length;
  const last = count - 1;
  const active = count === 0 ? -1 : Math.min(Math.max(Math.round(activeRaw) || 0, 0), last);
  const stride = rowHeight + gap;
  const rowCount = Math.ceil(count / columns);
  const totalHeight = Math.max(0, rowCount * stride - gap);
  const visibleRows = size.height > 0 ? Math.ceil(size.height / stride) + 1 : INITIAL_VISIBLE_ROWS;
  const firstRow = Math.min(scrollRow, Math.max(0, rowCount - 1));
  const start = Math.max(0, firstRow - overscan);
  const end = Math.min(rowCount, firstRow + visibleRows + overscan);
  const activeRow = active >= 0 ? Math.floor(active / columns) : -1;

  const rows: number[] = [];
  if (activeRow >= 0 && activeRow < start) rows.push(activeRow);
  for (let r = start; r < end; r += 1) rows.push(r);
  if (activeRow >= end) rows.push(activeRow);

  const cellId = (index: number) => `${id}-cell-${index}`;

  const scrollToIndex = (index: number) => {
    const viewport = viewportRef.current;
    if (!viewport) return;
    const top = Math.floor(index / columns) * stride;
    if (top < viewport.scrollTop) viewport.scrollTop = top;
    else if (top + rowHeight > viewport.scrollTop + viewport.clientHeight) {
      viewport.scrollTop = top + rowHeight - viewport.clientHeight;
    }
  };

  const moveTo = (index: number) => {
    const next = Math.min(Math.max(index, 0), last);
    if (next !== active) setActive(next);
    scrollToIndex(next);
  };

  const handleKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (count === 0 || event.target !== event.currentTarget || event.altKey || event.metaKey)
      return;
    const rtl = getComputedStyle(event.currentTarget).direction === "rtl";
    const rowStart = active - (active % columns);
    const pageRows = Math.max(1, Math.floor(event.currentTarget.clientHeight / stride));
    switch (event.key) {
      case "ArrowRight":
        moveTo(rtl ? active - 1 : active + 1);
        break;
      case "ArrowLeft":
        moveTo(rtl ? active + 1 : active - 1);
        break;
      case "ArrowDown":
        if (activeRow < rowCount - 1) moveTo(Math.min(active + columns, last));
        break;
      case "ArrowUp":
        if (active - columns >= 0) moveTo(active - columns);
        break;
      case "Home":
        moveTo(event.ctrlKey ? 0 : rowStart);
        break;
      case "End":
        moveTo(event.ctrlKey ? last : Math.min(rowStart + columns - 1, last));
        break;
      case "PageDown":
        moveTo(Math.min(active + pageRows * columns, last));
        break;
      case "PageUp":
        moveTo(Math.max(active - pageRows * columns, active % columns));
        break;
      case "Enter":
      case " ": {
        const item = items[active];
        if (item && !event.repeat) onItemActivate?.(item, active);
        break;
      }
      default:
        return;
    }
    event.preventDefault();
  };

  const heightLength = toCssLength(height);

  return (
    <div
      role="grid"
      tabIndex={0}
      aria-rowcount={rowCount}
      aria-colcount={columns}
      aria-activedescendant={active >= 0 ? cellId(active) : undefined}
      data-slot="virtual-grid"
      data-state={count === 0 ? "empty" : "filled"}
      className={cn(
        "group/virtual-grid relative h-(--virtual-grid-height) max-w-full min-w-0 overflow-auto overscroll-contain rounded-lg [--virtual-grid-height:28rem]",
        "outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
        className,
      )}
      style={
        heightLength
          ? ({ "--virtual-grid-height": heightLength, ...style } as React.CSSProperties)
          : style
      }
      {...props}
      ref={mergedRef}
      onKeyDown={composeEventHandlers(onKeyDown, handleKeyDown)}
      onScroll={composeEventHandlers(onScroll, (event: React.UIEvent<HTMLDivElement>) => {
        // Only the first visible row is state: no render per scroll pixel.
        setScrollRow(Math.floor(event.currentTarget.scrollTop / stride));
      })}
    >
      {count === 0 ? (
        <div
          role="row"
          className="flex h-full items-center justify-center p-4 text-sm text-muted-foreground"
        >
          <div role="gridcell">{empty ?? "No items"}</div>
        </div>
      ) : (
        <div
          data-slot="virtual-grid-viewport"
          className={cn("relative w-full", classNames?.viewport)}
          style={{ height: totalHeight }}
        >
          {rows.map((row) => {
            const from = row * columns;
            const cells = items.slice(from, from + columns);
            return (
              <div
                key={row}
                role="row"
                aria-rowindex={row + 1}
                data-slot="virtual-grid-row"
                className={cn("absolute inset-x-0 top-0 grid", classNames?.row)}
                style={{
                  height: rowHeight,
                  transform: `translateY(${row * stride}px)`,
                  gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))`,
                  columnGap: gap,
                }}
              >
                {cells.map((item, offset) => {
                  const index = from + offset;
                  const isActive = index === active;
                  return (
                    <div
                      key={item.id}
                      id={cellId(index)}
                      role="gridcell"
                      aria-colindex={offset + 1}
                      data-slot="virtual-grid-cell"
                      data-active={isActive ? "" : undefined}
                      className={cn(
                        "min-w-0 overflow-hidden rounded-xl",
                        "group-focus-visible/virtual-grid:data-active:ring-2 group-focus-visible/virtual-grid:data-active:ring-ring",
                        classNames?.cell,
                      )}
                      onClick={() => {
                        moveTo(index);
                        onItemActivate?.(item, index);
                      }}
                    >
                      {renderItem(item, index, { active: isActive })}
                    </div>
                  );
                })}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
