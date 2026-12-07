import * as React from "react";
import {
  Menubar,
  MenubarCheckboxItem,
  MenubarContent,
  MenubarGroup,
  MenubarItem,
  MenubarLabel,
  MenubarMenu,
  MenubarRadioGroup,
  MenubarRadioItem,
  MenubarSeparator,
  MenubarSub,
  MenubarSubContent,
  MenubarSubTrigger,
  MenubarTrigger,
  useMenuShortcuts,
  type MenubarContentProps,
  type MenubarProps,
  type MenuShortcutEntry,
} from "./menubar";

export type AppMenuEntry =
  | {
      type: "item";
      id: string;
      label: string;
      icon?: React.ReactNode;
      /** "Mod+S": shown in the menu and (with `hotkeys`) bound globally. */
      shortcut?: string;
      disabled?: boolean;
      destructive?: boolean;
      onSelect: () => unknown;
    }
  | {
      type: "checkbox";
      id: string;
      label: string;
      shortcut?: string;
      disabled?: boolean;
      checked: boolean;
      onCheckedChange: (checked: boolean) => void;
    }
  | {
      type: "radio";
      id: string;
      /** Group heading. */
      label?: string;
      value: string;
      onValueChange: (value: string) => void;
      options: readonly { value: string; label: string; disabled?: boolean }[];
    }
  | { type: "submenu"; id: string; label: string; disabled?: boolean; items: readonly AppMenuEntry[] }
  | { type: "separator"; id?: string };

export interface AppMenu {
  id: string;
  label: string;
  items: readonly AppMenuEntry[];
}

export type AppMenubarProps = Omit<MenubarProps, "children"> & {
  menus: readonly AppMenu[];
  /**
   * Bind every item's `shortcut` globally with useHotkeys while the app is open (works with the
   * menu closed; ignored while typing in inputs). Default false (hints only).
   */
  hotkeys?: boolean;
  /**
   * Props for every menu surface, including submenus (e.g. a theme className for content
   * portalled outside a themed scope; direction comes from the Menubar's dir).
   */
  contentProps?: Pick<MenubarContentProps, "className" | "container">;
};

/** Items and checkbox items with shortcuts, flattened (exported for tests / custom wiring). */
export function collectShortcuts(entries: readonly AppMenuEntry[]): MenuShortcutEntry[] {
  const out: MenuShortcutEntry[] = [];
  for (const entry of entries) {
    if (entry.type === "item" && entry.shortcut) {
      out.push({ shortcut: entry.shortcut, disabled: entry.disabled, onSelect: () => void entry.onSelect() });
    } else if (entry.type === "checkbox" && entry.shortcut) {
      out.push({
        shortcut: entry.shortcut,
        disabled: entry.disabled,
        onSelect: () => entry.onCheckedChange(!entry.checked),
      });
    } else if (entry.type === "submenu" && !entry.disabled) {
      out.push(...collectShortcuts(entry.items));
    }
  }
  return out;
}

type ContentScope = AppMenubarProps["contentProps"];

function Entries({ entries, scope }: { entries: readonly AppMenuEntry[]; scope?: ContentScope }) {
  return (
    <>
      {entries.map((entry, index) => {
        switch (entry.type) {
          case "separator":
            return <MenubarSeparator key={entry.id ?? `separator-${index}`} />;
          case "item":
            return (
              <MenubarItem
                key={entry.id}
                data-slot="app-menubar-item"
                icon={entry.icon}
                shortcut={entry.shortcut}
                disabled={entry.disabled}
                variant={entry.destructive ? "destructive" : "default"}
                onSelect={() => entry.onSelect()}
              >
                {entry.label}
              </MenubarItem>
            );
          case "checkbox":
            return (
              <MenubarCheckboxItem
                key={entry.id}
                shortcut={entry.shortcut}
                disabled={entry.disabled}
                checked={entry.checked}
                onCheckedChange={entry.onCheckedChange}
              >
                {entry.label}
              </MenubarCheckboxItem>
            );
          case "radio":
            return (
              <MenubarGroup key={entry.id}>
                {entry.label ? <MenubarLabel>{entry.label}</MenubarLabel> : null}
                <MenubarRadioGroup value={entry.value} onValueChange={entry.onValueChange}>
                  {entry.options.map((option) => (
                    <MenubarRadioItem
                      key={option.value}
                      value={option.value}
                      disabled={option.disabled}
                      closeOnSelect={false}
                    >
                      {option.label}
                    </MenubarRadioItem>
                  ))}
                </MenubarRadioGroup>
              </MenubarGroup>
            );
          case "submenu":
            return (
              <MenubarSub key={entry.id}>
                <MenubarSubTrigger disabled={entry.disabled}>{entry.label}</MenubarSubTrigger>
                <MenubarSubContent {...scope}>
                  <Entries entries={entry.items} scope={scope} />
                </MenubarSubContent>
              </MenubarSub>
            );
          default:
            return null;
        }
      })}
    </>
  );
}

/**
 * App-style menubar (File / Edit / View / Help) from data: items, checkbox items (View → Show
 * sidebar), radio groups and submenus, with shortcut hints that actually work when `hotkeys`
 * is on (one shared global listener; Mod = ⌘ on macOS, Ctrl elsewhere).
 */
export function AppMenubar({ menus, hotkeys = false, contentProps, ...props }: AppMenubarProps) {
  const shortcuts = menus.flatMap((menu) => collectShortcuts(menu.items));
  useMenuShortcuts(shortcuts, hotkeys);
  return (
    <Menubar data-slot="app-menubar" {...props}>
      {menus.map((menu) => (
        <MenubarMenu key={menu.id} value={menu.id}>
          <MenubarTrigger>{menu.label}</MenubarTrigger>
          <MenubarContent {...contentProps}>
            <Entries entries={menu.items} scope={contentProps} />
          </MenubarContent>
        </MenubarMenu>
      ))}
    </Menubar>
  );
}
