import { pointerMeta, type PointerSize } from "@/registry/ui/pointer";
import type { RegistryVariant } from "@/registry/types";
import type { SegmentedOption } from "@/playground/components/Segmented";

export function variantMeta(name: string): RegistryVariant {
  const found = pointerMeta.variants.find((v) => v.name === name);
  if (!found) throw new Error(`meta.ts has no pointer variant named "${name}"`);
  return found;
}

export type ColorPreset = "default" | "primary" | "destructive" | "info";

/** Full class strings (Tailwind must see them literally). The label pill gets a paired foreground. */
export const colorClass: Record<ColorPreset, string> = {
  default: "",
  primary:
    "[--pointer-color:var(--color-primary)] [--label-pointer-foreground:var(--color-primary-foreground)]",
  destructive:
    "[--pointer-color:var(--color-destructive)] [--label-pointer-foreground:var(--color-destructive-foreground)]",
  info: "[--pointer-color:var(--color-info)] [--label-pointer-foreground:var(--color-info-foreground)]",
};

export const colorOptions: readonly SegmentedOption<ColorPreset>[] = [
  { value: "default", label: "Default" },
  { value: "primary", label: "Primary" },
  { value: "destructive", label: "Destructive" },
  { value: "info", label: "Info" },
];

export const sizeOptions: readonly SegmentedOption<PointerSize>[] = [
  { value: "sm", label: "sm" },
  { value: "md", label: "md" },
  { value: "lg", label: "lg" },
];

/** Classes for a demo PointerArea. */
export const areaClass =
  "w-full rounded-lg border border-dashed border-border bg-background/60 p-4 sm:p-5";
