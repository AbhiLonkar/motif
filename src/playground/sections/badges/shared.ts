import type { SegmentedOption } from "@/playground/components/Segmented";
import type { RegistryVariant } from "@/registry/types";
import { badgeMeta, type BadgeSize, type BadgeVariant } from "@/registry/ui/badge";

export function badgeVariantMeta(name: string): RegistryVariant {
  const found = badgeMeta.variants.find((v) => v.name === name);
  if (!found) throw new Error(`meta.ts has no badge variant named "${name}"`);
  return found;
}

export const BADGE_VARIANTS: readonly BadgeVariant[] = [
  "default",
  "secondary",
  "outline",
  "destructive",
  "success",
  "warning",
  "info",
];

export const BADGE_SIZES: readonly BadgeSize[] = ["sm", "md", "lg"];

const capitalize = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

export const variantOptions: readonly SegmentedOption<BadgeVariant>[] = BADGE_VARIANTS.map(
  (value) => ({ value, label: capitalize(value) }),
);

export const sizeOptions: readonly SegmentedOption<BadgeSize>[] = BADGE_SIZES.map((value) => ({
  value,
  label: value,
}));

/** Matrix / demo handler for removable badges that should stay put. */
export const noop = () => {};
