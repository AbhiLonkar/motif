import * as React from "react";
import { AnimatePresence, animate, motion, useReducedMotionConfig } from "motion/react";
import { Check, ChevronRight, Circle, LoaderCircle } from "lucide-react";
import { cn } from "@/lib/utils";
import { duration, ease } from "@/lib/motion";
import { composeEventHandlers, dataAttr, type SlotClassNames } from "@/lib/compose";
import { useControllableState } from "@/lib/use-controllable-state";
import { useMergedRefs } from "@/lib/use-merged-refs";
import {
  FloatingPanel,
  useFloatingLayer,
  zIndexVar,
  type DismissReason,
  type FloatingAlign,
  type FloatingSide,
  type VirtualAnchor,
} from "@/lib/floating";
import { OverlayDepthProvider, OverlayPortal, getTabbables, useOverlay } from "@/lib/overlay";
import { getSafePolygon, isPointInPolygon, toBox, type Box, type Point } from "@/lib/safe-area";
import { ariaKeyShortcuts, formatHotkey, useHotkeyPlatform, useHotkeys } from "@/lib/use-hotkeys";

/**
 * The menu engine: ONE implementation of the APG "Menu" pattern shared by Dropdown Menu, Context
 * Menu, Menubar and the Dock's "More" overflow, so keyboard and pointer behaviour is identical
 * everywhere. Families wrap these parts with their own names and `data-slot`s.
 *
 * - Roles: menu, menuitem, menuitemcheckbox / menuitemradio (aria-checked), group (+ label),
 *   separator. Real focus moves between items (roving), not aria-activedescendant.
 * - Keys: ↑/↓ (loop), Home/End, typeahead (repeated letter cycles, multi-char within 500 ms),
 *   Enter/Space activate, Esc closes the current menu (focus → its trigger / parent item), Tab
 *   closes the whole tree and continues the page's tab order, → / ← open / close submenus
 *   (flipped in RTL).
 * - Submenus open on hover after a delay; a safe triangle keeps diagonal moves into a submenu
 *   from switching to a sibling; they flip near viewport edges (FloatingPanel).
 * - Disabled items stay focusable (APG) and are announced, but never activate.
 * - Layering, outside press, Escape and nesting come from the shared layer stack.
 */

/* -------------------------------------------------------------------------------------------------
 * Types
 * -----------------------------------------------------------------------------------------------*/

/** Where focus goes when a menu opens. */
export type MenuOpenFocus = "first" | "last" | "content" | "none";

/** Why the menu tree closed. */
export type MenuCloseReason = DismissReason | "select" | "tab" | "trigger" | "arrow" | "api";

/** Where focus goes when the tree closes. */
type CloseFocus = "return" | "none" | "next" | "previous";

/** Mobile presentation: an anchored popover, or a modal bottom sheet. */
export type MenuPresentation = "popover" | "sheet";

export interface MenuSelectEvent {
  /** Keep the menu open after this selection. */
  preventDefault: () => void;
  readonly defaultPrevented: boolean;
  /** The pointer / keyboard event that caused the selection. */
  nativeEvent: Event;
  /** The item element. */
  target: HTMLElement;
}

interface PressState {
  x: number;
  y: number;
  moved: boolean;
}

interface Grace {
  exit: Point;
  surface: Box;
  expires: number;
}

const GRACE_MS = 300;
const TYPEAHEAD_RESET_MS = 500;
const PRESS_MOVE_TOLERANCE = 4;

/* -------------------------------------------------------------------------------------------------
 * DOM helpers
 * -----------------------------------------------------------------------------------------------*/

/** Items of one menu content element, in DOM order (nested submenus are portalled elsewhere). */
export function getMenuItems(content: HTMLElement) {
  return Array.from(content.querySelectorAll<HTMLElement>("[data-menu-item]")).filter(
    (item) => item.closest("[data-menu-content]") === content && !item.closest("[hidden]"),
  );
}

function itemText(item: HTMLElement) {
  const explicit = item.getAttribute("data-text-value");
  if (explicit !== null) return explicit.trim().toLowerCase();
  const label = item.querySelector("[data-menu-item-label]");
  return (label?.textContent ?? item.textContent ?? "").trim().toLowerCase();
}

function focusNode(node: HTMLElement | null | undefined) {
  if (!node || !node.isConnected) return false;
  node.focus({ preventScroll: true });
  node.scrollIntoView?.({ block: "nearest" });
  return node.ownerDocument.activeElement === node;
}

/**
 * Typeahead match (exported for tests). Repeating one letter cycles through items starting with
 * it; several letters search from the current item (so "ap" keeps "Apple" while it matches).
 */
export function findTypeaheadMatch(texts: readonly string[], current: number, buffer: string) {
  if (!buffer || texts.length === 0) return -1;
  const allSame = buffer.split("").every((c) => c === buffer[0]);
  const search = allSame ? buffer.charAt(0) : buffer;
  const start = current < 0 ? 0 : allSame ? current + 1 : current;
  for (let step = 0; step < texts.length; step++) {
    const index = (start + step) % texts.length;
    if (texts[index]?.startsWith(search)) return index;
  }
  return -1;
}

function nextTabbable(reference: Element, direction: "next" | "previous", exclude: Element[]) {
  const all = getTabbables(document.body).filter(
    (el) => !exclude.some((ex) => ex.contains(el)) && !el.closest("[data-menu-content]"),
  );
  if (direction === "next") {
    return (
      all.find(
        (el) =>
          !reference.contains(el) &&
          reference.compareDocumentPosition(el) & Node.DOCUMENT_POSITION_FOLLOWING,
      ) ?? null
    );
  }
  const before = all.filter(
    (el) =>
      !reference.contains(el) &&
      reference.compareDocumentPosition(el) & Node.DOCUMENT_POSITION_PRECEDING,
  );
  return before[before.length - 1] ?? null;
}

function isPromiseLike(value: unknown): value is PromiseLike<unknown> {
  return (
    typeof value === "object" &&
    value !== null &&
    typeof (value as { then?: unknown }).then === "function"
  );
}

/* -------------------------------------------------------------------------------------------------
 * Contexts
 * -----------------------------------------------------------------------------------------------*/

interface MenuRootContextValue {
  dir: "ltr" | "rtl";
  loop: boolean;
  pressDragRelease: boolean;
  presentation: MenuPresentation;
  submenuOpenDelay: number;
  /** Close the whole tree; `focus` says where focus goes. */
  closeAll: (reason: MenuCloseReason, focus?: CloseFocus) => void;
  /** Start tracking a press-drag-release gesture from the trigger. */
  startPress: (event: React.PointerEvent) => void;
  /** The press-drag-release gesture, if one is active. */
  getPress: () => PressState | null;
  /** Record pointer movement during a press (the opening release is ignored until it moves). */
  trackPress: (x: number, y: number) => void;
  clearPress: () => void;
  /** Menubar: move to the adjacent menu (+1 = next in reading order). Returns true if handled. */
  onArrowOut?: (direction: 1 | -1) => boolean;
}

const MenuRootContext = React.createContext<MenuRootContextValue | null>(null);

interface MenuContextValue {
  open: boolean;
  /** Open (with where focus goes) or close this menu. */
  setOpen: (open: boolean, focus?: MenuOpenFocus) => void;
  openFocus: MenuOpenFocus;
  anchor: HTMLElement | VirtualAnchor | null;
  /** The DOM trigger (button, sub trigger). */
  trigger: HTMLElement | null;
  setTrigger: (node: HTMLElement | null) => void;
  contentId: string;
  triggerId: string;
  content: HTMLElement | null;
  setContent: (node: HTMLElement | null) => void;
  isSub: boolean;
  /** Sheet presentation: submenus expand inline as groups. */
  inline: boolean;
  parent: MenuContextValue | null;
  /** Safe-triangle state for this menu's items (armed by one of its sub triggers). */
  getGrace: () => Grace | null;
  setGrace: (grace: Grace | null) => void;
  /** Hover-open timer for one of this menu's submenus (one at a time). */
  scheduleSubOpen: (open: () => void, delay: number) => void;
  cancelSubOpen: () => void;
  hasPendingSubOpen: () => boolean;
}

/** Grace + submenu timer helpers owned by one menu node (root or submenu). */
function useMenuNodeHelpers() {
  const grace = React.useRef<Grace | null>(null);
  const timer = React.useRef(0);
  React.useEffect(() => () => window.clearTimeout(timer.current), []);
  return React.useMemo(
    () => ({
      getGrace: () => {
        const current = grace.current;
        if (current && Date.now() > current.expires) {
          grace.current = null;
          return null;
        }
        return current;
      },
      setGrace: (next: Grace | null) => {
        grace.current = next;
      },
      scheduleSubOpen: (open: () => void, delay: number) => {
        window.clearTimeout(timer.current);
        timer.current = window.setTimeout(() => {
          timer.current = 0;
          open();
        }, delay);
      },
      cancelSubOpen: () => {
        window.clearTimeout(timer.current);
        timer.current = 0;
      },
      hasPendingSubOpen: () => timer.current !== 0,
    }),
    [],
  );
}

const MenuContext = React.createContext<MenuContextValue | null>(null);

