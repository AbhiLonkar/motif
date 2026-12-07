import * as React from "react";
import { motion, useMotionValue, useReducedMotionConfig, type MotionValue } from "motion/react";
import { Ellipsis } from "lucide-react";
import { cn } from "@/lib/utils";
import { duration } from "@/lib/motion";
import { composeEventHandlers, dataAttr, type SlotClassNames } from "@/lib/compose";
import { useMergedRefs } from "@/lib/use-merged-refs";
import { useAnimationFrame } from "@/lib/use-animation-frame";
import { usePointer } from "@/lib/use-pointer";
import { useCanHover } from "@/lib/use-media-query";
import { TooltipPanel, TooltipProvider, useTooltip } from "@/lib/tooltip";
import { MenuContent, MenuItem, MenuRoot, MenuTrigger, useMenuRoot } from "@/lib/menu";
import {
  RovingFocusProvider,
  useRovingFocus,
  useRovingFocusItem,
  type RovingFocusApi,
} from "@/lib/use-roving-focus";

export { composeEventHandlers, dataAttr, type SlotClassNames } from "@/lib/compose";

/* -------------------------------------------------------------------------------------------------
 * Types
 * -----------------------------------------------------------------------------------------------*/

/** `"toolbar"`: actions (APG Toolbar, one tab stop). `"nav"`: links in a `<nav>` list. */
export type DockMode = "toolbar" | "nav";
export type DockOrientation = "horizontal" | "vertical";
/** `"inline"` sits in the flow; the others are fixed to a viewport edge (safe-area aware). */
export type DockPosition = "inline" | "bottom" | "start" | "end";
/** What happens when the items don't fit: scroll with fading edges, or a "More" menu. */
export type DockOverflow = "scroll" | "more";
/** Visual label: tooltip on hover / focus, shown next to icons when the dock is hovered, under the icon, or none. */
export type DockLabelMode = "tooltip" | "expand" | "below" | "none";

type DockLabelProps =
  | { "aria-label": string; "aria-labelledby"?: string }
  | { "aria-label"?: string; "aria-labelledby": string };

export type DockSlot = "background" | "list" | "more";

export type DockProps = Omit<
  React.ComponentProps<"div">,
  "aria-label" | "aria-labelledby" | "dir"
> &
  DockLabelProps & {
    /** Default "toolbar". */
    mode?: DockMode;
    /** Default "horizontal". */
    orientation?: DockOrientation;
    /** Default "inline". */
    position?: DockPosition;
    /**
     * Maximum scale of the item under the pointer (macOS-style). 1 turns magnification off.
     * Clamped to 1–3. Off on touch / coarse pointers. Default 1.
     */
    magnification?: number;
    /** Pointer distance (px) over which neighbours scale. Clamped to 40–400. Default 140. */
    distance?: number;
    /** Default "scroll". */
    overflow?: DockOverflow;
    /** Default "tooltip". */
    labels?: DockLabelMode;
    /** Accessible name of the "More" button. Default "More". */
    moreLabel?: string;
    /** Text direction (for magnification / labels). Default: read from the DOM. */
    dir?: "ltr" | "rtl";
    classNames?: SlotClassNames<DockSlot>;
  };

/* -------------------------------------------------------------------------------------------------
 * Item store (DOM order) + per-item motion values written by the magnification loop.
 * -----------------------------------------------------------------------------------------------*/

interface DockEntry {
  id: string;
  /** The un-transformed wrapper (measured). */
  node: HTMLElement;
  scale: MotionValue<number>;
  shift: MotionValue<number>;
  lift: MotionValue<number>;
}

/** What a hidden item needs to appear in the "More" menu (published by DockItem from an effect). */
export interface DockItemInfo {
  label: string;
  href?: string;
  target?: string;
  rel?: string;
  disabled: boolean;
  active: boolean;
  /** The item's own click handler (forwarded from the menu's link item in nav mode). */
  onClick: (event: React.MouseEvent<HTMLElement>) => void;
  /** The item's (hidden) control: toolbar-mode menu items click it, so its handler runs. */
  getControl: () => HTMLElement | null;
}

const EMPTY: readonly string[] = [];

function createDockStore() {
  let entries: DockEntry[] = [];
  let ids: readonly string[] = EMPTY;
  const listeners = new Set<() => void>();
  const infos = new Map<string, DockItemInfo>();
  let infoVersion = 0;
  const infoListeners = new Set<() => void>();
  const emitInfo = () => {
    infoVersion += 1;
    for (const listener of infoListeners) listener();
  };
  const update = () => {
    entries = [...entries].sort((a, b) =>
      a.node.compareDocumentPosition(b.node) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1,
    );
    const next = entries.map((e) => e.id);
    if (next.length === ids.length && next.every((id, i) => id === ids[i])) return;
    ids = next.length === 0 ? EMPTY : next;
    for (const listener of listeners) listener();
  };
  return {
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    getIds: () => ids,
    getEntries: () => entries,
    subscribeInfo(listener: () => void) {
      infoListeners.add(listener);
      return () => {
        infoListeners.delete(listener);
      };
    },
    getInfoVersion: () => infoVersion,
    getInfo: (id: string) => infos.get(id),
    setInfo(id: string, info: DockItemInfo) {
      infos.set(id, info);
      emitInfo();
    },
    deleteInfo(id: string) {
      if (infos.delete(id)) emitInfo();
    },
    register(entry: DockEntry) {
      entries = [...entries.filter((e) => e.id !== entry.id), entry];
      update();
      return () => {
        entries = entries.filter((e) => e !== entry);
        update();
      };
    },
  };
}

