import * as React from "react";
import { createPortal } from "react-dom";
import { LayerDepthContext, useDismissableLayer, useLayerDepth } from "@/lib/floating";

/**
 * Overlay foundations shared by Dialog, AlertDialog, Sheet and Popover (modal mode):
 * scroll lock, background hiding (inert + aria-hidden), focus trap with initial / final focus,
 * dismissal interception and an SSR-safe portal. Escape / outside-press ordering comes from the
 * layer stack in `@/lib/floating` (`useDismissableLayer`), which these overlays register with.
 *
 * Modal overlays are portalled elements with a custom focus trap, NOT native `<dialog>` +
 * `showModal()`: the native top layer would render above every portalled floating panel
 * (Select, Popover, Tooltip) opened from inside the dialog, so nested floating UI would be
 * hidden behind it. See CLAUDE.md "Overlays".
 */

/* -------------------------------------------------------------------------------------------------
 * Scroll lock (reference-counted, page-level)
 * -----------------------------------------------------------------------------------------------*/

interface LockSnapshot {
  scrollX: number;
  scrollY: number;
  html: { overflow: string; scrollbarGutter: string };
  body: {
    overflow: string;
    paddingRight: string;
    position: string;
    top: string;
    left: string;
    right: string;
    width: string;
  };
  fixedBody: boolean;
}

/** Page-level lock count (allowed module state: one shared resource, no per-instance data). */
let lockCount = 0;
let snapshot: LockSnapshot | null = null;

/** iOS Safari ignores `overflow: hidden` on the body for touch scrolling. */
function isIOS() {
  if (typeof navigator === "undefined") return false;
  return (
    /iP(hone|ad|od)/.test(navigator.userAgent) ||
    (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1)
  );
}

/** Width of the classic (non-overlay) vertical scrollbar, 0 when there is none. */
export function getScrollbarWidth() {
  if (typeof window === "undefined") return 0;
  return Math.max(0, window.innerWidth - document.documentElement.clientWidth);
}

/**
 * Lock page scrolling. Reference-counted: nested overlays share one lock, released when the
 * last one unlocks. Compensates the scrollbar width with body padding (no layout shift) and
 * exposes it as `--scrollbar-width` on <html> for fixed headers. On iOS the body is pinned with
 * `position: fixed` (the only reliable way to stop touch scrolling) and the exact scroll position
 * is restored on unlock. Returns the unlock function (idempotent).
 */
export function lockScroll() {
  if (typeof document === "undefined") return () => {};
  lockCount += 1;
  if (lockCount === 1) {
    const html = document.documentElement;
    const body = document.body;
    const scrollbar = getScrollbarWidth();
    const fixedBody = isIOS();
    snapshot = {
      scrollX: window.scrollX,
      scrollY: window.scrollY,
      html: { overflow: html.style.overflow, scrollbarGutter: html.style.scrollbarGutter },
      body: {
        overflow: body.style.overflow,
        paddingRight: body.style.paddingRight,
        position: body.style.position,
        top: body.style.top,
        left: body.style.left,
        right: body.style.right,
        width: body.style.width,
      },
      fixedBody,
    };
    html.style.setProperty("--scrollbar-width", `${scrollbar}px`);
    html.style.overflow = "hidden";
    body.style.overflow = "hidden";
    if (scrollbar > 0) {
      const current = Number.parseFloat(getComputedStyle(body).paddingRight) || 0;
      body.style.paddingRight = `${current + scrollbar}px`;
    }
    if (fixedBody) {
      body.style.position = "fixed";
      body.style.top = `-${snapshot.scrollY}px`;
      body.style.left = `-${snapshot.scrollX}px`;
      body.style.right = "0";
      body.style.width = "100%";
    }
  }
  let released = false;
  return () => {
    if (released) return;
    released = true;
    lockCount = Math.max(0, lockCount - 1);
    if (lockCount > 0 || !snapshot) return;
    const html = document.documentElement;
    const body = document.body;
    const saved = snapshot;
    snapshot = null;
    html.style.overflow = saved.html.overflow;
    html.style.scrollbarGutter = saved.html.scrollbarGutter;
    html.style.removeProperty("--scrollbar-width");
    Object.assign(body.style, saved.body);
    if (saved.fixedBody || window.scrollY !== saved.scrollY || window.scrollX !== saved.scrollX) {
      window.scrollTo({ top: saved.scrollY, left: saved.scrollX, behavior: "instant" });
    }
  };
}

/** Current number of active scroll locks (tests / diagnostics). */
export function getScrollLockCount() {
  return lockCount;
}

