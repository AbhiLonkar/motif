import type { SegmentedOption } from "@/playground/components/Segmented";
import type { RegistryVariant } from "@/registry/types";
import { skeletonMeta, type SkeletonAnimation } from "@/registry/ui/skeleton";

export function skeletonVariantMeta(name: string): RegistryVariant {
  const found = skeletonMeta.variants.find((v) => v.name === name);
  if (!found) throw new Error(`meta.ts has no skeleton variant named "${name}"`);
  return found;
}

export const ANIMATIONS: readonly SkeletonAnimation[] = ["pulse", "shimmer", "wave", "none"];

export const animationOptions: readonly SegmentedOption<SkeletonAnimation>[] = ANIMATIONS.map(
  (value) => ({ value, label: value }),
);

/** Segmented options for numeric controls (values stay strings; convert with Number()). */
export function numberOptions(values: readonly number[]): SegmentedOption<string>[] {
  return values.map((value) => ({ value: String(value), label: String(value) }));
}
