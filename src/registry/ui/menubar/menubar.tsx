import * as React from "react";
import { Menu as MenuIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import { composeEventHandlers } from "@/lib/compose";
import { useMergedRefs } from "@/lib/use-merged-refs";
import { useMediaQuery } from "@/lib/use-media-query";
import { RovingFocusProvider, useRovingFocus, useRovingFocusItem } from "@/lib/use-roving-focus";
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
  MenuTrigger,
  useMenu,
  useMenuRoot,
  type MenuCheckboxItemProps,
  type MenuContentProps,
  type MenuGroupProps,
  type MenuItemProps,
  type MenuLabelProps,
  type MenuOpenFocus,
  type MenuRadioGroupProps,
  type MenuRadioItemProps,
  type MenuSeparatorProps,
  type MenuShortcutProps,
  type MenuSubContentProps,
  type MenuSubProps,
  type MenuSubTriggerProps,
} from "@/lib/menu";

export { useMenuShortcuts, type MenuSelectEvent, type MenuShortcutEntry } from "@/lib/menu";

/* -------------------------------------------------------------------------------------------------
 * Context
 * -----------------------------------------------------------------------------------------------*/

type Opener = (focus: MenuOpenFocus) => void;

interface MenubarContextValue {
  /** Value of the open menu (null: none). */
  openValue: string | null;
  /** Read the latest open value (updated synchronously, before re-render). */
  getOpenValue: () => string | null;
  setOpenValue: (value: string | null) => void;
  /** Open a menu by value, with where focus goes. */
  openMenu: (value: string, focus: MenuOpenFocus) => void;
  register: (value: string, opener: Opener) => () => void;
  /** ← / → from inside an open menu: open the adjacent one. */
  arrowOut: (direction: 1 | -1) => boolean;
  root: HTMLElement | null;
  dir?: "ltr" | "rtl";
  loop: boolean;
  collapsed: boolean;
}

const MenubarContext = React.createContext<MenubarContextValue | null>(null);
const MenubarMenuContext = React.createContext<string | null>(null);

function useMenubar(part: string) {
  const ctx = React.useContext(MenubarContext);
  if (!ctx) throw new Error(`<${part}> must be used inside <Menubar>.`);
  return ctx;
}

function useMenubarMenuValue(part: string) {
  const value = React.useContext(MenubarMenuContext);
  if (value === null) throw new Error(`<${part}> must be used inside <MenubarMenu>.`);
  return value;
}

/* -------------------------------------------------------------------------------------------------
 * Menubar
 * -----------------------------------------------------------------------------------------------*/

const COLLAPSE_QUERIES = {
  sm: "(max-width: 639px)",
  md: "(max-width: 767px)",
  lg: "(max-width: 1023px)",
} as const;

export type MenubarProps = Omit<React.ComponentProps<"div">, "dir" | "defaultValue"> & {
  /** Value of the open menu (controlled). `null` = none open. */
  value?: string | null;
  defaultValue?: string | null;
  onValueChange?: (value: string | null) => void;
  /** Text direction (← / → flip in RTL). Default: read from the DOM. */
  dir?: "ltr" | "rtl";
  /** ← / → wrap around the bar and ↑ / ↓ wrap inside menus. Default true. */
  loop?: boolean;
  /**
   * Below this breakpoint the bar collapses into one "Menu" button whose top-level menus become
   * submenus. Default "md". `false` never collapses.
   */
  collapseBelow?: keyof typeof COLLAPSE_QUERIES | false;
  /** Force the collapsed (true) or bar (false) layout, ignoring the breakpoint. */
  collapsed?: boolean;
  /** Label of the collapsed "Menu" button. Default "Menu". */
  collapsedLabel?: string;
};

/**
 * APG Menubar on the shared menu engine. One tab stop; ← / → move between the top-level items
 * (flipped in RTL), Home / End jump; ↓ / Enter / Space open a menu on its first item, ↑ on its
 * last. While a menu is open, ← / → (also from inside the menu, and → from an item without a
 * submenu) move to the adjacent menu AND open it; hovering another item switches menus. Esc
 * closes and returns focus to the menubar item; Tab closes and leaves the menubar.
 *
 * Small screens (decision): below `collapseBelow` ("md") the bar becomes a single "Menu" menu
 * button whose top-level menus are submenus. A drill-down of the same parts keeps every item,
 * shortcut hint and checkbox reachable, needs no horizontal space, and keeps the APG keyboard
 * model (→ opens a submenu, ← closes it).
 */
