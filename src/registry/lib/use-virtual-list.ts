import * as React from "react";

export interface VirtualRangeInput {
  /** Total number of rows. */
  count: number;
  /** Fixed row height in px. */
  rowHeight: number;
  scrollTop: number;
  /** Visible height of the scroll container in px. */
  viewportHeight: number;
  /** Extra rows rendered above and below the viewport. */
  overscan: number;
}

export interface VirtualRange {
  /** First rendered row index. */
  start: number;
  /** One past the last rendered row index. */
  end: number;
  /** Height of the whole list (spacer height). */
  totalHeight: number;
}

function safeNumber(value: number, fallback: number) {
  return Number.isFinite(value) ? value : fallback;
}

/**
 * Pure window maths for a fixed-row-height list. Invalid inputs (NaN, negative, zero row
 * height) collapse to an empty / minimal range instead of throwing.
 */
export function computeVirtualRange(input: VirtualRangeInput): VirtualRange {
  const count = Math.max(0, Math.floor(safeNumber(input.count, 0)));
  const rowHeight = Math.max(1, safeNumber(input.rowHeight, 1));
  const scrollTop = Math.max(0, safeNumber(input.scrollTop, 0));
  const viewportHeight = Math.max(0, safeNumber(input.viewportHeight, 0));
  const overscan = Math.max(0, Math.floor(safeNumber(input.overscan, 0)));
  const totalHeight = count * rowHeight;
  if (count === 0) return { start: 0, end: 0, totalHeight };
  const first = Math.min(count - 1, Math.floor(scrollTop / rowHeight));
  const last = Math.ceil((scrollTop + viewportHeight) / rowHeight);
  return {
    start: Math.max(0, first - overscan),
    end: Math.min(count, Math.max(first + 1, last) + overscan),
    totalHeight,
  };
}

export type VirtualAlign = "nearest" | "start" | "center" | "end";

/** The scrollTop that brings row `index` into view for the given alignment. */
export function getScrollOffsetForIndex({
  index,
  count,
  rowHeight,
  scrollTop,
  viewportHeight,
  align = "nearest",
}: {
  index: number;
  count: number;
  rowHeight: number;
  scrollTop: number;
  viewportHeight: number;
  align?: VirtualAlign;
}) {
  if (count <= 0) return 0;
  const row = Math.max(1, safeNumber(rowHeight, 1));
  const clamped = Math.min(count - 1, Math.max(0, Math.floor(safeNumber(index, 0))));
  const top = clamped * row;
  const bottom = top + row;
  const max = Math.max(0, count * row - viewportHeight);
  let next = scrollTop;
  if (align === "start") next = top;
  else if (align === "end") next = bottom - viewportHeight;
  else if (align === "center") next = top - (viewportHeight - row) / 2;
  else if (top < scrollTop) next = top;
  else if (bottom > scrollTop + viewportHeight) next = bottom - viewportHeight;
  return Math.min(max, Math.max(0, next));
}

export interface UseVirtualListOptions {
  count: number;
  rowHeight: number;
  /** Default 6. */
  overscan?: number;
  /** When false the hook renders everything (`start` 0, `end` count). Default true. */
  enabled?: boolean;
  /** Viewport height used until the element reports one (SSR, tests). Default 320. */
  fallbackViewportHeight?: number;
}

/**
 * Windowing for one scroll container with fixed-height rows. Attach `ref` and `onScroll` to
 * the scrolling element, render `range.start … range.end` absolutely positioned at
 * `index * rowHeight` inside a spacer of `range.totalHeight`, and call `scrollToIndex` for
 * keyboard navigation. React state changes only when the visible window changes (not on every
 * scroll event).
 */
export function useVirtualList({
  count,
  rowHeight,
  overscan = 6,
  enabled = true,
  fallbackViewportHeight = 320,
}: UseVirtualListOptions) {
  const elementRef = React.useRef<HTMLElement | null>(null);
  const [range, setRange] = React.useState<VirtualRange>(() =>
    computeVirtualRange({
      count,
      rowHeight,
      scrollTop: 0,
      viewportHeight: fallbackViewportHeight,
      overscan,
    }),
  );

  const viewport = () => elementRef.current?.clientHeight || fallbackViewportHeight;

  const measure = () => {
    const next = computeVirtualRange({
      count,
      rowHeight,
      scrollTop: elementRef.current?.scrollTop ?? 0,
      viewportHeight: viewport(),
      overscan,
    });
    setRange((prev) =>
      prev.start === next.start && prev.end === next.end && prev.totalHeight === next.totalHeight
        ? prev
        : next,
    );
  };
  const latestMeasure = React.useRef(measure);
  React.useEffect(() => {
    latestMeasure.current = measure;
  });

  const ref = React.useCallback((node: HTMLElement | null) => {
    elementRef.current = node;
    if (node) latestMeasure.current();
  }, []);

  // Re-measure when the inputs change (the list grew, rows resized, virtualization toggled).
  // eslint-disable-next-line react-hooks/exhaustive-deps
  React.useLayoutEffect(measure, [count, rowHeight, overscan, enabled]);

  const scrollToIndex = (index: number, align: VirtualAlign = "nearest") => {
    const element = elementRef.current;
    const offset = getScrollOffsetForIndex({
      index,
      count,
      rowHeight,
      scrollTop: element?.scrollTop ?? 0,
      viewportHeight: viewport(),
      align,
    });
    if (element) element.scrollTop = offset;
    measure();
  };

  const effective: VirtualRange = enabled
    ? range
    : { start: 0, end: count, totalHeight: count * rowHeight };

  return { ref, onScroll: measure, range: effective, scrollToIndex, enabled };
}