/** The surrounding menu tree (throws outside a MenuRoot). */
export function useMenuRoot(part = "useMenuRoot") {
  const ctx = React.useContext(MenuRootContext);
  if (!ctx) throw new Error(`<${part}> must be used inside a menu root.`);
  return ctx;
}

/** The nearest menu (root or submenu). Throws outside one. */
export function useMenu(part = "useMenu") {
  const ctx = React.useContext(MenuContext);
  if (!ctx) throw new Error(`<${part}> must be used inside a menu.`);
  return ctx;
}

interface CounterStore {
  subscribe: (listener: () => void) => () => void;
  getCount: () => number;
  add: () => () => void;
}

function createCounter(): CounterStore {
  let count = 0;
  const listeners = new Set<() => void>();
  const emit = () => {
    for (const listener of listeners) listener();
  };
  return {
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    getCount: () => count,
    add() {
      count += 1;
      emit();
      let removed = false;
      return () => {
        if (removed) return;
        removed = true;
        count -= 1;
        emit();
      };
    },
  };
}

interface MenuContentContextValue {
  element: HTMLElement | null;
  counter: CounterStore;
  query: string;
  setQuery: (query: string) => void;
  hasSearch: boolean;
  setHasSearch: (value: boolean) => void;
  /** True while a typeahead sequence is active (Space then types a space). */
  isTypingAhead: () => boolean;
  /** Polite / assertive announcement in the menu's live region. */
  announce: (message: string, assertive?: boolean) => void;
  /** Re-run the open focus (after async items arrive). */
  focusPending: () => void;
}

const MenuContentContext = React.createContext<MenuContentContextValue | null>(null);

/** Lets a MenuShortcut child register its combo as the item's aria-keyshortcuts. */
const MenuItemContext = React.createContext<((combo: string | null) => void) | null>(null);

/* -------------------------------------------------------------------------------------------------
 * Styles (exported so families and custom parts can reuse them)
 * -----------------------------------------------------------------------------------------------*/

export const menuContentClassName = cn(
  "[--menu-min-width:8rem] [--menu-padding:0.25rem]",
  "max-h-(--floating-available-height) min-w-(--menu-min-width) overflow-hidden rounded-md border border-border bg-popover p-(--menu-padding) text-sm text-popover-foreground shadow-md outline-none",
);

export const menuItemClassName = cn(
  "[--menu-item-height:2rem]",
  "relative flex min-h-(--menu-item-height) w-full cursor-default items-center gap-2 rounded-sm px-2 py-1.5 text-start text-sm outline-none select-none",
  "focus:bg-accent focus:text-accent-foreground",
  "data-disabled:cursor-not-allowed data-disabled:opacity-50",
  "data-[variant=destructive]:text-destructive data-[variant=destructive]:focus:bg-destructive/10 data-[variant=destructive]:focus:text-destructive",
  "data-[state=open]:bg-accent data-[state=open]:text-accent-foreground",
  "[&_svg]:pointer-events-none [&_svg]:size-4 [&_svg]:shrink-0",
);

/* -------------------------------------------------------------------------------------------------
 * MenuRoot
 * -----------------------------------------------------------------------------------------------*/

export interface MenuRootProps {
  open?: boolean;
  defaultOpen?: boolean;
  /** `reason` says why it closed (escape, outside-press, select, tab…). */
  onOpenChange?: (open: boolean, reason?: MenuCloseReason) => void;
  /** Position against this instead of the trigger (context menus: the pointer position). */
  anchor?: HTMLElement | VirtualAnchor | null;
  /** Where focus returns on close. Default: the trigger. */
  returnFocusTo?: HTMLElement | null;
  /** Text direction. Default: read from the trigger / anchor. */
  dir?: "ltr" | "rtl";
  /** ↑ on the first item goes to the last and back. Default true. */
  loop?: boolean;
  /**
   * Press-drag-release: open on pointerdown, release over an item to select it (desktop menus).
   * The release that opened the menu is ignored. Default false (click to open).
   */
  pressDragRelease?: boolean;
  /** "sheet": a modal bottom sheet (mobile), submenus expand inline. Default "popover". */
  presentation?: MenuPresentation;
  /** ms before a submenu opens on hover. Default 100. */
  submenuOpenDelay?: number;
  /** Menubar hook: ← / → from inside the menu move to the adjacent menu. */
  onArrowOut?: (direction: 1 | -1) => boolean;
  /** Tab-out reference (menubar root). Default: the trigger. */
  tabOutAnchor?: HTMLElement | null;
  children?: React.ReactNode;
}

function readDir(node: Element | null | undefined): "ltr" | "rtl" {
  if (typeof document === "undefined") return "ltr";
  return getComputedStyle(node ?? document.documentElement).direction === "rtl" ? "rtl" : "ltr";
}

/**
 * The root of a menu tree: open state (controlled / uncontrolled), focus return, Tab-out,
 * press-drag-release, presentation. Renders no DOM.
 */
export function MenuRoot({
  open: openProp,
  defaultOpen = false,
  onOpenChange,
  anchor: anchorProp,
  returnFocusTo,
  dir: dirProp,
  loop = true,
  pressDragRelease = false,
  presentation = "popover",
  submenuOpenDelay: submenuOpenDelayProp = 100,
  onArrowOut,
  tabOutAnchor,
  children,
}: MenuRootProps) {
  const reasonRef = React.useRef<MenuCloseReason | undefined>(undefined);
  const onChange = React.useCallback(
    (next: boolean) => onOpenChange?.(next, next ? undefined : (reasonRef.current ?? "api")),
    [onOpenChange],
  );
  const [open, setOpenState] = useControllableState({
    value: openProp,
    defaultValue: defaultOpen,
    onChange,
  });
  const [openFocus, setOpenFocus] = React.useState<MenuOpenFocus>("content");
  const [trigger, setTrigger] = React.useState<HTMLElement | null>(null);
  const [content, setContent] = React.useState<HTMLElement | null>(null);
  const baseId = React.useId();
  const helpers = useMenuNodeHelpers();
  const press = React.useRef<PressState | null>(null);
  const submenuOpenDelay =
    Number.isFinite(submenuOpenDelayProp) && submenuOpenDelayProp >= 0 ? submenuOpenDelayProp : 100;

  const anchor = anchorProp ?? trigger;
  const [detectedDir, setDetectedDir] = React.useState<"ltr" | "rtl">("ltr");
  React.useLayoutEffect(() => {
    if (dirProp || !open) return;
    const element =
      anchor instanceof Element ? anchor : (anchor?.contextElement ?? returnFocusTo ?? null);
    const next = readDir(element);
    setDetectedDir((current) => (current === next ? current : next));
  }, [dirProp, open, anchor, returnFocusTo]);
  const dir = dirProp ?? detectedDir;

  const setOpen = React.useCallback(
    (next: boolean, focus: MenuOpenFocus = "content") => {
      if (next) {
        setOpenFocus(focus);
        reasonRef.current = undefined;
      }
      setOpenState(next);
    },
    [setOpenState],
  );

  const latest = React.useRef({ trigger, returnFocusTo, tabOutAnchor, content, presentation });
  React.useEffect(() => {
    latest.current = { trigger, returnFocusTo, tabOutAnchor, content, presentation };
  });

  const closeAll = React.useCallback(
    (reason: MenuCloseReason, focus: CloseFocus = "return") => {
      const {
        trigger: t,
        returnFocusTo: back,
        tabOutAnchor: tabAnchor,
        content: c,
        presentation: mode,
      } = latest.current;
      const target = back ?? t;
      helpers.cancelSubOpen();
      helpers.setGrace(null);
      // Sheet mode: the modal focus trap returns focus after it closes (the trigger is inert
      // until then).
      if (mode !== "sheet") {
        const reference = tabAnchor ?? target;
        const exclude = c ? [c] : [];
        if (focus === "return") {
          focusNode(target);
        } else if (focus === "next") {
          // Tab: the element after the trigger (the menu sits there logically).
          focusNode((reference && nextTabbable(reference, "next", exclude)) ?? target);
        } else if (focus === "previous") {
          // Shift+Tab: the trigger itself when it is tabbable, else the element before it.
          if (target && target.isConnected && target.tabIndex >= 0) focusNode(target);
          else focusNode((reference && nextTabbable(reference, "previous", exclude)) ?? target);
        }
      }
      reasonRef.current = reason;
      setOpenState(false);
    },
    [setOpenState, helpers],
  );

  const startPress = React.useCallback((event: React.PointerEvent) => {
    press.current = { x: event.clientX, y: event.clientY, moved: false };
    const clear = () => {
      // After item handlers (bubbling) have read it.
      window.setTimeout(() => {
        press.current = null;
      }, 0);
      document.removeEventListener("pointerup", clear);
      document.removeEventListener("pointercancel", clear);
    };
    document.addEventListener("pointerup", clear);
    document.addEventListener("pointercancel", clear);
  }, []);

  React.useEffect(() => {
    if (open) return;
    helpers.cancelSubOpen();
    helpers.setGrace(null);
  }, [open, helpers]);

  const getPress = React.useCallback(() => press.current, []);
  const clearPress = React.useCallback(() => {
    press.current = null;
  }, []);
  const trackPress = React.useCallback((x: number, y: number) => {
    const current = press.current;
    if (!current || current.moved) return;
    if (Math.abs(x - current.x) > PRESS_MOVE_TOLERANCE || Math.abs(y - current.y) > PRESS_MOVE_TOLERANCE) {
      current.moved = true;
    }
  }, []);

  const rootValue = React.useMemo<MenuRootContextValue>(
    () => ({
      dir,
      loop,
      pressDragRelease: pressDragRelease && presentation === "popover",
      presentation,
      submenuOpenDelay,
      closeAll,
      startPress,
      getPress,
      trackPress,
      clearPress,
      onArrowOut,
    }),
    [
      dir,
      loop,
      pressDragRelease,
      presentation,
      submenuOpenDelay,
      closeAll,
      startPress,
      getPress,
      trackPress,
      clearPress,
      onArrowOut,
    ],
  );

  const menuValue = React.useMemo<MenuContextValue>(
    () => ({
      open,
      setOpen,
      openFocus,
      anchor,
      trigger,
      setTrigger,
      contentId: `${baseId}-menu`,
      triggerId: `${baseId}-trigger`,
      content,
      setContent,
      isSub: false,
      inline: false,
      parent: null,
      ...helpers,
    }),
    [open, setOpen, openFocus, anchor, trigger, baseId, content, helpers],
  );

  return (
    <MenuRootContext.Provider value={rootValue}>
      <MenuContext.Provider value={menuValue}>{children}</MenuContext.Provider>
    </MenuRootContext.Provider>
  );
}