export function Menubar({
  value: valueProp,
  defaultValue = null,
  onValueChange,
  dir,
  loop = true,
  collapseBelow = "md",
  collapsed: collapsedProp,
  collapsedLabel = "Menu",
  className,
  children,
  onKeyDown,
  onBlur,
  ref,
  ...props
}: MenubarProps) {
  const query = collapseBelow ? COLLAPSE_QUERIES[collapseBelow] : "(max-width: 0px)";
  const small = useMediaQuery(query);
  const collapsed = collapsedProp ?? (collapseBelow !== false && small);

  const [internal, setInternal] = React.useState<string | null>(defaultValue);
  const controlled = valueProp !== undefined;
  const openValue = controlled ? valueProp : internal;
  // Updated synchronously so close events fired in the same tick see the newest value.
  const openRef = React.useRef(openValue);
  const latest = React.useRef({ controlled, onValueChange });
  React.useEffect(() => {
    openRef.current = openValue;
    latest.current = { controlled, onValueChange };
  });

  const setOpenValue = React.useCallback((next: string | null) => {
    if (openRef.current === next) return;
    openRef.current = next;
    if (!latest.current.controlled) setInternal(next);
    latest.current.onValueChange?.(next);
  }, []);
  const getOpenValue = React.useCallback(() => openRef.current, []);

  const openers = React.useRef(new Map<string, Opener>());
  const register = React.useCallback((value: string, opener: Opener) => {
    openers.current.set(value, opener);
    return () => {
      if (openers.current.get(value) === opener) openers.current.delete(value);
    };
  }, []);
  const openMenu = React.useCallback((value: string, focus: MenuOpenFocus) => {
    openers.current.get(value)?.(focus);
  }, []);

  // ← / → on the bar while a menu is open: open the menu that receives focus.
  const navigatingWhileOpen = React.useRef(false);
  const roving = useRovingFocus({
    orientation: "horizontal",
    loop,
    dir,
    activeValue: openValue,
    onNavigate: (value) => {
      if (navigatingWhileOpen.current) openMenu(value, "none");
    },
  });
  const { store } = roving;

  const arrowOut = React.useCallback(
    (direction: 1 | -1) => {
      const current = openRef.current;
      const items = store.getEnabledItems();
      const index = items.findIndex((item) => item.value === current);
      if (index === -1 || items.length < 2) return false;
      let next = index + direction;
      if (loop) next = (next + items.length) % items.length;
      const target = items[next];
      if (!target) return false;
      openMenu(target.value, "first");
      return true;
    },
    [store, loop, openMenu],
  );

  const [root, setRoot] = React.useState<HTMLDivElement | null>(null);
  const mergedRef = useMergedRefs<HTMLDivElement>(ref, setRoot);

  const value = React.useMemo<MenubarContextValue>(
    () => ({
      openValue,
      getOpenValue,
      setOpenValue,
      openMenu,
      register,
      arrowOut,
      root,
      dir,
      loop,
      collapsed,
    }),
    [openValue, getOpenValue, setOpenValue, openMenu, register, arrowOut, root, dir, loop, collapsed],
  );

  if (collapsed) {
    return (
      <MenubarContext.Provider value={value}>
        <div
          ref={mergedRef}
          data-slot="menubar"
          data-collapsed=""
          dir={dir}
          className={cn("flex items-center", className)}
          {...props}
        >
          <MenuRoot dir={dir} loop={loop}>
            <MenuTrigger
              data-slot="menubar-collapsed-trigger"
              className={menubarTriggerClassName}
            >
              <MenuIcon aria-hidden="true" />
              {collapsedLabel}
            </MenuTrigger>
            <MenuContent data-slot="menubar-collapsed-content" className="[--menu-min-width:12rem]">
              {children}
            </MenuContent>
          </MenuRoot>
        </div>
      </MenubarContext.Provider>
    );
  }

  return (
    <MenubarContext.Provider value={value}>
      <div
        ref={mergedRef}
        role="menubar"
        aria-orientation="horizontal"
        dir={dir}
        data-slot="menubar"
        className={cn(
          "flex h-10 w-fit max-w-full items-center gap-0.5 overflow-x-auto rounded-md border border-border bg-background p-1 [scrollbar-width:none]",
          className,
        )}
        onKeyDown={composeEventHandlers(onKeyDown, (event: React.KeyboardEvent<HTMLDivElement>) => {
          // Only keys pressed on the bar items (menu content bubbles here through React).
          const target = event.target;
          if (!(target instanceof HTMLElement) || !target.closest("[data-menubar-trigger]")) return;
          if (!event.currentTarget.contains(target)) return;
          navigatingWhileOpen.current = openRef.current !== null;
          roving.onKeyDown(event);
          navigatingWhileOpen.current = false;
        })}
        onBlur={composeEventHandlers(onBlur, roving.onBlur)}
        {...props}
      >
        <RovingFocusProvider value={roving}>{children}</RovingFocusProvider>
      </div>
    </MenubarContext.Provider>
  );
}

