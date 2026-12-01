import * as React from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";
import { dataAttr, type SlotClassNames } from "@/lib/compose";
import { useControllableState } from "@/lib/use-controllable-state";
import { useMergedRefs } from "@/lib/use-merged-refs";
import {
  RovingFocusProvider,
  useRovingFocus,
  useRovingFocusItem,
  type RovingFocusApi,
} from "@/lib/use-roving-focus";

export { dataAttr, type SlotClassNames } from "@/lib/compose";

/* -------------------------------------------------------------------------------------------------
 * Context
 * -----------------------------------------------------------------------------------------------*/

export type TabsOrientation = "horizontal" | "vertical";
export type TabsActivationMode = "automatic" | "manual";

interface TabsContextValue {
  baseId: string;
  /** The effective selected value (falls back to the first enabled tab). */
  value: string | null;
  select: (value: string) => void;
  orientation: TabsOrientation;
  activationMode: TabsActivationMode;
  keepMounted: boolean;
  roving: RovingFocusApi;
  /** -1 / 0 / 1: direction of the last change in tab order (for directional animations). */
  direction: number;
  /** Explicit text direction, if given on <Tabs> (directional animations flip in RTL). */
  dir?: "ltr" | "rtl";
}

const TabsContext = React.createContext<TabsContextValue | null>(null);

export function useTabsContext(component: string) {
  const ctx = React.useContext(TabsContext);
  if (!ctx) throw new Error(`<${component}> must be used inside <Tabs>.`);
  return ctx;
}

/** Stable DOM id fragment for any tab value. */
function idPart(value: string) {
  return value.replace(/[^A-Za-z0-9_-]/g, (c) => `_${c.charCodeAt(0).toString(16)}`);
}

export const getTabTriggerId = (baseId: string, value: string) => `${baseId}-tab-${idPart(value)}`;
export const getTabPanelId = (baseId: string, value: string) => `${baseId}-panel-${idPart(value)}`;

/* -------------------------------------------------------------------------------------------------
 * Tabs (root)
 * -----------------------------------------------------------------------------------------------*/

export type TabsProps = Omit<React.ComponentProps<"div">, "defaultValue" | "dir"> & {
  /** Controlled selected tab. */
  value?: string;
  defaultValue?: string;
  onValueChange?: (value: string) => void;
  /** Default "horizontal". Sets aria-orientation and which arrow keys move. */
  orientation?: TabsOrientation;
  /**
   * `"automatic"` (default): arrow keys move focus AND select. `"manual"`: arrow keys only move
   * focus; Enter / Space selects (use when showing a panel is expensive).
   */
  activationMode?: TabsActivationMode;
  /** Keep panels mounted (hidden) after first visit, preserving their state. Default false. */
  keepMounted?: boolean;
  /** Text direction for ←/→. Default: inherited from the DOM. */
  dir?: "ltr" | "rtl";
};

/**
 * Tabs following the WAI-ARIA APG "Tabs" pattern.
 *
 * - `tablist` / `tab` / `tabpanel`, `aria-selected`, `aria-controls` / `aria-labelledby`,
 *   `aria-orientation`; only the active tab is in the tab order (roving tabindex).
 * - Keys: ←/→ (vertical: ↑/↓, RTL flips ←/→), Home / End; disabled tabs are skipped.
 * - Panels mount lazily on first activation; `keepMounted` keeps visited panels (and their
 *   state) mounted but hidden; `forceMount` on a panel always renders it.
 * - A `value` that matches no enabled tab falls back to the first enabled tab (dev warning);
 *   if every tab is disabled nothing is selected.
 *
 * URL sync / routing is the consumer's job: control `value` from your router.
 */