/* -------------------------------------------------------------------------------------------------
 * MenuTrigger (menu button)
 * -----------------------------------------------------------------------------------------------*/

export type MenuTriggerProps = React.ComponentProps<"button">;

/**
 * The menu button: `aria-haspopup="menu"`, `aria-expanded`, `aria-controls` while open.
 * Enter / Space / ↓ open and focus the first item, ↑ the last; a click opens with focus on the
 * menu container. With `pressDragRelease`, a mouse press opens it immediately.
 */
export function MenuTrigger({
  onClick,
  onKeyDown,
  onPointerDown,
  onBlur,
  disabled,
  type = "button",
  ref,
  ...props
}: MenuTriggerProps) {
  const ctx = useMenu("MenuTrigger");
  const root = useMenuRoot("MenuTrigger");
  const mergedRef = useMergedRefs<HTMLButtonElement>(ref, ctx.setTrigger);
  // A Space keydown is followed by a keyboard click on keyup: ignore that click.
  const spaceDown = React.useRef(false);
  // A press-open is followed by a click on the trigger: ignore it.
  const pressedOpen = React.useRef(false);

  return (
    <button
      type={type}
      ref={mergedRef}
      id={ctx.triggerId}
      disabled={disabled}
      aria-haspopup="menu"
      aria-expanded={ctx.open}
      aria-controls={ctx.open ? ctx.contentId : undefined}
      data-state={ctx.open ? "open" : "closed"}
      onPointerDown={composeEventHandlers(onPointerDown, (event: React.PointerEvent) => {
        if (!root.pressDragRelease || event.pointerType !== "mouse") return;
        if (event.button !== 0 || event.ctrlKey || disabled) return;
        if (ctx.open) return;
        // Keep focus on the trigger (the menu takes it once positioned).
        event.preventDefault();
        pressedOpen.current = true;
        root.startPress(event);
        ctx.setOpen(true, "content");
      })}
      onClick={composeEventHandlers(onClick, () => {
        if (spaceDown.current) {
          spaceDown.current = false;
          return;
        }
        if (pressedOpen.current) {
          pressedOpen.current = false;
          return;
        }
        if (ctx.open) root.closeAll("trigger", "none");
        else ctx.setOpen(true, "content");
      })}
      onKeyDown={composeEventHandlers(onKeyDown, (event: React.KeyboardEvent) => {
        if (disabled) return;
        if (event.key === "Enter" || event.key === " " || event.key === "ArrowDown") {
          event.preventDefault();
          if (event.key === " ") spaceDown.current = true;
          ctx.setOpen(true, "first");
        } else if (event.key === "ArrowUp") {
          event.preventDefault();
          ctx.setOpen(true, "last");
        }
      })}
      onBlur={composeEventHandlers(onBlur, () => {
        spaceDown.current = false;
      })}
      {...props}
    />
  );
}

/* -------------------------------------------------------------------------------------------------
 * Content
 * -----------------------------------------------------------------------------------------------*/

export type MenuContentSlot = "panel";

export type MenuContentProps = Omit<React.ComponentProps<"div">, "dir"> & {
  /** Default "bottom" (submenus: "end"). */
  side?: FloatingSide;
  /** Default "start". */
  align?: FloatingAlign;
  /** px from the trigger. Default 4. */
  sideOffset?: number;
  collisionPadding?: number;
  /** Portal target. Default document.body. */
  container?: HTMLElement | null;
  /** Sheet presentation: heading shown above the items (the menu stays named by its trigger). */
  sheetTitle?: React.ReactNode;
  /** Accessible name when there is no trigger to label the menu (context menus). */
  "aria-label"?: string;
  /** Rendered above the items, outside ole="menu": put a MenuSearch here. */
  header?: React.ReactNode;
  /** data-slot of the ole="menu" element (families pass their own). Default "menu-content". */
  "data-slot"?: string;
  classNames?: SlotClassNames<MenuContentSlot>;
};

/**
 * The menu surface: `role="menu"`, positioned with FloatingPanel (flip / shift / size, RTL,
 * layer stack) or, with `presentation="sheet"`, a modal bottom sheet.
 */
export function MenuContent({
  side = "bottom",
  align = "start",
  sideOffset = 4,
  collisionPadding,
  container,
  sheetTitle,
  classNames,
  ...props
}: MenuContentProps) {
  const ctx = useMenu("MenuContent");
  const root = useMenuRoot("MenuContent");
  if (root.presentation === "sheet") {
    return (
      <MenuSheet container={container} title={sheetTitle} className={classNames?.panel}>
        <MenuContentInner {...props} />
      </MenuSheet>
    );
  }
  return (
    <FloatingPanel
      open={ctx.open}
      anchor={ctx.anchor}
      onOpenChange={(next, reason) => {
        if (next) return;
        root.closeAll(reason, reason === "escape" ? "return" : "none");
      }}
      side={side}
      align={align}
      offset={sideOffset}
      collisionPadding={collisionPadding}
      container={container}
      dir={root.dir}
      layer="popover"
      focusOutDismiss
      returnFocus={false}
      insideElements={[ctx.trigger]}
      className={classNames?.panel}
    >
      <MenuContentInner {...props} />
    </FloatingPanel>
  );
}

type MenuContentInnerProps = Omit<React.ComponentProps<"div">, "dir"> & {
  "aria-label"?: string;
  /** Rendered above the items, outside `role="menu"` (e.g. a MenuSearch). */
  header?: React.ReactNode;
  "data-slot"?: string;
};

