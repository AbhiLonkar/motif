import * as React from "react";
import { cn } from "@/lib/utils";
import { composeEventHandlers } from "@/lib/compose";
import { useMergedRefs } from "@/lib/use-merged-refs";
import { createVirtualAnchor, type VirtualAnchor } from "@/lib/floating";
import { isTypingTarget } from "@/lib/use-hotkeys";
import {
  MenuCheckboxItem,
  MenuContent,
  MenuGroup,
  MenuItem,
  MenuLabel,
  MenuRadioGroup,
  MenuRadioItem,
  MenuRoot,
  MenuSeparator,
  MenuShortcut,
  MenuSub,
  MenuSubContent,
  MenuSubTrigger,
  useMenu,
  type MenuCheckboxItemProps,
  type MenuContentProps,
  type MenuGroupProps,
  type MenuItemProps,
  type MenuLabelProps,
  type MenuRadioGroupProps,
  type MenuRadioItemProps,
  type MenuRootProps,
  type MenuSeparatorProps,
  type MenuShortcutProps,
  type MenuSubContentProps,
  type MenuSubProps,
  type MenuSubTriggerProps,
} from "@/lib/menu";

export { useMenuShortcuts, type MenuSelectEvent } from "@/lib/menu";

/* -------------------------------------------------------------------------------------------------
 * Long press (pure detector, exported for tests and custom triggers)
 * -----------------------------------------------------------------------------------------------*/

export interface LongPressOptions {
  /** ms the finger must stay down. Default 500. */
  delay?: number;
  /** px the finger may move before it counts as a scroll / drag. Default 10. */
  tolerance?: number;
  onLongPress: (point: { x: number; y: number }) => void;
}

/**
 * Long-press state machine: `start` arms a timer, `move` beyond `tolerance` (a scroll or a
 * text-selection drag) cancels it, `end` cancels it. `fired()` says whether the last press
 * opened the menu (so the click that follows can be ignored).
 */
export function createLongPressDetector({
  delay: delayProp = 500,
  tolerance: toleranceProp = 10,
  onLongPress,
}: LongPressOptions) {
  const delay = Number.isFinite(delayProp) && delayProp >= 0 ? delayProp : 500;
  const tolerance = Number.isFinite(toleranceProp) && toleranceProp >= 0 ? toleranceProp : 10;
  let timer = 0;
  let origin: { x: number; y: number } | null = null;
  let didFire = false;
  const cancel = () => {
    window.clearTimeout(timer);
    timer = 0;
    origin = null;
  };
  return {
    start(point: { x: number; y: number }) {
      cancel();
      didFire = false;
      origin = point;
      timer = window.setTimeout(() => {
        timer = 0;
        const at = origin;
        origin = null;
        if (!at) return;
        didFire = true;
        onLongPress(at);
      }, delay);
    },
    move(point: { x: number; y: number }) {
      if (!origin) return;
      if (Math.hypot(point.x - origin.x, point.y - origin.y) > tolerance) cancel();
    },
    end: cancel,
    cancel,
    fired: () => didFire,
    isPending: () => timer !== 0,
  };
}

/* -------------------------------------------------------------------------------------------------
 * Root
 * -----------------------------------------------------------------------------------------------*/

interface ContextMenuContextValue {
  /** The element under the pointer / the focused element when the menu opened. */
  target: Element | null;
  disabled: boolean;
  openAt: (anchor: HTMLElement | VirtualAnchor, target: Element | null, focus: "first" | "content") => void;
}

const ContextMenuContext = React.createContext<ContextMenuContextValue | null>(null);

function useContextMenuContext(part: string) {
  const ctx = React.useContext(ContextMenuContext);
  if (!ctx) throw new Error(`<${part}> must be used inside <ContextMenu>.`);
  return ctx;
}

/** The element the menu was opened on (to render per-item actions). */
export function useContextMenuTarget() {
  return useContextMenuContext("useContextMenuTarget").target;
}