export function Tabs({
  value: valueProp,
  defaultValue,
  onValueChange,
  orientation = "horizontal",
  activationMode = "automatic",
  keepMounted = false,
  dir,
  className,
  children,
  ...props
}: TabsProps) {
  const baseId = React.useId();
  const [rawValue, setValue] = useControllableState<string | null>({
    value: valueProp,
    defaultValue: defaultValue ?? null,
    onChange: (next) => {
      if (next !== null) onValueChange?.(next);
    },
  });

  const select = (next: string) => setValue(next);
  const roving = useRovingFocus({
    orientation,
    dir,
    activeValue: rawValue,
    onNavigate: activationMode === "automatic" ? select : undefined,
  });

  // Before triggers register (first render) trust the value; afterwards validate it against
  // the enabled tabs (all-disabled → nothing selected).
  const enabled = roving.enabledValues;
  const registered = roving.allValues.length > 0;
  const value = !registered
    ? rawValue
    : rawValue !== null && enabled.includes(rawValue)
      ? rawValue
      : (enabled[0] ?? null);

  // Direction of the last change, derived during render (no effect).
  const [tracked, setTracked] = React.useState({ value, direction: 0 });
  if (tracked.value !== value) {
    const from = tracked.value === null ? -1 : enabled.indexOf(tracked.value);
    const to = value === null ? -1 : enabled.indexOf(value);
    setTracked({ value, direction: from === -1 || to === -1 ? 0 : Math.sign(to - from) });
  }

  React.useEffect(() => {
    if (registered && rawValue !== null && !enabled.includes(rawValue)) {
      console.warn(
        `[Tabs] value "${rawValue}" matches no enabled tab; showing "${enabled[0] ?? "nothing"}".`,
      );
    }
  }, [registered, rawValue, enabled]);

  const ctx: TabsContextValue = {
    baseId,
    value,
    select,
    orientation,
    activationMode,
    keepMounted,
    roving,
    direction: tracked.direction,
    dir,
  };

  return (
    <TabsContext value={ctx}>
      <div
        data-slot="tabs"
        data-orientation={orientation}
        dir={dir}
        className={cn(
          "flex min-w-0 gap-3",
          orientation === "vertical" ? "flex-row" : "flex-col",
          className,
        )}
        {...props}
      >
        <RovingFocusProvider value={roving}>{children}</RovingFocusProvider>
      </div>
    </TabsContext>
  );
}

/* -------------------------------------------------------------------------------------------------
 * TabsList
 * -----------------------------------------------------------------------------------------------*/

export type TabsListSlot = "scroller" | "list" | "scrollButton";

export type TabsListProps = React.ComponentProps<"div"> & {
  /** Arrow buttons to scroll an overflowing horizontal list (mouse helpers; hidden from AT). */
  scrollButtons?: boolean;
  /** Fade the edges while the list overflows. Default true. */
  fade?: boolean;
  classNames?: SlotClassNames<TabsListSlot>;
};

/** Distance a scroll button moves the list. */
const SCROLL_STEP = 0.8;

/**
 * The `tablist`. Horizontal lists scroll when they don't fit (no page scroll), fading at the
 * edges, and scroll the active tab into view when it changes. Give it an `aria-label`.
 */