function MenuContentInner({
  className,
  children,
  header,
  onKeyDown,
  onPointerMove,
  ref,
  "aria-label": ariaLabel,
  "data-slot": dataSlot = "menu-content",
  ...props
}: MenuContentInnerProps) {
  const ctx = useMenu("MenuContent");
  const root = useMenuRoot("MenuContent");
  const layer = useFloatingLayer();
  const [element, setElement] = React.useState<HTMLDivElement | null>(null);
  const [surface, setSurface] = React.useState<HTMLDivElement | null>(null);
  const { setContent } = ctx;
  const setNode = React.useCallback(
    (node: HTMLDivElement | null) => {
      setElement(node);
      setContent(node);
    },
    [setContent],
  );
  const mergedRef = useMergedRefs<HTMLDivElement>(ref, setNode);
  const [counter] = React.useState(createCounter);
  const [query, setQuery] = React.useState("");
  const [hasSearch, setHasSearch] = React.useState(false);
  const [status, setStatus] = React.useState({ message: "", assertive: false });
  const typeahead = React.useRef({ buffer: "", timer: 0 });
  React.useEffect(() => {
    const state = typeahead.current;
    return () => window.clearTimeout(state.timer);
  }, []);

  const ready = ctx.open && (layer?.isPositioned ?? true) && element !== null;
  const findSearch = React.useCallback(
    () => surface?.querySelector<HTMLElement>("[data-menu-search]") ?? null,
    [surface],
  );

  const applyFocus = React.useCallback(
    (mode: MenuOpenFocus) => {
      if (!element || mode === "none") return;
      const items = getMenuItems(element);
      if (mode === "first") {
        if (focusNode(findSearch() ?? items[0])) return;
      } else if (mode === "last") {
        if (focusNode(items[items.length - 1])) return;
      }
      focusNode(element);
    },
    [element, findSearch],
  );

  // Focus on open, once the panel is positioned (it is invisible and unfocusable before that).
  const openFocus = ctx.openFocus;
  React.useEffect(() => {
    if (!ready || !element) return;
    if (surface?.contains(document.activeElement) || element.contains(document.activeElement)) {
      return;
    }
    applyFocus(openFocus);
  }, [ready, element, surface, openFocus, applyFocus]);

  const announce = React.useCallback((message: string, assertive = false) => {
    setStatus({ message, assertive });
  }, []);

  const contentValue = React.useMemo<MenuContentContextValue>(
    () => ({
      element,
      counter,
      query,
      setQuery,
      hasSearch,
      setHasSearch,
      isTypingAhead: () => typeahead.current.buffer !== "",
      announce,
      focusPending: () => {
        if (element && document.activeElement === element) applyFocus(openFocus);
      },
    }),
    [element, counter, query, hasSearch, announce, applyFocus, openFocus],
  );

  const handleKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    const el = element;
    const target = event.target;
    // Keys from a nested (portalled) submenu bubble here through React: ignore them.
    if (!el || !surface || !(target instanceof HTMLElement) || !surface.contains(target)) return;
    const isSearch = target.hasAttribute("data-menu-search");
    const items = getMenuItems(el);
    const currentItem = target.closest<HTMLElement>("[data-menu-item]");
    const current = currentItem ? items.indexOf(currentItem) : -1;
    const rtl = root.dir === "rtl";
    const closeKey = rtl ? "ArrowRight" : "ArrowLeft";
    const openKey = rtl ? "ArrowLeft" : "ArrowRight";
    const move = (index: number) => {
      event.preventDefault();
      focusNode(items[index]);
    };

    switch (event.key) {
      case "ArrowDown": {
        if (items.length === 0) return event.preventDefault();
        if (current === -1) return move(0);
        if (current === items.length - 1) return root.loop ? move(0) : event.preventDefault();
        return move(current + 1);
      }
      case "ArrowUp": {
        if (items.length === 0 || isSearch) return event.preventDefault();
        if (current === 0 && hasSearch) {
          event.preventDefault();
          focusNode(findSearch());
          return;
        }
        if (current === -1) return move(items.length - 1);
        if (current === 0) return root.loop ? move(items.length - 1) : event.preventDefault();
        return move(current - 1);
      }
      case "Home":
      case "PageUp":
        if (isSearch || items.length === 0) return;
        return move(0);
      case "End":
      case "PageDown":
        if (isSearch || items.length === 0) return;
        return move(items.length - 1);
      case "Tab":
        // Sheet mode never gets here: its modal focus trap handles Tab first.
        event.preventDefault();
        root.closeAll("tab", event.shiftKey ? "previous" : "next");
        return;
      case "Enter":
        if (isSearch && items[0] && !event.nativeEvent.isComposing) {
          // Enter in the filter activates the first match.
          event.preventDefault();
          items[0].click();
        }
        return;
      default:
        break;
    }

    if (event.key === closeKey || event.key === openKey) {
      if (isSearch) return;
      if (event.key === closeKey && ctx.isSub && !ctx.inline) {
        event.preventDefault();
        ctx.setOpen(false);
        focusNode(ctx.trigger);
        return;
      }
      if (root.onArrowOut?.(event.key === openKey ? 1 : -1)) event.preventDefault();
      return;
    }

    // Typeahead (or, with a search box, typing goes to it).
    if (event.key.length !== 1 || event.ctrlKey || event.metaKey || event.altKey || isSearch) return;
    if (event.nativeEvent.isComposing) return;
    const state = typeahead.current;
    if (event.key === " " && state.buffer === "") return;
    if (hasSearch) {
      // Focus moves before the character is inserted, so it lands in the search box.
      focusNode(findSearch());
      return;
    }
    event.preventDefault();
    window.clearTimeout(state.timer);
    state.buffer += event.key.toLowerCase();
    state.timer = window.setTimeout(() => {
      state.buffer = "";
    }, TYPEAHEAD_RESET_MS);
    const index = findTypeaheadMatch(items.map(itemText), current, state.buffer);
    if (index !== -1) focusNode(items[index]);
  };

  const labelledBy = !ariaLabel && ctx.trigger ? ctx.trigger.id || undefined : undefined;
  const sheet = root.presentation === "sheet";

  return (
    <MenuContentContext.Provider value={contentValue}>
      <div
        ref={setSurface}
        dir={root.dir}
        data-slot={`${dataSlot}-surface`}
        data-state={ctx.open ? "open" : "closed"}
        className={cn(
          menuContentClassName,
          "flex flex-col",
          sheet && "max-h-none min-w-0 border-0 bg-transparent p-0 shadow-none",
          className,
        )}
        onKeyDown={composeEventHandlers(onKeyDown, handleKeyDown)}
        onPointerMove={composeEventHandlers(onPointerMove, (event: React.PointerEvent<HTMLDivElement>) => {
          root.trackPress(event.clientX, event.clientY);
        })}
      >
        {header}
        <div
          ref={mergedRef}
          id={ctx.contentId}
          role="menu"
          aria-orientation="vertical"
          aria-label={ariaLabel}
          aria-labelledby={labelledBy}
          tabIndex={-1}
          data-menu-content=""
          data-slot={dataSlot}
          data-state={ctx.open ? "open" : "closed"}
          data-presentation={root.presentation}
          className="min-h-0 flex-1 overflow-y-auto overscroll-contain outline-none"
          {...props}
        >
          {children}
        </div>
        {/* Outside the menu element: role=status is not an allowed child of role=menu. */}
        <div
          data-slot="menu-status"
          role={status.assertive ? "alert" : "status"}
          aria-live={status.assertive ? "assertive" : "polite"}
          className="sr-only"
        >
          {status.message}
        </div>
      </div>
    </MenuContentContext.Provider>
  );
}

/* -------------------------------------------------------------------------------------------------
 * Sheet presentation (mobile)
 * -----------------------------------------------------------------------------------------------*/

function MenuSheet({
  container,
  title,
  className,
  children,
}: {
  container?: HTMLElement | null;
  title?: React.ReactNode;
  className?: string;
  children: React.ReactNode;
}) {
  const ctx = useMenu("MenuContent");
  const root = useMenuRoot("MenuContent");
  const reduce = useReducedMotionConfig() ?? false;
  const [panel, setPanel] = React.useState<HTMLDivElement | null>(null);
  const [rootEl, setRootEl] = React.useState<HTMLDivElement | null>(null);
  useOverlay({
    open: ctx.open,
    onClose: () => root.closeAll("outside-press", "none"),
    element: panel,
    root: rootEl,
    modal: true,
    initialFocus: false,
    fallbackFocus: ctx.trigger,
    getInsideElements: () => [ctx.trigger],
  });
  const hidden = reduce ? { opacity: 0 } : { y: "100%" };
  const shown = reduce ? { opacity: 1 } : { y: 0 };
  return (
    <OverlayPortal container={container}>
      <AnimatePresence>
        {ctx.open ? (
          <div
            key="menu-sheet"
            ref={setRootEl}
            dir={root.dir}
            data-slot="menu-sheet"
            style={{ zIndex: zIndexVar("modal") }}
            className="fixed inset-0 flex items-end justify-center"
          >
            <motion.div
              aria-hidden="true"
              data-slot="menu-sheet-overlay"
              className="absolute inset-0 bg-foreground/40 dark:bg-background/70"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: duration.fast }}
            />
            <motion.div
              ref={setPanel}
              data-slot="menu-sheet-panel"
              className={cn(
                "relative flex max-h-[calc(var(--visual-viewport-height,100dvh)*0.85)] w-full flex-col rounded-t-xl border-t border-border bg-popover px-2 pt-2 pb-[calc(env(safe-area-inset-bottom)+0.5rem)] text-popover-foreground shadow-xl",
                className,
              )}
              initial={hidden}
              animate={shown}
              exit={hidden}
              transition={{ duration: reduce ? duration.fast : duration.base, ease: ease.out }}
            >
              <div aria-hidden="true" className="mx-auto mb-2 h-1.5 w-10 shrink-0 rounded-full bg-muted" />
              {title ? (
                <div
                  aria-hidden="true"
                  data-slot="menu-sheet-title"
                  className="px-2 pb-1 text-xs font-medium text-muted-foreground"
                >
                  {title}
                </div>
              ) : null}
              <div className="flex min-h-0 flex-col [&_[data-menu-item]]:min-h-11">
                <OverlayDepthProvider>{children}</OverlayDepthProvider>
              </div>
            </motion.div>
          </div>
        ) : null}
      </AnimatePresence>
    </OverlayPortal>
  );
}

/* -------------------------------------------------------------------------------------------------
 * Items
 * -----------------------------------------------------------------------------------------------*/

export type MenuItemVariant = "default" | "destructive";

/** Props given to `render` so a router `<Link>` can be the item element. */
export interface MenuItemRenderProps {
  ref: React.Ref<HTMLElement>;
  role: string;
  tabIndex: number;
  className: string;
  children: React.ReactNode;
  "aria-disabled"?: boolean;
  "aria-keyshortcuts"?: string;
  "aria-describedby"?: string;
  "data-slot": string;
  "data-menu-item": string;
  onClick: (event: React.MouseEvent<HTMLElement>) => void;
  onKeyDown: (event: React.KeyboardEvent<HTMLElement>) => void;
  onPointerMove: (event: React.PointerEvent<HTMLElement>) => void;
  onPointerLeave: (event: React.PointerEvent<HTMLElement>) => void;
  onPointerUp: (event: React.PointerEvent<HTMLElement>) => void;
}

export type MenuItemSlot = "icon" | "label" | "description" | "shortcut" | "indicator";

export type MenuItemProps = Omit<
  React.ComponentProps<"div">,
  "onSelect" | "role" | "ref" | "onClick" | "onKeyDown"
