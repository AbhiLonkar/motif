import type { RegistryItemMeta } from "@/registry/types";

export const meta = {
  name: "popover",
  title: "Popover",
  description:
    "Non-modal dialog anchored to a trigger, another element or a virtual point. Focus moves in on open and returns on close; Tab out closes it and continues after the trigger; optional modal focus trap; Escape closes only the top-most layer.",
  category: "ui",
  variants: [
    {
      name: "default",
      title: "Popover",
      description:
        "Popover, PopoverTrigger, PopoverAnchor, PopoverContent, PopoverClose, PopoverTitle, PopoverDescription. role=dialog named by its title; trigger aria-haspopup=dialog / aria-expanded / aria-controls. Controlled or uncontrolled, sizes, arrow, collision-aware placement, hideWhenDetached, virtual anchors (createVirtualAnchor from @/lib/floating), initialFocus / finalFocus, modal.",
      file: "popover.tsx",
      dependencies: ["react", "class-variance-authority"],
      registryDependencies: [
        "utils",
        "compose",
        "use-controllable-state",
        "use-merged-refs",
        "floating",
        "overlay",
      ],
      cssVars: [
        {
          name: "--popover-width",
          default: "18rem (size md)",
          description: "Panel width (set by size)",
        },
        { name: "--popover-padding", default: "1rem", description: "Panel padding" },
      ],
      slots: [
        { name: "trigger", dataSlot: "popover-trigger", description: "Toggle button" },
        {
          name: "anchor",
          dataSlot: "popover-anchor",
          description: "Alternative positioning anchor",
        },
        { name: "content", dataSlot: "popover-content", description: "The dialog surface" },
        { name: "title", dataSlot: "popover-title", description: "Accessible name" },
        {
          name: "description",
          dataSlot: "popover-description",
          description: "Accessible description",
        },
        { name: "close", dataSlot: "popover-close", description: "Close button" },
      ],
    },
    {
      name: "form",
      title: "Rename popover",
      description:
        "RenamePopover: quick inline form (one input) with validation on submit then live, async save with pending state and server errors, the name pre-selected on open.",
      file: "form-popover.tsx",
      dependencies: ["react"],
      registryDependencies: ["utils", "use-controllable-state", "popover/default"],
      slots: [
        { name: "form", dataSlot: "rename-popover-form", description: "The form" },
        { name: "input", dataSlot: "rename-popover-input", description: "Name input" },
        { name: "error", dataSlot: "rename-popover-error", description: "Inline error" },
        { name: "save", dataSlot: "rename-popover-save", description: "Submit button" },
      ],
    },
    {
      name: "picker",
      title: "Picker popover",
      description:
        "PickerPopover: colour / emoji picker shell. A radio group laid out as a grid with a roving tab stop (arrows, Home / End, RTL), picking closes and returns focus.",
      file: "picker-popover.tsx",
      dependencies: ["react", "lucide-react"],
      registryDependencies: [
        "utils",
        "use-controllable-state",
        "use-roving-focus",
        "popover/default",
      ],
      slots: [
        { name: "grid", dataSlot: "picker-popover-grid", description: "Radio group grid" },
        { name: "cell", dataSlot: "picker-popover-cell", description: "One option" },
      ],
    },
    {
      name: "share",
      title: "Share popover",
      description:
        "SharePopover: read-only link with an inline copy button (Clipboard API, polite live-region feedback, select + Ctrl+C fallback).",
      file: "share-popover.tsx",
      dependencies: ["react", "lucide-react"],
      registryDependencies: ["utils", "popover/default"],
      slots: [
        { name: "field", dataSlot: "share-popover-field", description: "Label + input + button" },
        { name: "input", dataSlot: "share-popover-input", description: "Link input" },
        { name: "copy", dataSlot: "share-popover-copy", description: "Copy button" },
        { name: "status", dataSlot: "share-popover-status", description: "Polite live region" },
      ],
    },
  ],
} satisfies RegistryItemMeta;

export default meta;