/** Lock page scroll while `enabled`. */
export function useScrollLock(enabled: boolean) {
  React.useEffect(() => {
    if (!enabled) return;
    return lockScroll();
  }, [enabled]);
}

/* -------------------------------------------------------------------------------------------------
 * Hide everything else (inert + aria-hidden), reference-counted per element
 * -----------------------------------------------------------------------------------------------*/

interface HiddenState {
  count: number;
  inert: boolean;
  ariaHidden: string | null;
}

/** Page-level map of elements hidden by modal overlays (restored when the count drops to 0). */
const hidden = new Map<Element, HiddenState>();

/**
 * Make every sibling of `keep` (and of each of its ancestors, up to <body>) `inert` and
 * `aria-hidden`, so only `keep` is interactive and exposed to assistive tech. Elements added
 * later (portals for popovers opened inside the modal) are not affected. Nested modals stack:
 * each call reference-counts the elements it hides. Returns the undo function.
 */
export function hideOthers(keep: Element | Element[]) {
  if (typeof document === "undefined") return () => {};
  const keepList = (Array.isArray(keep) ? keep : [keep]).filter((el) => el.isConnected);
  const touched: Element[] = [];
  const isKept = (el: Element) => keepList.some((k) => k === el || el.contains(k));

  const walk = (parent: Element) => {
    for (const child of Array.from(parent.children)) {
      if (keepList.includes(child)) continue;
      if (isKept(child)) {
        walk(child);
        continue;
      }
      if (child instanceof HTMLScriptElement || child instanceof HTMLStyleElement) continue;
      if (child.hasAttribute("data-overlay-ignore")) continue;
      const state = hidden.get(child);
      if (state) {
        state.count += 1;
      } else {
        hidden.set(child, {
          count: 1,
          inert: child.hasAttribute("inert"),
          ariaHidden: child.getAttribute("aria-hidden"),
        });
        // The attribute (not the property) so it also works where `inert` isn't implemented.
        child.setAttribute("inert", "");
        child.setAttribute("aria-hidden", "true");
      }
      touched.push(child);
    }
  };
  walk(document.body);

  let undone = false;
  return () => {
    if (undone) return;
    undone = true;
    for (const el of touched) {
      const state = hidden.get(el);
      if (!state) continue;
      state.count -= 1;
      if (state.count > 0) continue;
      hidden.delete(el);
      if (!state.inert) el.removeAttribute("inert");
      if (state.ariaHidden === null) el.removeAttribute("aria-hidden");
      else el.setAttribute("aria-hidden", state.ariaHidden);
    }
  };
}

/** Hide everything outside `element` while `enabled` (modal background). */
export function useHideOthers(enabled: boolean, element: Element | null) {
  React.useEffect(() => {
    if (!enabled || !element) return;
    return hideOthers(element);
  }, [enabled, element]);
}

/* -------------------------------------------------------------------------------------------------
 * Focus helpers
 * -----------------------------------------------------------------------------------------------*/

const TABBABLE = [
  "a[href]",
  "area[href]",
  "button",
  "input:not([type=hidden])",
  "select",
  "textarea",
  "iframe",
  "audio[controls]",
  "video[controls]",
  "summary",
  "[contenteditable]:not([contenteditable=false])",
  "[tabindex]",
].join(",");

function isFocusableCandidate(el: HTMLElement) {
  if ((el as HTMLButtonElement).disabled) return false;
  if (el.closest("[inert],[hidden]")) return false;
  if (el instanceof HTMLInputElement && el.type === "radio" && el.name && !el.checked) {
    // Only the checked radio of a group (or the first, when none is checked) is tabbable.
    const group = el.form
      ? Array.from(el.form.elements).filter(
          (e): e is HTMLInputElement =>
            e instanceof HTMLInputElement && e.type === "radio" && e.name === el.name,
        )
      : Array.from(
          el.ownerDocument.querySelectorAll<HTMLInputElement>(
            `input[type=radio][name="${CSS.escape(el.name)}"]`,
          ),
        );
    const checked = group.find((r) => r.checked);
    if (checked ? checked !== el : group[0] !== el) return false;
  }
  if (typeof el.checkVisibility === "function" && !el.checkVisibility()) return false;
  const style = el.ownerDocument.defaultView?.getComputedStyle(el);
  if (style && (style.visibility === "hidden" || style.display === "none")) return false;
  return true;
}

/** Tabbable elements inside `container`, in tab order (positive tabindex first, then DOM order). */
export function getTabbables(container: Element) {
  const all = Array.from(container.querySelectorAll<HTMLElement>(TABBABLE)).filter(
    (el) => el.tabIndex >= 0 && isFocusableCandidate(el),
  );
  const positive = all.filter((el) => el.tabIndex > 0).sort((a, b) => a.tabIndex - b.tabIndex);
  return [...positive, ...all.filter((el) => el.tabIndex === 0)];
}

