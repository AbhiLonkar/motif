import type { RegistryItemMeta } from "@/registry/types";

const variantDeps = ["dropdown-menu/default"];

export const meta = {
  name: "dropdown-menu",
  title: "Dropdown menu",
  description:
    "APG Menu Button on the shared menu engine: real-focus roving, typeahead, submenus with a safe triangle, checkbox / radio items, link items, shortcuts, long-menu filtering, async items and actions, and an optional bottom-sheet presentation on small screens.",
  category: "ui",
  variants: [
    {
      name: "default",
      title: "Dropdown menu",
      description:
        "DropdownMenu, DropdownMenuTrigger (aria-haspopup=menu, aria-expanded, aria-controls), DropdownMenuContent, DropdownMenuItem (icon, description, shortcut, destructive, disabled-but-focusable, href / render for router links, async onSelect + awaitSelect), DropdownMenuCheckboxItem, DropdownMenuRadioGroup / RadioItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuGroup, DropdownMenuSub / SubTrigger / SubContent, DropdownMenuShortcut, DropdownMenuSearch, DropdownMenuEmpty, DropdownMenuAsync. `mobile=\"sheet\"` renders a modal bottom sheet below 640px; `pressDragRelease` opens on press and selects on release.",
      file: "dropdown-menu.tsx",
      dependencies: ["react", "class-variance-authority"],
      registryDependencies: ["utils", "use-media-query", "menu"],
      cssVars: [],
      slots: [
        { name: "trigger", dataSlot: "dropdown-menu-trigger", description: "Menu button" },
        { name: "content", dataSlot: "dropdown-menu-content", description: "role=menu element" },
        { name: "item", dataSlot: "dropdown-menu-item", description: "menuitem" },
        {
          name: "checkboxItem",
          dataSlot: "dropdown-menu-checkbox-item",
          description: "menuitemcheckbox",
        },
        { name: "radioGroup", dataSlot: "dropdown-menu-radio-group", description: "Radio group" },
        { name: "radioItem", dataSlot: "dropdown-menu-radio-item", description: "menuitemradio" },
        { name: "label", dataSlot: "dropdown-menu-label", description: "Group heading" },
        { name: "separator", dataSlot: "dropdown-menu-separator", description: "Separator" },
        { name: "group", dataSlot: "dropdown-menu-group", description: "role=group" },
        {
          name: "subTrigger",
          dataSlot: "dropdown-menu-sub-trigger",
          description: "Item that opens a submenu",
        },
        {
          name: "subContent",
          dataSlot: "dropdown-menu-sub-content",
          description: "Submenu role=menu element",
        },
        { name: "shortcut", dataSlot: "dropdown-menu-shortcut", description: "Shortcut hint" },
        { name: "search", dataSlot: "dropdown-menu-search", description: "Filter input" },
        { name: "empty", dataSlot: "dropdown-menu-empty", description: "No-results item" },
      ],
    },
    {
      name: "account",
      title: "Account menu",
      description:
        "AccountDropdownMenu: avatar button (initials fallback for broken images), a name + email header that labels the account group, your items, then Sign out.",
      file: "account-dropdown-menu.tsx",
      dependencies: ["react", "lucide-react"],
      registryDependencies: ["utils", "use-image-status", ...variantDeps],
      slots: [
        {
          name: "avatar",
          dataSlot: "account-dropdown-menu-avatar",
          description: "Avatar (trigger and header)",
        },
        {
          name: "header",
          dataSlot: "account-dropdown-menu-header",
          description: "Name + email (labels the group)",
        },
        {
          name: "signOut",
          dataSlot: "account-dropdown-menu-sign-out",
          description: "Sign out item",
        },
      ],
    },
    {
      name: "actions",
      title: "Actions menu",
      description:
        "ActionsDropdownMenu: ⋯ row actions with destructive actions grouped last. Pass AlertDialog's useConfirm() as `confirm` and actions with `confirm` open an alert dialog after the menu closes; focus returns to the ⋯ trigger.",
      file: "actions-dropdown-menu.tsx",
      dependencies: ["react", "lucide-react"],
      registryDependencies: variantDeps,
      slots: [
        { name: "item", dataSlot: "actions-dropdown-menu-item", description: "An action" },
      ],
    },
    {
      name: "filter",
      title: "Filter menu",
      description:
        "FilterDropdownMenu: checkbox items that keep the menu open, a filter box for long lists (No results item), a count on the trigger and Clear. Controlled or uncontrolled string[].",
      file: "filter-dropdown-menu.tsx",
      dependencies: ["react", "lucide-react"],
      registryDependencies: ["utils", "use-controllable-state", ...variantDeps],
      slots: [
        { name: "option", dataSlot: "filter-dropdown-menu-option", description: "Checkbox item" },
        { name: "search", dataSlot: "filter-dropdown-menu-search", description: "Filter box" },
        { name: "count", dataSlot: "filter-dropdown-menu-count", description: "Trigger count" },
        { name: "clear", dataSlot: "filter-dropdown-menu-clear", description: "Clear item" },
      ],
    },
    {
      name: "animated",
      title: "Animated menu",
      description:
        "AnimatedDropdownMenuContent: origin-aware scale from the side it opened on plus a staggered item entrance (transform / opacity only). Reduced motion: fade only.",
      file: "animated-dropdown-menu.tsx",
      dependencies: ["react", "motion"],
      registryDependencies: ["utils", "use-merged-refs", ...variantDeps],
      slots: [
        {
          name: "content",
          dataSlot: "animated-dropdown-menu-content",
          description: "role=menu element",
        },
      ],
    },
  ],
} satisfies RegistryItemMeta;

export default meta;