export type ContextMenuProps = Omit<
  MenuRootProps,
  "anchor" | "returnFocusTo" | "onArrowOut" | "tabOutAnchor" | "presentation" | "defaultOpen"
> & {
  /** Never open (the native menu shows instead). */
  disabled?: boolean;
};

/**
 * Context menu on the shared menu engine. Opens at the pointer on right-click, on long-press
 * (touch), and with Shift+F10 / the ContextMenu key on the focused element inside the trigger
 * area (anchored to that element). Everything else (keys, typeahead, submenus, dismissal) is
 * identical to Dropdown Menu.
 */
export function ContextMenu({ disabled = false, children, ...props }: ContextMenuProps) {
  const [anchor, setAnchor] = React.useState<HTMLElement | VirtualAnchor | null>(null);
  const [target, setTarget] = React.useState<Element | null>(null);
  const [returnTo, setReturnTo] = React.useState<HTMLElement | null>(null);
  return (
    <MenuRoot anchor={anchor} returnFocusTo={returnTo} {...props}>
      <ContextMenuBridge
        disabled={disabled}
        target={target}
        onOpenAt={(nextAnchor, nextTarget) => {
          const active = document.activeElement;
          setReturnTo(active instanceof HTMLElement && active !== document.body ? active : null);
          setAnchor(nextAnchor);
          setTarget(nextTarget);
        }}
      >
        {children}
      </ContextMenuBridge>
    </MenuRoot>
  );
}

/** Lives inside MenuRoot so it can open the menu. */
function ContextMenuBridge({
  disabled,
  target,
  onOpenAt,
  children,
}: {
  disabled: boolean;
  target: Element | null;
  onOpenAt: (anchor: HTMLElement | VirtualAnchor, target: Element | null) => void;
  children?: React.ReactNode;
}) {
  const menu = useMenu("ContextMenu");
  const { setOpen } = menu;
  const value = React.useMemo<ContextMenuContextValue>(
    () => ({
      target,
      disabled,
      openAt: (anchor, nextTarget, focus) => {
        onOpenAt(anchor, nextTarget);
        setOpen(true, focus);
      },
    }),
    [target, disabled, onOpenAt, setOpen],
  );
  return <ContextMenuContext.Provider value={value}>{children}</ContextMenuContext.Provider>;
}

/* -------------------------------------------------------------------------------------------------
 * Trigger area
 * -----------------------------------------------------------------------------------------------*/

export interface UseContextMenuTriggerOptions {
  /** Long-press on touch opens the menu. Default true. */
  longPress?: boolean;
  longPressDelay?: number;
  /** px of finger movement that cancels a long press (scrolling). Default 10. */
  longPressTolerance?: number;
  /**
   * Also replace the native menu inside inputs, textareas and contenteditable. Default false:
   * text fields keep the native menu (spelling, paste, autofill).
   */
  overrideNativeInInputs?: boolean;
}

/** Keyboard opens: Shift+F10 or the ContextMenu key. */
function isContextMenuKey(event: React.KeyboardEvent) {
  return event.key === "ContextMenu" || (event.key === "F10" && event.shiftKey);
}

/**
 * Props for any element that should open the context menu (right-click, long-press,
 * Shift+F10 / ContextMenu key). `ContextMenuTrigger` uses it on a div; spread it on a
 * `<tbody>`, list or canvas wrapper yourself.
 */