> & {
  ref?: React.Ref<HTMLElement>;
  disabled?: boolean;
  /**
   * Called on activation. Return a promise to run async work; with `awaitSelect` the item shows
   * a spinner and the menu stays open until it settles (errors show inline). Call
   * `event.preventDefault()` to keep the menu open.
   */
  onSelect?: (event: MenuSelectEvent) => unknown;
  /** Called when an async `onSelect` rejects. */
  onSelectError?: (error: unknown) => void;
  /** Keep the menu open while an async onSelect runs. Default false. */
  awaitSelect?: boolean;
  /** Close the whole menu after activation. Default true. */
  closeOnSelect?: boolean;
  variant?: MenuItemVariant;
  icon?: React.ReactNode;
  /** Secondary text (exposed as aria-describedby, not part of the name). */
  description?: React.ReactNode;
  /** A combo ("Mod+S") shown with the platform's symbols and exposed as aria-keyshortcuts. */
  shortcut?: string;
  /** Text for typeahead and filtering when the label isn't plain text. */
  textValue?: string;
  /** Indent to line up with items that have an icon / indicator. */
  inset?: boolean;
  /** Link item: renders a real `<a href>` (role menuitem). */
  href?: string;
  target?: string;
  rel?: string;
  /** Render your own element (e.g. a router Link): spread the props onto it. */
  render?: (props: MenuItemRenderProps) => React.ReactNode;
  /** data-slot (families pass their own name). Default "menu-item". */
  "data-slot"?: string;
  classNames?: SlotClassNames<MenuItemSlot>;
  /** Internal: role override and the indicator for checkbox / radio items. */
  role?: "menuitem" | "menuitemcheckbox" | "menuitemradio";
  "aria-checked"?: boolean | "mixed";
  indicator?: React.ReactNode;
  /** Internal: end-side content (submenu chevron). */
  trailing?: React.ReactNode;
  /** Internal: state attribute (sub triggers pass open / closed). */
  "data-state"?: string;
  onClick?: (event: React.MouseEvent<HTMLElement>) => void;
  onKeyDown?: (event: React.KeyboardEvent<HTMLElement>) => void;
};

function textFromChildren(children: React.ReactNode): string | undefined {
  if (typeof children === "string" || typeof children === "number") return String(children);
  return undefined;
}

/** True when an item should be shown for the content's filter query. */
export function matchesMenuQuery(text: string | undefined, query: string) {
  if (!query.trim()) return true;
  if (text === undefined) return true;
  return text.toLowerCase().includes(query.trim().toLowerCase());
}

/**
 * A menu item (`role="menuitem"`). Disabled items stay focusable and announced
 * (`aria-disabled`) but never activate. Pointer hover moves real focus to the item.
 */
export function MenuItem({
  disabled = false,
  onSelect,
  onSelectError,
  awaitSelect = false,
  closeOnSelect = true,
  variant = "default",
  icon,
  description,
  shortcut,
  textValue,
  inset = false,
  href,
  target,
  rel,
  render,
  role = "menuitem",
  indicator,
  trailing,
  classNames,
  className,
  children,
  ref,
  onClick,
  onKeyDown,
  onPointerMove,
  onPointerLeave,
  onPointerUp,
  "data-slot": dataSlot = "menu-item",
  "data-state": dataState,
  "aria-checked": ariaChecked,
  ...props
}: MenuItemProps) {
  const ctx = useMenu("MenuItem");
  const root = useMenuRoot("MenuItem");
  const content = React.useContext(MenuContentContext);
  const platform = useHotkeyPlatform();
  const descriptionId = `${React.useId()}-description`;
  const [state, setState] = React.useState<{ status: "idle" | "pending" | "error"; error?: string }>(
    { status: "idle" },
  );
  const alive = React.useRef(true);
  React.useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);
  const [shortcutFromChild, setShortcutFromChild] = React.useState<string | null>(null);

  const counter = content?.counter;
  const countRef = React.useCallback(
    (node: HTMLElement | null) => {
      if (!node || !counter) return;
      return counter.add();
    },
    [counter],
  );
  const mergedRef = useMergedRefs<HTMLElement>(ref, countRef);

  const text = textValue ?? textFromChildren(children);
  const visible = matchesMenuQuery(text, content?.query ?? "");
  const pending = state.status === "pending";

  const activate = (nativeEvent: Event, element: HTMLElement) => {
    if (disabled || pending) return;
    let prevented = false;
    const selectEvent: MenuSelectEvent = {
      preventDefault: () => {
        prevented = true;
      },
      get defaultPrevented() {
        return prevented;
      },
      nativeEvent,
      target: element,
    };
    const result = onSelect?.(selectEvent);
    if (isPromiseLike(result)) {
      if (awaitSelect) {
        setState({ status: "pending" });
        result.then(
          () => {
            if (!alive.current) return;
            setState({ status: "idle" });
            if (closeOnSelect && !prevented) root.closeAll("select", "return");
          },
          (error: unknown) => {
            if (!alive.current) return;
            const message = error instanceof Error ? error.message : "Something went wrong.";
            setState({ status: "error", error: message });
            content?.announce(message, true);
            onSelectError?.(error);
          },
        );
        return;
      }
      if (onSelectError) Promise.resolve(result).catch(onSelectError);
    }
    if (closeOnSelect && !prevented) root.closeAll("select", "return");
  };

  const inGrace = (event: React.PointerEvent) => {
    const grace = ctx.getGrace();
    if (!grace) return false;
    return isPointInPolygon(
      { x: event.clientX, y: event.clientY },
      getSafePolygon(grace.exit, grace.surface),
    );
  };

  const handlers = {
    onClick: (event: React.MouseEvent<HTMLElement>) => {
      onClick?.(event);
      if (event.defaultPrevented) return;
      if (disabled || pending) {
        event.preventDefault();
        return;
      }
      activate(event.nativeEvent, event.currentTarget);
    },
    onKeyDown: (event: React.KeyboardEvent<HTMLElement>) => {
      onKeyDown?.(event);
      if (event.defaultPrevented || event.target !== event.currentTarget) return;
      const isLink = event.currentTarget instanceof HTMLAnchorElement;
      if (event.key === "Enter") {
        // Links follow natively (Enter fires their click); everything else activates here.
        if (isLink && !disabled) return;
        event.preventDefault();
        activate(event.nativeEvent, event.currentTarget);
      } else if (event.key === " ") {
        if (content?.isTypingAhead()) return;
        event.preventDefault();
        if (isLink && !disabled) event.currentTarget.click();
        else activate(event.nativeEvent, event.currentTarget);
      }
    },
    onPointerMove: (event: React.PointerEvent<HTMLElement>) => {
      onPointerMove?.(event);
      if (event.defaultPrevented || event.pointerType === "touch") return;
      if (inGrace(event)) return;
      ctx.setGrace(null);
      if (document.activeElement !== event.currentTarget) focusNode(event.currentTarget);
    },
    onPointerLeave: (event: React.PointerEvent<HTMLElement>) => {
      onPointerLeave?.(event);
      if (event.defaultPrevented || event.pointerType === "touch") return;
      if (ctx.getGrace()) return;
      if (document.activeElement === event.currentTarget && content?.element) {
        content.element.focus({ preventScroll: true });
      }
    },
    onPointerUp: (event: React.PointerEvent<HTMLElement>) => {
      onPointerUp?.(event);
      if (event.defaultPrevented) return;
      const press = root.getPress();
      // Press-drag-release: the release that opened the menu (no movement) is ignored.
      if (!root.pressDragRelease || !press || !press.moved || event.button !== 0) return;
      root.clearPress();
      activate(event.nativeEvent, event.currentTarget);
    },
  };

  const shortcutCombo = shortcut ?? shortcutFromChild ?? undefined;
  const itemClassName = cn(menuItemClassName, inset && "ps-8", className);

  const body = (
    <>
      {indicator !== undefined ? (
        <span
          aria-hidden="true"
          data-slot="menu-item-indicator"
          className={cn("flex size-4 shrink-0 items-center justify-center", classNames?.indicator)}
        >
          {indicator}
        </span>
      ) : icon ? (
        <span
          aria-hidden="true"
          data-slot="menu-item-icon"
          className={cn("flex shrink-0 items-center text-muted-foreground", classNames?.icon)}
        >
          {icon}
        </span>
      ) : null}
      <span className="flex min-w-0 flex-1 flex-col">
        <span
          data-menu-item-label=""
          data-slot="menu-item-label"
          className={cn("truncate", classNames?.label)}
        >
          {children}
        </span>
        {description ? (
          <span
            id={descriptionId}
            aria-hidden="true"
            data-slot="menu-item-description"
            className={cn("text-xs text-muted-foreground", classNames?.description)}
          >
            {description}
          </span>
        ) : null}
        {state.status === "error" ? (
          <span
            data-slot="menu-item-error"
            aria-hidden="true"
            className="text-xs text-destructive"
          >
            {state.error}
          </span>
        ) : null}
      </span>
      {pending ? (
        <LoaderCircle
          aria-hidden="true"
          data-slot="menu-item-spinner"
          className="animate-spin text-muted-foreground motion-reduce:animate-none"
        />
      ) : shortcutCombo ? (
        <MenuShortcutText keys={shortcutCombo} platform={platform} className={classNames?.shortcut} />
      ) : null}
      {trailing}
    </>
  );

  const common = {
    role,
    tabIndex: -1,
    "aria-disabled": disabled || pending || undefined,
    "aria-busy": pending || undefined,
    "aria-checked": ariaChecked,
    "aria-keyshortcuts": shortcutCombo ? ariaKeyShortcuts(shortcutCombo, platform) : undefined,
    "aria-describedby": description ? descriptionId : undefined,
    "data-menu-item": "",
    "data-slot": dataSlot,
    "data-variant": variant,
    "data-disabled": dataAttr(disabled),
    "data-state": state.status === "idle" ? dataState : state.status,
    "data-text-value": text,
  };

  if (!visible) return null;

  const itemContext = (
    <MenuItemContext.Provider value={setShortcutFromChild}>{body}</MenuItemContext.Provider>
  );

  if (render) {
    return (
      <>
        {render({
          ...common,
          ref: mergedRef,
          className: itemClassName,
          children: itemContext,
          ...handlers,
        } as MenuItemRenderProps)}
      </>
    );
  }
  if (href !== undefined) {
    return (
      <a
        {...(props as React.ComponentProps<"a">)}
        {...common}
        ref={mergedRef as React.Ref<HTMLAnchorElement>}
        href={disabled ? undefined : href}
        target={target}
        rel={rel}
        className={itemClassName}
        {...handlers}
      >
        {itemContext}
      </a>
    );
  }
  return (
    <div
      {...props}
      {...common}
      ref={mergedRef as React.Ref<HTMLDivElement>}
      className={itemClassName}
      {...handlers}
    >
      {itemContext}
    </div>
  );
}