type DockStore = ReturnType<typeof createDockStore>;

/* -------------------------------------------------------------------------------------------------
 * Context
 * -----------------------------------------------------------------------------------------------*/

interface DockContextValue {
  baseId: string;
  listId: string;
  mode: DockMode;
  orientation: DockOrientation;
  position: DockPosition;
  labels: DockLabelMode;
  store: DockStore;
  /** Item hidden behind the "More" menu. */
  isOverflowHidden: (index: number) => boolean;
  /** Id of the keyboard-focused item (magnified like the pointer would). */
  focusedId: string | null;
  setFocusedId: (id: string | null) => void;
  /** Magnification is configured (> 1) and not suppressed by scroll overflow. */
  magnifies: boolean;
  reduceMotion: boolean;
}

const DockContext = React.createContext<DockContextValue | null>(null);

function useDockContext(component: string) {
  const ctx = React.useContext(DockContext);
  if (!ctx) throw new Error(`<${component}> must be used inside <Dock>.`);
  return ctx;
}

/** Dock state for custom parts (mode, orientation, ids). */
export function useDock() {
  return useDockContext("useDock consumer");
}

/* -------------------------------------------------------------------------------------------------
 * Magnification maths
 * -----------------------------------------------------------------------------------------------*/

/** Scale at `distanceFromCenter` px from the pointer: cosine falloff to 1 at `range`. */
export function getMagnifiedScale(
  distanceFromCenter: number,
  magnification: number,
  range: number,
) {
  if (magnification <= 1 || range <= 0) return 1;
  const d = Math.abs(distanceFromCenter);
  if (d >= range) return 1;
  return 1 + (magnification - 1) * Math.cos((d / range) * (Math.PI / 2));
}

/**
 * Per-item translation so scaled items push their neighbours apart symmetrically (transform
 * only, no layout): item i moves by the growth of the items before it, minus half the total.
 */
export function getMagnifiedShifts(scales: readonly number[], sizes: readonly number[]) {
  const extras = scales.map((s, i) => (s - 1) * (sizes[i] ?? 0));
  const total = extras.reduce((a, b) => a + b, 0);
  let before = 0;
  return {
    total,
    shifts: extras.map((extra) => {
      const shift = before + extra / 2 - total / 2;
      before += extra;
      return shift;
    }),
  };
}

const MAX_MAGNIFICATION = 3;
/** Smoothing time constant for the scale follow (ms), derived from the fast motion token. */
const FOLLOW_MS = (duration.fast * 1000) / 3;

/* -------------------------------------------------------------------------------------------------
 * Dock (root)
 * -----------------------------------------------------------------------------------------------*/

const POSITION_CLASSES: Record<DockPosition, string> = {
  inline: "max-w-full",
  bottom:
    "fixed inset-x-0 bottom-[calc(env(safe-area-inset-bottom)+0.75rem)] z-40 mx-auto w-fit max-w-[calc(100vw-1.5rem)]",
  start:
    "fixed inset-y-0 start-[calc(env(safe-area-inset-left)+0.75rem)] z-40 my-auto h-fit max-h-[calc(100dvh-1.5rem)]",
  end: "fixed inset-y-0 end-[calc(env(safe-area-inset-right)+0.75rem)] z-40 my-auto h-fit max-h-[calc(100dvh-1.5rem)]",
};

/**
 * A dock of icon actions or navigation links.
 *
 * - `mode="toolbar"`: `role="toolbar"` + label + `aria-orientation`; one tab stop, arrow keys
 *   move (`useRovingFocus`), Home / End. Items are buttons.
 * - `mode="nav"`: `<nav>` + `<ul>` of links; `aria-current="page"` on the active one; normal
 *   tab order.
 * - Magnification (`magnification > 1`): items scale with pointer distance using the shared
 *   pointer listener and frame loop, writing motion values only (no React render per move).
 *   Scaled items translate apart and the background stretches, so page layout never shifts
 *   (the dock overflows visibly, by design). Keyboard focus magnifies the focused item too.
 *   Off on touch / coarse pointers (items keep ≥ 44px targets and get press feedback);
 *   instant (no follow) with reduced motion.
 * - Overflow: `"scroll"` (default) scrolls with fading edges (magnification pauses);
 *   `"more"` moves extra items into a "More" menu (shared menu engine: arrow keys, typeahead,
 *   Esc returns focus to More; link items in nav mode).
 *
 * CSS variables: `--dock-item-size` (2.75rem), `--dock-icon-size` (1.375rem), `--dock-gap`
 * (0.375rem), `--dock-padding` (0.375rem), `--dock-radius` (1.25rem), `--dock-indicator`
 * (var(--color-primary)).
 */
