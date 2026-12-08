import * as React from "react";

/**
 * Highlight management for `aria-activedescendant` lists (Combobox, Command).
 *
 * The focus model: DOM focus NEVER moves to the options. It stays on the input (or trigger)
 * and this hook moves a *virtual* highlight, published as `activeId`. Menus do the opposite
 * (real focus per item) — the two models must never be mixed in one widget.
 */

export interface ListNavigationItem {
  /** Stable identity across renders; the highlight follows this, not the index. */
  key: string;
  disabled?: boolean | undefined;
}

export interface UseListNavigationOptions<T extends ListNavigationItem> {
  items: readonly T[];
  /** Wrap at the ends. Default true. */
  loop?: boolean;
  /** Rows moved by PageUp / PageDown. Default 10. */
  pageSize?: number;
  /**
   * What to highlight when the list changes and the previous item is gone.
   * "first" (default) suits filtering; "none" suits lists where Enter must not pick blindly.
   */
  fallback?: "first" | "none";
  /** Highlight nothing until the user navigates (empty command palettes). Default false. */
  startEmpty?: boolean;
  /** Called with the element id to scroll into view (virtualized lists use the index). */
  onHighlightChange?: (key: string | null, index: number, source: NavigationSource) => void;
}

export type NavigationSource = "keyboard" | "pointer" | "reset";

export interface ListNavigation<T extends ListNavigationItem> {
  activeKey: string | null;
  activeIndex: number;
  activeItem: T | undefined;
  /** How the highlight last moved. Pointer moves must not scroll the list. */
  source: React.RefObject<NavigationSource>;
  setActiveKey: (key: string | null, source?: NavigationSource) => void;
  /** Hover: only ever called from a real pointer move (see `usePointerMoveHighlight`). */
  highlightFromPointer: (key: string) => void;
  move: (delta: number) => void;
  moveTo: (to: "first" | "last") => void;
  movePage: (direction: 1 | -1) => void;
  /** Handles ArrowUp/Down, Home/End, PageUp/Down. Returns true when it consumed the key. */
  onKeyDown: (event: React.KeyboardEvent) => boolean;
  clear: () => void;
}

/**
 * Keeps one item highlighted as the list changes: the same item stays highlighted while it
 * still exists (so re-ranking under the cursor doesn't move the selection), otherwise the
 * highlight falls back to the first enabled item.
 */
export function useListNavigation<T extends ListNavigationItem>({
  items,
  loop = true,
  pageSize = 10,
  fallback = "first",
  startEmpty = false,
  onHighlightChange,
}: UseListNavigationOptions<T>): ListNavigation<T> {
  const [storedKey, setStoredKey] = React.useState<string | null>(null);
  const source = React.useRef<NavigationSource>("reset");
  /**
   * Whether the highlight has ever been set. This is STATE, not a ref: it is read during
   * render (it decides whether an empty highlight falls back to the first item), and a ref
   * read during render would not re-render when it changes.
   */
  const [touched, setTouched] = React.useState(!startEmpty);

  const enabled = React.useMemo(() => items.filter((item) => !item.disabled), [items]);
  const firstEnabledKey = enabled[0]?.key ?? null;

  // Resolve during render: the highlight is derived, so a list change can never leave a
  // stale key pointing at a removed item (no effect, no flash of a wrong highlight).
  const storedExists =
    storedKey !== null && items.some((item) => item.key === storedKey && !item.disabled);
  const shouldFallback = fallback === "first" && (touched || !startEmpty);
  const activeKey = storedExists ? storedKey : shouldFallback ? firstEnabledKey : null;
  const activeIndex = activeKey === null ? -1 : items.findIndex((item) => item.key === activeKey);
  const activeItem = activeIndex === -1 ? undefined : items[activeIndex];

  const notify = onHighlightChange;
  const latestNotify = React.useRef(notify);
  React.useEffect(() => {
    latestNotify.current = notify;
  });

  const setActiveKey = React.useCallback(
    (key: string | null, nextSource: NavigationSource = "keyboard") => {
      setTouched(true);
      source.current = nextSource;
      setStoredKey(key);
    },
    [],
  );

  // Report the resolved highlight (scroll into view) only when it actually changes.
  const reported = React.useRef<string | null>(null);
  React.useEffect(() => {
    if (reported.current === activeKey) return;
    reported.current = activeKey;
    latestNotify.current?.(activeKey, activeIndex, source.current);
  }, [activeKey, activeIndex]);

  const move = React.useCallback(
    (delta: number) => {
      if (enabled.length === 0) return;
      const current = enabled.findIndex((item) => item.key === activeKey);
      let next: number;
      if (current === -1) {
        next = delta > 0 ? 0 : enabled.length - 1;
      } else {
        next = current + delta;
        if (loop) next = ((next % enabled.length) + enabled.length) % enabled.length;
        else next = Math.min(enabled.length - 1, Math.max(0, next));
      }
      setActiveKey(enabled[next]?.key ?? null, "keyboard");
    },
    [enabled, activeKey, loop, setActiveKey],
  );

  const moveTo = React.useCallback(
    (to: "first" | "last") => {
      const target = to === "first" ? enabled[0] : enabled[enabled.length - 1];
      if (target) setActiveKey(target.key, "keyboard");
    },
    [enabled, setActiveKey],
  );

  const movePage = React.useCallback(
    (direction: 1 | -1) => {
      if (enabled.length === 0) return;
      const current = enabled.findIndex((item) => item.key === activeKey);
      // Paging clamps at the ends even when looping: jumping end-to-end would disorient.
      const next = Math.min(
        enabled.length - 1,
        Math.max(0, (current === -1 ? 0 : current) + direction * pageSize),
      );
      setActiveKey(enabled[next]?.key ?? null, "keyboard");
    },
    [enabled, activeKey, pageSize, setActiveKey],
  );

  const highlightFromPointer = React.useCallback(
    (key: string) => {
      if (key === activeKey) return;
      setActiveKey(key, "pointer");
    },
    [activeKey, setActiveKey],
  );

  const clear = React.useCallback(() => {
    setTouched(!startEmpty);
    source.current = "reset";
    setStoredKey(null);
  }, [startEmpty]);

  const onKeyDown = React.useCallback(
    (event: React.KeyboardEvent): boolean => {
      switch (event.key) {
        case "ArrowDown":
          move(1);
          return true;
        case "ArrowUp":
          move(-1);
          return true;
        case "PageDown":
          movePage(1);
          return true;
        case "PageUp":
          movePage(-1);
          return true;
        default:
          return false;
      }
    },
    [move, movePage],
  );

  return {
    activeKey,
    activeIndex,
    activeItem,
    source,
    setActiveKey,
    highlightFromPointer,
    move,
    moveTo,
    movePage,
    onKeyDown,
    clear,
  };
}