/* -------------------------------------------------------------------------------------------------
 * Shortcut
 * -----------------------------------------------------------------------------------------------*/

function MenuShortcutText({
  keys,
  platform,
  className,
  ...props
}: Omit<React.ComponentProps<"kbd">, "children"> & {
  keys: string;
  platform: ReturnType<typeof useHotkeyPlatform>;
}) {
  return (
    <kbd
      aria-hidden="true"
      data-slot="menu-shortcut"
      className={cn(
        "ms-auto ps-4 font-sans text-xs tracking-widest text-muted-foreground",
        className,
      )}
      {...props}
    >
      {formatHotkey(keys, platform).text}
    </kbd>
  );
}

export type MenuShortcutProps = Omit<React.ComponentProps<"kbd">, "children"> & {
  /** A combo ("Mod+S"): formatted per platform; the item gets `aria-keyshortcuts`. */
  keys: string;
  "data-slot"?: string;
};

/**
 * The shortcut hint on an item (visual only, `aria-hidden`): the item exposes it as
 * `aria-keyshortcuts` instead, so it isn't read as part of the item's name. Use the item's
 * `shortcut` prop, or this part inside an item's children. Shortcuts only *work* if you also
 * register them (useHotkeys / useMenuShortcuts).
 */
export function MenuShortcut({ keys, ...props }: MenuShortcutProps) {
  const register = React.useContext(MenuItemContext);
  const platform = useHotkeyPlatform();
  React.useEffect(() => {
    if (!register) return;
    register(keys);
    return () => register(null);
  }, [register, keys]);
  return <MenuShortcutText keys={keys} platform={platform} {...props} />;
}

export interface MenuShortcutEntry {
  shortcut?: string;
  disabled?: boolean;
  onSelect: () => void;
}

/**
 * Make menu shortcuts work while the menu is closed (opt-in): registers every entry's
 * `shortcut` with useHotkeys (global, ignores typing in inputs).
 */
export function useMenuShortcuts(entries: readonly MenuShortcutEntry[], enabled = true) {
  const active = entries.filter((e) => e.shortcut && !e.disabled);
  const combos = active.map((e) => e.shortcut as string);
  const latest = React.useRef(active);
  React.useEffect(() => {
    latest.current = active;
  });
  useHotkeys(
    combos,
    (_event, combo) => {
      latest.current.find((e) => e.shortcut === combo)?.onSelect();
    },
    { enabled: enabled && combos.length > 0, description: "menu shortcut" },
  );
}

/* -------------------------------------------------------------------------------------------------
 * Checkbox / radio items
 * -----------------------------------------------------------------------------------------------*/

export type MenuCheckedState = boolean | "indeterminate";

export type MenuCheckboxItemProps = Omit<MenuItemProps, "role" | "aria-checked" | "indicator"> & {
  checked?: MenuCheckedState;
  defaultChecked?: MenuCheckedState;
  onCheckedChange?: (checked: boolean) => void;
};

/** `role="menuitemcheckbox"` with `aria-checked` (true / false / mixed). */
export function MenuCheckboxItem({
  checked: checkedProp,
  defaultChecked = false,
  onCheckedChange,
  onSelect,
  "data-slot": dataSlot = "menu-checkbox-item",
  ...props
}: MenuCheckboxItemProps) {
  const [checked, setChecked] = useControllableState<MenuCheckedState>({
    value: checkedProp,
    defaultValue: defaultChecked,
    onChange: onCheckedChange as ((value: MenuCheckedState) => void) | undefined,
  });
  return (
    <MenuItem
      {...props}
      data-slot={dataSlot}
      role="menuitemcheckbox"
      aria-checked={checked === "indeterminate" ? "mixed" : checked}
      indicator={
        checked === "indeterminate" ? (
          <span className="h-0.5 w-2.5 rounded-full bg-current" />
        ) : checked ? (
          <Check />
        ) : null
      }
      onSelect={(event) => {
        setChecked(checked === true ? false : true);
        return onSelect?.(event);
      }}
    />
  );
}

interface RadioGroupContextValue {
  value: string | null;
  setValue: (value: string) => void;
}

const MenuRadioGroupContext = React.createContext<RadioGroupContextValue | null>(null);

export type MenuRadioGroupProps = Omit<React.ComponentProps<"div">, "defaultValue"> & {
  value?: string | null;
  defaultValue?: string | null;
  onValueChange?: (value: string) => void;
  "data-slot"?: string;
};

/** `role="group"` of radio items; one value (controlled or uncontrolled). */
export function MenuRadioGroup({
  value: valueProp,
  defaultValue = null,
  onValueChange,
  "data-slot": dataSlot = "menu-radio-group",
  children,
  ...props
}: MenuRadioGroupProps) {
  const [value, setValue] = useControllableState<string | null>({
    value: valueProp,
    defaultValue,
    onChange: onValueChange as ((value: string | null) => void) | undefined,
  });
  const ctx = React.useMemo<RadioGroupContextValue>(
    () => ({ value, setValue: (next) => setValue(next) }),
    [value, setValue],
  );
  return (
    <MenuGroup data-slot={dataSlot} {...props}>
      <MenuRadioGroupContext.Provider value={ctx}>{children}</MenuRadioGroupContext.Provider>
    </MenuGroup>
  );
}

export type MenuRadioItemProps = Omit<MenuItemProps, "role" | "aria-checked" | "indicator"> & {
  value: string;
};

/** `role="menuitemradio"` with `aria-checked`, inside a MenuRadioGroup. */
export function MenuRadioItem({
  value,
  onSelect,
  "data-slot": dataSlot = "menu-radio-item",
  ...props
}: MenuRadioItemProps) {
  const group = React.useContext(MenuRadioGroupContext);
  if (!group) throw new Error("<MenuRadioItem> must be used inside a radio group.");
  const checked = group.value === value;
  return (
    <MenuItem
      {...props}
      data-slot={dataSlot}
      role="menuitemradio"
      aria-checked={checked}
      indicator={checked ? <Circle className="size-2 fill-current" /> : null}
      onSelect={(event) => {
        group.setValue(value);
        return onSelect?.(event);
      }}
    />
  );
}

/* -------------------------------------------------------------------------------------------------
 * Group / label / separator
 * -----------------------------------------------------------------------------------------------*/

const MenuGroupContext = React.createContext<((id: string | null) => void) | null>(null);

export type MenuGroupProps = React.ComponentProps<"div"> & { "data-slot"?: string };

/** `role="group"`, named by a MenuLabel inside it. */
export function MenuGroup({
  "data-slot": dataSlot = "menu-group",
  children,
  ...props
}: MenuGroupProps) {
  const [labelId, setLabelId] = React.useState<string | null>(null);
  return (
    <div
      role="group"
      aria-labelledby={props["aria-label"] ? undefined : (labelId ?? undefined)}
      data-slot={dataSlot}
      {...props}
    >
      <MenuGroupContext.Provider value={setLabelId}>{children}</MenuGroupContext.Provider>
    </div>
  );
}

export type MenuLabelProps = React.ComponentProps<"div"> & {
  inset?: boolean;
  "data-slot"?: string;
};

/** A heading for a group of items (names the surrounding MenuGroup). Not focusable. */
export function MenuLabel({
  inset = false,
  className,
  id: idProp,
  "data-slot": dataSlot = "menu-label",
  ...props
}: MenuLabelProps) {
  const register = React.useContext(MenuGroupContext);
  const generated = React.useId();
  const id = idProp ?? generated;
  React.useEffect(() => {
    if (!register) return;
    register(id);
    return () => register(null);
  }, [register, id]);
  return (
    <div
      id={id}
      data-slot={dataSlot}
      className={cn(
        "px-2 py-1.5 text-xs font-semibold text-muted-foreground",
        inset && "ps-8",
        className,
      )}
      {...props}
    />
  );
}

