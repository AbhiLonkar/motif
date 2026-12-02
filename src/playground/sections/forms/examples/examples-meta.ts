import type { RegistryItemMeta } from "@/registry/types";

/**
 * Nav entry for the example forms. Playground only: these are not registry items (nothing
 * here is shipped), so `file` points at the playground source for reference.
 */
const example = (name: string, title: string, description: string, file: string) => ({
  name,
  title,
  description,
  file,
  dependencies: [],
  registryDependencies: [],
});

export const examplesMeta = {
  name: "examples",
  title: "Example forms",
  description:
    "Complete forms built from Motif controls: checkout, settings, wizard and filters, plus React Hook Form + Zod and TanStack Form integrations.",
  category: "ui",
  variants: [
    example(
      "checkout",
      "Checkout",
      "Contact, address with async regions, shipping radio cards, masked card number, async promo code, server errors mapped to fields.",
      "examples/CheckoutExample.tsx",
    ),
    example(
      "settings",
      "Settings page",
      "Vertical tabs, autosaving async switches, notification CheckboxGroup, avatar upload, Save / Discard bar, unsaved-changes guard.",
      "examples/SettingsExample.tsx",
    ),
    example(
      "wizard",
      "Multi-step wizard",
      "Per-step validation, values kept across steps, review step, submit.",
      "examples/WizardExample.tsx",
    ),
    example(
      "filters",
      "Filters panel",
      "Price range slider, CheckboxGroup, view ToggleGroup and multi Select driving a debounced, stale-safe result list.",
      "examples/FiltersExample.tsx",
    ),
    example(
      "react-hook-form",
      "React Hook Form + Zod",
      "The checkout with register for native controls and Controller for the rest.",
      "examples/CheckoutRhfExample.tsx",
    ),
    example(
      "tanstack-form",
      "TanStack Form",
      "A small TanStack Form proving every control binds without adapters.",
      "examples/TanstackFormExample.tsx",
    ),
  ],
} satisfies RegistryItemMeta;
