import type { RegistryItemMeta } from "@/registry/types";

const base = ["utils", "checkbox/default"];

const baseCssVars = [
  {
    name: "--checkbox-size",
    default: "per size: sm 1rem, md 1.25rem, lg 1.5rem",
    description: "Box size",
  },
  {
    name: "--checkbox-radius",
    default: "calc(var(--radius) - 4px)",
    description: "Box corner radius",
  },
  { name: "--checkbox-color", default: "var(--color-primary)", description: "Checked fill colour" },
];

export const meta = {
  name: "checkbox",
  title: "Checkbox",
  description:
    "A real <input type=checkbox> (native semantics, FormData, label click, React Hook Form register) with a styled box, tri-state indeterminate (DOM property + aria-checked=mixed), a CheckboxGroup with min / max validation and select-all, plus animated, card and list variants.",
  category: "ui",
  variants: [
    {
      name: "default",
      title: "Checkbox",
      description:
        "Native checkbox input, checked / defaultChecked / onCheckedChange, indeterminate, sizes, label + description, invalid / disabled / read-only, Field and FormField wiring.",
      file: "checkbox.tsx",
      dependencies: ["react", "class-variance-authority", "lucide-react", "motion"],
      registryDependencies: ["utils", "compose", "use-merged-refs", "use-field"],
      cssVars: baseCssVars,
      slots: [
        {
          name: "box",
          dataSlot: "checkbox-box",
          description: "Box wrapper (size / radius variables)",
        },
        {
          name: "input",
          dataSlot: "checkbox-input",
          description: "The native input (covers the box)",
        },
        { name: "indicator", dataSlot: "checkbox-indicator", description: "The visual box" },
        { name: "label", dataSlot: "checkbox-label", description: "Label text" },
        { name: "description", dataSlot: "checkbox-description", description: "Help text" },
      ],
    },
    {
      name: "group",
      title: "Checkbox group",
      description:
        "A fieldset of checkboxes sharing a string[] value: controlled / uncontrolled, min / max validation with messages, select-all with a correct indeterminate state, orientation, disabled items, legend or Field label.",
      file: "checkbox-group.tsx",
      dependencies: ["react"],
      registryDependencies: [
        "utils",
        "compose",
        "use-controllable-state",
        "use-field",
        "checkbox/default",
      ],
      slots: [
        { name: "legend", dataSlot: "checkbox-group-legend", description: "Legend" },
        { name: "items", dataSlot: "checkbox-group-items", description: "Item container" },
        { name: "selectAll", dataSlot: "checkbox-group-select-all", description: "Select-all box" },
        {
          name: "error",
          dataSlot: "checkbox-group-error",
          description: "Min / max message (polite live region)",
        },
      ],
    },
    {
      name: "draw",
      title: "Animated checkmark",
      description:
        "The checkmark (and the indeterminate dash) is drawn with an SVG path (pathLength); instant with reduced motion.",
      file: "draw-checkbox.tsx",
      dependencies: ["motion"],
      registryDependencies: ["motion-tokens", "checkbox/default"],
      slots: [{ name: "mark", dataSlot: "draw-checkbox-mark", description: "The SVG mark" }],
    },
    {
      name: "card",
      title: "Checkbox card",
      description:
        "The whole card is the label of a real checkbox: title, description, media and meta slots; selected, focus, disabled and invalid states via has-* selectors.",
      file: "checkbox-card.tsx",
      dependencies: ["react"],
      registryDependencies: ["utils", "checkbox/default"],
      cssVars: [{ name: "--checkbox-card-padding", default: "1rem", description: "Card padding" }],
      slots: [
        { name: "card", dataSlot: "checkbox-card", description: "The card label" },
        { name: "media", dataSlot: "checkbox-card-media", description: "Leading media" },
        { name: "title", dataSlot: "checkbox-card-title", description: "Title" },
        { name: "description", dataSlot: "checkbox-card-description", description: "Description" },
        { name: "meta", dataSlot: "checkbox-card-meta", description: "Trailing meta" },
      ],
    },
    {
      name: "list",
      title: "Checkbox list",
      description:
        "A CheckboxGroup rendered as a divided list with a label and description per row (items array).",
      file: "checkbox-list.tsx",
      dependencies: ["react"],
      registryDependencies: [...base, "checkbox/group"],
    },
  ],
} satisfies RegistryItemMeta;

export default meta;