export type MenuSeparatorProps = React.ComponentProps<"div"> & { "data-slot"?: string };

export function MenuSeparator({
  className,
  "data-slot": dataSlot = "menu-separator",
  ...props
}: MenuSeparatorProps) {
  return (
    <div
      role="separator"
      aria-orientation="horizontal"
      data-slot={dataSlot}
      className={cn("-mx-(--menu-padding) my-1 h-px bg-border", className)}
      {...props}
    />
  );
}

/* -------------------------------------------------------------------------------------------------
 * Submenus
 * -----------------------------------------------------------------------------------------------*/

export interface MenuSubProps {
  open?: boolean;
  defaultOpen?: boolean;
  onOpenChange?: (open: boolean) => void;
  children?: React.ReactNode;
}

/** A submenu: MenuSubTrigger + MenuSubContent. Closes with its parent. */
export function MenuSub({
  open: openProp,
  defaultOpen = false,
  onOpenChange,
  children,
}: MenuSubProps) {
  const parent = useMenu("MenuSub");
  const root = useMenuRoot("MenuSub");
  const [ownOpen, setOwnOpen] = useControllableState({
    value: openProp,
    defaultValue: defaultOpen,
    onChange: onOpenChange,
  });
  const [openFocus, setOpenFocus] = React.useState<MenuOpenFocus>("none");
  const [trigger, setTrigger] = React.useState<HTMLElement | null>(null);
  const [content, setContent] = React.useState<HTMLElement | null>(null);
  const baseId = React.useId();
  const helpers = useMenuNodeHelpers();
  const open = ownOpen && parent.open;

  // The parent closed: reset, so reopening the parent doesn't reopen this submenu.
  React.useEffect(() => {
    if (!parent.open && ownOpen && openProp === undefined) setOwnOpen(false);
  }, [parent.open, ownOpen, openProp, setOwnOpen]);

  const setOpen = React.useCallback(
    (next: boolean, focus: MenuOpenFocus = "none") => {
      if (next) setOpenFocus(focus);
      setOwnOpen(next);
    },
    [setOwnOpen],
  );

  const value = React.useMemo<MenuContextValue>(
    () => ({
      open,
      setOpen,
      openFocus,
      anchor: trigger,
      trigger,
      setTrigger,
      contentId: `${baseId}-submenu`,
      triggerId: `${baseId}-subtrigger`,
      content,
      setContent,
      isSub: true,
      inline: root.presentation === "sheet",
      parent,
      ...helpers,
    }),
    [open, setOpen, openFocus, trigger, baseId, content, root.presentation, parent, helpers],
  );
  return <MenuContext.Provider value={value}>{children}</MenuContext.Provider>;
}

export type MenuSubTriggerProps = Omit<
  MenuItemProps,
  "role" | "onSelect" | "closeOnSelect" | "awaitSelect" | "href" | "render" | "shortcut"
>;

/**
 * The item that opens a submenu: `aria-haspopup="menu"`, `aria-expanded`. Opens on → (← in
 * RTL), Enter, Space, click, or hover after `submenuOpenDelay`. Leaving it towards the submenu
 * arms a safe triangle so diagonal moves don't switch to a sibling.
 */
export function MenuSubTrigger({
  disabled = false,
  onPointerMove,
  onPointerLeave,
  onKeyDown,
  "data-slot": dataSlot = "menu-sub-trigger",
  ref,
  ...props
}: MenuSubTriggerProps) {
  const sub = useMenu("MenuSubTrigger");
  const root = useMenuRoot("MenuSubTrigger");
  const parent = sub.parent;
  if (!parent) throw new Error("<MenuSubTrigger> must be used inside <MenuSub>.");
  const mergedRef = useMergedRefs<HTMLElement>(ref, sub.setTrigger);
  const rtl = root.dir === "rtl";
  const openKey = rtl ? "ArrowLeft" : "ArrowRight";

  const clearTimer = () => parent.cancelSubOpen();

  return (
    // The trigger is an item of the PARENT menu: render it with the parent's context.
    <MenuContext.Provider value={parent}>
      <MenuItem
        {...props}
        ref={mergedRef}
        id={sub.triggerId}
        disabled={disabled}
        data-slot={dataSlot}
        // Sheet mode: the submenu expands in place (a disclosure), not a popup.
        aria-haspopup={sub.inline ? undefined : "menu"}
        aria-expanded={sub.open}
        aria-controls={sub.open ? sub.contentId : undefined}
        data-state={sub.open ? "open" : "closed"}
        closeOnSelect={false}
        trailing={
          <ChevronRight
            aria-hidden="true"
            data-slot="menu-sub-chevron"
            className={cn(
              "ms-auto text-muted-foreground rtl:-scale-x-100",
              sub.inline && (sub.open ? "rotate-90 rtl:-rotate-90" : ""),
            )}
          />
        }
        onSelect={(event) => {
          event.preventDefault();
          if (disabled) return;
          clearTimer();
          if (sub.inline && sub.open) {
            sub.setOpen(false);
            return;
          }
          const keyboard = event.nativeEvent instanceof KeyboardEvent;
          sub.setOpen(true, keyboard ? "first" : "none");
        }}
        onKeyDown={(event) => {
          onKeyDown?.(event);
          if (event.defaultPrevented || disabled) return;
          if (event.key === openKey) {
            event.preventDefault();
            clearTimer();
            sub.setOpen(true, "first");
          }
        }}
        onPointerMove={(event) => {
          onPointerMove?.(event);
          if (event.defaultPrevented || event.pointerType === "touch" || disabled) return;
          if (sub.inline) return;
          parent.setGrace(null);
          if (sub.open) {
            clearTimer();
            return;
          }
          if (parent.hasPendingSubOpen()) return;
          parent.scheduleSubOpen(() => sub.setOpen(true, "none"), root.submenuOpenDelay);
        }}
        onPointerLeave={(event) => {
          onPointerLeave?.(event);
          if (event.pointerType === "touch" || sub.inline) return;
          clearTimer();
          const surface = sub.content;
          if (sub.open && surface) {
            parent.setGrace({
              exit: { x: event.clientX, y: event.clientY },
              surface: toBox(surface.getBoundingClientRect()),
              expires: Date.now() + GRACE_MS,
            });
          }
        }}
      />
    </MenuContext.Provider>
  );
}

export type MenuSubContentProps = Omit<MenuContentProps, "sheetTitle">;

/** The submenu surface: opens beside its trigger (`end` side, flips near the viewport edge). */
export function MenuSubContent({
  side = "end",
  align = "start",
  sideOffset = 2,
  collisionPadding,
  container,
  classNames,
  className,
  children,
  ...props
}: MenuSubContentProps) {
  const sub = useMenu("MenuSubContent");
  const root = useMenuRoot("MenuSubContent");
  if (sub.inline) {
    return <MenuInlineSub className={className}>{children}</MenuInlineSub>;
  }
  return (
    <FloatingPanel
      open={sub.open}
      anchor={sub.trigger}
      onOpenChange={(next, reason) => {
        if (next) return;
        sub.setOpen(false);
        if (reason === "escape") focusNode(sub.trigger);
      }}
      side={side}
      align={align}
      offset={sideOffset}
      collisionPadding={collisionPadding}
      container={container}
      dir={root.dir}
      layer="popover"
      focusOutDismiss
      returnFocus={false}
      insideElements={[sub.trigger]}
      className={classNames?.panel}
      onPointerEnter={() => {
        sub.parent?.setGrace(null);
        sub.parent?.cancelSubOpen();
      }}
    >
      <MenuContentInner className={className} {...props}>
        {children}
      </MenuContentInner>
    </FloatingPanel>
  );
}

/** Sheet mode: a submenu expands in place as a labelled group (no flyouts on small screens). */
function MenuInlineSub({ className, children }: { className?: string; children: React.ReactNode }) {
  const sub = useMenu("MenuSubContent");
  const root = useMenuRoot("MenuSubContent");
  const closeKey = root.dir === "rtl" ? "ArrowRight" : "ArrowLeft";
  const [element, setElement] = React.useState<HTMLDivElement | null>(null);
  const openFocus = sub.openFocus;
  React.useEffect(() => {
    if (!sub.open || !element || openFocus !== "first") return;
    const first = element.querySelector<HTMLElement>("[data-menu-item]");
    focusNode(first);
  }, [sub.open, element, openFocus]);
  if (!sub.open) return null;
  return (
    <div
      ref={setElement}
      id={sub.contentId}
      role="group"
      aria-labelledby={sub.triggerId}
      data-slot="menu-sub-group"
      className={cn("ms-3 border-s border-border ps-1", className)}
      onKeyDown={(event) => {
        if (event.key !== closeKey || event.defaultPrevented) return;
        event.preventDefault();
        event.stopPropagation();
        sub.setOpen(false);
        focusNode(sub.trigger);
      }}
    >
      {children}
    </div>
  );
}

/* -------------------------------------------------------------------------------------------------
 * Search / empty / async
 * -----------------------------------------------------------------------------------------------*/

export type MenuSearchProps = Omit<React.ComponentProps<"input">, "value" | "onChange"> & {
  value?: string;
  onValueChange?: (value: string) => void;
  "data-slot"?: string;
};

