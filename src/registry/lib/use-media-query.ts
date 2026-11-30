import * as React from "react";

/**
 * Subscribe to a CSS media query. SSR-safe: returns `defaultValue` when `window` is absent.
 *
 * Useful queries:
 * - `"(hover: hover) and (pointer: fine)"`: a mouse / trackpad (not touch-only)
 * - `"(hover: none)"`: touch-first device, so show hover-only content by default
 */
export function useMediaQuery(query: string, defaultValue = false) {
  const subscribe = React.useCallback(
    (onChange: () => void) => {
      if (typeof window === "undefined") return () => {};
      const mql = window.matchMedia(query);
      mql.addEventListener("change", onChange);
      return () => mql.removeEventListener("change", onChange);
    },
    [query],
  );

  return React.useSyncExternalStore(
    subscribe,
    () => window.matchMedia(query).matches,
    () => defaultValue,
  );
}

/** Shorthand: true on devices with a precise hovering pointer (mouse / trackpad). */
export function useCanHover() {
  return useMediaQuery("(hover: hover) and (pointer: fine)");
}