/** Focus without scrolling the page; returns whether focus actually moved there. */
export function focusElement(el: HTMLElement | null | undefined) {
  if (!el || !el.isConnected) return false;
  el.focus({ preventScroll: true });
  return el.ownerDocument.activeElement === el;
}

/* -------------------------------------------------------------------------------------------------
 * Focus trap
 * -----------------------------------------------------------------------------------------------*/

export type FocusTarget =
  React.RefObject<HTMLElement | null> | HTMLElement | null | (() => HTMLElement | null | undefined);

function resolveTarget(target: FocusTarget | undefined) {
  if (!target) return null;
  if (typeof target === "function") return target() ?? null;
  if (target instanceof HTMLElement) return target;
  return target.current;
}

export interface UseFocusTrapOptions {
  /** The overlay is open and its content is mounted. */
  enabled: boolean;
  /** The element focus is kept inside. */
  container: HTMLElement | null;
  /**
   * Where focus goes on open: "first" (first tabbable, default), "container" (the content itself,
   * for long text), an element / ref / getter, or false (leave focus where it is).
   */
  initialFocus?: "first" | "container" | false | FocusTarget;
  /**
   * Where focus goes on close. Default: the element focused before opening (the trigger).
   * If that is gone, `fallbackFocus`, then nothing (focus stays on the body).
   */
  finalFocus?: FocusTarget;
  fallbackFocus?: FocusTarget;
  /** Return focus on close. Default true. */
  returnFocus?: boolean;
  /** Keep Tab / Shift+Tab and stray focus inside the container. Default true. */
  trapped?: boolean;
  /** Focus may move here without being pulled back (e.g. popovers opened above the dialog). */
  isAllowedOutside?: (node: Node) => boolean;
}

/**
 * Initial focus on open, Tab / Shift+Tab cycling (tabbables are re-read on every key, so
 * elements added later are included), pulls stray focus back inside, and returns focus on close
 * (to `finalFocus`, else the previously focused element, else `fallbackFocus`).
 */
export function useFocusTrap({
  enabled,
  container,
  initialFocus = "first",
  finalFocus,
  fallbackFocus,
  returnFocus = true,
  trapped = true,
  isAllowedOutside,
}: UseFocusTrapOptions) {
  const latest = React.useRef({
    initialFocus,
    finalFocus,
    fallbackFocus,
    returnFocus,
    isAllowedOutside,
  });
  React.useEffect(() => {
    latest.current = { initialFocus, finalFocus, fallbackFocus, returnFocus, isAllowedOutside };
  });

  // Remember what had focus when the overlay opened. Layout effects run before the initial-focus
  // effect below, so this is still the trigger.
  const previous = React.useRef<HTMLElement | null>(null);
  React.useLayoutEffect(() => {
    if (!enabled) return;
    const active = document.activeElement;
    previous.current = active instanceof HTMLElement && active !== document.body ? active : null;
  }, [enabled]);

  // Initial focus once the content is mounted (it is rendered and not hidden at this point).
  React.useEffect(() => {
    if (!enabled || !container) return;
    const { initialFocus: initial } = latest.current;
    if (initial === false) return;
    if (container.contains(document.activeElement)) return;
    let target: HTMLElement | null = null;
    if (initial === "container") target = container;
    else if (initial === "first") target = getTabbables(container)[0] ?? null;
    else target = resolveTarget(initial);
    if (!focusElement(target ?? undefined)) focusElement(container);
  }, [enabled, container]);

  // Trap: Tab cycling (native listener, so React-portalled children don't bubble into it) and
  // pulling stray focus back in.
  React.useEffect(() => {
    if (!enabled || !container || !trapped) return;
    let lastInside: HTMLElement | null = null;

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Tab" || event.defaultPrevented || event.altKey || event.ctrlKey) return;
      const tabbables = getTabbables(container);
      const first = tabbables[0];
      const last = tabbables[tabbables.length - 1];
      const active = document.activeElement;
      if (!first || !last) {
        event.preventDefault();
        focusElement(container);
        return;
      }
      if (event.shiftKey && (active === first || active === container)) {
        event.preventDefault();
        focusElement(last);
      } else if (!event.shiftKey && active === last) {
        event.preventDefault();
        focusElement(first);
      }
    };

    const onFocusIn = (event: FocusEvent) => {
      const target = event.target;
      if (!(target instanceof HTMLElement)) return;
      if (container.contains(target)) {
        lastInside = target;
        return;
      }
      if (latest.current.isAllowedOutside?.(target)) return;
      // Focus escaped (click on a non-inert area, programmatic focus): bring it back.
      const back = lastInside?.isConnected ? lastInside : getTabbables(container)[0];
      if (!focusElement(back)) focusElement(container);
    };

    container.addEventListener("keydown", onKeyDown);
    document.addEventListener("focusin", onFocusIn);
    return () => {
      container.removeEventListener("keydown", onKeyDown);
      document.removeEventListener("focusin", onFocusIn);
    };
  }, [enabled, container, trapped]);

  // Return focus when closing (or unmounting while open). Keyed on `enabled` only: the
  // container element arriving after the first commit must not count as a close.
  const containerRef = React.useRef(container);
  React.useEffect(() => {
    containerRef.current = container;
  });
  React.useEffect(() => {
    if (!enabled) return;
    return () => {
      const container = containerRef.current;
      const {
        finalFocus: final,
        fallbackFocus: fallback,
        returnFocus: shouldReturn,
      } = latest.current;
      if (!shouldReturn) return;
      const active = document.activeElement;
      // Don't steal focus the user deliberately moved elsewhere (e.g. clicked another field).
      const focusIsLost =
        !active ||
        active === document.body ||
        (container?.contains(active) ?? false) ||
        !active.isConnected;
      if (!focusIsLost && final === undefined) return;
      const candidates = [resolveTarget(final), previous.current, resolveTarget(fallback)];
      // Run after the content is removed / hidden so the target isn't inert any more.
      queueMicrotask(() => {
        for (const candidate of candidates) {
          if (candidate && candidate.isConnected && !candidate.closest("[inert]")) {
            if (focusElement(candidate)) return;
          }
        }
      });
    };
  }, [enabled]);
}

