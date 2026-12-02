import type { RegistryItemMeta, RegistrySlot } from "@/registry/types";

const variantDeps = ["select/default"];

const baseSlots: RegistrySlot[] = [
  { name: "trigger", dataSlot: "select-trigger", description: "The combobox button" },
  { name: "value", dataSlot: "select-value", description: "Selected text / chips / placeholder" },
  { name: "chip", dataSlot: "select-chip", description: "A chip in multiple mode" },
  { name: "content", dataSlot: "select-content", description: "The floating panel box" },
  { name: "listbox", dataSlot: "select-listbox", description: "The scrolling listbox" },
  { name: "item", dataSlot: "select-item", description: "An option" },
  { name: "group", dataSlot: "select-group", description: "A group of options" },
  { name: "label", dataSlot: "select-label", description: "A group label" },
  { name: "separator", dataSlot: "select-separator", description: "A divider" },
  { name: "status", dataSlot: "select-status", description: "Loading / error / empty message" },
];

export const meta = {
  name: "select",
  title: "Select",
  description:
    "APG select-only combobox: the trigger keeps focus and points at the active option. Compound children or an items array (typed generics, non-string values), groups, multi-select with chips, typeahead, async loading / error / empty states, virtualized lists, floating-layer positioning and an opt-in native <select> fallback on touch devices.",
  category: "ui",
  variants: [
    {
      name: "default",
      title: "Select",
      description:
        "Select, SelectTrigger, SelectValue, SelectContent, SelectItem, SelectGroup, SelectLabel, SelectSeparator. Enter / Space / ArrowDown / ArrowUp open; arrows, Home / End, PageUp / PageDown move; typeahead (also when closed); Enter / Space select; Esc closes unchanged; Tab selects and moves on. Hidden inputs for FormData, Field + FormField wiring, flips above when there is no room, scrolls the selected option into view. The items API virtualizes above ~200 options.",
      file: "select.tsx",
      dependencies: ["react", "class-variance-authority", "lucide-react", "motion"],
      registryDependencies: [
        "utils",
        "motion-tokens",
        "compose",
        "use-controllable-state",
        "use-merged-refs",
        "use-media-query",
        "floating",
        "use-virtual-list",
        "use-field",
      ],
      cssVars: [
        {
          name: "--select-font-size",
          default: "per size: sm 0.8125rem, md 0.875rem, lg 1rem",
          description: "Trigger font size from the md breakpoint up (16px below it)",
        },
        {
          name: "--select-max-height",
          default: "18rem",
          description: "Maximum list height (also capped to the space available in the viewport)",
        },
        {
          name: "--select-item-height",
          default: "2.25rem",
          description: "Minimum option height (set to the row height when virtualized)",
        },
      ],
      slots: baseSlots,
    },
    {
      name: "rich",
      title: "Rich options",
      description:
        "Icons or avatars plus a description line per option (items API). The trigger shows the icon / avatar and label only.",
      file: "rich-select.tsx",
      dependencies: ["react"],
      registryDependencies: ["utils", ...variantDeps],
      slots: [
        {
          name: "avatar",
          dataSlot: "rich-select-avatar",
          description: "Option avatar (initials fallback)",
        },
        { name: "icon", dataSlot: "rich-select-icon", description: "Option icon" },
        { name: "description", dataSlot: "rich-select-description", description: "Secondary line" },
      ],
    },
    {
      name: "status",
      title: "Status",
      description:
        "A coloured status dot per option from the success / warning / info / destructive / primary tokens; the label always names the status.",
      file: "status-select.tsx",
      dependencies: [],
      registryDependencies: ["utils", ...variantDeps],
      slots: [{ name: "dot", dataSlot: "status-select-dot", description: "Status dot" }],
    },
    {
      name: "animated",
      title: "Animated panel",
      description:
        "Options stagger in when the list opens (motion tokens). Reduced motion and virtualized lists: no stagger.",
      file: "animated-select.tsx",
      dependencies: [],
      registryDependencies: variantDeps,
    },
  ],
} satisfies RegistryItemMeta;

export default meta;