export function useContextMenuTrigger({
  longPress = true,
  longPressDelay = 500,
  longPressTolerance = 10,
  overrideNativeInInputs = false,
}: UseContextMenuTriggerOptions = {}) {
  const ctx = useContextMenuContext("useContextMenuTrigger");
  const areaRef = React.useRef<HTMLElement | null>(null);
  // The browser fires `contextmenu` after a keyboard open too (and after Android long-press):
  // skip it when we just opened.
  const suppressUntil = React.useRef(0);
  const latest = React.useRef(ctx);
  React.useEffect(() => {
    latest.current = ctx;
  });
  const pressTarget = React.useRef<Element | null>(null);
  const [detector] = React.useState(() =>
    createLongPressDetector({
      delay: longPressDelay,
      tolerance: longPressTolerance,
      onLongPress: (point) => {
        const area = areaRef.current;
        if (!area || latest.current.disabled) return;
        suppressUntil.current = Date.now() + 800;
        latest.current.openAt(
          createVirtualAnchor(point, area),
          pressTarget.current ?? area,
          "content",
        );
      },
    }),
  );
  React.useEffect(() => () => detector.cancel(), [detector]);

  const ref = React.useCallback((node: HTMLElement | null) => {
    areaRef.current = node;
  }, []);

  return {
    ref,
    "data-context-menu-trigger": "",
    onContextMenu: (event: React.MouseEvent<HTMLElement>) => {
      if (ctx.disabled) return;
      if (!overrideNativeInInputs && isTypingTarget(event.target)) return;
      event.preventDefault();
      if (Date.now() < suppressUntil.current) return;
      const area = event.currentTarget;
      const target = event.target instanceof Element ? event.target : area;
      ctx.openAt(createVirtualAnchor({ x: event.clientX, y: event.clientY }, area), target, "content");
    },
    onKeyDown: (event: React.KeyboardEvent<HTMLElement>) => {
      if (ctx.disabled || !isContextMenuKey(event)) return;
      if (!overrideNativeInInputs && isTypingTarget(event.target)) return;
      event.preventDefault();
      suppressUntil.current = Date.now() + 800;
      const focused = event.target instanceof HTMLElement ? event.target : event.currentTarget;
      ctx.openAt(focused, focused, "first");
    },
    onPointerDown: (event: React.PointerEvent<HTMLElement>) => {
      if (!longPress || event.pointerType !== "touch" || ctx.disabled) return;
      if (!overrideNativeInInputs && isTypingTarget(event.target)) return;
      pressTarget.current = event.target instanceof Element ? event.target : null;
      detector.start({ x: event.clientX, y: event.clientY });
    },
    onPointerMove: (event: React.PointerEvent<HTMLElement>) => {
      if (event.pointerType === "touch") detector.move({ x: event.clientX, y: event.clientY });
    },
    onPointerUp: () => detector.end(),
    onPointerCancel: () => detector.cancel(),
    onClickCapture: (event: React.MouseEvent<HTMLElement>) => {
      // The tap that ends a long press must not also activate what is under the finger.
      if (detector.fired() && Date.now() < suppressUntil.current) {
        event.preventDefault();
        event.stopPropagation();
      }
    },
  };
}

export type ContextMenuTriggerProps = React.ComponentProps<"div"> & UseContextMenuTriggerOptions;

/**
 * The area that opens the menu. Only this area's native context menu is replaced (and never
 * inside text fields unless `overrideNativeInInputs`). Long-press disables the iOS callout and
 * touch text selection inside the area only on coarse pointers.
 */
export function ContextMenuTrigger({
  longPress,
  longPressDelay,
  longPressTolerance,
  overrideNativeInInputs,
  className,
  ref,
  onContextMenu,
  onKeyDown,
  onPointerDown,
  onPointerMove,
  onPointerUp,
  onPointerCancel,
  onClickCapture,
  ...props
}: ContextMenuTriggerProps) {
  const ctx = useContextMenuContext("ContextMenuTrigger");
  const menu = useMenu("ContextMenuTrigger");
  const trigger = useContextMenuTrigger({
    longPress,
    longPressDelay,
    longPressTolerance,
    overrideNativeInInputs,
  });
  const mergedRef = useMergedRefs<HTMLDivElement>(ref, trigger.ref);
  return (
    <div
      ref={mergedRef}
      data-slot="context-menu-trigger"
      data-context-menu-trigger=""
      data-state={menu.open ? "open" : "closed"}
      data-disabled={ctx.disabled ? "" : undefined}
      className={cn(
        longPress !== false &&
          "pointer-coarse:select-none pointer-coarse:[-webkit-touch-callout:none]",
        className,
      )}
      onContextMenu={composeEventHandlers(onContextMenu, trigger.onContextMenu)}
      onKeyDown={composeEventHandlers(onKeyDown, trigger.onKeyDown)}
      onPointerDown={composeEventHandlers(onPointerDown, trigger.onPointerDown)}
      onPointerMove={composeEventHandlers(onPointerMove, trigger.onPointerMove)}
      onPointerUp={composeEventHandlers(onPointerUp, trigger.onPointerUp)}
      onPointerCancel={composeEventHandlers(onPointerCancel, trigger.onPointerCancel)}
      onClickCapture={composeEventHandlers(onClickCapture, trigger.onClickCapture)}
      {...props}
    />
  );
}

