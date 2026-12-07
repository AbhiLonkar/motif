import type { RegistryItemMeta } from "@/registry/types";

export const meta = {
  name: "menubar",
  title: "Menubar",
  description:
    "APG Menubar on the shared menu engine: one tab stop with ← / → roving (RTL-aware), ↓ / Enter / Space open, ← / → move to AND open the adjacent menu while one is open, hover switches menus, Esc returns to the bar item, Tab leaves the bar. Collapses into a single Menu button below md.",
  category: "ui",
  variants: [
    {
      name: "default",
      title: "Menubar",
      description:
        "Menubar (value / defaultValue / onValueChange of the open menu, dir, loop, collapseBelow, collapsed, collapsedLabel), MenubarMenu, MenubarTrigger (role=menuitem, aria-haspopup=menu, aria-expanded), MenubarContent, MenubarItem, MenubarCheckboxItem, MenubarRadioGroup / RadioItem, MenubarLabel, MenubarSeparator, MenubarGroup, MenubarSub / SubTrigger / SubContent, MenubarShortcut. Collapsed: one menu button whose top-level menus become submenus.",
      file: "menubar.tsx",
      dependencies: ["react", "lucide-react"],
      registryDependencies: [
        "utils",
        "compose",
        "use-merged-refs",
        "use-media-query",
        "use-roving-focus",
        "menu",
      ],
      slots: [
        { name: "root", dataSlot: "menubar", description: "role=menubar (or the collapsed wrapper)" },
        { name: "trigger", dataSlot: "menubar-trigger", description: "Top-level item" },
        { name: "content", dataSlot: "menubar-content", description: "role=menu element" },
        { name: "item", dataSlot: "menubar-item", description: "menuitem" },
        {
          name: "checkboxItem",
          dataSlot: "menubar-checkbox-item",
          description: "menuitemcheckbox",
        },
        { name: "radioItem", dataSlot: "menubar-radio-item", description: "menuitemradio" },
        { name: "label", dataSlot: "menubar-label", description: "Group heading" },
        { name: "separator", dataSlot: "menubar-separator", description: "Separator" },
        { name: "subTrigger", dataSlot: "menubar-sub-trigger", description: "Submenu item" },
        { name: "shortcut", dataSlot: "menubar-shortcut", description: "Shortcut hint" },
        {
          name: "collapsedTrigger",
          dataSlot: "menubar-collapsed-trigger",
          description: "The Menu button (collapsed)",
        },
      ],
    },
    {
      name: "app",
      title: "App menubar",
      description:
        "AppMenubar: File / Edit / View / Help from data (items, checkbox items like View → Show sidebar, radio groups, submenus). `hotkeys` binds every shortcut globally through useMenuShortcuts (ignored while typing).",
      file: "app-menubar.tsx",
      dependencies: ["react"],
      registryDependencies: ["menubar/default"],
      slots: [
        { name: "root", dataSlot: "app-menubar", description: "The menubar" },
        { name: "item", dataSlot: "app-menubar-item", description: "An action item" },
      ],
    },
  ],
} satisfies RegistryItemMeta;

export default meta;