export function Dock({
  mode = "toolbar",
  orientation = "horizontal",
  position = "inline",
  magnification: magnificationProp = 1,
  distance: distanceProp = 140,
  overflow = "scroll",
  labels = "tooltip",
  moreLabel = "More",
  dir,
  classNames,
  className,
  children,
  ref,
  onKeyDown,
  onBlur,
  ...props
}: DockProps) {
  const baseId = React.useId();
  const listId = `${baseId}-list`;
  const vertical = orientation === "vertical";
  const toolbar = mode === "toolbar";
  const reduceMotion = Boolean(useReducedMotionConfig());
  const canHover = useCanHover();
  const magnification = Number.isFinite(magnificationProp)
    ? Math.min(Math.max(magnificationProp, 1), MAX_MAGNIFICATION)
    : 1;
  const distance = Number.isFinite(distanceProp) ? Math.min(Math.max(distanceProp, 40), 400) : 140;

  const [store] = React.useState(createDockStore);
  const rootRef = React.useRef<HTMLDivElement | null>(null);
  const listRef = React.useRef<HTMLElement | null>(null);
  const [overflowState, setOverflowState] = React.useState({ overflowing: false, visible: 0 });
  const [focusedId, setFocusedId] = React.useState<string | null>(null);

  const scrollOverflow = overflow === "scroll" && overflowState.overflowing;
  const moreOverflow = overflow === "more" && overflowState.overflowing;
  const magnifies = magnification > 1 && !scrollOverflow;
  const pointerMagnify = magnifies && canHover;

  const roving = useRovingFocus({ orientation: vertical ? "vertical" : "horizontal", dir });

  /* ---- magnification loop: motion values only ---- */
  const bgScale = useMotionValue(1);
  const pointerRef = React.useRef({ inside: false, main: 0 });
  const scalesRef = React.useRef(new Map<string, number>());
  const activeRef = React.useRef(false);
  const [active, setActive] = React.useState(false);
  const focusedIdRef = React.useRef<string | null>(null);
  /** Keyboard focus moved to / away from an item: magnify it like the pointer would. */
  const focusItem = (id: string | null) => {
    focusedIdRef.current = id;
    setFocusedId(id);
    if (id && magnifies && !activeRef.current) {
      activeRef.current = true;
      setActive(true);
    }
  };

  usePointer({
    enabled: pointerMagnify,
    onMove: (state) => {
      const root = rootRef.current;
      if (!root) return;
      const rect = root.getBoundingClientRect();
      const main = vertical ? state.y : state.x;
      const cross = vertical ? state.x : state.y;
      const growth = rect[vertical ? "width" : "height"] * (magnification - 1);
      const [c0, c1] = vertical ? [rect.left, rect.right] : [rect.top, rect.bottom];
      const [m0, m1] = vertical ? [rect.top, rect.bottom] : [rect.left, rect.right];
      const inside =
        state.active &&
        state.pointerType !== "touch" &&
        cross >= c0 - growth &&
        cross <= c1 + growth &&
        main >= m0 - distance / 2 &&
        main <= m1 + distance / 2;
      pointerRef.current = { inside, main };
      if (inside && !activeRef.current) {
        activeRef.current = true;
        setActive(true);
      }
    },
  });

  useAnimationFrame(
    (_time, delta) => {
      const entries = store.getEntries();
      const root = rootRef.current;
      if (!root || entries.length === 0) return;
      // Physical order by layout centre (the wrappers carry no transform), so RTL just works.
      const measured = entries
        .map((entry) => {
          const r = entry.node.getBoundingClientRect();
          return {
            entry,
            center: vertical ? r.top + r.height / 2 : r.left + r.width / 2,
            size: vertical ? r.height : r.width,
          };
        })
        .filter((m) => m.size > 0)
        .sort((a, b) => a.center - b.center);

      const pointer = pointerRef.current;
      let anchor: number | null = pointer.inside && pointerMagnify ? pointer.main : null;
      const focus = magnifies ? focusedIdRef.current : null;
      if (anchor === null && focus) {
        anchor = measured.find((m) => m.entry.id === focus)?.center ?? null;
      }
      const follow = reduceMotion || delta === 0 ? 1 : 1 - Math.exp(-delta / FOLLOW_MS);
      let settled = true;
      const scales = measured.map((m) => {
        const target =
          anchor === null ? 1 : getMagnifiedScale(anchor - m.center, magnification, distance);
        const current = scalesRef.current.get(m.entry.id) ?? 1;
        let next = current + (target - current) * follow;
        if (Math.abs(next - target) < 0.002) next = target;
        if (next !== 1 || target !== 1) settled = false;
        scalesRef.current.set(m.entry.id, next);
        return next;
      });
      const { shifts, total } = getMagnifiedShifts(
        scales,
        measured.map((m) => m.size),
      );
      const rtl = (dir ?? getComputedStyle(root).direction) === "rtl";
      // Labels move away from the dock edge as the icon grows.
      const liftSign = !vertical ? -1 : position === "end" ? -1 : rtl ? -1 : 1;
      measured.forEach((m, i) => {
        const scale = scales[i] ?? 1;
        m.entry.scale.set(scale);
        m.entry.shift.set(shifts[i] ?? 0);
        m.entry.lift.set(liftSign * (scale - 1) * m.size);
      });
      const listSize = vertical ? root.offsetHeight : root.offsetWidth;
      bgScale.set(listSize > 0 ? (listSize + total) / listSize : 1);
      if (anchor === null && settled) {
        activeRef.current = false;
        setActive(false);
      }
    },
    { enabled: active && magnifies },
  );

  // Magnification switched off mid-way (touch, reduced overflow…): reset everything.
  React.useEffect(() => {
    if (magnifies) return;
    for (const entry of store.getEntries()) {
      entry.scale.set(1);
      entry.shift.set(0);
      entry.lift.set(0);
    }
    bgScale.set(1);
    scalesRef.current.clear();
  }, [magnifies, store, bgScale]);

  /* ---- overflow measurement (ResizeObserver, rAF-batched) ---- */
  React.useEffect(() => {
    const root = rootRef.current;
    if (!root || typeof ResizeObserver === "undefined") return;
    const target = position === "inline" ? root.parentElement : document.documentElement;
    if (!target) return;
    let frame = 0;
    const measure = () => {
      frame = 0;
      const list = listRef.current;
      const first = store.getEntries()[0]?.node;
      if (!list || !first) return;
      const margin = position === "inline" ? 0 : 24;
      const available = (vertical ? target.clientHeight : target.clientWidth) - margin;
      const style = getComputedStyle(list);
      const gap = parseFloat(vertical ? style.rowGap : style.columnGap) || 0;
      const pad =
        (parseFloat(vertical ? style.paddingTop : style.paddingInlineStart) || 0) +
        (parseFloat(vertical ? style.paddingBottom : style.paddingInlineEnd) || 0);
      const itemSize = vertical ? first.offsetHeight : first.offsetWidth;
      if (itemSize <= 0) return;
      const children = [...list.children].filter(
        (c): c is HTMLElement => c instanceof HTMLElement && c.dataset.slot !== "dock-more",
      );
      const needed =
        children.reduce((sum, c) => {
          const size = vertical ? c.offsetHeight : c.offsetWidth;
          return sum + (size > 0 ? size : c.dataset.slot === "dock-item" ? itemSize : 0);
        }, 0) +
        gap * Math.max(0, children.length - 1) +
        pad;
      const overflowing = needed > available + 0.5;
      const visible = Math.max(1, Math.floor((available - pad - itemSize) / (itemSize + gap)));
      setOverflowState((prev) =>
        prev.overflowing === overflowing && prev.visible === visible
          ? prev
          : { overflowing, visible },
      );
    };
    const schedule = () => {
      if (frame === 0) frame = requestAnimationFrame(measure);
    };
    const observer = new ResizeObserver(schedule);
    observer.observe(target);
    const unsubscribe = store.subscribe(schedule);
    return () => {
      observer.disconnect();
      unsubscribe();
      if (frame !== 0) cancelAnimationFrame(frame);
    };
  }, [position, vertical, store]);

  const isOverflowHidden = (index: number) => moreOverflow && index >= overflowState.visible;
  const hiddenCount = moreOverflow ? Math.max(0, store.getIds().length - overflowState.visible) : 0;

  const ctx: DockContextValue = {
    baseId,
    listId,
    mode,
    orientation,
    position,
    labels,
    store,
    isOverflowHidden,
    focusedId,
    setFocusedId: focusItem,
    magnifies,
    reduceMotion,
  };

  // Typed as div for JSX; the nav / ul elements accept the same props used here.
  const Root = (toolbar ? "div" : "nav") as "div";
  const List = (toolbar ? "div" : "ul") as "div";
  const mergedRef = useMergedRefs<HTMLDivElement>(rootRef, ref);

  const more =
    moreOverflow && hiddenCount > 0 ? (
      <DockMoreButton
        label={moreLabel}
        hiddenCount={hiddenCount}
        visible={overflowState.visible}
        dir={dir}
        className={classNames?.more}
      />
    ) : null;

  const content = (
    <DockContext value={ctx}>
      {children}
      {more}
    </DockContext>
  );

  return (
    <Root
      ref={mergedRef}
      role={toolbar ? "toolbar" : undefined}
      aria-orientation={toolbar ? orientation : undefined}
      data-slot="dock"
      data-mode={mode}
      data-orientation={orientation}
      data-position={position}
      data-overflowing={dataAttr(overflowState.overflowing)}
      dir={dir}
      className={cn(
        "[--dock-gap:0.375rem] [--dock-icon-size:1.375rem] [--dock-indicator:var(--color-primary)] [--dock-item-size:2.75rem] [--dock-padding:0.375rem] [--dock-radius:1.25rem]",
        "group/dock relative isolate flex w-fit min-w-0",
        POSITION_CLASSES[position],
        className,
      )}
      onKeyDown={composeEventHandlers(onKeyDown, (event: React.KeyboardEvent<HTMLDivElement>) => {
        if (toolbar) roving.onKeyDown(event);
      })}
      onBlur={composeEventHandlers(onBlur, (event: React.FocusEvent<HTMLDivElement>) => {
        if (toolbar) roving.onBlur(event);
      })}
      {...props}
    >
      <motion.div
        aria-hidden
        data-slot="dock-background"
        style={vertical ? { scaleY: bgScale } : { scaleX: bgScale }}
        className={cn(
          "pointer-events-none absolute inset-0 -z-10 rounded-(--dock-radius) border border-border bg-background/85 shadow-lg",
          classNames?.background,
        )}
      />
      <List
        ref={listRef as React.Ref<HTMLDivElement>}
        id={listId}
        data-slot="dock-list"
        className={cn(
          "flex min-w-0 items-center gap-(--dock-gap) p-(--dock-padding)",
          vertical ? "flex-col" : "flex-row",
          scrollOverflow &&
            (vertical
              ? "max-h-full [scrollbar-width:none] overflow-y-auto overscroll-contain [mask-image:linear-gradient(to_bottom,transparent,black_1.5rem,black_calc(100%-1.5rem),transparent)]"
              : "max-w-full [scrollbar-width:none] overflow-x-auto overscroll-contain [mask-image:linear-gradient(to_right,transparent,black_1.5rem,black_calc(100%-1.5rem),transparent)]"),
          classNames?.list,
        )}
      >
        {/* One tooltip group per dock: the first label waits briefly, then moving along the dock
            shows the next label instantly (skip delay). */}
        <TooltipProvider delayDuration={DOCK_TOOLTIP_DELAY}>
          {toolbar ? <RovingFocusProvider value={roving}>{content}</RovingFocusProvider> : content}
        </TooltipProvider>
      </List>
    </Root>
  );
}