/* -------------------------------------------------------------------------------------------------
 * MenubarMenu
 * -----------------------------------------------------------------------------------------------*/

export interface MenubarMenuProps {
  /** Stable value (controlled `value` of the Menubar). Default: an internal id. */
  value?: string;
  children?: React.ReactNode;
}

/** One top-level menu: MenubarTrigger + MenubarContent. In the collapsed layout, a submenu. */
export function MenubarMenu({ value: valueProp, children }: MenubarMenuProps) {
  const bar = useMenubar("MenubarMenu");
  const generated = React.useId();
  const value = valueProp ?? generated;
  if (bar.collapsed) {
    return (
      <MenubarMenuContext.Provider value={value}>
        <MenuSub>{children}</MenuSub>
      </MenubarMenuContext.Provider>
    );
  }
  return (
    <MenubarMenuContext.Provider value={value}>
      <MenuRoot
        open={bar.openValue === value}
        onOpenChange={(open) => {
          if (open) bar.setOpenValue(value);
          else if (bar.getOpenValue() === value) bar.setOpenValue(null);
        }}
        dir={bar.dir}
        loop={bar.loop}
        onArrowOut={bar.arrowOut}
        tabOutAnchor={bar.root}
      >
        <MenubarOpener value={value} />
        {children}
      </MenuRoot>
    </MenubarMenuContext.Provider>
  );
}

/** Registers this menu's opener (so the bar can open it with a chosen focus). */
function MenubarOpener({ value }: { value: string }) {
  const bar = useMenubar("MenubarMenu");
  const { setOpen } = useMenu("MenubarMenu");
  const { register } = bar;
  React.useEffect(() => register(value, (focus) => setOpen(true, focus)), [register, value, setOpen]);
  return null;
}

/* -------------------------------------------------------------------------------------------------
 * Trigger
 * -----------------------------------------------------------------------------------------------*/

export const menubarTriggerClassName =
  "inline-flex h-8 shrink-0 cursor-default items-center gap-1.5 rounded-sm px-3 text-sm font-medium text-foreground outline-none select-none hover:bg-accent hover:text-accent-foreground focus-visible:ring-2 focus-visible:ring-ring data-[state=open]:bg-accent data-[state=open]:text-accent-foreground disabled:pointer-events-none disabled:opacity-50 [&_svg]:size-4 [&_svg]:shrink-0";

export type MenubarTriggerProps = Omit<React.ComponentProps<"button">, "role">;

/**
 * A top-level item: `role="menuitem"`, `aria-haspopup="menu"`, `aria-expanded`. One tab stop
 * for the whole bar (roving). In the collapsed layout it renders as a submenu trigger.
 */
export function MenubarTrigger(props: MenubarTriggerProps) {
  const bar = useMenubar("MenubarTrigger");
  if (bar.collapsed) {
    const { children, className, disabled } = props;
    return (
      <MenuSubTrigger data-slot="menubar-trigger" className={className} disabled={disabled}>
        {children}
      </MenuSubTrigger>
    );
  }
  return <MenubarBarTrigger {...props} />;
}

