import * as React from "react";
import { cn } from "@/lib/utils";
import { dataAttr, type SlotClassNames } from "@/lib/compose";
import { useControllableState } from "@/lib/use-controllable-state";
import { FloatingPanel, type FloatingAlign, type FloatingSide } from "@/lib/floating";
import { subscribePointer } from "@/lib/use-pointer";
import { getTabbables } from "@/lib/overlay";

/* -------------------------------------------------------------------------------------------------
 * Safe polygon geometry (pure, exported for tests)
 * -----------------------------------------------------------------------------------------------*/

export interface Point {
  x: number;
  y: number;
}

export interface Box {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

export function isPointInBox(point: Point, box: Box) {
  return point.x >= box.left && point.x <= box.right && point.y >= box.top && point.y <= box.bottom;
}

/** Ray-casting point-in-polygon (polygon given as ordered vertices). */
export function isPointInPolygon(point: Point, polygon: readonly Point[]) {
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const a = polygon[i];
    const b = polygon[j];
    if (!a || !b) continue;
    const crosses =
      a.y > point.y !== b.y > point.y &&
      point.x < ((b.x - a.x) * (point.y - a.y)) / (b.y - a.y) + a.x;
    if (crosses) inside = !inside;
  }
  return inside;
}

/**
 * The "safe" triangle from the point where the pointer left the trigger to the edge of the
 * card that faces it. Moving inside it (diagonally towards the card) keeps the card open.
 * Returns an empty polygon when the exit point overlaps the card.
 */
export function getSafePolygon(exit: Point, card: Box): Point[] {
  if (exit.y <= card.top) {
    // Card below the exit point: aim at its top edge.
    return [exit, { x: card.left, y: card.top }, { x: card.right, y: card.top }];
  }
  if (exit.y >= card.bottom) {
    return [exit, { x: card.right, y: card.bottom }, { x: card.left, y: card.bottom }];
  }
  if (exit.x <= card.left) {
    return [exit, { x: card.left, y: card.bottom }, { x: card.left, y: card.top }];
  }
  if (exit.x >= card.right) {
    return [exit, { x: card.right, y: card.top }, { x: card.right, y: card.bottom }];
  }
  return [];
}

/** True when `point` is on the card or inside the safe triangle towards it. */
export function isPointInSafeArea(point: Point, exit: Point, card: Box) {
  return isPointInBox(point, card) || isPointInPolygon(point, getSafePolygon(exit, card));
}

/* -------------------------------------------------------------------------------------------------
 * Data cache + async loading
 * -----------------------------------------------------------------------------------------------*/

/** Resolved hover-card data by key. Create one per page area with HoverCardCacheProvider. */
export type HoverCardCache = Map<string, unknown>;

const HoverCardCacheContext = React.createContext<HoverCardCache | null>(null);

/**
 * Shares one cache between many hover cards (e.g. every username in a list), so a profile
 * fetched once is shown instantly next time. Without it each HoverCard keeps its own cache.
 */
export function HoverCardCacheProvider({
  cache,
  children,
}: {
  /** Bring your own Map (e.g. to share across routes). Default: one per provider. */
  cache?: HoverCardCache;
  children: React.ReactNode;
}) {
  const [own] = React.useState<HoverCardCache>(() => new Map());
  return (
    <HoverCardCacheContext.Provider value={cache ?? own}>{children}</HoverCardCacheContext.Provider>
  );
}

export type HoverCardDataStatus = "loading" | "success" | "error";

export interface HoverCardData<T> {
  status: HoverCardDataStatus;
  data: T | undefined;
  error: unknown;
  retry: () => void;
}

/**
 * Load data for an open hover card. Use it inside `HoverCardContent` (mounted only while open),
 * so the request starts on open. Results are cached by `key` (option `cache` > the nearest
 * HoverCardCacheProvider > the HoverCard's own cache): a cache hit renders immediately and never
 * refetches. Closing (unmount), a new key or a retry aborts the previous request (AbortSignal)
 * and ignores its late result.
 */