/* -------------------------------------------------------------------------------------------------
 * More (overflow menu on the shared menu engine)
 * -----------------------------------------------------------------------------------------------*/

/**
 * The "More" button: a menu button (`aria-haspopup="menu"`) that is also one of the toolbar's
 * roving items. Hidden items become menu items in DOM order: link items in nav mode (the item's
 * own onClick still runs), buttons that click the hidden control in toolbar mode (so the
 * item's handler and disabled check run exactly as on the dock).
 */
function DockMoreButton({
  label,
  hiddenCount,
  visible,
  dir,
  className,
}: {
  label: string;
  hiddenCount: number;
  visible: number;
  dir?: "ltr" | "rtl";
  className?: string;
}) {
  const ctx = useDockContext("DockMore");
  const roving = useRovingFocusItem({ value: "__dock-more" });
  const Wrapper = (ctx.mode === "nav" ? "li" : "div") as "div";
  const vertical = ctx.orientation === "vertical";
  return (
    <Wrapper data-slot="dock-more" className="relative flex size-(--dock-item-size) shrink-0">
      <MenuRoot dir={dir}>
        <MenuTrigger
          ref={roving.ref}
          aria-label={`${label} (${hiddenCount})`}
          tabIndex={roving.tabIndex}
          onFocus={roving.onFocus}
          className={cn(dockControlClassName, className)}
        >
          <Ellipsis aria-hidden className="size-(--dock-icon-size)" />
        </MenuTrigger>
        <MenuContent
          data-slot="dock-more-menu"
          side={!vertical ? "top" : ctx.position === "end" ? "start" : "end"}
          align={!vertical ? "end" : "center"}
          sideOffset={8}
        >
          <DockMoreItems visible={visible} />
        </MenuContent>
      </MenuRoot>
    </Wrapper>
  );
}

