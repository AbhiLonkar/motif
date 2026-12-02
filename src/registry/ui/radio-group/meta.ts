import type { RegistryItemMeta } from "@/registry/types";

export const meta = {
  name: "radio-group",
  title: "Radio group",
  description:
    "APG Radio Group built on native <input type=radio> items sharing one name (FormData, browser required validation, one tab stop, React Hook Form register all come free), with consistent arrow keys (RTL-aware, disabled skipped) plus card, segmented, media and animated-dot variants.",
  category: "ui",
  variants: [
    {
      name: "default",
      title: "Radio group",
      description:
        "RadioGroup (role=radiogroup, value / defaultValue / onValueChange, name, required, disabled, read-only, orientation, RTL arrows) and RadioGroupItem (native radio, label + description, sizes). Native inputs are used instead of a custom roving-tabindex widget so form submission and validation need no hidden inputs; only the arrow keys are handled in JS.",
      file: "radio-group.tsx",
      dependencies: ["react", "class-variance-authority"],
      registryDependencies: [
        "utils",
        "compose",
        "use-controllable-state",
        "use-merged-refs",
        "use-field",
      ],
      cssVars: [
        {
          name: "--radio-size",
          default: "per size: sm 1rem, md 1.25rem, lg 1.5rem",
          description: "Radio diameter",
        },
        { name: "--radio-color", default: "var(--color-primary)", description: "Checked colour" },
      ],
      slots: [
        { name: "item", dataSlot: "radio-group-item", description: "Item root" },
        { name: "box", dataSlot: "radio-group-box", description: "Round control wrapper" },
        { name: "input", dataSlot: "radio-group-input", description: "The native radio" },
        { name: "indicator", dataSlot: "radio-group-indicator", description: "The visual circle" },
        { name: "label", dataSlot: "radio-group-label", description: "Label text" },
        { name: "description", dataSlot: "radio-group-description", description: "Help text" },
      ],
    },
    {
      name: "card",
      title: "Radio cards",
      description:
        "Plan / pricing picker: the whole card is the label of a native radio, with title, description, an inline “Recommended” badge, meta (price) and media slots.",
      file: "card-radio-group.tsx",
      dependencies: ["react"],
      registryDependencies: ["utils", "radio-group/default"],
      cssVars: [{ name: "--radio-card-padding", default: "1rem", description: "Card padding" }],
      slots: [
        { name: "card", dataSlot: "radio-card", description: "The card label" },
        { name: "title", dataSlot: "radio-card-title", description: "Title" },
        { name: "badge", dataSlot: "radio-card-badge", description: "Badge (e.g. Recommended)" },
        { name: "description", dataSlot: "radio-card-description", description: "Description" },
        { name: "meta", dataSlot: "radio-card-meta", description: "Trailing meta (price)" },
        { name: "media", dataSlot: "radio-card-media", description: "Leading media" },
      ],
    },
    {
      name: "segmented",
      title: "Segmented",
      description:
        "Segmented-control look over native radios: SegmentedRadioGroup + SegmentedRadioItem (label, optional icon).",
      file: "segmented-radio-group.tsx",
      dependencies: ["react"],
      registryDependencies: ["utils", "radio-group/default"],
      cssVars: [
        { name: "--segmented-radio-height", default: "2.25rem", description: "Segment height" },
      ],
      slots: [
        { name: "item", dataSlot: "segmented-radio-item", description: "A segment" },
        { name: "label", dataSlot: "segmented-radio-label", description: "Segment label" },
      ],
    },
    {
      name: "media",
      title: "Icons / images",
      description:
        "Tiles with an icon or image above the label (theme picker, payment method); the tile is the label of a native radio.",
      file: "media-radio-group.tsx",
      dependencies: ["react"],
      registryDependencies: ["utils", "radio-group/default"],
      cssVars: [{ name: "--media-radio-size", default: "5rem", description: "Media area height" }],
      slots: [
        { name: "item", dataSlot: "media-radio-item", description: "The tile" },
        { name: "media", dataSlot: "media-radio-media", description: "Icon / image area" },
        { name: "label", dataSlot: "media-radio-label", description: "Tile label" },
      ],
    },
    {
      name: "animated",
      title: "Animated dot",
      description: "The dot springs in and out (fade with reduced motion).",
      file: "animated-radio-group.tsx",
      dependencies: ["motion"],
      registryDependencies: ["motion-tokens", "radio-group/default"],
      slots: [{ name: "dot", dataSlot: "animated-radio-dot", description: "The animated dot" }],
    },
  ],
} satisfies RegistryItemMeta;

export default meta;