export function TabsList({
  scrollButtons = false,
  fade = true,
  className,
  classNames,
  children,
  ref,
  onKeyDown,
  onBlur,
  ...props
}: TabsListProps) {
  const ctx = useTabsContext("TabsList");
  const scroller = React.useRef<HTMLDivElement>(null);
  const horizontal = ctx.orientation === "horizontal";
  const listRef = useMergedRefs(ref, horizontal ? scroller : undefined);

  // Overflow edges as data attributes, written directly (no React state per scroll).
  const syncEdges = React.useCallback(() => {
    const el = scroller.current;
    if (!el) return;
    const max = el.scrollWidth - el.clientWidth;
    const pos = Math.abs(el.scrollLeft); // RTL scrollLeft is ≤ 0
    el.toggleAttribute("data-overflow-start", pos > 1);
    el.toggleAttribute("data-overflow-end", max - pos > 1);
  }, []);

  React.useEffect(() => {
    const el = scroller.current;
    if (!el || !horizontal) return;
    syncEdges();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(syncEdges);
    observer.observe(el);
    return () => observer.disconnect();
  }, [horizontal, syncEdges]);

  // Keep the active tab visible.
  React.useEffect(() => {
    if (ctx.value === null) return;
    const trigger = document.getElementById(getTabTriggerId(ctx.baseId, ctx.value));
    trigger?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [ctx.value, ctx.baseId]);

  const scrollBy = (direction: 1 | -1) => {
    const el = scroller.current;
    if (!el) return;
    const rtl = getComputedStyle(el).direction === "rtl";
    el.scrollBy({
      left: direction * (rtl ? -1 : 1) * el.clientWidth * SCROLL_STEP,
      behavior: "smooth",
    });
  };

  const scrollButton = (direction: 1 | -1) => (
    <button
      type="button"
      tabIndex={-1}
      aria-hidden
      data-slot="tabs-scroll-button"
      onClick={() => scrollBy(direction)}
      className={cn(
        "inline-flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-md text-muted-foreground hover:bg-accent hover:text-accent-foreground [&_svg]:size-4 rtl:[&_svg]:-scale-x-100",
        classNames?.scrollButton,
      )}
    >
      {direction === -1 ? <ChevronLeft /> : <ChevronRight />}
    </button>
  );

  const list = (
    <div
      ref={listRef}
      role="tablist"
      aria-orientation={ctx.orientation}
      data-slot="tabs-list"
      data-orientation={ctx.orientation}
      onScroll={horizontal ? syncEdges : undefined}
      onKeyDown={(event) => {
        onKeyDown?.(event);
        if (!event.defaultPrevented) ctx.roving.onKeyDown(event);
      }}
      onBlur={(event) => {
        onBlur?.(event);
        ctx.roving.onBlur(event);
      }}
      className={cn(
        "relative flex shrink-0",
        horizontal
          ? "max-w-full min-w-0 scrollbar-none flex-row items-center overflow-x-auto overscroll-x-contain [&::-webkit-scrollbar]:hidden"
          : "flex-col items-stretch",
        horizontal &&
          fade &&
          "data-overflow-end:mask-[linear-gradient(to_left,transparent,black_2rem)] data-overflow-start:mask-[linear-gradient(to_right,transparent,black_2rem)] data-overflow-start:data-overflow-end:mask-[linear-gradient(to_right,transparent,black_2rem,black_calc(100%-2rem),transparent)]",
        classNames?.list,
        className,
      )}
      {...props}
    >
      {children}
    </div>
  );

  if (!horizontal || !scrollButtons) return list;
  return (
    <div
      data-slot="tabs-scroller"
      className={cn("flex max-w-full min-w-0 items-center gap-1", classNames?.scroller)}
    >
      {scrollButton(-1)}
      {list}
      {scrollButton(1)}
    </div>
  );
}

/* -------------------------------------------------------------------------------------------------
 * TabsTrigger
 * -----------------------------------------------------------------------------------------------*/

export type TabsTriggerProps = Omit<React.ComponentProps<"button">, "value"> & {
  value: string;
};

/** Shared trigger behaviour (ids, ARIA, roving, selection) for variant triggers. */
export function useTabsTrigger({ value, disabled = false }: { value: string; disabled?: boolean }) {
  const ctx = useTabsContext("TabsTrigger");
  const item = useRovingFocusItem({ value, disabled });
  const selected = ctx.value === value;
  return {
    selected,
    ctx,
    props: {
      type: "button" as const,
      role: "tab" as const,
      id: getTabTriggerId(ctx.baseId, value),
      "aria-selected": selected,
      "aria-controls": getTabPanelId(ctx.baseId, value),
      // aria-disabled (not native disabled) keeps it discoverable; roving skips it.
      "aria-disabled": disabled || undefined,
      "data-state": selected ? ("active" as const) : ("inactive" as const),
      "data-disabled": dataAttr(disabled),
      "data-orientation": ctx.orientation,
      tabIndex: disabled ? -1 : item.tabIndex,
      ref: item.ref,
      onFocus: item.onFocus,
      onClick: () => {
        if (!disabled) ctx.select(value);
      },
    },
  };
}

export const tabsTriggerClassName = cn(
  "relative inline-flex shrink-0 cursor-pointer items-center justify-center gap-2 rounded-md px-3 py-1.5 text-sm font-medium whitespace-nowrap",
  "text-muted-foreground transition-[color,background-color] duration-motion-fast ease-motion-out hover:text-foreground",
  "data-[state=active]:text-foreground",
  "outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
  "data-disabled:cursor-not-allowed data-disabled:opacity-50 data-disabled:hover:text-muted-foreground",
  "[&_svg]:size-4 [&_svg]:shrink-0",
);

/** A `tab`. Click / Enter / Space selects; disabled tabs stay visible but are skipped. */
export function TabsTrigger({
  value,
  disabled,
  className,
  ref,
  onClick,
  onFocus,
  ...props
}: TabsTriggerProps) {
  const trigger = useTabsTrigger({ value, disabled });
  const mergedRef = useMergedRefs(ref, trigger.props.ref);
  return (
    <button
      data-slot="tabs-trigger"
      {...trigger.props}
      {...props}
      ref={mergedRef}
      onFocus={(event) => {
        onFocus?.(event);
        trigger.props.onFocus?.();
      }}
      onClick={(event) => {
        onClick?.(event);
        if (!event.defaultPrevented) trigger.props.onClick();
      }}
      className={cn(tabsTriggerClassName, "data-[state=active]:bg-accent", className)}
    />
  );
}

/* -------------------------------------------------------------------------------------------------
 * TabsContent
 * -----------------------------------------------------------------------------------------------*/

export type TabsContentProps = Omit<React.ComponentProps<"div">, "value"> & {
  value: string;
  /** Always render (hidden when inactive), e.g. for SEO or exit animations. */
  forceMount?: boolean;
  /** Per-panel override of the root `keepMounted`. */
  keepMounted?: boolean;
};

const FOCUSABLE =
  'a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"]),[contenteditable="true"]';

/** Shared panel logic (mounting, ids, focusability) for variant panels. */
export function useTabsContent({
  value,
  forceMount = false,
  keepMounted,
}: {
  value: string;
  forceMount?: boolean;
  keepMounted?: boolean;
}) {
  const ctx = useTabsContext("TabsContent");
  const active = ctx.value === value;
  const keep = keepMounted ?? ctx.keepMounted;
  // Lazy: mount on first activation; remember the visit (derived during render).
  const [visited, setVisited] = React.useState(active);
  if (active && !visited) setVisited(true);
  const render = active || forceMount || (keep && visited);

  // APG: the panel is a tab stop only when it has no focusable content of its own.
  const panelRef = React.useCallback((node: HTMLDivElement | null) => {
    if (!node) return;
    node.tabIndex = node.querySelector(FOCUSABLE) ? -1 : 0;
  }, []);

  return {
    active,
    render,
    ctx,
    props: {
      role: "tabpanel" as const,
      id: getTabPanelId(ctx.baseId, value),
      "aria-labelledby": getTabTriggerId(ctx.baseId, value),
      "data-state": active ? ("active" as const) : ("inactive" as const),
      "data-orientation": ctx.orientation,
      hidden: !active,
      ref: panelRef,
    },
  };
}

/** A `tabpanel`, labelled by its tab. Inactive panels are `hidden` (or not rendered). */
export function TabsContent({
  value,
  forceMount,
  keepMounted,
  className,
  ref,
  children,
  ...props
}: TabsContentProps) {
  const panel = useTabsContent({ value, forceMount, keepMounted });
  const mergedRef = useMergedRefs(ref, panel.props.ref);
  if (!panel.render) return null;
  return (
    <div
      data-slot="tabs-content"
      {...panel.props}
      {...props}
      ref={mergedRef}
      className={cn(
        "min-w-0 flex-1 rounded-md outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
        className,
      )}
    >
      {children}
    </div>
  );
}