/** Rendered only while the menu is open: reads the hidden items' info from the store. */
function DockMoreItems({ visible }: { visible: number }) {
  const ctx = useDockContext("DockMore");
  const root = useMenuRoot("DockMore");
  const store = ctx.store;
  const ids = React.useSyncExternalStore(store.subscribe, store.getIds, store.getIds);
  // Re-render when any item's label / href / state changes.
  React.useSyncExternalStore(store.subscribeInfo, store.getInfoVersion, store.getInfoVersion);
  const nav = ctx.mode === "nav";
  return (
    <>
      {ids.slice(visible).map((id) => {
        const info = store.getInfo(id);
        if (!info) return null;
        const current = info.active ? (nav ? "page" : "true") : undefined;
        if (nav && info.href !== undefined) {
          return (
            <MenuItem
              key={id}
              data-slot="dock-more-item"
              href={info.href}
              target={info.target}
              rel={info.rel}
              disabled={info.disabled}
              aria-current={current}
              textValue={info.label}
              className="data-[active]:font-semibold"
              data-active={dataAttr(info.active)}
              onClick={(event) => {
                info.onClick(event);
                // A router handler prevented the navigation: still close the menu.
                if (event.defaultPrevented && !info.disabled) root.closeAll("select", "return");
              }}
            >
              {info.label}
            </MenuItem>
          );
        }
        return (
          <MenuItem
            key={id}
            data-slot="dock-more-item"
            disabled={info.disabled}
            aria-current={current}
            textValue={info.label}
            className="data-[active]:font-semibold"
            data-active={dataAttr(info.active)}
            onSelect={() => info.getControl()?.click()}
          >
            {info.label}
          </MenuItem>
        );
      })}
    </>
  );
}

/* -------------------------------------------------------------------------------------------------
 * DockItem
 * -----------------------------------------------------------------------------------------------*/

/** Shared control styling (exported for variants that build their own items). */
export const dockControlClassName = cn(
  "relative inline-flex size-full cursor-pointer items-center justify-center rounded-[calc(var(--dock-radius)-var(--dock-padding))] text-foreground outline-none select-none",
  "transition-[background-color,color,scale] duration-motion-fast ease-motion-out hover:bg-accent hover:text-accent-foreground",
  "focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
  "pointer-coarse:active:scale-90",
  "aria-disabled:cursor-not-allowed aria-disabled:opacity-40 aria-disabled:hover:bg-transparent data-active:text-primary",
  "[&_svg]:pointer-events-none [&_svg]:shrink-0",
);

