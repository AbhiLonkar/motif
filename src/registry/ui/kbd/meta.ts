import type { RegistryItemMeta } from "@/registry/types";

export const meta = {
  name: "kbd",
  title: "Kbd",
  description:
    "Keyboard keys and shortcuts. Combos like \"Mod+K\" render per platform (⌘K on macOS, Ctrl+K elsewhere) with a visually hidden spoken label (\"Command K\" / \"Control K\").",
  category: "ui",
  variants: [
    {
      name: "default",
      title: "Kbd",
      description:
        "Kbd (one cap, or `split` into separate caps) and KbdGroup. `keys` is formatted with formatHotkey from the use-hotkeys lib (the same formatter menu shortcuts use); plain children render as is. Variants outline / ghost / solid, sizes sm / md / lg; platform detected after hydration (SSR-safe) or forced with `platform`.",
      file: "kbd.tsx",
      dependencies: ["react", "class-variance-authority"],
      registryDependencies: ["utils", "use-hotkeys"],
      cssVars: [{ name: "--kbd-height", default: "1.25rem (size md)", description: "Key cap height" }],
      slots: [
        { name: "root", dataSlot: "kbd", description: "The key / combo" },
        { name: "key", dataSlot: "kbd-key", description: "A key cap (split) or the visual text" },
        { name: "separator", dataSlot: "kbd-separator", description: "'+' between split caps" },
        { name: "group", dataSlot: "kbd-group", description: "Inline group of keys" },
      ],
    },
  ],
} satisfies RegistryItemMeta;

export default meta;
