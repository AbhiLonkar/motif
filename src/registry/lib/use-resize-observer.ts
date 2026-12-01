import * as React from "react";

export interface ElementSize {
  width: number;
  height: number;
}

/**
 * Observe an element's content-box size. Updates are batched to one per animation frame.
 *
 * - With `onResize`: the callback runs on each (batched) change and **no React state is
 *   updated** (use for canvases, layout maths, CSS variables).
 * - Without it: `size` is React state (one render per batched change, skipped if unchanged).
 *
 * @example
 * const { ref, size } = useResizeObserver<HTMLDivElement>();
 */
export function useResizeObserver<T extends Element = HTMLElement>(
  onResize?: (size: ElementSize, element: T) => void,
) {
  const [node, setNode] = React.useState<T | null>(null);
  const [size, setSize] = React.useState<ElementSize>({ width: 0, height: 0 });
  const onResizeRef = React.useRef(onResize);
  React.useEffect(() => {
    onResizeRef.current = onResize;
  });

  React.useEffect(() => {
    if (!node || typeof ResizeObserver === "undefined") return;
    let frame = 0;
    let pending: ElementSize | null = null;

    const flush = () => {
      frame = 0;
      const next = pending;
      pending = null;
      if (!next) return;
      const callback = onResizeRef.current;
      if (callback) callback(next, node);
      else
        setSize((prev) => (prev.width === next.width && prev.height === next.height ? prev : next));
    };

    const observer = new ResizeObserver((entries) => {
      const entry = entries[entries.length - 1];
      if (!entry) return;
      pending = { width: entry.contentRect.width, height: entry.contentRect.height };
      if (frame === 0) frame = requestAnimationFrame(flush);
    });
    observer.observe(node);
    return () => {
      observer.disconnect();
      if (frame !== 0) cancelAnimationFrame(frame);
    };
  }, [node]);

  const ref = React.useCallback((element: T | null) => setNode(element), []);
  return { ref, size, node } as const;
}