/* -------------------------------------------------------------------------------------------------
 * Dismissal interception
 * -----------------------------------------------------------------------------------------------*/

/** Where a close request came from. */
export type OverlayDismissSource = "escape" | "outside-press" | "close-button" | "focus-out";

/** `true` = every source can close; or opt out per source. */
export type OverlayDismissible =
  boolean | Partial<Record<"escape" | "outsidePress" | "closeButton", boolean>>;

export function isDismissibleBy(dismissible: OverlayDismissible, source: OverlayDismissSource) {
  if (typeof dismissible === "boolean") return dismissible;
  if (source === "escape") return dismissible.escape ?? true;
  if (source === "outside-press") return dismissible.outsidePress ?? true;
  if (source === "close-button") return dismissible.closeButton ?? true;
  return true;
}

/**
 * Return `false` (or a promise of `false`) to keep the overlay open, e.g. to confirm
 * discarding unsaved changes. Anything else lets it close.
 */
export type DismissAttemptHandler = (
  source: OverlayDismissSource,
) => boolean | void | Promise<boolean | void>;

/**
 * Wraps a close request with the `dismissible` flags and an interceptor. While an async
 * interceptor is pending, further requests are ignored (no double confirms).
 * Returns `requestClose(source)` → Promise<boolean> (whether it closed).
 */
export function useDismissRequest({
  close,
  dismissible = true,
  onDismissAttempt,
}: {
  close: () => void;
  dismissible?: OverlayDismissible;
  onDismissAttempt?: DismissAttemptHandler;
}) {
  const latest = React.useRef({ close, dismissible, onDismissAttempt });
  React.useEffect(() => {
    latest.current = { close, dismissible, onDismissAttempt };
  });
  const pending = React.useRef(false);
  const alive = React.useRef(true);
  React.useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  return React.useCallback(async (source: OverlayDismissSource) => {
    const current = latest.current;
    if (!isDismissibleBy(current.dismissible, source) || pending.current) return false;
    if (current.onDismissAttempt) {
      pending.current = true;
      let allowed: boolean | void;
      try {
        allowed = await current.onDismissAttempt(source);
      } catch {
        allowed = false;
      } finally {
        pending.current = false;
      }
      if (allowed === false || !alive.current) return false;
    }
    latest.current.close();
    return true;
  }, []);
}

/* -------------------------------------------------------------------------------------------------
 * Portal (SSR-safe)
 * -----------------------------------------------------------------------------------------------*/

const subscribeNoop = () => () => {};

/** False during SSR and hydration, true on the client: no `document` access at import or SSR. */
export function useIsClient() {
  return React.useSyncExternalStore(
    subscribeNoop,
    () => true,
    () => false,
  );
}

export interface OverlayPortalProps {
  children: React.ReactNode;
  /** Target element. Default document.body; `null` renders in place. */
  container?: HTMLElement | null;
}