export function useHoverCardData<T>(
  key: string | null,
  loader: (key: string, signal: AbortSignal) => Promise<T>,
  options: { cache?: HoverCardCache } = {},
): HoverCardData<T> {
  const ctx = React.useContext(HoverCardContext);
  const shared = React.useContext(HoverCardCacheContext);
  const [fallback] = React.useState<HoverCardCache>(() => new Map());
  const cache = options.cache ?? shared ?? ctx?.cache ?? fallback;

  const loaderRef = React.useRef(loader);
  React.useEffect(() => {
    loaderRef.current = loader;
  });

  const [attempt, setAttempt] = React.useState(0);
  const [result, setResult] = React.useState<{
    key: string;
    attempt: number;
    status: "success" | "error";
    data?: T;
    error?: unknown;
  } | null>(null);

  const hit = key !== null && cache.has(key);

  React.useEffect(() => {
    if (key === null || cache.has(key)) return;
    const controller = new AbortController();
    let active = true;
    loaderRef.current(key, controller.signal).then(
      (data) => {
        if (!active) return;
        cache.set(key, data);
        setResult({ key, attempt, status: "success", data });
      },
      (error: unknown) => {
        if (!active) return;
        setResult({ key, attempt, status: "error", error });
      },
    );
    return () => {
      active = false;
      controller.abort();
    };
  }, [key, attempt, cache]);

  const retry = React.useCallback(() => setAttempt((n) => n + 1), []);

  if (key !== null && hit) {
    return { status: "success", data: cache.get(key) as T, error: undefined, retry };
  }
  if (result && result.key === key && result.attempt === attempt) {
    return { status: result.status, data: result.data, error: result.error, retry };
  }
  return { status: "loading", data: undefined, error: undefined, retry };
}

/* -------------------------------------------------------------------------------------------------
 * Context
 * -----------------------------------------------------------------------------------------------*/

interface HoverCardContextValue {
  open: boolean;
  setOpen: (open: boolean) => void;
  contentId: string;
  trigger: HTMLElement | null;
  setTrigger: (node: HTMLElement | null) => void;
  content: HTMLElement | null;
  setContent: (node: HTMLElement | null) => void;
  /** Open after openDelay (or now). */
  scheduleOpen: (delay?: number) => void;
  /** Close after closeDelay (or now). */
  scheduleClose: (delay?: number) => void;
  /** Cancel pending open / close and stop safe-area tracking. */
  cancel: () => void;
  /** Pointer left the trigger: track it towards the card. */
  leaveTrigger: (exit: Point) => void;
  openOnTouch: boolean;
  disabled: boolean;
  cache: HoverCardCache;
  /** Move focus back to the trigger without that focus re-opening the card. */
  focusTrigger: () => void;
  /** Set by focusTrigger; the trigger's focus handler reads and clears it. */
  silentFocus: React.RefObject<boolean>;
}

const HoverCardContext = React.createContext<HoverCardContextValue | null>(null);

function useHoverCardContext(component: string) {
  const ctx = React.useContext(HoverCardContext);
  if (!ctx) throw new Error(`<${component}> must be used inside <HoverCard>.`);
  return ctx;
}

/** The surrounding HoverCard's state (for custom parts). */
export function useHoverCard() {
  const ctx = useHoverCardContext("useHoverCard");
  return { open: ctx.open, setOpen: ctx.setOpen, contentId: ctx.contentId };
}

const toBox = (rect: DOMRect): Box => ({
  left: rect.left,
  top: rect.top,
  right: rect.right,
  bottom: rect.bottom,
});

/* -------------------------------------------------------------------------------------------------
 * HoverCard
 * -----------------------------------------------------------------------------------------------*/

export interface HoverCardProps {
  open?: boolean;
  defaultOpen?: boolean;
  onOpenChange?: (open: boolean) => void;
  /** ms before opening on hover / keyboard focus. Default 500. */
  openDelay?: number;
  /** ms before closing after the pointer leaves (the safe triangle postpones it). Default 300. */
  closeDelay?: number;
  /** Open for touch pointers too. Default false (hover cards are supplementary). */
  openOnTouch?: boolean;
  /** Never open. */
  disabled?: boolean;
  children?: React.ReactNode;
}

const sanitizeDelay = (value: number | undefined, fallback: number) =>
  typeof value === "number" && Number.isFinite(value) && value >= 0 ? value : fallback;

/**
 * A rich, supplementary preview shown on hover and keyboard focus of a link (profile, link
 * preview). Not modal, never focus-trapped: Tab from the trigger moves into interactive card
 * content and on to the next element after the trigger. Esc closes only the card (layer stack).
 */
