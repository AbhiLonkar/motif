import * as React from "react";
import {
  AnimatePresence,
  animate,
  motion,
  useMotionValue,
  useReducedMotionConfig,
} from "motion/react";
import { CircleAlert, CircleCheck, Info, LoaderCircle, TriangleAlert, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { duration as durations, ease, spring } from "@/lib/motion";
import { type SlotClassNames } from "@/lib/compose";
import { useDrag, type DragState } from "@/lib/use-drag";
import { zIndexVar } from "@/lib/floating";
import { OverlayPortal } from "@/lib/overlay";
import { formatHotkey, useHotkeys } from "@/lib/use-hotkeys";
import {
  closeToast,
  getServerToasts,
  getToasts,
  subscribeToasts,
  type ToastButton,
  type ToastCloseReason,
  type ToastData,
  type ToastRenderApi,
  type ToastType,
} from "./toast-store";

export {
  toast,
  closeToast,
  getToasts,
  subscribeToasts,
  MAX_TOASTS,
  type ToastButton,
  type ToastCloseReason,
  type ToastData,
  type ToastId,
  type ToastMessageObject,
  type ToastOptions,
  type ToastPromiseMessage,
  type ToastPromiseOptions,
  type ToastRenderApi,
  type ToastType,
  type ToastUpdate,
} from "./toast-store";

/* -------------------------------------------------------------------------------------------------
 * Types and constants
 * -----------------------------------------------------------------------------------------------*/

/** Logical positions: `start` / `end` follow the text direction. */
export type ToasterPosition =
  | "top-start"
  | "top-center"
  | "top-end"
  | "bottom-start"
  | "bottom-center"
  | "bottom-end";

export type ToasterSlot =
  "list" | "toast" | "content" | "icon" | "title" | "description" | "actions" | "close";

export type ToastRenderer = (toast: ToastData, api: ToastRenderApi) => React.ReactNode;

export type ToasterProps = Omit<React.ComponentProps<"section">, "children" | "dir"> & {
  /** Default "bottom-end". Below `sm` the toaster is full width; only top / bottom applies. */
  position?: ToasterPosition;
  /** Shown at once; the rest wait in a queue. Clamped 1–10. Default 3. */
  visibleToasts?: number;
  /** Default auto-close time (ms) for toasts without their own. Default 4000. */
  duration?: number;
  /** Space between expanded toasts (px). Default 12. */
  gap?: number;
  /** Always expanded (no collapsed stack). Default false: expands on hover / focus. */
  expand?: boolean;
  /**
   * Shortcut that moves focus to the toasts (F6-style landmark jump). Default "F8" for the
   * global Toaster, none for a `toasterId` one. `false` turns it off.
   */
  hotkey?: string | readonly string[] | false;
  /** Region name. Default "Notifications". */
  label?: string;
  /** Render only toasts sent with this `toasterId` (e.g. a toaster inside a dialog). */
  toasterId?: string;
  /** Show the close (×) button on dismissible toasts. Default true. */
  closeButton?: boolean;
  /** Accessible name of the close button. Default "Dismiss notification". */
  closeLabel?: string;
  /** Portal target. Default document.body; `null` renders in place. */
  container?: HTMLElement | null;
  dir?: "ltr" | "rtl";
  /** Replace the default toast content (variants use this). `toast.custom` still wins. */
  renderToast?: ToastRenderer;
  classNames?: SlotClassNames<ToasterSlot>;
};

/** Collapsed stack: how far each older toast peeks out (px). */
const PEEK = 14;
/** Collapsed stack: scale lost per step back. */
const DEPTH_SCALE = 0.05;
/** Drag (px) towards the edge that dismisses on release. */
const SWIPE_DISTANCE = 45;
/** Flick speed (px/ms) towards the edge that dismisses on release. */
const SWIPE_VELOCITY = 0.4;
/** How long an announcement stays in the live region (ms). */
const ANNOUNCE_MS = 7000;

const clamp = (value: number, min: number, max: number, fallback: number) =>
  Number.isFinite(value) ? Math.min(Math.max(value, min), max) : fallback;

function isProduction() {
  const env = (globalThis as unknown as { process?: { env?: { NODE_ENV?: string } } }).process?.env;
  return env?.NODE_ENV === "production";
}

/** Global (id-less) toasters currently mounted: page-level registry for the dev warning. */
let globalToasters = 0;

/* -------------------------------------------------------------------------------------------------
 * Hidden tab
 * -----------------------------------------------------------------------------------------------*/

function subscribeVisibility(onChange: () => void) {
  document.addEventListener("visibilitychange", onChange);
  return () => document.removeEventListener("visibilitychange", onChange);
}

function useDocumentHidden() {
  return React.useSyncExternalStore(
    subscribeVisibility,
    () => document.hidden,
    () => false,
  );
}

/* -------------------------------------------------------------------------------------------------
 * Toaster
 * -----------------------------------------------------------------------------------------------*/

interface Announcement {
  key: number;
  text: string;
}

/**
 * Renders toasts sent with `toast()`. Place it once (per `toasterId`).
 *
 * - **Region:** a labelled `role="region"` landmark ("Notifications"), reachable with the hotkey
 *   (F8). Toasts are focusable list items; Tab moves through their buttons; Escape dismisses
 *   the focused toast. When a focused toast closes, focus moves to the next toast, else back to
 *   where the user was before the hotkey. Toasts never take focus on their own.
 * - **Announcements:** two live regions that exist from the first render: polite
 *   (`role="status"`) for normal toasts, assertive (`role="alert"`) for errors and `important`.
 *   The visible toasts are not live regions, so nothing is read twice.
 * - **Timers** pause on hover, while focus is inside, and while the tab is hidden, then resume
 *   with the remaining time. Loading toasts never auto-close.
 * - **Stack:** newest in front; collapsed (depth + scale) until hovered / focused, or always
 *   expanded with `expand`. Heights are measured for the expanded layout. Extra toasts queue.
 * - **Swipe** towards the nearest edge (useDrag, mouse too), RTL-aware. Reduced motion: fades
 *   only, no swipe, always expanded.
 * - **Modals:** the region carries `data-overlay-ignore`, so a modal's `hideOthers` never makes
 *   it inert or aria-hidden (toasts fired from a dialog stay visible and announced). The modal
 *   keeps keyboard focus, though: for actionable toasts inside a dialog, render a scoped
 *   `<Toaster toasterId="…" container={null} />` inside the dialog content.
 *
 * CSS variables: `--toast-width` (22rem), `--toast-offset` (1rem, from the viewport edge, plus
 * safe-area insets), `--toast-padding` (1rem).
 */
export function Toaster({
  position = "bottom-end",
  visibleToasts = 3,
  duration = 4000,
  gap = 12,
  expand = false,
  hotkey,
  label = "Notifications",
  toasterId,
  closeButton = true,
  closeLabel = "Dismiss notification",
  container,
  dir,
  renderToast,
  classNames,
  className,
  style,
  onKeyDown,
  ...props
}: ToasterProps) {
  const reduceMotion = useReducedMotionConfig() ?? false;
  const maxVisible = Math.round(clamp(visibleToasts, 1, 10, 3));
  const defaultDuration = duration === Infinity ? Infinity : clamp(duration, 0, 600_000, 4000);
  const gapPx = clamp(gap, 0, 64, 12);
  const [vertical] = position.split("-") as ["top" | "bottom", string];
  const horizontal = position.split("-")[1] as "start" | "center" | "end";

  const all = React.useSyncExternalStore(subscribeToasts, getToasts, getServerToasts);
  const mine = React.useMemo(
    () => all.filter((t) => t.toasterId === toasterId).reverse(),
    [all, toasterId],
  );
  const visible = mine.slice(0, maxVisible);

  /* ---- pause / expand state (changes rarely: React state is fine) ---- */
  const [hoveredRaw, setHovered] = React.useState(false);
  const [focusRaw, setFocusWithin] = React.useState(false);
  const hidden = useDocumentHidden();
  // An emptied list can't report pointerleave / blur: reset when nothing is shown.
  const hovered = hoveredRaw && visible.length > 0;
  const focusWithin = focusRaw && visible.length > 0;
  const paused = hovered || focusWithin || hidden;
  const expanded = expand || hovered || focusWithin || reduceMotion;

  /* ---- heights (for the expanded layout) ---- */
  const [heights, setHeights] = React.useState<Record<string, number>>({});
  const reportHeight = React.useCallback((id: string, height: number) => {
    setHeights((current) => (current[id] === height ? current : { ...current, [id]: height }));
  }, []);
  const heightOf = (id: string) => heights[id] ?? 0;

  /* ---- live announcements ---- */
  const [announcements, setAnnouncements] = React.useState<{
    polite: Announcement[];
    assertive: Announcement[];
  }>({ polite: [], assertive: [] });
  const announceKey = React.useRef(0);
  const announceTimers = React.useRef(new Set<number>());
  React.useEffect(() => {
    const timers = announceTimers.current;
    return () => {
      for (const timer of timers) window.clearTimeout(timer);
      timers.clear();
    };
  }, []);
  const announce = React.useCallback((text: string, assertive: boolean) => {
    if (!text) return;
    announceKey.current += 1;
    const entry = { key: announceKey.current, text };
    const lane = assertive ? "assertive" : "polite";
    setAnnouncements((current) => ({ ...current, [lane]: [...current[lane].slice(-3), entry] }));
    const timer = window.setTimeout(() => {
      announceTimers.current.delete(timer);
      setAnnouncements((current) => ({
        ...current,
        [lane]: current[lane].filter((a) => a.key !== entry.key),
      }));
    }, ANNOUNCE_MS);
    announceTimers.current.add(timer);
  }, []);

  /* ---- focus: hotkey jump, return, and moving on when a focused toast closes ---- */
  const regionRef = React.useRef<HTMLElement | null>(null);
  const returnFocus = React.useRef<HTMLElement | null>(null);
  const elements = React.useRef(new Map<string, HTMLElement>());
  const focusedId = React.useRef<string | null>(null);
  const previousIds = React.useRef<string[]>([]);

  const combos =
    hotkey === false ? [] : typeof hotkey === "string" ? [hotkey] : (hotkey ?? (toasterId === undefined ? ["F8"] : []));
  const hotkeyLabel = combos[0] ? formatHotkey(combos[0]).label : null;
  useHotkeys(
    combos,
    () => {
      const region = regionRef.current;
      if (!region || visible.length === 0) return;
      const active = document.activeElement;
      if (active instanceof HTMLElement && active !== document.body && !region.contains(active)) {
        returnFocus.current = active;
      }
      region.focus({ preventScroll: true });
    },
    { allowInInputs: true, enabled: combos.length > 0, description: "Toaster: focus notifications" },
  );

  const visibleKey = visible.map((t) => t.id).join("\u0000");
  React.useLayoutEffect(() => {
    const ids = visibleKey === "" ? [] : visibleKey.split("\u0000");
    const previous = previousIds.current;
    previousIds.current = ids;
    const focused = focusedId.current;
    if (!focused || ids.includes(focused) || !previous.includes(focused)) return;
    focusedId.current = null;
    const index = previous.indexOf(focused);
    const nextId =
      previous.slice(index + 1).find((id) => ids.includes(id)) ??
      [...previous.slice(0, index)].reverse().find((id) => ids.includes(id));
    const next = nextId ? elements.current.get(nextId) : undefined;
    if (next?.isConnected) {
      next.focus({ preventScroll: true });
      return;
    }
    const back = returnFocus.current;
    returnFocus.current = null;
    if (back?.isConnected && !back.closest("[inert]")) back.focus({ preventScroll: true });
  }, [visibleKey]);

  /* ---- dev warning: one global toaster ---- */
  React.useEffect(() => {
    if (toasterId !== undefined) return;
    globalToasters += 1;
    if (globalToasters > 1 && !isProduction()) {
      console.warn(
        "[motif] More than one global <Toaster /> is mounted; every toast will render twice. Give extra toasters a `toasterId`.",
      );
    }
    return () => {
      globalToasters -= 1;
    };
  }, [toasterId]);

  /* ---- layout ---- */
  const sign = vertical === "bottom" ? -1 : 1;
  const frontHeight = visible[0] ? heightOf(visible[0].id) : 0;
  const listHeight =
    visible.length === 0
      ? 0
      : expanded
        ? visible.reduce((sum, t) => sum + heightOf(t.id), 0) + gapPx * (visible.length - 1)
        : frontHeight + PEEK * (visible.length - 1);

  let accumulated = 0;
  const layout = visible.map((t, index) => {
    const offset = expanded ? accumulated + gapPx * index : PEEK * index;
    accumulated += heightOf(t.id);
    return {
      y: sign * offset,
      scale: expanded ? 1 : 1 - DEPTH_SCALE * index,
    };
  });

  const region = (
    <section
      {...props}
      ref={regionRef}
      aria-label={hotkeyLabel ? `${label} (${hotkeyLabel})` : label}
      tabIndex={-1}
      dir={dir}
      data-slot="toaster"
      data-position={position}
      data-expanded={expanded ? "" : undefined}
      data-paused={paused ? "" : undefined}
      data-overlay-ignore=""
      className={cn(
        "[--toast-offset:1rem] [--toast-padding:1rem] [--toast-width:22rem]",
        "pointer-events-none fixed flex outline-none",
        vertical === "bottom"
          ? "bottom-[calc(var(--toast-offset)+env(safe-area-inset-bottom))] flex-col-reverse"
          : "top-[calc(var(--toast-offset)+env(safe-area-inset-top))] flex-col",
        // Mobile: full width inside the safe area. sm+: --toast-width at the chosen edge.
        "inset-s-[calc(0.5rem+env(safe-area-inset-left))] inset-e-[calc(0.5rem+env(safe-area-inset-right))] sm:w-(--toast-width)",
        horizontal === "start" && "sm:inset-e-auto sm:inset-s-(--toast-offset)",
        horizontal === "end" && "sm:inset-s-auto sm:inset-e-(--toast-offset)",
        horizontal === "center" && "sm:inset-s-0 sm:inset-e-0 sm:mx-auto",
        className,
      )}
      style={{ zIndex: zIndexVar("toast"), ...style }}
      onKeyDown={(event) => {
        onKeyDown?.(event);
        if (event.defaultPrevented) return;
        // Escape on the region itself (after the hotkey): go back to where the user was.
        if (event.key === "Escape" && event.target === event.currentTarget) {
          const back = returnFocus.current;
          returnFocus.current = null;
          if (back?.isConnected) {
            event.preventDefault();
            back.focus({ preventScroll: true });
          }
        }
      }}
      onFocus={() => setFocusWithin(true)}
      onBlur={(event) => {
        const next = event.relatedTarget;
        if (next instanceof Node && event.currentTarget.contains(next)) return;
        setFocusWithin(false);
      }}
    >
      <ol
        data-slot="toast-list"
        className={cn(
          "pointer-events-auto relative m-0 w-full list-none p-0",
          visible.length === 0 && "pointer-events-none",
          classNames?.list,
        )}
        style={{ height: listHeight }}
        onPointerEnter={(event) => {
          if (event.pointerType !== "touch") setHovered(true);
        }}
        onPointerLeave={() => setHovered(false)}
      >
        <AnimatePresence initial={false}>
          {visible.map((t, index) => (
            <ToastItem
              key={t.id}
              toast={t}
              index={index}
              total={visible.length}
              y={layout[index]?.y ?? 0}
              scale={layout[index]?.scale ?? 1}
              clampHeight={!expanded && index > 0 ? frontHeight : null}
              vertical={vertical}
              horizontal={horizontal}
              paused={paused}
              expanded={expanded}
              reduceMotion={reduceMotion}
              defaultDuration={defaultDuration}
              closeButton={closeButton}
              closeLabel={closeLabel}
              renderToast={renderToast}
              classNames={classNames}
              reportHeight={reportHeight}
              announce={announce}
              registerElement={(id, node) => {
                if (node) elements.current.set(id, node);
                else elements.current.delete(id);
              }}
              onFocusChange={(id, focused) => {
                if (focused) focusedId.current = id;
                else if (focusedId.current === id) focusedId.current = null;
              }}
            />
          ))}
        </AnimatePresence>
      </ol>
      {/* Present from the first render, so the first toast is announced. */}
      <div role="status" aria-live="polite" aria-atomic="false" className="sr-only">
        {announcements.polite.map((a) => (
          <p key={a.key}>{a.text}</p>
        ))}
      </div>
      <div role="alert" aria-live="assertive" aria-atomic="false" className="sr-only">
        {announcements.assertive.map((a) => (
          <p key={a.key}>{a.text}</p>
        ))}
      </div>
    </section>
  );

  return <OverlayPortal container={container}>{region}</OverlayPortal>;
}

/* -------------------------------------------------------------------------------------------------
 * ToastItem (internal): timer, progress, swipe, measuring, announcing
 * -----------------------------------------------------------------------------------------------*/

interface ToastItemProps {
  toast: ToastData;
  index: number;
  total: number;
  y: number;
  scale: number;
  clampHeight: number | null;
  vertical: "top" | "bottom";
  horizontal: "start" | "center" | "end";
  paused: boolean;
  expanded: boolean;
  reduceMotion: boolean;
  defaultDuration: number;
  closeButton: boolean;
  closeLabel: string;
  renderToast?: ToastRenderer;
  classNames?: SlotClassNames<ToasterSlot>;
  reportHeight: (id: string, height: number) => void;
  announce: (text: string, assertive: boolean) => void;
  registerElement: (id: string, node: HTMLElement | null) => void;
  onFocusChange: (id: string, focused: boolean) => void;
}

/** Is a drag of `delta` px heading towards the toaster's edge? */
function towardEdge(
  delta: number,
  axis: "x" | "y",
  vertical: "top" | "bottom",
  horizontal: "start" | "center" | "end",
  dir: "ltr" | "rtl",
) {
  if (axis === "y") return vertical === "bottom" ? delta > 0 : delta < 0;
  const endward = dir === "rtl" ? delta < 0 : delta > 0;
  return horizontal === "end" ? endward : !endward;
}

function ToastItem({
  toast: t,
  index,
  total,
  y,
  scale,
  clampHeight,
  vertical,
  horizontal,
  paused,
  expanded,
  reduceMotion,
  defaultDuration,
  closeButton,
  closeLabel,
  renderToast,
  classNames,
  reportHeight,
  announce,
  registerElement,
  onFocusChange,
}: ToastItemProps) {
  const { id, version, type } = t;
  const dismissible = t.dismissible ?? true;
  const ms =
    t.duration === Infinity
      ? Infinity
      : typeof t.duration === "number" && Number.isFinite(t.duration) && t.duration >= 0
        ? t.duration
        : defaultDuration;
  const timed = type !== "loading" && Number.isFinite(ms) && ms > 0;
  const progress = useMotionValue(1);

  /* ---- auto-close timer: pauses keep the remaining time; an update restarts it ---- */
  const timerState = React.useRef({ version: -1, remaining: 0 });
  React.useEffect(() => {
    if (!timed) {
      progress.set(1);
      return;
    }
    if (timerState.current.version !== version) {
      timerState.current = { version, remaining: ms };
      progress.set(1);
    }
    if (paused) return;
    const remaining = timerState.current.remaining;
    const startedAt = Date.now();
    const timer = window.setTimeout(() => closeToast(id, "auto"), remaining);
    const controls = reduceMotion
      ? undefined
      : animate(progress, 0, { duration: remaining / 1000, ease: "linear" });
    if (reduceMotion) progress.set(remaining / ms);
    return () => {
      window.clearTimeout(timer);
      controls?.stop();
      const left = Math.max(0, remaining - (Date.now() - startedAt));
      timerState.current = { version, remaining: left };
      if (reduceMotion) progress.set(left / ms);
    };
  }, [id, version, timed, ms, paused, progress, reduceMotion]);

  /* ---- measuring (natural height of the content, unaffected by the collapsed clamp) ---- */
  const [content, setContent] = React.useState<HTMLDivElement | null>(null);
  React.useLayoutEffect(() => {
    if (!content) return;
    const measure = () => reportHeight(id, content.offsetHeight);
    measure();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(measure);
    observer.observe(content);
    return () => observer.disconnect();
  }, [content, id, reportHeight]);

  /* ---- announce on show and whenever the text changes (not on identical updates) ---- */
  const lastAnnounced = React.useRef("");
  const assertive = type === "error" || Boolean(t.important);
  React.useEffect(() => {
    // The message only: button labels ("Undo", "Show more") aren't part of the announcement.
    const copy = content?.cloneNode(true);
    if (copy instanceof Element) for (const button of copy.querySelectorAll("button")) button.remove();
    const text = (copy?.textContent ?? "").replace(/\s+/g, " ").trim();
    if (!text || text === lastAnnounced.current) return;
    lastAnnounced.current = text;
    announce(text, assertive);
  }, [content, version, assertive, announce]);

  /* ---- swipe to dismiss ---- */
  const axis: "x" | "y" = horizontal === "center" ? "y" : "x";
  const swipe = useMotionValue(0);
  const close = React.useCallback((reason: ToastCloseReason) => closeToast(id, reason), [id]);
  const drag = useDrag({
    axis,
    enabled: dismissible && !reduceMotion,
    onDrag: (state: DragState) => {
      const delta = axis === "x" ? state.dx : state.dy;
      const toward = towardEdge(delta, axis, vertical, horizontal, state.dir);
      // Resistance the wrong way.
      swipe.set(toward ? delta : delta * 0.2);
    },
    onDragCancel: () => {
      animate(swipe, 0, spring.snappy);
    },
    onDragEnd: (state) => {
      const delta = axis === "x" ? state.dx : state.dy;
      const speed = axis === "x" ? state.vx : state.vy;
      const toward = towardEdge(delta, axis, vertical, horizontal, state.dir);
      const flick = Math.abs(speed) >= SWIPE_VELOCITY && Math.sign(speed) === Math.sign(delta);
      if (toward && (Math.abs(delta) >= SWIPE_DISTANCE || flick)) {
        const distance = Math.sign(delta) * 480;
        void animate(swipe, distance, { duration: durations.fast, ease: ease.in }).then(() =>
          close("swipe"),
        );
      } else {
        animate(swipe, 0, spring.snappy);
      }
    },
  });

  const api: ToastRenderApi = {
    id,
    dismiss: () => close("dismiss"),
    progress,
    paused,
    expanded,
    front: index === 0,
    timed,
    reduceMotion,
  };

  const body = t.render ? (
    t.render(api)
  ) : renderToast ? (
    renderToast(t, api)
  ) : (
    <ToastContent
      toast={t}
      api={api}
      closeButton={closeButton}
      closeLabel={closeLabel}
      classNames={classNames}
    />
  );

  const hiddenBehind = clampHeight !== null;
  const enterOffset = vertical === "bottom" ? 16 : -16;

  return (
    <motion.li
      ref={(node: HTMLLIElement | null) => {
        registerElement(id, node);
        return () => registerElement(id, null);
      }}
      tabIndex={0}
      data-slot="toast"
      data-type={type}
      data-index={index}
      data-front={index === 0 ? "" : undefined}
      data-expanded={expanded ? "" : undefined}
      data-paused={paused ? "" : undefined}
      aria-roledescription="notification"
      className={cn(
        "absolute inset-x-0 rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
        vertical === "bottom" ? "bottom-0 origin-bottom" : "top-0 origin-top",
        hiddenBehind && "overflow-hidden",
        classNames?.toast,
        t.className,
      )}
      style={{
        zIndex: total - index,
        height: hiddenBehind ? clampHeight : undefined,
      }}
      initial={reduceMotion ? { opacity: 0, y } : { opacity: 0, y: y + enterOffset, scale }}
      animate={{ opacity: 1, y, scale }}
      exit={reduceMotion ? { opacity: 0 } : { opacity: 0, scale: scale * 0.96 }}
      transition={
        reduceMotion
          ? { duration: durations.fast, ease: ease.out, y: { duration: 0 }, scale: { duration: 0 } }
          : { ...spring.snappy, opacity: { duration: durations.fast, ease: ease.out } }
      }
      onKeyDown={(event: React.KeyboardEvent<HTMLLIElement>) => {
        // Escape on the toast or on a button inside it dismisses it (only this layer: the
        // layer stack ignores a prevented Escape).
        if (event.key !== "Escape" || event.defaultPrevented || !dismissible) return;
        event.preventDefault();
        close("escape");
      }}
      onFocus={() => onFocusChange(id, true)}
      onBlur={(event: React.FocusEvent<HTMLLIElement>) => {
        const next = event.relatedTarget;
        if (next instanceof Node && event.currentTarget.contains(next)) return;
        onFocusChange(id, false);
      }}
    >
      <div
        {...drag.bind}
        data-slot="toast-swipe"
        className="select-none data-dragging:cursor-grabbing"
      >
        <motion.div
          ref={setContent}
          style={axis === "x" ? { x: swipe } : { y: swipe }}
          className={cn(
            "transition-opacity duration-motion-fast ease-motion-out",
            hiddenBehind && "opacity-0",
            reduceMotion && "transition-none",
          )}
        >
          {body}
        </motion.div>
      </div>
    </motion.li>
  );
}

/* -------------------------------------------------------------------------------------------------
 * Default content (exported for variants)
 * -----------------------------------------------------------------------------------------------*/

const ICONS: Record<Exclude<ToastType, "default">, React.ComponentType<{ className?: string }>> = {
  success: CircleCheck,
  error: CircleAlert,
  warning: TriangleAlert,
  info: Info,
  loading: LoaderCircle,
};

const ICON_TONE: Record<Exclude<ToastType, "default" | "loading">, string> = {
  success: "bg-success text-success-foreground",
  error: "bg-destructive text-destructive-foreground",
  warning: "bg-warning text-warning-foreground",
  info: "bg-info text-info-foreground",
};

export type ToastIconProps = React.ComponentProps<"span"> & {
  type: ToastType;
  reduceMotion?: boolean;
};

/** The type icon: a solid status-token badge (success / error / warning / info) or a spinner. */
export function ToastIcon({ type, reduceMotion = false, className, ...props }: ToastIconProps) {
  if (type === "default") return null;
  const Icon = ICONS[type];
  if (type === "loading") {
    return (
      <span
        aria-hidden
        data-slot="toast-icon"
        className={cn("inline-flex size-5 shrink-0 items-center justify-center", className)}
        {...props}
      >
        <Icon className={cn("size-4.5 text-muted-foreground", !reduceMotion && "animate-spin")} />
      </span>
    );
  }
  return (
    <span
      aria-hidden
      data-slot="toast-icon"
      className={cn(
        "inline-flex size-5 shrink-0 items-center justify-center rounded-full",
        ICON_TONE[type],
        className,
      )}
      {...props}
    >
      <Icon className="size-3.5" />
    </span>
  );
}

const buttonBase =
  "inline-flex h-7 items-center justify-center rounded-md px-2.5 text-xs font-medium outline-none transition-colors duration-motion-fast ease-motion-out focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-popover";

/** Button styles for toast actions (exported for custom renderers). */
export const toastButtonClassName = {
  action: cn(buttonBase, "bg-primary text-primary-foreground hover:bg-primary/90"),
  cancel: cn(buttonBase, "border border-border bg-background text-foreground hover:bg-accent"),
};

/** Runs the button's handler, then closes the toast unless the handler prevented it. */
export function runToastButton(
  button: ToastButton,
  event: React.MouseEvent<HTMLButtonElement>,
  id: string,
) {
  button.onClick?.(event);
  if (!event.defaultPrevented) closeToast(id, "action");
}

export type ToastContentProps = {
  toast: ToastData;
  api: ToastRenderApi;
  closeButton?: boolean;
  closeLabel?: string;
  classNames?: SlotClassNames<ToasterSlot>;
  /** Extra content under the toast (e.g. a progress bar). */
  children?: React.ReactNode;
  className?: string;
};

/**
 * The default toast: icon, title, description (clamped to 3 lines with Show more / less),
 * actions, close button. Variants wrap or replace it through `renderToast`.
 */
export function ToastContent({
  toast: t,
  api,
  closeButton = true,
  closeLabel = "Dismiss notification",
  classNames,
  children,
  className,
}: ToastContentProps) {
  const descriptionRef = React.useRef<HTMLDivElement | null>(null);
  const [clamped, setClamped] = React.useState(false);
  const [showAll, setShowAll] = React.useState(false);
  const descriptionId = `${React.useId()}-description`;
  const dismissible = t.dismissible ?? true;
  const icon = t.icon === undefined ? <ToastIcon type={t.type} reduceMotion={api.reduceMotion} /> : t.icon;
  const buttons = [
    ...(t.action ? [{ button: t.action, kind: "action" as const }] : []),
    ...(t.cancel ? [{ button: t.cancel, kind: "cancel" as const }] : []),
    ...(t.actions ?? []).map((button) => ({ button, kind: "cancel" as const })),
  ];

  React.useLayoutEffect(() => {
    const node = descriptionRef.current;
    if (!node || showAll) return;
    const overflowing = node.scrollHeight > node.clientHeight + 1;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- measured after layout
    setClamped((current) => (current === overflowing ? current : overflowing));
  }, [t.description, t.version, showAll]);

  return (
    <div
      data-slot="toast-content"
      data-type={t.type}
      className={cn(
        "relative flex w-full gap-3 rounded-lg border border-border bg-popover p-(--toast-padding) text-sm text-popover-foreground shadow-lg",
        t.type === "error" && "border-destructive/50",
        classNames?.content,
        className,
      )}
    >
      {icon ? <span className={cn("mt-px flex", classNames?.icon)}>{icon}</span> : null}
      <div className="grid min-w-0 flex-1 gap-1">
        {t.title !== null && t.title !== undefined ? (
          <div
            data-slot="toast-title"
            className={cn("font-medium wrap-break-word", dismissible && closeButton && "pe-5", classNames?.title)}
          >
            {t.title}
          </div>
        ) : null}
        {t.description ? (
          <div className="grid gap-1">
            <div
              ref={descriptionRef}
              id={descriptionId}
              data-slot="toast-description"
              className={cn(
                "wrap-break-word text-muted-foreground",
                !showAll && "line-clamp-3",
                classNames?.description,
              )}
            >
              {t.description}
            </div>
            {clamped || showAll ? (
              <button
                type="button"
                aria-expanded={showAll}
                aria-controls={descriptionId}
                onClick={() => setShowAll((v) => !v)}
                className="w-fit rounded-sm text-xs font-medium text-foreground underline underline-offset-2 outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                {showAll ? "Show less" : "Show more"}
              </button>
            ) : null}
          </div>
        ) : null}
        {buttons.length > 0 ? (
          <div
            data-slot="toast-actions"
            className={cn("mt-1.5 flex flex-wrap gap-2", classNames?.actions)}
          >
            {buttons.map(({ button, kind }, i) => (
              <button
                key={i}
                type="button"
                className={toastButtonClassName[kind]}
                onClick={(event) => runToastButton(button, event, t.id)}
              >
                {button.label}
              </button>
            ))}
          </div>
        ) : null}
        {children}
      </div>
      {dismissible && closeButton ? (
        <button
          type="button"
          aria-label={closeLabel}
          data-slot="toast-close"
          onClick={() => closeToast(t.id, "close-button")}
          className={cn(
            "absolute inset-e-2 top-2 inline-flex size-6 items-center justify-center rounded-md text-muted-foreground outline-none transition-colors duration-motion-fast hover:bg-accent hover:text-accent-foreground focus-visible:ring-2 focus-visible:ring-ring",
            classNames?.close,
          )}
        >
          <X aria-hidden className="size-3.5" />
        </button>
      ) : null}
    </div>
  );
}