/**
 * A filter box at the top of a long menu. Items whose text doesn't match are hidden; ↓ moves to
 * the first item, ↑ from the first item comes back, Enter activates the first match, Esc clears
 * the text first (then closes). Typing on an item continues in the box.
 */
export function MenuSearch({
  value: valueProp,
  onValueChange,
  className,
  placeholder = "Filter…",
  onKeyDown,
  "aria-label": ariaLabel = "Filter items",
  "data-slot": dataSlot = "menu-search",
  ...props
}: MenuSearchProps) {
  const content = React.useContext(MenuContentContext);
  if (!content) throw new Error("<MenuSearch> must be used inside menu content.");
  const { setHasSearch, setQuery } = content;
  React.useEffect(() => {
    setHasSearch(true);
    return () => setHasSearch(false);
  }, [setHasSearch]);
  const value = valueProp ?? content.query;
  React.useEffect(() => {
    if (valueProp !== undefined) setQuery(valueProp);
  }, [valueProp, setQuery]);
  const count = React.useSyncExternalStore(
    content.counter.subscribe,
    content.counter.getCount,
    content.counter.getCount,
  );
  const { announce } = content;
  React.useEffect(() => {
    if (!value) return;
    const timer = window.setTimeout(
      () => announce(count === 0 ? "No results" : `${count} result${count === 1 ? "" : "s"}`),
      400,
    );
    return () => window.clearTimeout(timer);
  }, [value, count, announce]);

  return (
    <div className="p-1 pb-1.5" data-slot={`${dataSlot}-wrapper`}>
      <input
        type="text"
        role="searchbox"
        autoComplete="off"
        spellCheck={false}
        data-menu-search=""
        data-slot={dataSlot}
        aria-label={ariaLabel}
        aria-controls={content.element?.id}
        placeholder={placeholder}
        value={value}
        onChange={(event) => {
          setQuery(event.target.value);
          onValueChange?.(event.target.value);
        }}
        onKeyDown={composeEventHandlers(onKeyDown, (event: React.KeyboardEvent<HTMLInputElement>) => {
          if (event.key === "Escape" && value !== "" && !event.nativeEvent.isComposing) {
            // Clearing first: the layer stack ignores a prevented Escape.
            event.preventDefault();
            setQuery("");
            onValueChange?.("");
          }
        })}
        className={cn(
          "h-8 w-full min-w-0 rounded-sm border border-input bg-background px-2 text-sm text-foreground outline-none placeholder:text-muted-foreground focus-visible:ring-2 focus-visible:ring-ring",
          className,
        )}
        {...props}
      />
    </div>
  );
}

export type MenuEmptyProps = Omit<React.ComponentProps<"div">, "role"> & { "data-slot"?: string };

/**
 * Shown when a filter hides every item. Rendered as a disabled item so the menu always has an
 * item to land on (and the empty state is announced).
 */
export function MenuEmpty({
  children = "No results",
  className,
  "data-slot": dataSlot = "menu-empty",
  ...props
}: MenuEmptyProps) {
  const content = React.useContext(MenuContentContext);
  if (!content) throw new Error("<MenuEmpty> must be used inside menu content.");
  const count = React.useSyncExternalStore(
    content.counter.subscribe,
    content.counter.getCount,
    content.counter.getCount,
  );
  if (count > 0) return null;
  return (
    <div
      role="menuitem"
      aria-disabled="true"
      tabIndex={-1}
      data-menu-item=""
      data-disabled=""
      data-slot={dataSlot}
      className={cn(
        "flex min-h-(--menu-item-height) items-center justify-center px-2 py-4 text-sm text-muted-foreground outline-none [--menu-item-height:2rem] focus:bg-accent/60",
        className,
      )}
      {...props}
    >
      {children}
    </div>
  );
}

export type MenuAsyncStatus = "loading" | "success" | "error";

export interface MenuAsyncProps<T> {
  /** Called on open (content mount) and on Retry. Aborted on close. */
  load: (signal: AbortSignal) => Promise<T>;
  children: (data: T) => React.ReactNode;
  /** Skeleton rows while loading. Default 3. */
  skeletonRows?: number;
  /** Shown when `isEmpty(data)` (default: an empty array). */
  empty?: React.ReactNode;
  isEmpty?: (data: T) => boolean;
  /** Error description (default: the error message). */
  errorMessage?: (error: unknown) => string;
  retryLabel?: string;
  /** Called when the status changes (e.g. to toast errors). */
  onStatusChange?: (status: MenuAsyncStatus) => void;
}

/**
 * Items that load when the menu opens: skeleton rows (`aria-busy` on the menu), an error item
 * with Retry (keeps the menu open), or an empty item. The request is aborted on close and a
 * stale result is ignored. Focus moves to the first item once they arrive (keyboard open).
 */
export function MenuAsync<T>({
  load,
  children,
  skeletonRows = 3,
  empty = "Nothing here",
  isEmpty = (data) => Array.isArray(data) && data.length === 0,
  errorMessage = (error) => (error instanceof Error ? error.message : "Couldn't load items."),
  retryLabel = "Retry",
  onStatusChange,
}: MenuAsyncProps<T>) {
  const content = React.useContext(MenuContentContext);
  const [attempt, setAttempt] = React.useState(0);
  const [result, setResult] = React.useState<{
    attempt: number;
    status: "success" | "error";
    data?: T;
    error?: unknown;
  } | null>(null);
  const latest = React.useRef({ load, onStatusChange });
  React.useEffect(() => {
    latest.current = { load, onStatusChange };
  });

  React.useEffect(() => {
    const controller = new AbortController();
    let active = true;
    latest.current.onStatusChange?.("loading");
    latest.current.load(controller.signal).then(
      (data) => {
        if (!active) return;
        setResult({ attempt, status: "success", data });
        latest.current.onStatusChange?.("success");
      },
      (error: unknown) => {
        if (!active) return;
        setResult({ attempt, status: "error", error });
        latest.current.onStatusChange?.("error");
      },
    );
    return () => {
      active = false;
      controller.abort();
    };
  }, [attempt]);

  const current = result && result.attempt === attempt ? result : null;
  const status: MenuAsyncStatus = current ? current.status : "loading";
  const element = content?.element ?? null;
  const announce = content?.announce;
  const focusPending = content?.focusPending;
  const message = current?.status === "error" ? errorMessage(current.error) : null;

  React.useEffect(() => {
    if (!element) return;
    if (status === "loading") element.setAttribute("aria-busy", "true");
    else element.removeAttribute("aria-busy");
    return () => element.removeAttribute("aria-busy");
  }, [element, status]);

  React.useEffect(() => {
    if (status === "loading") announce?.("Loading…");
    else if (status === "error" && message) announce?.(message, true);
    else if (status === "success") {
      announce?.("");
      focusPending?.();
    }
  }, [status, message, announce, focusPending]);

  if (status === "loading") {
    const rows = Math.min(Math.max(Math.round(Number.isFinite(skeletonRows) ? skeletonRows : 3), 1), 8);
    return (
      <div aria-hidden="true" data-slot="menu-skeleton" className="flex flex-col gap-1 py-0.5">
        {Array.from({ length: rows }, (_, i) => (
          <div key={i} className="flex h-8 items-center gap-2 px-2">
            <div className="size-4 shrink-0 animate-pulse rounded-sm bg-muted motion-reduce:animate-none" />
            <div
              className={cn(
                "h-3 animate-pulse rounded bg-muted motion-reduce:animate-none",
                i % 3 === 0 ? "w-3/4" : i % 3 === 1 ? "w-1/2" : "w-2/3",
              )}
            />
          </div>
        ))}
      </div>
    );
  }
  if (status === "error") {
    return (
      <MenuItem
        data-slot="menu-retry"
        closeOnSelect={false}
        description={message}
        onSelect={(event) => {
          event.preventDefault();
          setAttempt((n) => n + 1);
        }}
      >
        {retryLabel}
      </MenuItem>
    );
  }
  const data = current?.data as T;
  if (isEmpty(data)) {
    return (
      <div
        role="menuitem"
        aria-disabled="true"
        tabIndex={-1}
        data-menu-item=""
        data-disabled=""
        data-slot="menu-async-empty"
        className="flex min-h-8 items-center px-2 text-sm text-muted-foreground outline-none focus:bg-accent/60"
      >
        {empty}
      </div>
    );
  }
  return <>{children(data)}</>;
}

/* -------------------------------------------------------------------------------------------------
 * Stagger (animated variants)
 * -----------------------------------------------------------------------------------------------*/

/**
 * Staggered item entrance for a menu element (animated variants). Uses motion's `animate`
 * on transform / opacity only; skipped with reduced motion. Call from an effect once the menu
 * is open.
 */
export function staggerMenuItems(menu: HTMLElement, { step = 0.025, reduce = false } = {}) {
  if (reduce) return () => {};
  const items = getMenuItems(menu).slice(0, 20);
  const controls = items.map((item, index) =>
    animate(
      item,
      { opacity: [0, 1], transform: ["translateY(4px)", "translateY(0px)"] },
      { duration: duration.fast, delay: index * step, ease: ease.out },
    ),
  );
  return () => {
    for (const control of controls) control.stop();
  };
}