export function HoverCard({
  open: openProp,
  defaultOpen = false,
  onOpenChange,
  openDelay: openDelayProp,
  closeDelay: closeDelayProp,
  openOnTouch = false,
  disabled = false,
  children,
}: HoverCardProps) {
  const [open, setOpenState] = useControllableState({
    value: openProp,
    defaultValue: defaultOpen,
    onChange: onOpenChange,
  });
  const openDelay = sanitizeDelay(openDelayProp, 500);
  const closeDelay = sanitizeDelay(closeDelayProp, 300);
  const contentId = `${React.useId()}-hover-card`;
  const [trigger, setTrigger] = React.useState<HTMLElement | null>(null);
  const [content, setContent] = React.useState<HTMLElement | null>(null);
  const [cache] = React.useState<HoverCardCache>(() => new Map());

  const timer = React.useRef(0);
  const tracking = React.useRef<(() => void) | null>(null);
  const latest = React.useRef({ setOpenState, disabled, openDelay, closeDelay, trigger, content });
  React.useEffect(() => {
    latest.current = { setOpenState, disabled, openDelay, closeDelay, trigger, content };
  });

  const stopTracking = React.useCallback(() => {
    tracking.current?.();
    tracking.current = null;
  }, []);

  const cancel = React.useCallback(() => {
    window.clearTimeout(timer.current);
    timer.current = 0;
    stopTracking();
  }, [stopTracking]);

  const setOpen = React.useCallback(
    (next: boolean) => {
      cancel();
      if (next && latest.current.disabled) return;
      latest.current.setOpenState(next);
    },
    [cancel],
  );

  const scheduleOpen = React.useCallback((delay?: number) => {
    if (latest.current.disabled) return;
    window.clearTimeout(timer.current);
    const ms = delay ?? latest.current.openDelay;
    if (ms === 0) {
      latest.current.setOpenState(true);
      return;
    }
    timer.current = window.setTimeout(() => latest.current.setOpenState(true), ms);
  }, []);

  const scheduleClose = React.useCallback((delay?: number) => {
    window.clearTimeout(timer.current);
    const ms = delay ?? latest.current.closeDelay;
    if (ms === 0) {
      latest.current.setOpenState(false);
      return;
    }
    timer.current = window.setTimeout(() => latest.current.setOpenState(false), ms);
  }, []);

  const leaveTrigger = React.useCallback(
    (exit: Point) => {
      stopTracking();
      scheduleClose();
      // Follow the pointer (shared listener, no React state): while it travels inside the
      // triangle towards the card, keep postponing the close.
      tracking.current = subscribePointer((state) => {
        const { content: card, trigger: anchor } = latest.current;
        if (!card || !state.active) return;
        const point = { x: state.x, y: state.y };
        if (anchor && isPointInBox(point, toBox(anchor.getBoundingClientRect()))) {
          stopTracking();
          window.clearTimeout(timer.current);
          return;
        }
        const cardBox = toBox(card.getBoundingClientRect());
        if (isPointInBox(point, cardBox)) {
          stopTracking();
          window.clearTimeout(timer.current);
          return;
        }
        if (isPointInSafeArea(point, exit, cardBox)) scheduleClose();
        else stopTracking();
      });
    },
    [scheduleClose, stopTracking],
  );

  const silentFocus = React.useRef(false);
  const focusTrigger = React.useCallback(() => {
    const node = latest.current.trigger;
    if (!node) return;
    silentFocus.current = true;
    node.focus({ preventScroll: true });
    silentFocus.current = false;
  }, []);

  // Clear timers / pointer subscription on unmount.
  React.useEffect(() => cancel, [cancel]);
  // Disabled while open: close.
  React.useEffect(() => {
    if (disabled && open) setOpen(false);
  }, [disabled, open, setOpen]);

  const value = React.useMemo<HoverCardContextValue>(
    () => ({
      open,
      setOpen,
      contentId,
      trigger,
      setTrigger,
      content,
      setContent,
      scheduleOpen,
      scheduleClose,
      cancel,
      leaveTrigger,
      openOnTouch,
      disabled,
      cache,
      focusTrigger,
      silentFocus,
    }),
    [
      open,
      setOpen,
      contentId,
      trigger,
      content,
      scheduleOpen,
      scheduleClose,
      cancel,
      leaveTrigger,
      openOnTouch,
      disabled,
      cache,
      focusTrigger,
    ],
  );

  return <HoverCardContext.Provider value={value}>{children}</HoverCardContext.Provider>;
}

/* -------------------------------------------------------------------------------------------------
 * Trigger
 * -----------------------------------------------------------------------------------------------*/

export type HoverCardTriggerProps = React.ComponentProps<"a">;

/**
 * The link the card previews. It keeps its own accessible name and still navigates; the card is
 * a visual extra and is not announced (no aria-describedby: a whole card would be read on every
 * focus). Opens on hover and keyboard focus (`:focus-visible`), not on touch by default.
 */
