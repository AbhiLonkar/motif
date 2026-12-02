import type { RegistryItemMeta } from "@/registry/types";

export const meta = {
  name: "field",
  title: "Field",
  description:
    "Field primitives that wire labels, descriptions, errors and counters to any input accessibly: Field, FieldLabel, FieldDescription, FieldError, FieldCounter, Fieldset, FieldLegend, FieldGroup.",
  category: "ui",
  variants: [
    {
      name: "default",
      title: "Field",
      description:
        "Generated ids, aria-describedby with only the parts that exist, aria-invalid / aria-errormessage, required asterisk (aria-hidden) or “(optional)”, polite error after interaction, state data attributes, vertical / horizontal layout.",
      file: "field.tsx",
      dependencies: ["react"],
      registryDependencies: ["utils", "compose", "use-field"],
      cssVars: [
        { name: "--field-gap", default: "0.375rem", description: "Space between parts" },
        {
          name: "--field-label-width",
          default: "10rem",
          description: "Label column width (horizontal layout, md+)",
        },
      ],
      slots: [
        { name: "label", dataSlot: "field-label", description: "Label" },
        { name: "required", dataSlot: "field-required", description: "Required asterisk" },
        { name: "optional", dataSlot: "field-optional", description: "“(optional)” marker" },
        { name: "description", dataSlot: "field-description", description: "Help text" },
        { name: "error", dataSlot: "field-error", description: "Error message(s)" },
        { name: "counter", dataSlot: "field-counter", description: "Character counter" },
        { name: "fieldset", dataSlot: "fieldset", description: "Fieldset" },
        { name: "legend", dataSlot: "field-legend", description: "Legend" },
        { name: "group", dataSlot: "field-group", description: "Field stack" },
      ],
    },
  ],
} satisfies RegistryItemMeta;

export default meta;