/** Portal into `container` (default body) once on the client; renders nothing on the server. */
export function OverlayPortal({ children, container }: OverlayPortalProps) {
  const isClient = useIsClient();
  if (!isClient) return null;
  if (container === null) return <>{children}</>;
  return createPortal(children, container ?? document.body);
}

/* -------------------------------------------------------------------------------------------------
 * Visual viewport (on-screen keyboard)
 * -----------------------------------------------------------------------------------------------*/

/**
 * While `enabled`, writes the visual viewport height and offset (shrinks when the on-screen
 * keyboard opens) to `--visual-viewport-height` / `--visual-viewport-offset` on `element`, so
 * modal content can size itself to what's actually visible. No React state.
 */
export function useVisualViewportVars(enabled: boolean, element: HTMLElement | null) {
  React.useEffect(() => {
    if (!enabled || !element || typeof window === "undefined") return;
    const viewport = window.visualViewport;
    if (!viewport) return;
    const update = () => {
      element.style.setProperty("--visual-viewport-height", `${viewport.height}px`);
      element.style.setProperty("--visual-viewport-offset", `${viewport.offsetTop}px`);
    };
    update();
    viewport.addEventListener("resize", update);
    viewport.addEventListener("scroll", update);
    return () => {
      viewport.removeEventListener("resize", update);
      viewport.removeEventListener("scroll", update);
    };
  }, [enabled, element]);
}

/* -------------------------------------------------------------------------------------------------
 * useOverlay: everything a modal / non-modal surface needs, in one call
 * -----------------------------------------------------------------------------------------------*/

export interface UseOverlayOptions {
  open: boolean;
  /** Actually close (set open=false). Called after dismissal checks pass. */
  onClose: () => void;
  /** The content element (focus is trapped here, presses inside it are "inside"). */
  element: HTMLElement | null;
  /** Element kept visible when hiding the background (content + backdrop). Default `element`. */
  root?: HTMLElement | null;
  /** Modal: trap focus, hide + inert the background, lock scroll. Default true. */
  modal?: boolean;
  /** Lock page scroll. Default `modal`. */
  scrollLock?: boolean;
  /** Which sources may close it. Default true (all). */
  dismissible?: OverlayDismissible;
  /** Intercept dismissal (return false / Promise<false> to stay open). */
  onDismissAttempt?: DismissAttemptHandler;
  initialFocus?: UseFocusTrapOptions["initialFocus"];
  finalFocus?: FocusTarget;
  fallbackFocus?: FocusTarget;
  returnFocus?: boolean;
  /** Other elements that count as inside for outside presses (e.g. the trigger). */
  getInsideElements?: () => (Element | null | undefined)[];
  /** Non-modal only: close when focus leaves. Default false. */
  closeOnFocusOut?: boolean;
}

/**
 * Registers the surface in the layer stack (Escape / outside press close only the top-most
 * layer), and while open: scroll lock (ref-counted), background `inert` + `aria-hidden`, focus
 * trap with initial / final focus. Every close request goes through the `dismissible` flags and
 * `onDismissAttempt`. Wrap the content's children in `<OverlayDepthProvider>` so floating UI
 * opened inside stacks above it.
 */
export function useOverlay({
  open,
  onClose,
  element,
  root,
  modal = true,
  scrollLock = modal,
  dismissible = true,
  onDismissAttempt,
  initialFocus,
  finalFocus,
  fallbackFocus,
  returnFocus,
  getInsideElements,
  closeOnFocusOut = false,
}: UseOverlayOptions) {
  const requestClose = useDismissRequest({ close: onClose, dismissible, onDismissAttempt });
  const layer = useDismissableLayer({
    open: open && element !== null,
    modal,
    escape: true,
    outsidePress: true,
    focusOut: !modal && closeOnFocusOut,
    getElements: () => [element, ...(getInsideElements?.() ?? [])],
    onDismiss: (reason) => {
      void requestClose(reason);
    },
  });
  useScrollLock(open && scrollLock);
  useHideOthers(open && modal, root ?? element);
  useFocusTrap({
    enabled: open,
    container: element,
    trapped: modal,
    initialFocus,
    finalFocus,
    fallbackFocus,
    returnFocus,
    isAllowedOutside: layer.isInLayerAbove,
  });
  return { requestClose };
}

/** Provides `depth + 1` so layers opened inside this surface stack above it. */
export function OverlayDepthProvider({ children }: { children: React.ReactNode }) {
  const depth = useLayerDepth();
  return <LayerDepthContext.Provider value={depth + 1}>{children}</LayerDepthContext.Provider>;
}
