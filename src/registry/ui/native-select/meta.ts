import type { RegistryItemMeta } from "@/registry/types";

export const meta = {
  name: "native-select",
  title: "Native select",
  description:
    "A styled native <select>: custom chevron, tokens, sizes, invalid state, optgroups and a placeholder option that can't be re-selected when required. The recommended default on mobile and for simple lists; FormData and React Hook Form register() work natively.",
  category: "ui",
  variants: [
    {
      name: "default",
      title: "NativeSelect",
      description:
        "Real <select> with appearance-none + a chevron: sm / md / lg, Field wiring (label, description, aria-invalid), placeholder option (disabled + hidden while required), optgroups, multiple, FormField binding. className styles the <select>; classNames styles the wrapper and icon.",
      file: "native-select.tsx",
      dependencies: ["react", "class-variance-authority", "lucide-react"],
      registryDependencies: ["utils", "compose", "use-merged-refs", "use-field"],
      cssVars: [
        {
          name: "--native-select-font-size",
          default: "per size: sm 0.8125rem, md 0.875rem, lg 1rem",
          description: "Font size from the md breakpoint up (16px below it, so iOS doesn't zoom)",
        },
      ],
      slots: [
        {
          name: "wrapper",
          dataSlot: "native-select-wrapper",
          description: "Positions the chevron",
        },
        { name: "icon", dataSlot: "native-select-icon", description: "Chevron wrapper" },
      ],
    },
  ],
} satisfies RegistryItemMeta;

export default meta;