export type DockItemSlot = "control" | "label";

export type DockItemProps = Omit<React.HTMLAttributes<HTMLElement>, "children" | "onClick"> & {
  /** Accessible name (also the visual label). Required. */
  label: string;
  /** Stable value (keys, reordering). Default: an internal id. */
  value?: string;
  /** Current app / page: `aria-current="page"` in nav mode, `aria-current="true"` in toolbar mode. */
  active?: boolean;
  /** Soft-disabled: stays in the DOM, skipped by arrow keys, not activatable. */
  disabled?: boolean;
  /** Nav mode: link target. */
  href?: string;
  target?: string;
  rel?: string;
  onClick?: (event: React.MouseEvent<HTMLElement>) => void;
  /** Override the dock's label mode for this item. */
  labelMode?: DockLabelMode;
  ref?: React.Ref<HTMLElement>;
  classNames?: SlotClassNames<DockItemSlot>;
  /** DockIcon, DockBadge, DockIndicator. */
  children?: React.ReactNode;
};

/**
 * One dock item. Its accessible name is `label` (rendered visually hidden inside the control,
 * so badge counts and the running state join it: "Mail, 3 new, running"); the visible label /
 * tooltip is decorative (`aria-hidden`). Disabled items are `aria-disabled` and skipped by
 * arrow keys. The wrapper (`data-slot="dock-item"`) carries `data-active`, `data-disabled`
 * and `data-magnified` (keyboard focus).
 */
