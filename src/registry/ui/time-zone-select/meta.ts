import type { RegistryItemMeta } from "@/registry/types";

export const meta = {
  name: "time-zone-select",
  title: "Time zone select",
  description:
    "A searchable, virtualized picker for an IANA time zone, on the Combobox pattern (virtual focus via aria-activedescendant). Options come from Intl.supportedValuesOf with a fallback list, canonicalized and deduped so \"Asia/Calcutta\" and \"Asia/Kolkata\" are one entry. Search covers the city, region, long name, abbreviation AND the offset in every form people type it (\"+5:30\", \"UTC+05:30\", \"GMT+5:30\"), diacritic-insensitively, through @/lib/filter.",
  category: "ui",
  variants: [
    {
      name: "default",
      title: "TimeZoneSelect",
      description:
        "Labels read \"(UTC+05:30) India Standard Time · Kolkata\": the offset at `referenceDate` (offsets move with DST, so the reference matters), the longGeneric name — which names the ZONE, not the current offset, so a list never says \"Standard\" in July — and the city from the IANA id. groupBy \"region\" | \"offset\" | \"none\", with the browser's detected zone and `recentZones` pinned on top; grouping is dropped while searching so ranked matches aren't scattered back into alphabetical regions. Optional current local time per row, updated by ONE shared minute ticker subscribed at the LIST level, not per row. Virtualized, with the highlighted option force-mounted so aria-activedescendant never dangles. FormData via a hidden input (the IANA id), Field wiring and RHF through value / onValueChange.",
      file: "time-zone-select.tsx",
      dependencies: ["react", "motion", "lucide-react", "class-variance-authority"],
      registryDependencies: [
        "utils",
        "compose",
        "use-controllable-state",
        "use-merged-refs",
        "floating",
        "use-virtual-list",
        "use-field",
        "locale",
        "filter",
        "highlight",
        "use-list-navigation",
        "use-ticker",
        "timezone",
      ],
      cssVars: [
        {
          name: "--time-zone-select-font-size",
          default: "0.875rem",
          description: "Field text size (16px below md so iOS doesn't zoom)",
        },
        {
          name: "--time-zone-select-max-height",
          default: "20rem",
          description: "Maximum height of the option list",
        },
        {
          name: "--time-zone-select-item-height",
          default: "2.5rem",
          description: "Minimum option row height",
        },
      ],
      slots: [
        { name: "field", dataSlot: "time-zone-select-field", description: "The bordered box" },
        { name: "input", dataSlot: "time-zone-select-input", description: "The real combobox input" },
        { name: "trigger", dataSlot: "time-zone-select-trigger", description: "The chevron button" },
        { name: "clear", dataSlot: "time-zone-select-clear", description: "The clear button" },
        { name: "content", dataSlot: "time-zone-select-content", description: "The floating panel" },
        { name: "list", dataSlot: "time-zone-select-list", description: "The scrolling listbox" },
        { name: "item", dataSlot: "time-zone-select-item", description: "One zone option" },
        {
          name: "group-label",
          dataSlot: "time-zone-select-group-label",
          description: "A region / offset / pinned heading",
        },
        { name: "empty", dataSlot: "time-zone-select-empty", description: "The no-results row" },
        {
          name: "time",
          dataSlot: "time-zone-select-time",
          description: "The option's current local time",
        },
      ],
    },
  ],
} satisfies RegistryItemMeta;

export default meta;
