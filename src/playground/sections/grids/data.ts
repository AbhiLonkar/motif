import { gridMeta } from "@/registry/ui/grid";
import type { RegistryVariant } from "@/registry/types";
import { BROKEN_IMAGE_URL, placeholderImage } from "@/playground/lib/mock";

export function gridVariantMeta(name: string): RegistryVariant {
  const found = gridMeta.variants.find((v) => v.name === name);
  if (!found) throw new Error(`grid meta has no variant "${name}"`);
  return found;
}

export const CATEGORIES = ["Design", "Engineering", "Research", "Marketing", "Ops"] as const;
export type Category = (typeof CATEGORIES)[number];

export interface GridDemoItem {
  id: string;
  title: string;
  /** Missing on some items, to exercise empty fields. */
  description?: string;
  /** Missing on some items. */
  price?: number;
  categories: Category[];
  image: string;
  /** Media height in px, for masonry. */
  height: number;
  /** Original position, for "default order" checks. */
  index: number;
}

/** mulberry32: tiny deterministic PRNG, so data is identical across renders and reloads. */
function prng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const ADJECTIVES = ["Quiet", "Bold", "Rapid", "Golden", "Lunar", "Modular", "Soft", "Vivid"];
const NOUNS = ["Orbit", "Canvas", "Signal", "Harbor", "Prism", "Atlas", "Field", "Studio"];
const SENTENCES = [
  "A compact overview with the essentials.",
  "Notes, links and a short summary of the latest changes across the team.",
  "Long-form write-up covering goals, constraints, trade-offs and the plan for the next quarter, including open questions.",
  "Checklist and owners.",
];

const cache = new Map<string, GridDemoItem[]>();

/**
 * Deterministic mock items. Every 9th has a broken image, every 7th has no description and
 * every 11th has no price. Cached per (count, seed) so 1,000 items are generated once.
 */
export function generateItems(count: number, seed = 7, offset = 0): GridDemoItem[] {
  const key = `${count}:${seed}:${offset}`;
  const cached = cache.get(key);
  if (cached) return cached;

  const rand = prng(seed + offset * 31);
  // Index is always in range (rand() < 1), so the cast only narrows away noUncheckedIndexedAccess.
  const pick = <T>(list: readonly T[]): T => list[Math.floor(rand() * list.length)] as T;
  const items: GridDemoItem[] = [];
  for (let i = 0; i < count; i++) {
    const index = offset + i;
    const primary = pick(CATEGORIES);
    const secondary = rand() > 0.6 ? pick(CATEGORIES) : primary;
    const height = 120 + Math.round(rand() * 200);
    items.push({
      id: `item-${seed}-${index}`,
      title: `${pick(ADJECTIVES)} ${pick(NOUNS)} ${index + 1}`,
      description: index % 7 === 3 ? undefined : pick(SENTENCES),
      price: index % 11 === 5 ? undefined : Math.round(rand() * 20000) / 100,
      categories: primary === secondary ? [primary] : [primary, secondary],
      image: index % 9 === 4 ? BROKEN_IMAGE_URL : placeholderImage(index, 480, height),
      height,
      index,
    });
  }
  cache.set(key, items);
  return items;
}

export const formatPrice = (price: number | undefined) =>
  price === undefined
    ? "Price on request"
    : new Intl.NumberFormat(undefined, { style: "currency", currency: "USD" }).format(price);
