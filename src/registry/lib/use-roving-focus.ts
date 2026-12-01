import * as React from "react";

export type RovingOrientation = "horizontal" | "vertical" | "both";

interface RovingItem {
  node: HTMLElement;
  value: string;
  disabled: boolean;
}

function byDomOrder(a: RovingItem, b: RovingItem) {
  return a.node.compareDocumentPosition(b.node) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1;
}

const EMPTY: readonly string[] = [];

/**
 * External store of registered items in DOM order (generalised from CardGroup). Items register
 * from their ref callback (commit phase); the group reads enabled values with
 * useSyncExternalStore, so the tab stop is known without effects or render-time refs.
 */
function createRovingStore(onRemove: (item: RovingItem, index: number) => void) {
  let items: RovingItem[] = [];
  let enabled: readonly string[] = EMPTY;
  let all: readonly string[] = EMPTY;
  const listeners = new Set<() => void>();

  const same = (a: readonly string[], b: readonly string[]) =>
    a.length === b.length && a.every((v, i) => v === b[i]);

  const commit = () => {
    items = [...items].sort(byDomOrder);
    const nextEnabled = items.filter((i) => !i.disabled).map((i) => i.value);
    const nextAll = items.map((i) => i.value);
    if (same(nextEnabled, enabled) && same(nextAll, all)) return;
    enabled = same(nextEnabled, enabled) ? enabled : nextEnabled;
    all = same(nextAll, all) ? all : nextAll;
    for (const listener of listeners) listener();
  };

  return {
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    getEnabledValues: () => enabled,
    /** Every registered value (incl. disabled), in DOM order. */
    getAllValues: () => all,
    /** Enabled items in current DOM order. */
    getEnabledItems() {
      items = [...items].sort(byDomOrder);
      return items.filter((i) => !i.disabled);
    },
    register(item: RovingItem) {
      items = [...items, item];
      commit();
      return () => {
        const enabledItems = items.filter((i) => !i.disabled).sort(byDomOrder);
        const index = enabledItems.indexOf(item);
        items = items.filter((i) => i !== item);
        commit();
        onRemove(item, index);
      };
    },
  };
}

export type RovingFocusStore = ReturnType<typeof createRovingStore>;

export interface UseRovingFocusOptions {
  /** Which arrow keys move focus. Default "horizontal". */
  orientation?: RovingOrientation;
  /** Wrap from last to first and back. Default true. */
  loop?: boolean;
  /** Text direction for ←/→. Default: read from the root element's computed direction. */
  dir?: "ltr" | "rtl";
  /** Type characters to jump to the next item whose text starts with them. Default false. */
  typeahead?: boolean;
  /**
   * The value that should own the tab stop when nothing inside has focus yet (e.g. the selected
   * tab). Falls back to the first enabled item when missing or disabled.
   */
  activeValue?: string | null;
  /** Called after keyboard navigation moved focus (use it for "automatic activation"). */
  onNavigate?: (value: string) => void;
}

const TYPEAHEAD_RESET_MS = 500;

/**
 * Roving tabindex for composite widgets (tabs, toolbars, radio groups, menus): one tab stop,
 * arrow keys move focus between items, Home / End jump, disabled items are skipped, ←/→ flip
 * in RTL. Items can be added or removed at any time; if the focused item disappears, focus
 * moves to the item now at the same position (else the previous one).
 *
 * Usage:
 * ```tsx
 * const roving = useRovingFocus({ orientation: "horizontal", activeValue: selected });
 * <div role="tablist" onKeyDown={roving.onKeyDown}>
 *   <RovingFocusProvider value={roving}>{children}</RovingFocusProvider>
 * </div>
 * // in each item:
 * const item = useRovingFocusItem({ value, disabled });
 * <button ref={item.ref} tabIndex={item.tabIndex} onFocus={item.onFocus} … />
 * ```
 */