/* -------------------------------------------------------------------------------------------------
 * Content and parts
 * -----------------------------------------------------------------------------------------------*/

export type ContextMenuContentProps = Omit<MenuContentProps, "aria-label"> & {
  /** Accessible name (there is no trigger button to label it). Default "Context menu". */
  "aria-label"?: string;
};

/** The menu (`role="menu"`), at the pointer or beside the focused element. */
export function ContextMenuContent({
  "aria-label": ariaLabel = "Context menu",
  side = "bottom",
  align = "start",
  sideOffset = 2,
  ...props
}: ContextMenuContentProps) {
  return (
    <MenuContent
      data-slot="context-menu-content"
      aria-label={ariaLabel}
      side={side}
      align={align}
      sideOffset={sideOffset}
      {...props}
    />
  );
}

export type ContextMenuItemProps = MenuItemProps;

export function ContextMenuItem(props: ContextMenuItemProps) {
  return <MenuItem data-slot="context-menu-item" {...props} />;
}

export type ContextMenuCheckboxItemProps = MenuCheckboxItemProps;

export function ContextMenuCheckboxItem(props: ContextMenuCheckboxItemProps) {
  return <MenuCheckboxItem data-slot="context-menu-checkbox-item" {...props} />;
}

export type ContextMenuRadioGroupProps = MenuRadioGroupProps;

export function ContextMenuRadioGroup(props: ContextMenuRadioGroupProps) {
  return <MenuRadioGroup data-slot="context-menu-radio-group" {...props} />;
}

export type ContextMenuRadioItemProps = MenuRadioItemProps;

export function ContextMenuRadioItem(props: ContextMenuRadioItemProps) {
  return <MenuRadioItem data-slot="context-menu-radio-item" {...props} />;
}

export type ContextMenuLabelProps = MenuLabelProps;

export function ContextMenuLabel(props: ContextMenuLabelProps) {
  return <MenuLabel data-slot="context-menu-label" {...props} />;
}

export type ContextMenuSeparatorProps = MenuSeparatorProps;

export function ContextMenuSeparator(props: ContextMenuSeparatorProps) {
  return <MenuSeparator data-slot="context-menu-separator" {...props} />;
}

export type ContextMenuGroupProps = MenuGroupProps;

export function ContextMenuGroup(props: ContextMenuGroupProps) {
  return <MenuGroup data-slot="context-menu-group" {...props} />;
}

export type ContextMenuSubProps = MenuSubProps;

export function ContextMenuSub(props: ContextMenuSubProps) {
  return <MenuSub {...props} />;
}

export type ContextMenuSubTriggerProps = MenuSubTriggerProps;

export function ContextMenuSubTrigger(props: ContextMenuSubTriggerProps) {
  return <MenuSubTrigger data-slot="context-menu-sub-trigger" {...props} />;
}

export type ContextMenuSubContentProps = MenuSubContentProps;

export function ContextMenuSubContent(props: ContextMenuSubContentProps) {
  return <MenuSubContent data-slot="context-menu-sub-content" {...props} />;
}

export type ContextMenuShortcutProps = MenuShortcutProps;

export function ContextMenuShortcut(props: ContextMenuShortcutProps) {
  return <MenuShortcut data-slot="context-menu-shortcut" {...props} />;
}