export function DockItem({
  label,
  value,
  active = false,
  disabled = false,
  href,
  target,
  rel,
  onClick,
  labelMode,
  ref,
  classNames,
  className,
  children,
  onFocus,
  onBlur,
  onPointerEnter,
  onPointerLeave,
  onPointerDown,
  onPointerUp,
  onPointerCancel,
  ...props
}: DockItemProps) {
  const ctx = useDockContext("DockItem");
  const id = React.useId();
  const scale = useMotionValue(1);
  const shift = useMotionValue(0);
  const lift = useMotionValue(0);
  const ids = React.useSyncExternalStore(ctx.store.subscribe, ctx.store.getIds, ctx.store.getIds);
  const index = ids.indexOf(id);
  const store = ctx.store;
  const register = React.useCallback(
    (node: HTMLElement | null) =>
      node ? store.register({ id, node, scale, shift, lift }) : undefined,
    [store, id, scale, shift, lift],
  );
  const hidden = index >= 0 && ctx.isOverflowHidden(index);
  const roving = useRovingFocusItem({ value: value ?? id, disabled: disabled || hidden });
  const controlNode = React.useRef<HTMLElement | null>(null);
  const controlRef = useMergedRefs<HTMLElement>(roving.ref, ref, controlNode);
  // Publish what the "More" menu needs (after commit: no ref reads during render). The click
  // handler goes through a ref so a new inline onClick doesn't republish every render.
  const onClickRef = React.useRef(onClick);
  React.useEffect(() => {
    onClickRef.current = onClick;
  });
  React.useEffect(() => {
    store.setInfo(id, {
      label,
      href,
      target,
      rel,
      disabled,
      active,
      onClick: (event) => {
        if (!disabled) onClickRef.current?.(event);
      },
      getControl: () => controlNode.current,
    });
    return () => store.deleteInfo(id);
  }, [store, id, label, href, target, rel, disabled, active]);
  const vertical = ctx.orientation === "vertical";
  const nav = ctx.mode === "nav";
  const mode = labelMode ?? ctx.labels;
  const magnified = ctx.magnifies && ctx.focusedId === id;
  const setFocusedId = ctx.setFocusedId;
  // Tooltip label (shared core with the Tooltip family): hover with a short delay, keyboard
  // focus, Escape (top-most layer), no tooltip on tap. Anchored to the item wrapper, which is
  // never transformed; the label follows magnification through the same motion values.
  const tooltip = useTooltip({ disabled: mode !== "tooltip" || hidden });
  const { setAnchor } = tooltip;
  const tooltipTrigger = mode === "tooltip" ? tooltip.triggerHandlers : null;
  const wrapperRef = React.useCallback(
    (node: HTMLElement | null) => {
      setAnchor(node);
      return register(node);
    },
    [register, setAnchor],
  );

  const handleFocus = (event: React.FocusEvent<HTMLElement>) => {
    roving.onFocus?.();
    let visible = true;
    try {
      visible = event.currentTarget.matches(":focus-visible");
    } catch {
      // Older engines without :focus-visible: treat focus as keyboard focus.
    }
    if (visible) setFocusedId(id);
  };
  const handleBlur = () => {
    setFocusedId(null);
  };

  const content = (
    <>
      {/* First, so badge / indicator texts follow it: "Mail, 3 new". */}
      <span className="sr-only">{label}</span>
      {children}
      {mode === "below" && (
        <span
          aria-hidden
          data-slot="dock-item-label"
          className={cn(
            "mt-0.5 max-w-full truncate text-[0.625rem] leading-none",
            classNames?.label,
          )}
        >
          {label}
        </span>
      )}
    </>
  );

  const shared = {
    "data-slot": "dock-item-control",
    "data-active": dataAttr(active),
    "aria-disabled": disabled || undefined,
    onFocus: composeEventHandlers(onFocus, (event: React.FocusEvent<HTMLElement>) => {
      handleFocus(event);
      tooltipTrigger?.onFocus();
    }),
    onBlur: composeEventHandlers(onBlur, () => {
      handleBlur();
      tooltipTrigger?.onBlur();
    }),
    onPointerEnter: composeEventHandlers(onPointerEnter, (event: React.PointerEvent<HTMLElement>) =>
      tooltipTrigger?.onPointerEnter(event),
    ),
    onPointerLeave: composeEventHandlers(onPointerLeave, (event: React.PointerEvent<HTMLElement>) =>
      tooltipTrigger?.onPointerLeave(event),
    ),
    onPointerDown: composeEventHandlers(onPointerDown, (event: React.PointerEvent<HTMLElement>) =>
      tooltipTrigger?.onPointerDown(event),
    ),
    onPointerUp: composeEventHandlers(onPointerUp, () => tooltipTrigger?.onPointerUp()),
    onPointerCancel: composeEventHandlers(onPointerCancel, () => tooltipTrigger?.onPointerCancel()),
    className: cn(dockControlClassName, mode === "below" && "flex-col", classNames?.control),
    ...props,
  };

  const control = nav ? (
    <a
      ref={controlRef as React.Ref<HTMLAnchorElement>}
      href={disabled ? undefined : href}
      role={disabled || !href ? "link" : undefined}
      target={target}
      rel={rel}
      aria-current={active ? "page" : undefined}
      onClick={(event) => {
        if (disabled) {
          event.preventDefault();
          return;
        }
        onClick?.(event);
      }}
      {...shared}
    >
      {content}
    </a>
  ) : (
    <button
      ref={controlRef as React.Ref<HTMLButtonElement>}
      type="button"
      aria-current={active ? "true" : undefined}
      tabIndex={roving.tabIndex}
      onClick={(event) => {
        if (disabled) return;
        onClick?.(event);
      }}
      {...shared}
    >
      {content}
    </button>
  );

  const Wrapper = (nav ? "li" : "div") as "div";
  return (
    <Wrapper
      ref={wrapperRef}
      data-slot="dock-item"
      data-active={dataAttr(active)}
      data-disabled={dataAttr(disabled)}
      data-magnified={dataAttr(magnified)}
      hidden={hidden || undefined}
      className={cn(
        "group/dock-item relative flex size-(--dock-item-size) shrink-0",
        mode === "below" && "h-auto min-h-(--dock-item-size)",
        className,
      )}
    >
      <motion.div
        data-slot="dock-item-motion"
        style={vertical ? { y: shift } : { x: shift }}
        className="relative flex size-full"
      >
        <motion.div
          style={{ scale }}
          className={cn(
            "flex size-full",
            !vertical
              ? "origin-bottom"
              : ctx.position === "end"
                ? "origin-right"
                : "origin-left rtl:origin-right",
          )}
        >
          {control}
        </motion.div>
        {mode === "expand" && (
          <DockLabel mode="expand" lift={lift} className={classNames?.label}>
            {label}
          </DockLabel>
        )}
      </motion.div>
      {mode === "tooltip" && (
        <TooltipPanel
          tooltip={tooltip}
          side={!vertical ? "top" : ctx.position === "end" ? "start" : "end"}
          align="center"
          offset={8}
        >
          {/* Decorative: the item's name already is `label` (no aria-describedby, read once). */}
          <motion.span
            aria-hidden
            data-slot="dock-label"
            style={vertical ? { x: lift, y: shift } : { x: shift, y: lift }}
            className={cn(dockLabelClassName, classNames?.label)}
          >
            {label}
          </motion.span>
        </TooltipPanel>
      )}
    </Wrapper>
  );
}

/* -------------------------------------------------------------------------------------------------
 * Parts
 * -----------------------------------------------------------------------------------------------*/

const DOCK_TOOLTIP_DELAY = 150;

const dockLabelClassName =
  "block rounded-md border border-border bg-popover px-2 py-1 text-xs font-medium whitespace-nowrap text-popover-foreground shadow-md";

export type DockLabelPartProps = Omit<React.ComponentProps<"span">, "style"> & {
  /**
   * "expand" (hover / focus anywhere in the dock) or "tooltip" (hover / focus of the item, CSS
   * only). DockItem's own tooltip labels use the floating tooltip core instead; this part is
   * for custom items.
   */
  mode?: "tooltip" | "expand";
  /** Offset motion value from the magnification loop. */
  lift?: MotionValue<number>;
};

/**
 * An in-place visual label (decorative, `aria-hidden`: the name comes from `label`), shown on
 * hover and on keyboard focus. Used by DockItem for `labels="expand"`.
 */