/* -------------------------------------------------------------------------------------------------
 * Pointer-move-only hover
 * -----------------------------------------------------------------------------------------------*/

/**
 * Hovering an option should highlight it — but only when the pointer really MOVED.
 *
 * Without this, typing or arrowing scrolls the list under a stationary pointer, the browser
 * fires `pointerover` / synthetic `pointermove` on whatever row slid beneath it, and the
 * highlight jumps away from the keyboard's position. So we compare screen coordinates and
 * ignore any event at the same point as the last one.
 *
 * Returns props to spread on each option row.
 */
export function usePointerMoveHighlight(onHighlight: (key: string) => void) {
  const last = React.useRef<{ x: number; y: number } | null>(null);
  const latest = React.useRef(onHighlight);
  React.useEffect(() => {
    latest.current = onHighlight;
  });

  return React.useCallback((key: string) => {
    return {
      onPointerMove: (event: React.PointerEvent) => {
        const previous = last.current;
        const x = event.screenX;
        const y = event.screenY;
        if (previous && previous.x === x && previous.y === y) return;
        last.current = { x, y };
        latest.current(key);
      },
      onPointerLeave: () => {
        // Keep the highlight: leaving a row must not clear it (the list would flicker while
        // moving between rows). Only a real move onto another row changes it.
      },
      "data-key": key,
    } as const;
  }, []);
}

/* -------------------------------------------------------------------------------------------------
 * Result announcements
 * -----------------------------------------------------------------------------------------------*/

export interface UseResultAnnouncementOptions {
  count: number;
  /** Don't announce while the list is closed or still loading. */
  enabled?: boolean;
  /** Quiet period before announcing. Default 500ms, so fast typing announces once. */
  delay?: number;
  /** Override the wording (i18n). */
  format?: (count: number) => string;
}

function defaultFormat(count: number) {
  if (count === 0) return "No results";
  return count === 1 ? "1 result" : `${count} results`;
}

/**
 * The polite message for a live region: debounced so typing "react" announces once ("8
 * results"), not five times. Render the returned string in an `aria-live="polite"` region
 * that exists from the first render.
 */
export function useResultAnnouncement({
  count,
  enabled = true,
  delay = 500,
  format = defaultFormat,
}: UseResultAnnouncementOptions) {
  const [debounced, setDebounced] = React.useState("");

  React.useEffect(() => {
    if (!enabled) return;
    const timer = window.setTimeout(() => setDebounced(format(count)), delay);
    return () => window.clearTimeout(timer);
    // `format` is usually an inline function; depending on it would reset the timer each
    // render. Count and enabled are what the announcement is actually about.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [count, enabled, delay]);

  // Derived, not reset in the effect: disabling must silence the region on the SAME render,
  // otherwise a stale count is announced for one frame as the list closes.
  return enabled ? debounced : "";
}
