import type { RegistryItemMeta } from "@/registry/types";

const variantDeps = ["combobox/default"];

export const meta = {
  name: "combobox",
  title: "Combobox",
  description:
    "APG editable combobox: a real text input that keeps DOM focus while a virtual highlight moves through the listbox via aria-activedescendant. Single / multiple / freeSolo / creatable, local or server-side filtering with diacritic-insensitive matching and highlighted matches, virtualization above ~200 options, chips, Field and FormData integration, and a full-screen sheet on small screens.",
  category: "ui",
  variants: [
    {
      name: "default",
      title: "Combobox",
      description:
        "Combobox, ComboboxField, ComboboxInput (role=combobox, aria-expanded / aria-controls / aria-autocomplete / aria-activedescendant), ComboboxTrigger, ComboboxClear, ComboboxContent, ComboboxList, ComboboxItem, ComboboxGroup, ComboboxGroupLabel, ComboboxEmpty, ComboboxLoading, ComboboxCreate and ComboboxChips. Keyboard: ↓ opens and moves, Alt+↓ opens without moving, Alt+↑ closes, ↑, PageUp / PageDown, Enter selects (ignored during IME composition), Esc closes then clears, Home / End move the caret (APG), optional selectOnTab. Multiple adds chips with Backspace / ←→ chip navigation and an optional max. Virtualized above ~200 options with the highlighted row kept mounted.",
      file: "combobox.tsx",
      dependencies: ["react", "react-dom", "class-variance-authority", "lucide-react", "motion"],
      registryDependencies: [
        "utils",
        "compose",
        "use-controllable-state",
        "use-merged-refs",
        "use-media-query",
        "floating",
        "overlay",
        "use-virtual-list",
        "use-field",
        "filter",
        "highlight",
        "use-list-navigation",
      ],
      cssVars: [
        {
          name: "--combobox-font-size",
          default: "0.875rem",
          description: "Field text size from the md breakpoint up",
        },
        {
          name: "--combobox-max-height",
          default: "18rem",
          description: "Maximum height of the suggestion list",
        },
        {
          name: "--combobox-item-height",
          default: "2.25rem",
          description: "Minimum height of one option row",
        },
      ],
      slots: [
        { name: "field", dataSlot: "combobox-field", description: "The bordered field box" },
        { name: "input", dataSlot: "combobox-input", description: "The role=combobox input" },
        { name: "trigger", dataSlot: "combobox-trigger", description: "Chevron toggle button" },
        { name: "clear", dataSlot: "combobox-clear", description: "Clear button" },
        { name: "content", dataSlot: "combobox-content", description: "The floating panel" },
        { name: "list", dataSlot: "combobox-list", description: "role=listbox element" },
        { name: "item", dataSlot: "combobox-item", description: "role=option row" },
        { name: "group", dataSlot: "combobox-group", description: "role=group" },
        { name: "groupLabel", dataSlot: "combobox-group-label", description: "Group heading" },
        { name: "empty", dataSlot: "combobox-empty", description: "No-results row" },
        { name: "loading", dataSlot: "combobox-loading", description: "Skeleton rows" },
        { name: "create", dataSlot: "combobox-create", description: "Create “…” row" },
        { name: "chip", dataSlot: "combobox-chip", description: "A selected value chip" },
        { name: "status", dataSlot: "combobox-status", description: "Error / pagination status" },
      ],
    },
    {
      name: "country",
      title: "Country picker",
      description:
        "CountryCombobox and MultiCountryCombobox: flag emoji, searching by name, ISO code and dial code, diacritic-insensitive so “cote” finds “Côte d’Ivoire”. The value is the ISO code.",
      file: "country-combobox.tsx",
      dependencies: [],
      registryDependencies: ["utils", ...variantDeps],
    },
    {
      name: "user",
      title: "User picker",
      description:
        "UserCombobox: async multi-select with avatars (initials fallback), email, chips and infinite scroll. Server-side filtering with aborted requests and stale responses dropped.",
      file: "user-combobox.tsx",
      dependencies: ["react"],
      registryDependencies: ["utils", "use-async-options", ...variantDeps],
    },
    {
      name: "tags",
      title: "Tags selector",
      description:
        "TagsCombobox: multi-select with creation. onCreate may be async (spinner on the row, inline error) and duplicates are prevented case- and diacritic-insensitively.",
      file: "tags-combobox.tsx",
      dependencies: [],
      registryDependencies: ["utils", ...variantDeps],
    },
    {
      name: "address",
      title: "Address autocomplete",
      description:
        "AddressCombobox: debounced async geocoder search that is freeSolo, so a typed address is kept even when the service doesn't know it. Selecting a suggestion returns structured parts to fill other fields.",
      file: "address-combobox.tsx",
      dependencies: ["react", "lucide-react"],
      registryDependencies: ["utils", "use-async-options", ...variantDeps],
    },
    {
      name: "searchable-select",
      title: "Searchable select",
      description:
        "SearchableSelect: a button trigger with the search box inside the popover. The trigger is aria-haspopup=\"dialog\" and role=combobox lives on the search input, so activedescendant stays correct while focus is in the panel.",
      file: "searchable-select.tsx",
      dependencies: ["react", "lucide-react", "motion"],
      registryDependencies: [
        "utils",
        "compose",
        "use-controllable-state",
        "floating",
        "use-field",
        "filter",
        "highlight",
        "use-list-navigation",
      ],
      slots: [
        {
          name: "trigger",
          dataSlot: "searchable-select-trigger",
          description: "The button trigger",
        },
        {
          name: "search",
          dataSlot: "searchable-select-search",
          description: "Search input inside the panel",
        },
        { name: "list", dataSlot: "searchable-select-list", description: "role=listbox element" },
        { name: "item", dataSlot: "searchable-select-item", description: "role=option row" },
      ],
    },
    {
      name: "inline",
      title: "Inline completion",
      description:
        "InlineCombobox: aria-autocomplete=\"both\". The rest of the best match is filled in and left selected while typing forward; deleting never re-completes.",
      file: "inline-combobox.tsx",
      dependencies: [],
      registryDependencies: ["utils", ...variantDeps],
    },
  ],
} satisfies RegistryItemMeta;

export default meta;