export function useRovingFocus({
  orientation = "horizontal",
  loop = true,
  dir,
  typeahead = false,
  activeValue = null,
  onNavigate,
}: UseRovingFocusOptions = {}) {
  const focusedRef = React.useRef<string | null>(null);
  const typeaheadRef = React.useRef({ buffer: "", timer: 0 });
  const [focused, setFocused] = React.useState<string | null>(null);

  const [store] = React.useState(() =>
    createRovingStore((item, index) => {
      // The focused item was removed: move focus to the item now at its position.
      if (focusedRef.current !== item.value) return;
      requestAnimationFrame(() => {
        if (document.activeElement && document.activeElement !== document.body) {
          if (document.contains(document.activeElement)) return;
        }
        const remaining = store.getEnabledItems();
        const next = remaining[Math.min(Math.max(index, 0), remaining.length - 1)];
        if (next) {
          next.node.focus();
          focusedRef.current = next.value;
          setFocused(next.value);
        }
      });
    }),
  );
  const enabled = React.useSyncExternalStore(
    store.subscribe,
    store.getEnabledValues,
    store.getEnabledValues,
  );
  const allValues = React.useSyncExternalStore(
    store.subscribe,
    store.getAllValues,
    store.getAllValues,
  );

  // Tab stop: the last focused item if still present, else activeValue, else the first enabled.
  const tabStop =
    (focused !== null && enabled.includes(focused) && focused) ||
    (activeValue !== null && enabled.includes(activeValue) && activeValue) ||
    enabled[0] ||
    null;

  const moveTo = (item: RovingItem | undefined) => {
    if (!item) return false;
    item.node.focus();
    focusedRef.current = item.value;
    setFocused(item.value);
    onNavigate?.(item.value);
    return true;
  };

  const onKeyDown = (event: React.KeyboardEvent<HTMLElement>) => {
    if (event.defaultPrevented || event.altKey || event.metaKey) return;
    const items = store.getEnabledItems();
    if (items.length === 0) return;
    const current = items.findIndex((i) => i.node.contains(event.target as Node));
    if (current === -1) return;

    const rtl = (dir ?? getComputedStyle(event.currentTarget).direction) === "rtl";
    const horizontal = orientation !== "vertical";
    const vertical = orientation !== "horizontal";
    let step = 0;
    if (horizontal && event.key === "ArrowRight") step = rtl ? -1 : 1;
    else if (horizontal && event.key === "ArrowLeft") step = rtl ? 1 : -1;
    else if (vertical && event.key === "ArrowDown") step = 1;
    else if (vertical && event.key === "ArrowUp") step = -1;

    let target: RovingItem | undefined;
    if (step !== 0) {
      let next = current + step;
      if (loop) next = (next + items.length) % items.length;
      target = items[Math.min(Math.max(next, 0), items.length - 1)];
    } else if (event.key === "Home") {
      target = items[0];
    } else if (event.key === "End") {
      target = items[items.length - 1];
    } else if (typeahead && event.key.length === 1 && !event.ctrlKey && /\S/.test(event.key)) {
      const state = typeaheadRef.current;
      window.clearTimeout(state.timer);
      state.buffer += event.key.toLowerCase();
      state.timer = window.setTimeout(() => {
        state.buffer = "";
      }, TYPEAHEAD_RESET_MS);
      // Search from the item after the current one, wrapping.
      const ordered = [...items.slice(current + 1), ...items.slice(0, current + 1)];
      target = ordered.find((i) =>
        (i.node.textContent ?? "").trim().toLowerCase().startsWith(state.buffer),
      );
    } else {
      return;
    }

    if (target && target !== items[current]) {
      event.preventDefault();
      moveTo(target);
    } else if (step !== 0 || event.key === "Home" || event.key === "End") {
      event.preventDefault();
    }
  };

  const onItemFocus = (value: string) => {
    focusedRef.current = value;
    setFocused(value);
  };

  /**
   * Spread on the root with onKeyDown: when focus leaves the group, forget the focused item so
   * the tab stop returns to `activeValue` (APG: Tab back into a tablist lands on the active tab).
   */
  const onBlur = (event: React.FocusEvent<HTMLElement>) => {
    const next = event.relatedTarget;
    if (next instanceof Node && event.currentTarget.contains(next)) return;
    focusedRef.current = null;
    setFocused(null);
  };

  return { store, tabStop, onKeyDown, onBlur, onItemFocus, enabledValues: enabled, allValues };
}

export type RovingFocusApi = ReturnType<typeof useRovingFocus>;

const RovingFocusContext = React.createContext<RovingFocusApi | null>(null);

/** Provides the roving state to items rendered below it. */
export const RovingFocusProvider = RovingFocusContext.Provider;

/**
 * Item side of useRovingFocus. Returns props to spread on the focusable element:
 * `ref` (registers it), `tabIndex` (0 for the tab stop, -1 otherwise) and `onFocus`.
 * Outside a provider it returns inert props (`tabIndex` undefined), so items work standalone.
 */
export function useRovingFocusItem({
  value,
  disabled = false,
}: {
  value: string;
  disabled?: boolean;
}) {
  const roving = React.useContext(RovingFocusContext);
  const store = roving?.store;
  const ref = React.useCallback(
    (node: HTMLElement | null) => {
      if (!node || !store) return;
      return store.register({ node, value, disabled });
    },
    [store, value, disabled],
  );
  if (!roving) return { ref: undefined, tabIndex: undefined, onFocus: undefined } as const;
  return {
    ref,
    tabIndex: roving.tabStop === value ? 0 : -1,
    onFocus: () => roving.onItemFocus(value),
  } as const;
}
