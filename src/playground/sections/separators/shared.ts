import type { SegmentedOption } from "@/playground/components/Segmented";
import type { RegistryVariant } from "@/registry/types";
import {
  separatorMeta,
  type SeparatorAlign,
  type SeparatorOrientation,
} from "@/registry/ui/separator";

export function separatorVariantMeta(name: string): RegistryVariant {
  const found = separatorMeta.variants.find((v) => v.name === name);
  if (!found) throw new Error(`meta.ts has no separator variant named "${name}"`);
  return found;
}

export const orientationOptions: readonly SegmentedOption<SeparatorOrientation>[] = [
  { value: "horizontal", label: "horizontal" },
  { value: "vertical", label: "vertical" },
];

export const alignOptions: readonly SegmentedOption<SeparatorAlign>[] = [
  { value: "start", label: "start" },
  { value: "center", label: "center" },
  { value: "end", label: "end" },
];

export type ThicknessOption = "1px" | "2px" | "4px";
export const thicknessOptions: readonly SegmentedOption<ThicknessOption>[] = [
  { value: "1px", label: "1px" },
  { value: "2px", label: "2px" },
  { value: "4px", label: "4px" },
];

export type LabelOption = "none" | "short" | "long" | "icon";
export const labelOptions: readonly SegmentedOption<LabelOption>[] = [
  { value: "none", label: "none" },
  { value: "short", label: "short" },
  { value: "long", label: "long" },
  { value: "icon", label: "icon" },
];

export const LONG_LABEL =
  "Everything below this line arrived after your last visit on Tuesday afternoon";
