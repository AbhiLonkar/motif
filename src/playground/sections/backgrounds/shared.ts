import { backgroundMeta, type BackgroundFade } from "@/registry/ui/background";
import type { RegistryVariant } from "@/registry/types";
import type { SegmentedOption } from "@/playground/components/Segmented";

export function variantMeta(name: string): RegistryVariant {
  const found = backgroundMeta.variants.find((v) => v.name === name);
  if (!found) throw new Error(`meta.ts has no background variant named "${name}"`);
  return found;
}

/** Props every background demo controls. */
export interface CommonBackgroundState {
  density: number;
  speed: number;
  opacity: number;
  fade: BackgroundFade;
}

export const fadeOptions: readonly SegmentedOption<BackgroundFade>[] = [
  { value: "none", label: "None" },
  { value: "radial", label: "Radial" },
  { value: "edges", label: "Edges" },
  { value: "top", label: "Top" },
  { value: "bottom", label: "Bottom" },
];
