import { cardMeta } from "@/registry/ui/card";
import type { RegistryVariant } from "@/registry/types";

export function variantMeta(name: string): RegistryVariant {
  const found = cardMeta.variants.find((v) => v.name === name);
  if (!found) throw new Error(`meta.ts has no card variant named "${name}"`);
  return found;
}
