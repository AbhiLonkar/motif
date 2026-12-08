import type { RegistryItemMeta } from "@/registry/types";

export const meta = {
  name: "command",
  title: "Command",
  description:
    "A filterable command list usable inline or in a ⌘K dialog: fuzzy ranking over labels and keywords with highlighted matches, groups that hide when empty, nested pages with breadcrumbs, async item states, recents, shortcut hints, and virtualization so thousands of commands stay responsive.",
  category: "ui",
  variants: [
    {
      name: "default",
      title: "Command",
      description:
        "Command, CommandInput (role=combobox + aria-activedescendant), CommandList, CommandGroup (heading), CommandItem (value, keywords, disabled, icon, description, shortcut, async onSelect with a pending row and inline error), CommandEmpty, CommandLoading, CommandSeparator, CommandShortcut, CommandFooter, plus useCommandContext, useCommandClose and useCommandShortcuts for registering shortcuts globally. ↑↓ loop, Home / End on an empty query, Enter selects, Backspace on an empty query goes back a page, Esc goes back or closes. Filtering runs against a deferred query and virtualizes above 300 rows.",
      file: "command.tsx",
      dependencies: ["react", "lucide-react"],
      registryDependencies: [
        "utils",
        "compose",
        "use-controllable-state",
        "use-merged-refs",
        "use-virtual-list",
        "filter",
        "highlight",
        "use-list-navigation",
        "use-hotkeys",
      ],
      cssVars: [
        {
          name: "--command-item-height",
          default: "2.5rem",
          description: "Minimum height of one command row",
        },
        {
          name: "--command-max-height",
          default: "22rem",
          description: "Maximum height of the scrolling list",
        },
      ],
      slots: [
        { name: "input", dataSlot: "command-input", description: "The role=combobox search box" },
        { name: "list", dataSlot: "command-list", description: "role=listbox element" },
        { name: "item", dataSlot: "command-item", description: "role=option row" },
        {
          name: "groupHeading",
          dataSlot: "command-group-heading",
          description: "Group heading row",
        },
        { name: "empty", dataSlot: "command-empty", description: "No-results message" },
        { name: "loading", dataSlot: "command-loading", description: "Skeleton rows" },
        { name: "separator", dataSlot: "command-separator", description: "Divider" },
        { name: "shortcut", dataSlot: "command-shortcut", description: "Shortcut hint" },
        { name: "footer", dataSlot: "command-footer", description: "Hint bar" },
      ],
    },
    {
      name: "palette",
      title: "Command palette",
      description:
        "CommandPalette: the ⌘K dialog around <Command> on the shared overlay foundations (focus trap, scroll lock, inert background, layer stack, focus return). Mod+K toggles it, it sits near the top on desktop and goes full-screen on phones, and the query / page stack reset on close unless rememberState is set. Plus useRecentCommands, which persists recent values in localStorage behind try / catch.",
      file: "command-palette.tsx",
      dependencies: ["react", "motion"],
      registryDependencies: [
        "utils",
        "motion-tokens",
        "use-controllable-state",
        "use-media-query",
        "overlay",
        "use-hotkeys",
        "command/default",
      ],
      slots: [
        { name: "palette", dataSlot: "command-palette", description: "The dialog panel" },
        {
          name: "backdrop",
          dataSlot: "command-palette-backdrop",
          description: "The dimmed backdrop",
        },
      ],
    },
  ],
} satisfies RegistryItemMeta;

export default meta;
