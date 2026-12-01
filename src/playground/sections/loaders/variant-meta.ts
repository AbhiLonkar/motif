import { loaderMeta } from "@/registry/ui/loader";
import type { RegistryVariant } from "@/registry/types";

export function variantMeta(name: string): RegistryVariant {
  const found = loaderMeta.variants.find((v) => v.name === name);
  if (!found) throw new Error(`meta.ts has no loader variant named "${name}"`);
  return found;
}
