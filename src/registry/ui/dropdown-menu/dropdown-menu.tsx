import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";
import { useMediaQuery } from "@/lib/use-media-query";
import {
  MenuAsync,
  MenuCheckboxItem,
  MenuContent,
  MenuEmpty,
  MenuGroup,
  MenuItem,
  MenuLabel,
  MenuRadioGroup,
  MenuRadioItem,
  MenuRoot,
  MenuSearch,
  MenuSeparator,
  MenuShortcut,
  MenuSub,
  MenuSubContent,
  MenuSubTrigger,
  MenuTrigger,
  type MenuAsyncProps,
  type MenuCheckboxItemProps,
  type MenuContentProps,
  type MenuEmptyProps,
  type MenuGroupProps,
  type MenuItemProps,
  type MenuLabelProps,
  type MenuRadioGroupProps,
  type MenuRadioItemProps,
  type MenuRootProps,
  type MenuSearchProps,
  type MenuSeparatorProps,
  type MenuShortcutProps,
  type MenuSubContentProps,
  type MenuSubProps,
  type MenuSubTriggerProps,
} from "@/lib/menu";

export {
  getMenuItems,
  staggerMenuItems,
  useMenu,
  useMenuShortcuts,
  type MenuCloseReason,
  type MenuItemRenderProps,
  type MenuSelectEvent,
  type MenuShortcutEntry,
} from "@/lib/menu";

/* -------------------------------------------------------------------------------------------------
 * Root
 * -----------------------------------------------------------------------------------------------*/

/** Below Tailwind's `sm` breakpoint. */
const MOBILE_QUERY = "(max-width: 639px)";

export type DropdownMenuProps = Omit<
  MenuRootProps,
  "anchor" | "returnFocusTo" | "onArrowOut" | "tabOutAnchor" | "presentation"
> & {
  /**
   * Small screens (< 640px): `"sheet"` shows the menu as a modal bottom sheet (bigger targets,
   * submenus expand inline); `"popover"` (default) keeps the anchored menu.
   */
  mobile?: "popover" | "sheet";
};

/**
 * APG Menu Button. Built on the shared menu engine (`@/lib/menu`), so keyboard, typeahead,
 * submenus, safe triangle and dismissal behave exactly like Context Menu and Menubar.
 */
export function DropdownMenu({ mobile = "popover", ...props }: DropdownMenuProps) {
  const small = useMediaQuery(MOBILE_QUERY);
  return <MenuRoot presentation={mobile === "sheet" && small ? "sheet" : "popover"} {...props} />;
}

/* -------------------------------------------------------------------------------------------------
 * Trigger
 * -----------------------------------------------------------------------------------------------*/

export const dropdownMenuTriggerVariants = cva(
  "inline-flex shrink-0 items-center justify-center gap-2 rounded-md text-sm font-medium text-foreground outline-none transition-colors duration-motion-fast ease-motion-out focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background disabled:pointer-events-none disabled:opacity-50 data-[state=open]:bg-accent data-[state=open]:text-accent-foreground [&_svg]:size-4 [&_svg]:shrink-0",
  {
    variants: {
      variant: {
        outline: "border border-border bg-background hover:bg-accent hover:text-accent-foreground",
        ghost: "hover:bg-accent hover:text-accent-foreground",
        plain: "",
      },
      size: {
        default: "h-9 px-3",
        sm: "h-8 px-2.5 text-xs",
        icon: "size-9",
      },
    },
    defaultVariants: { variant: "outline", size: "default" },
  },
);

export type DropdownMenuTriggerVariant = NonNullable<
  VariantProps<typeof dropdownMenuTriggerVariants>["variant"]
>;
export type DropdownMenuTriggerSize = NonNullable<
  VariantProps<typeof dropdownMenuTriggerVariants>["size"]
>;

/** Icon-only triggers must be named (type-level, like ButtonSizeProps). */
type TriggerSizeProps =
  | { size?: Exclude<DropdownMenuTriggerSize, "icon"> | null }
  | ({ size: "icon" } & (
      | { "aria-label": string; "aria-labelledby"?: string }
      | { "aria-label"?: string; "aria-labelledby": string }
    ));

export type DropdownMenuTriggerProps = Omit<React.ComponentProps<"button">, "aria-label"> & {
  "aria-label"?: string;
  variant?: DropdownMenuTriggerVariant | null;
} & TriggerSizeProps;

/**
 * The menu button: `aria-haspopup="menu"`, `aria-expanded`, `aria-controls` while open.
 * Enter / Space / ↓ open on the first item, ↑ on the last; a click opens with focus on the menu.
 */
