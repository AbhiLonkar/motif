import * as React from "react";

export interface UseInViewOptions {
  /** 0–1 visible fraction (or list of fractions) that counts as "in view". Default 0. */
  threshold?: number | number[];
  /** Grow / shrink the root's bounding box, e.g. "0px 0px -10% 0px". */
  rootMargin?: string;
  /** Stop observing after the first time the element enters the view. */
  once?: boolean;
  /** Value before the first observation (and on the server / without IntersectionObserver). */
  initialInView?: boolean;
}

/**
 * Track whether an element is in the viewport with IntersectionObserver.
 * SSR-safe (no window access at import or render time) and cleans up on unmount.
 *
 * @example
 * const { ref, inView } = useInView({ once: true, threshold: 0.3 });
 * return <h2 ref={ref} data-in-view={inView || undefined}>…</h2>;
 */
export function useInView<T extends Element = HTMLElement>({
  threshold = 0,
  rootMargin = "0px",
  once = false,
  initialInView = false,
}: UseInViewOptions = {}) {
  const [node, setNode] = React.useState<T | null>(null);
  const [inView, setInView] = React.useState(initialInView);
  // Stable dependency for array thresholds.
  const thresholdKey = Array.isArray(threshold) ? threshold.join(",") : String(threshold);

  // No observer support: treat as visible so content is never stuck hidden.
  const supported = typeof IntersectionObserver !== "undefined";

  React.useEffect(() => {
    if (!node || typeof IntersectionObserver === "undefined") return;
    const thresholds = thresholdKey.split(",").map(Number);
    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[entries.length - 1];
        if (!entry) return;
        setInView(entry.isIntersecting);
        if (entry.isIntersecting && once) observer.disconnect();
      },
      { threshold: thresholds, rootMargin },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [node, thresholdKey, rootMargin, once]);

  /** Callback ref: attach to the element to observe (merge with useMergedRefs if needed). */
  const ref = React.useCallback((element: T | null) => setNode(element), []);

  return { ref, inView: supported ? inView : true, node } as const;
}
