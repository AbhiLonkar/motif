import type { ComponentType } from "react";
import { avatarMeta } from "@/registry/ui/avatar";
import { badgeMeta } from "@/registry/ui/badge";
import { buttonMeta } from "@/registry/ui/button";
import { cardMeta } from "@/registry/ui/card";
import type { RegistryItemMeta } from "@/registry/types";
import { AvatarsSection } from "./sections/AvatarsSection";
import { BadgesSection } from "./sections/BadgesSection";
import { ButtonsSection } from "./sections/ButtonsSection";
import { CardsSection } from "./sections/CardsSection";

export interface Family {
  /** Anchor id, used by the left nav. Must match the section's id. */
  id: string;
  meta: RegistryItemMeta;
  Section: ComponentType;
}

/** Add a new component family here to show it in the playground. */
export const families: Family[] = [
  { id: "buttons", meta: buttonMeta, Section: ButtonsSection },
  { id: "cards", meta: cardMeta, Section: CardsSection },
  { id: "badges", meta: badgeMeta, Section: BadgesSection },
  { id: "avatars", meta: avatarMeta, Section: AvatarsSection },
];