export function DropdownMenuTrigger({
  className,
  variant,
  size,
  ...props
}: DropdownMenuTriggerProps) {
  return (
    <MenuTrigger
      data-slot="dropdown-menu-trigger"
      className={cn(dropdownMenuTriggerVariants({ variant, size }), className)}
      {...props}
    />
  );
}

/* -------------------------------------------------------------------------------------------------
 * Content and parts (named wrappers with their own data-slot)
 * -----------------------------------------------------------------------------------------------*/

export type DropdownMenuContentProps = MenuContentProps;

/** The menu surface (`role="menu"`). Put a DropdownMenuSearch in `header` for long menus. */
export function DropdownMenuContent(props: DropdownMenuContentProps) {
  return <MenuContent data-slot="dropdown-menu-content" {...props} />;
}

export type DropdownMenuItemProps = MenuItemProps;

/**
 * An item: `icon`, `description`, `shortcut` ("Mod+S"), `variant="destructive"`, `disabled`
 * (focusable, not activatable), `href` (a real link) or `render` (router Link), async
 * `onSelect` with `awaitSelect`.
 */
export function DropdownMenuItem(props: DropdownMenuItemProps) {
  return <MenuItem data-slot="dropdown-menu-item" {...props} />;
}

export type DropdownMenuCheckboxItemProps = MenuCheckboxItemProps;

export function DropdownMenuCheckboxItem(props: DropdownMenuCheckboxItemProps) {
  return <MenuCheckboxItem data-slot="dropdown-menu-checkbox-item" {...props} />;
}

export type DropdownMenuRadioGroupProps = MenuRadioGroupProps;

export function DropdownMenuRadioGroup(props: DropdownMenuRadioGroupProps) {
  return <MenuRadioGroup data-slot="dropdown-menu-radio-group" {...props} />;
}

export type DropdownMenuRadioItemProps = MenuRadioItemProps;

export function DropdownMenuRadioItem(props: DropdownMenuRadioItemProps) {
  return <MenuRadioItem data-slot="dropdown-menu-radio-item" {...props} />;
}

export type DropdownMenuLabelProps = MenuLabelProps;

export function DropdownMenuLabel(props: DropdownMenuLabelProps) {
  return <MenuLabel data-slot="dropdown-menu-label" {...props} />;
}

export type DropdownMenuSeparatorProps = MenuSeparatorProps;

export function DropdownMenuSeparator(props: DropdownMenuSeparatorProps) {
  return <MenuSeparator data-slot="dropdown-menu-separator" {...props} />;
}

export type DropdownMenuGroupProps = MenuGroupProps;

export function DropdownMenuGroup(props: DropdownMenuGroupProps) {
  return <MenuGroup data-slot="dropdown-menu-group" {...props} />;
}

export type DropdownMenuSubProps = MenuSubProps;

export function DropdownMenuSub(props: DropdownMenuSubProps) {
  return <MenuSub {...props} />;
}

export type DropdownMenuSubTriggerProps = MenuSubTriggerProps;

export function DropdownMenuSubTrigger(props: DropdownMenuSubTriggerProps) {
  return <MenuSubTrigger data-slot="dropdown-menu-sub-trigger" {...props} />;
}

export type DropdownMenuSubContentProps = MenuSubContentProps;

export function DropdownMenuSubContent(props: DropdownMenuSubContentProps) {
  return <MenuSubContent data-slot="dropdown-menu-sub-content" {...props} />;
}

export type DropdownMenuShortcutProps = MenuShortcutProps;

/**
 * Shortcut hint (Kbd-style, platform symbols). Visual only: the item gets
 * `aria-keyshortcuts`. It only works if you register it (`useMenuShortcuts` / `useHotkeys`).
 */
export function DropdownMenuShortcut(props: DropdownMenuShortcutProps) {
  return <MenuShortcut data-slot="dropdown-menu-shortcut" {...props} />;
}

export type DropdownMenuSearchProps = MenuSearchProps;

/** Filter box (pass it as DropdownMenuContent's `header`). */
export function DropdownMenuSearch(props: DropdownMenuSearchProps) {
  return <MenuSearch data-slot="dropdown-menu-search" {...props} />;
}

export type DropdownMenuEmptyProps = MenuEmptyProps;

/** Shown when the filter matches nothing. */
export function DropdownMenuEmpty(props: DropdownMenuEmptyProps) {
  return <MenuEmpty data-slot="dropdown-menu-empty" {...props} />;
}

export type DropdownMenuAsyncProps<T> = MenuAsyncProps<T>;

/** Items loaded on open: skeleton rows, error + Retry, empty. Aborted on close. */
export function DropdownMenuAsync<T>(props: DropdownMenuAsyncProps<T>) {
  return <MenuAsync {...props} />;
}