export function HoverCardTrigger({
  className,
  onPointerEnter,
  onPointerLeave,
  onFocus,
  onBlur,
  onKeyDown,
  onPointerDown,
  ref,
  ...props
}: HoverCardTriggerProps) {
  const ctx = useHoverCardContext("HoverCardTrigger");
  // Focus that follows a press on the trigger is pointer focus, not keyboard focus (works the
  // same everywhere, unlike `:focus-visible` on links in some engines).
  const pressed = React.useRef(false);
  const setRef = React.useCallback(
    (node: HTMLAnchorElement | null) => {
      ctx.setTrigger(node);
      if (typeof ref === "function") return ref(node);
      if (ref) ref.current = node;
      return undefined;
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [ctx.setTrigger, ref],
  );

  return (
    <a
      {...props}
      ref={setRef}
      data-slot="hover-card-trigger"
      data-state={ctx.open ? "open" : "closed"}
      className={cn(
        "rounded-sm outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
        className,
      )}
      onPointerEnter={(event) => {
        onPointerEnter?.(event);
        if (event.defaultPrevented) return;
        if (event.pointerType === "touch" && !ctx.openOnTouch) return;
        ctx.cancel();
        if (!ctx.open) ctx.scheduleOpen();
      }}
      onPointerLeave={(event) => {
        onPointerLeave?.(event);
        if (event.defaultPrevented) return;
        if (event.pointerType === "touch" && !ctx.openOnTouch) return;
        if (!ctx.open) {
          ctx.cancel();
          return;
        }
        ctx.leaveTrigger({ x: event.clientX, y: event.clientY });
      }}
      onPointerDown={(event) => {
        onPointerDown?.(event);
        pressed.current = true;
      }}
      onFocus={(event) => {
        onFocus?.(event);
        const byPointer = pressed.current || ctx.silentFocus.current;
        pressed.current = false;
        if (event.defaultPrevented || byPointer) return;
        ctx.scheduleOpen();
      }}
      onBlur={(event) => {
        onBlur?.(event);
        pressed.current = false;
        if (event.defaultPrevented) return;
        const next = event.relatedTarget;
        if (next instanceof Node && ctx.content?.contains(next)) return;
        ctx.setOpen(false);
      }}
      onKeyDown={(event) => {
        onKeyDown?.(event);
        if (event.defaultPrevented || event.key !== "Tab" || event.shiftKey || !ctx.open) return;
        // The card is portalled: hand Tab to its first interactive element, if any.
        const first = ctx.content ? getTabbables(ctx.content)[0] : undefined;
        if (first) {
          event.preventDefault();
          ctx.cancel();
          first.focus();
        }
      }}
    />
  );
}

/* -------------------------------------------------------------------------------------------------
 * Content
 * -----------------------------------------------------------------------------------------------*/

export type HoverCardContentSlot = "content" | "arrow";

export type HoverCardContentProps = React.ComponentProps<"div"> & {
  /** Default "bottom". */
  side?: FloatingSide;
  /** Default "center". */
  align?: FloatingAlign;
  /** px from the trigger. Default 8. */
  sideOffset?: number;
  /** Show an arrow. Default false. */
  arrow?: boolean;
  /** Portal target (default body). */
  container?: HTMLElement | null;
  classNames?: SlotClassNames<HoverCardContentSlot>;
};

/** Focus the element after `trigger` in document tab order (skipping the card itself). */
function focusAfterTrigger(trigger: HTMLElement, card: HTMLElement) {
  const all = getTabbables(document.body).filter((el) => !card.contains(el));
  const index = all.indexOf(trigger);
  const next = index === -1 ? undefined : all[index + 1];
  (next ?? trigger).focus();
}

/**
 * The floating card (positioned with FloatingPanel: flip, shift, collision padding, arrow).
 * Hovering it keeps it open; leaving it closes after closeDelay; focus leaving it closes it.
 */
export function HoverCardContent({
  side = "bottom",
  align = "center",
  sideOffset = 8,
  arrow = false,
  container,
  classNames,
  className,
  style,
  onKeyDown,
  onBlur,
  children,
  ref,
  ...props
}: HoverCardContentProps) {
  const ctx = useHoverCardContext("HoverCardContent");
  const setWrapper = React.useCallback(
    (node: HTMLDivElement | null) => {
      ctx.setContent(node);
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [ctx.setContent],
  );

  return (
    <FloatingPanel
      open={ctx.open}
      anchor={ctx.trigger}
      onOpenChange={(next, reason) => {
        // Escape with focus inside the card: hand focus back to the trigger (silently, so it
        // doesn't reopen). Hover / blur closes never move focus.
        if (!next && reason === "escape" && ctx.content?.contains(document.activeElement)) {
          ctx.focusTrigger();
        }
        ctx.setOpen(next);
      }}
      returnFocus={false}
      side={side}
      align={align}
      offset={sideOffset}
      arrow={arrow}
      arrowClassName={cn("border-e border-b border-border bg-popover", classNames?.arrow)}
      container={container}
      layer="popover"
      ref={setWrapper}
      onPointerEnter={(event) => {
        if (event.pointerType === "touch" && !ctx.openOnTouch) return;
        ctx.cancel();
      }}
      onPointerLeave={(event) => {
        if (event.pointerType === "touch" && !ctx.openOnTouch) return;
        const next = event.relatedTarget;
        if (next instanceof Node && ctx.trigger?.contains(next)) return;
        ctx.scheduleClose();
      }}
    >
      <div
        {...props}
        ref={ref}
        id={props.id ?? ctx.contentId}
        data-slot="hover-card-content"
        data-state={ctx.open ? "open" : "closed"}
        data-open={dataAttr(ctx.open)}
        style={style}
        className={cn(
          "[--hover-card-padding:1rem] [--hover-card-width:18rem]",
          "w-(--hover-card-width) max-w-[calc(100vw-1rem)] rounded-lg border border-border bg-popover p-(--hover-card-padding) text-sm text-popover-foreground shadow-lg outline-none",
          classNames?.content,
          className,
        )}
        onKeyDown={(event) => {
          onKeyDown?.(event);
          if (event.defaultPrevented || event.key !== "Tab") return;
          const card = event.currentTarget;
          const tabbables = getTabbables(card);
          const first = tabbables[0];
          const last = tabbables[tabbables.length - 1];
          if (event.shiftKey && document.activeElement === first && ctx.trigger) {
            event.preventDefault();
            ctx.focusTrigger();
          } else if (!event.shiftKey && document.activeElement === last && ctx.trigger) {
            event.preventDefault();
            const trigger = ctx.trigger;
            ctx.setOpen(false);
            focusAfterTrigger(trigger, card);
          }
        }}
        onBlur={(event) => {
          onBlur?.(event);
          if (event.defaultPrevented) return;
          const next = event.relatedTarget;
          if (
            next instanceof Node &&
            (event.currentTarget.contains(next) || ctx.trigger?.contains(next))
          ) {
            return;
          }
          ctx.setOpen(false);
        }}
      >
        {children}
      </div>
    </FloatingPanel>
  );
}

/* -------------------------------------------------------------------------------------------------
 * Status helpers (skeleton / error) for async cards
 * -----------------------------------------------------------------------------------------------*/

export type HoverCardStatusProps = React.ComponentProps<"div"> & {
  status: HoverCardDataStatus;
  /** Shown on error (default "Couldn't load the preview."). */
  errorMessage?: React.ReactNode;
  onRetry?: () => void;
  /** Number of skeleton lines while loading. Default 3. */
  lines?: number;
};

/**
 * Loading skeleton (aria-busy, matches a typical card layout) or an error with Retry.
 * Renders `children` on success.
 */
export function HoverCardStatus({
  status,
  errorMessage = "Couldn't load the preview.",
  onRetry,
  lines = 3,
  className,
  children,
  ...props
}: HoverCardStatusProps) {
  if (status === "success") return <>{children}</>;
  if (status === "error") {
    return (
      <div
        {...props}
        data-slot="hover-card-status"
        data-state="error"
        role="alert"
        className={cn("flex flex-col items-start gap-2", className)}
      >
        <p className="text-sm text-destructive">{errorMessage}</p>
        {onRetry ? (
          <button
            type="button"
            onClick={onRetry}
            className="inline-flex h-8 items-center rounded-md border border-border bg-background px-3 text-sm font-medium hover:bg-accent hover:text-accent-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background focus-visible:outline-none"
          >
            Retry
          </button>
        ) : null}
      </div>
    );
  }
  const count = Math.min(Math.max(Math.round(Number.isFinite(lines) ? lines : 3), 1), 8);
  return (
    <div
      {...props}
      data-slot="hover-card-status"
      data-state="loading"
      aria-busy="true"
      className={cn("flex gap-3", className)}
    >
      <span className="sr-only">Loading…</span>
      <div
        aria-hidden
        className="size-12 shrink-0 animate-pulse rounded-full bg-muted motion-reduce:animate-none"
      />
      <div aria-hidden className="flex flex-1 flex-col gap-2 pt-1">
        {Array.from({ length: count }, (_, i) => (
          <div
            key={i}
            className={cn(
              "h-3 animate-pulse rounded bg-muted motion-reduce:animate-none",
              i === 0 ? "w-2/3" : i === count - 1 ? "w-1/2" : "w-full",
            )}
          />
        ))}
      </div>
    </div>
  );
}
