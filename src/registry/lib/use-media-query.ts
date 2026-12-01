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

/** True on touch-first devices (no hover or a coarse primary pointer). Custom pointers bail out here. */
export function useIsTouch() {
  return useMediaQuery("(hover: none), (pointer: coarse)");
}

/**
 * The OS "reduce motion" setting only. Components should prefer motion's
 * `useReducedMotionConfig()`, which also honours `<MotionConfig reducedMotion>`; use this
 * only outside motion-aware code.
 */
export function usePrefersReducedMotion() {
  return useMediaQuery("(prefers-reduced-motion: reduce)");
}
