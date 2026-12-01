import type { SegmentedOption } from "@/playground/components/Segmented";
import {
  avatarMeta,
  type AvatarGroupStacking,
  type AvatarPresence,
  type AvatarShape,
  type AvatarSize,
} from "@/registry/ui/avatar";
import type { RegistryVariant } from "@/registry/types";
import { BROKEN_IMAGE_URL, placeholderImage } from "@/playground/lib/mock";

export type DemoImage = "placeholder" | "broken" | "none";

export function demoImageSrc(image: DemoImage, seed: number) {
  if (image === "placeholder") return placeholderImage(seed, 128, 128);
  if (image === "broken") return BROKEN_IMAGE_URL;
  return undefined;
}

export function avatarVariantMeta(name: string): RegistryVariant {
  const found = avatarMeta.variants.find((v) => v.name === name);
  if (!found) throw new Error(`meta.ts has no avatar variant named "${name}"`);
  return found;
}

export const SIZES: readonly AvatarSize[] = ["xs", "sm", "md", "lg", "xl"];
export const SHAPES: readonly AvatarShape[] = ["circle", "rounded", "square"];
export const STATUSES: readonly AvatarPresence[] = ["online", "away", "busy", "offline"];

export const sizeOptions: readonly SegmentedOption<AvatarSize>[] = SIZES.map((s) => ({
  value: s,
  label: s,
}));
export const shapeOptions: readonly SegmentedOption<AvatarShape>[] = SHAPES.map((s) => ({
  value: s,
  label: s,
}));
export const presenceOptions: readonly SegmentedOption<AvatarPresence>[] = STATUSES.map((s) => ({
  value: s,
  label: s,
}));

export type StatusOption = AvatarPresence | "none";
export const statusOptions: readonly SegmentedOption<StatusOption>[] = [
  { value: "none", label: "none" },
  ...presenceOptions,
];

export type DelayOption = "0" | "300" | "1000";
export const delayOptions: readonly SegmentedOption<DelayOption>[] = [
  { value: "0", label: "0ms" },
  { value: "300", label: "300ms" },
  { value: "1000", label: "1s" },
];

export type MaxOption = "2" | "3" | "4" | "all";
export const maxOptions: readonly SegmentedOption<MaxOption>[] = [
  { value: "2", label: "2" },
  { value: "3", label: "3" },
  { value: "4", label: "4" },
  { value: "all", label: "all" },
];
export function maxValue(option: MaxOption) {
  return option === "all" ? undefined : Number(option);
}

export const stackingOptions: readonly SegmentedOption<AvatarGroupStacking>[] = [
  { value: "first-on-top", label: "first on top" },
  { value: "last-on-top", label: "last on top" },
];

export interface DemoUser {
  id: string;
  /** Missing on purpose for one user (icon fallback). */
  name?: string;
  role: string;
  seed: number;
  status: AvatarPresence;
  /** Points at a URL that 404s (initials fallback). */
  brokenImage?: boolean;
}

export const USERS: readonly DemoUser[] = [
  { id: "u1", name: "Ada Lovelace", role: "Analyst", seed: 0, status: "online" },
  { id: "u2", name: "Grace Hopper", role: "Rear admiral", seed: 1, status: "busy" },
  {
    id: "u3",
    name: "Alan Turing",
    role: "Cryptanalyst",
    seed: 2,
    status: "away",
    brokenImage: true,
  },
  { id: "u4", role: "Unknown contributor", seed: 3, status: "offline" },
  { id: "u5", name: "Katherine Johnson", role: "Mathematician", seed: 4, status: "online" },
  { id: "u6", name: "Linus Torvalds", role: "Maintainer", seed: 5, status: "away" },
  { id: "u7", name: "Margaret Hamilton", role: "Engineer", seed: 6, status: "offline" },
];

/** The initials edge cases from the spec (input → getInitials). */
export const INITIALS_CASES: readonly (string | undefined)[] = [
  "Ada Lovelace",
  "  Plato  ",
  "Jean-Luc Picard",
  "李小龙",
  "Zoë Saldaña",
  "🙂 Smiley",
  "",
  undefined,
];
