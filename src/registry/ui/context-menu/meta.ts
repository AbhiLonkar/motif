import type { RegistryItemMeta } from "@/registry/types";

export const meta = {
  name: "context-menu",
  title: "Context menu",
  description:
    "Right-click / long-press / Shift+F10 menus on the shared menu engine. Opens at the pointer (virtual anchor) or beside the focused element, replaces the native menu only inside its area and never inside text fields.",
  category: "ui",
  variants: [
    {
      name: "default",
      title: "Context menu",
      description:
        "ContextMenu, ContextMenuTrigger (area) / useContextMenuTrigger (spread on any element), ContextMenuContent, items, checkbox / radio items, groups, labels, separators, submenus, shortcuts, useContextMenuTarget (which element was clicked) and createLongPressDetector (500 ms, 10 px tolerance; cancelled by scrolling). Keyboard: Shift+F10 or the ContextMenu key on a focused element inside the area.",
      file: "context-menu.tsx",
      dependencies: ["react"],
      registryDependencies: [
        "utils",
        "compose",
        "use-merged-refs",
        "floating",
        "use-hotkeys",
        "menu",
      ],
      slots: [
        { name: "trigger", dataSlot: "context-menu-trigger", description: "The area" },
        { name: "content", dataSlot: "context-menu-content", description: "role=menu element" },
        { name: "item", dataSlot: "context-menu-item", description: "menuitem" },
        {
          name: "checkboxItem",
          dataSlot: "context-menu-checkbox-item",
          description: "menuitemcheckbox",
        },
        { name: "radioItem", dataSlot: "context-menu-radio-item", description: "menuitemradio" },
        { name: "label", dataSlot: "context-menu-label", description: "Group heading" },
        { name: "separator", dataSlot: "context-menu-separator", description: "Separator" },
        {
          name: "subTrigger",
          dataSlot: "context-menu-sub-trigger",
          description: "Item that opens a submenu",
        },
      ],
    },
    {
      name: "file-explorer",
      title: "File explorer menu",
      description:
        "FileExplorerContextMenu: a file grid (one tab stop, arrow keys) with per-file menus (Open, Rename, Duplicate, Share ▸, Delete) and a folder menu on empty space (New folder, Sort by).",
      file: "file-explorer-context-menu.tsx",
      dependencies: ["react", "lucide-react"],
      registryDependencies: ["utils", "use-roving-focus", "context-menu/default"],
      slots: [
        { name: "root", dataSlot: "file-explorer", description: "The area" },
        { name: "item", dataSlot: "file-explorer-item", description: "A file tile" },
      ],
    },
    {
      name: "table-row",
      title: "Table row menu",
      description:
        "TableRowContextMenu: a data table whose rows (one tab stop, ↑ / ↓) open a menu named after the row on right-click, long-press or Shift+F10; spreads useContextMenuTrigger on the <tbody>.",
      file: "table-row-context-menu.tsx",
      dependencies: ["react"],
      registryDependencies: ["utils", "use-roving-focus", "context-menu/default"],
      slots: [
        { name: "table", dataSlot: "table-row-context-menu", description: "The table" },
        { name: "row", dataSlot: "table-row-context-menu-row", description: "A row" },
      ],
    },
    {
      name: "editor",
      title: "Editor menu",
      description:
        "EditorContextMenu: a document with Cut / Copy (disabled without a selection), Select all, and Bold / Italic / Wrap checkbox items plus a Text size radio group that keep the menu open.",
      file: "editor-context-menu.tsx",
      dependencies: ["react", "lucide-react"],
      registryDependencies: ["utils", "context-menu/default"],
      slots: [
        {
          name: "document",
          dataSlot: "editor-context-menu-document",
          description: "The focusable document",
        },
      ],
    },
  ],
} satisfies RegistryItemMeta;

export default meta;