function MenubarBarTrigger({
  className,
  disabled,
  onClick,
  onKeyDown,
  onPointerEnter,
  onPointerLeave,
  onFocus,
  onBlur,
  ref,
  type = "button",
  ...props
}: MenubarTriggerProps) {
  const bar = useMenubar("MenubarTrigger");
  const menu = useMenu("MenubarTrigger");
  const root = useMenuRoot("MenubarTrigger");
  const value = useMenubarMenuValue("MenubarTrigger");
  const roving = useRovingFocusItem({ value, disabled });
  const mergedRef = useMergedRefs<HTMLButtonElement>(ref, menu.setTrigger, roving.ref);
  // A Space keydown is followed by a keyboard click on keyup: ignore it.
  const spaceDown = React.useRef(false);
  // Opened by hovering while another menu was open: the click that follows keeps it open.
  const hoverOpened = React.useRef(false);

  return (
    <button
      ref={mergedRef}
      type={type}
      role="menuitem"
      id={menu.triggerId}
      disabled={disabled}
      tabIndex={roving.tabIndex}
      aria-haspopup="menu"
      aria-expanded={menu.open}
      aria-controls={menu.open ? menu.contentId : undefined}
      data-state={menu.open ? "open" : "closed"}
      data-menubar-trigger=""
      data-slot="menubar-trigger"
      className={cn(menubarTriggerClassName, className)}
      onFocus={composeEventHandlers(onFocus, () => roving.onFocus?.())}
      onBlur={composeEventHandlers(onBlur, () => {
        spaceDown.current = false;
      })}
      onClick={composeEventHandlers(onClick, () => {
        if (spaceDown.current) {
          spaceDown.current = false;
          return;
        }
        if (hoverOpened.current) {
          hoverOpened.current = false;
          if (menu.open) return;
        }
        if (menu.open) root.closeAll("trigger", "none");
        else menu.setOpen(true, "content");
      })}
      onKeyDown={composeEventHandlers(onKeyDown, (event: React.KeyboardEvent<HTMLButtonElement>) => {
        if (disabled) return;
        if (event.key === "Enter" || event.key === " " || event.key === "ArrowDown") {
          event.preventDefault();
          if (event.key === " ") spaceDown.current = true;
          menu.setOpen(true, "first");
        } else if (event.key === "ArrowUp") {
          event.preventDefault();
          menu.setOpen(true, "last");
        }
      })}
      onPointerEnter={composeEventHandlers(onPointerEnter, (event: React.PointerEvent<HTMLButtonElement>) => {
        if (event.pointerType === "touch" || disabled) return;
        const open = bar.getOpenValue();
        if (open === null || open === value) return;
        // Open first (so the old menu's focus-out close is ignored), then move focus here.
        hoverOpened.current = true;
        bar.openMenu(value, "none");
        event.currentTarget.focus({ preventScroll: true });
      })}
      onPointerLeave={composeEventHandlers(onPointerLeave, () => {
        hoverOpened.current = false;
      })}
      {...props}
    />
  );
}

/* -------------------------------------------------------------------------------------------------
 * Content and parts
 * -----------------------------------------------------------------------------------------------*/

export type MenubarContentProps = MenuContentProps;

/** A top-level menu (`role="menu"`), below its menubar item (a submenu when collapsed). */
export function MenubarContent({
  side = "bottom",
  align = "start",
  sheetTitle,
  className,
  ...props
}: MenubarContentProps) {
  const bar = useMenubar("MenubarContent");
  if (bar.collapsed) {
    void sheetTitle;
    return <MenuSubContent data-slot="menubar-content" className={className} {...props} />;
  }
  return (
    <MenuContent
      data-slot="menubar-content"
      side={side}
      align={align}
      className={cn("[--menu-min-width:12rem]", className)}
      {...props}
    />
  );
}

export type MenubarItemProps = MenuItemProps;

export function MenubarItem(props: MenubarItemProps) {
  return <MenuItem data-slot="menubar-item" {...props} />;
}

export type MenubarCheckboxItemProps = MenuCheckboxItemProps;

export function MenubarCheckboxItem(props: MenubarCheckboxItemProps) {
  return <MenuCheckboxItem data-slot="menubar-checkbox-item" {...props} />;
}

export type MenubarRadioGroupProps = MenuRadioGroupProps;

export function MenubarRadioGroup(props: MenubarRadioGroupProps) {
  return <MenuRadioGroup data-slot="menubar-radio-group" {...props} />;
}

export type MenubarRadioItemProps = MenuRadioItemProps;

export function MenubarRadioItem(props: MenubarRadioItemProps) {
  return <MenuRadioItem data-slot="menubar-radio-item" {...props} />;
}

export type MenubarLabelProps = MenuLabelProps;

export function MenubarLabel(props: MenubarLabelProps) {
  return <MenuLabel data-slot="menubar-label" {...props} />;
}

export type MenubarSeparatorProps = MenuSeparatorProps;

export function MenubarSeparator(props: MenubarSeparatorProps) {
  return <MenuSeparator data-slot="menubar-separator" {...props} />;
}

export type MenubarGroupProps = MenuGroupProps;

export function MenubarGroup(props: MenubarGroupProps) {
  return <MenuGroup data-slot="menubar-group" {...props} />;
}

export type MenubarSubProps = MenuSubProps;

export function MenubarSub(props: MenubarSubProps) {
  return <MenuSub {...props} />;
}

export type MenubarSubTriggerProps = MenuSubTriggerProps;

export function MenubarSubTrigger(props: MenubarSubTriggerProps) {
  return <MenuSubTrigger data-slot="menubar-sub-trigger" {...props} />;
}

export type MenubarSubContentProps = MenuSubContentProps;

export function MenubarSubContent(props: MenubarSubContentProps) {
  return <MenuSubContent data-slot="menubar-sub-content" {...props} />;
}

export type MenubarShortcutProps = MenuShortcutProps;

/** Shortcut hint (visual; the item gets aria-keyshortcuts). Register it to make it work. */
export function MenubarShortcut(props: MenubarShortcutProps) {
  return <MenuShortcut data-slot="menubar-shortcut" {...props} />;
}