export function DockLabel({
  mode = "tooltip",
  lift,
  className,
  children,
  ...props
}: DockLabelPartProps) {
  const ctx = useDockContext("DockLabel");
  const vertical = ctx.orientation === "vertical";
  const end = ctx.position === "end";
  const place = !vertical
    ? "bottom-full start-1/2 mb-2 -translate-x-1/2 rtl:translate-x-1/2"
    : end
      ? "end-full top-1/2 me-2 -translate-y-1/2"
      : "start-full top-1/2 ms-2 -translate-y-1/2";
  const show =
    mode === "tooltip"
      ? "group-hover/dock-item:opacity-100 group-has-[:focus-visible]/dock-item:opacity-100"
      : "group-hover/dock:opacity-100 group-focus-within/dock:opacity-100";
  return (
    <span
      aria-hidden
      data-slot="dock-label"
      className={cn("pointer-events-none absolute z-10", place)}
    >
      <motion.span
        style={lift ? (vertical ? { x: lift } : { y: lift }) : undefined}
        className={cn(
          dockLabelClassName,
          "opacity-0 transition-opacity duration-motion-fast ease-motion-out",
          ctx.reduceMotion && "transition-none",
          show,
          className,
        )}
        {...props}
      >
        {children}
      </motion.span>
    </span>
  );
}

export type DockIconProps = React.ComponentProps<"span">;

/** Decorative icon wrapper; sizes svgs to `--dock-icon-size`. */
export function DockIcon({ className, ...props }: DockIconProps) {
  return (
    <span
      aria-hidden
      data-slot="dock-icon"
      className={cn(
        "inline-flex items-center justify-center [&_svg]:size-(--dock-icon-size)",
        className,
      )}
      {...props}
    />
  );
}

export type DockBadgeProps = Omit<React.ComponentProps<"span">, "children"> & {
  /** Count. NaN / negative → 0 (hidden); fractions round down. */
  value: number;
  /** Shown as `max+` above this. Default 99. */
  max?: number;
  /** Appended to the accessible name: ", 3 new". Default "new". */
  label?: string;
};

/**
 * Count badge on an item. Mirrors the Badges family's CountBadge (same capping and hiding
 * rules) without a cross-family import. The number is decorative; ", 3 new" joins the item's
 * accessible name.
 */
export function DockBadge({ value, max = 99, label = "new", className, ...props }: DockBadgeProps) {
  const count = Number.isFinite(value) && value > 0 ? Math.floor(value) : 0;
  if (count === 0) return null;
  const cap = Number.isFinite(max) && max >= 1 ? Math.floor(max) : 99;
  const display = count > cap ? `${cap}+` : String(count);
  return (
    <>
      <span
        aria-hidden
        data-slot="dock-badge"
        className={cn(
          "absolute -end-1 -top-1 inline-flex h-4.5 min-w-4.5 items-center justify-center rounded-full bg-destructive px-1 text-[0.625rem] leading-none font-semibold text-destructive-foreground tabular-nums ring-2 ring-background",
          className,
        )}
        {...props}
      >
        {display}
      </span>
      <span className="sr-only">{`, ${display} ${label}`}</span>
    </>
  );
}

export type DockIndicatorProps = Omit<React.ComponentProps<"span">, "children"> & {
  /** Appended to the accessible name. Default "running". */
  label?: string;
};

/** Running / open-app dot under the icon (beside it in vertical docks). */
export function DockIndicator({ label = "running", className, ...props }: DockIndicatorProps) {
  const ctx = useDockContext("DockIndicator");
  const vertical = ctx.orientation === "vertical";
  return (
    <>
      <span
        aria-hidden
        data-slot="dock-indicator"
        className={cn(
          "absolute size-1 rounded-full bg-(--dock-indicator)",
          vertical
            ? ctx.position === "end"
              ? "-end-1 top-1/2 -translate-y-1/2"
              : "-start-1 top-1/2 -translate-y-1/2"
            : "start-1/2 -bottom-1 -translate-x-1/2 rtl:translate-x-1/2",
          className,
        )}
        {...props}
      />
      <span className="sr-only">{`, ${label}`}</span>
    </>
  );
}

export type DockSeparatorProps = React.ComponentProps<"div">;

/**
 * A divider between groups. Toolbar mode: `role="separator"` (allowed in toolbars) with the
 * perpendicular orientation. Nav mode: a hidden list item. Styled like the Separator family
 * (`--separator-color`, `--separator-thickness`).
 */
export function DockSeparator({ className, ...props }: DockSeparatorProps) {
  const ctx = useDockContext("DockSeparator");
  const vertical = ctx.orientation === "vertical";
  const line = (
    <span
      aria-hidden
      className={cn(
        "block bg-[var(--separator-color,var(--color-border))]",
        vertical
          ? "h-[var(--separator-thickness,1px)] w-[calc(var(--dock-item-size)*0.6)]"
          : "h-[calc(var(--dock-item-size)*0.6)] w-[var(--separator-thickness,1px)]",
      )}
    />
  );
  const classes = cn("flex shrink-0 items-center justify-center self-center", className);
  if (ctx.mode === "nav") {
    return (
      <li aria-hidden data-slot="dock-separator" className={classes}>
        {line}
      </li>
    );
  }
  return (
    <div
      role="separator"
      aria-orientation={vertical ? "horizontal" : "vertical"}
      data-slot="dock-separator"
      className={classes}
      {...props}
    >
      {line}
    </div>
  );
}

/** Re-exported for variants that need the roving API type. */
export type { RovingFocusApi };