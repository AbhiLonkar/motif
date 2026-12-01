import type { ComponentType } from "react";
import { avatarMeta } from "@/registry/ui/avatar";
import { backgroundMeta } from "@/registry/ui/background";
import { gridMeta } from "@/registry/ui/grid";
import { pointerMeta } from "@/registry/ui/pointer";
import { badgeMeta } from "@/registry/ui/badge";
import { buttonMeta } from "@/registry/ui/button";
import { cardMeta } from "@/registry/ui/card";
import { loaderMeta } from "@/registry/ui/loader";
import { separatorMeta } from "@/registry/ui/separator";
import { skeletonMeta } from "@/registry/ui/skeleton";
import { textMeta } from "@/registry/ui/text";
import type { RegistryItemMeta } from "@/registry/types";
import { AvatarsSection } from "./sections/AvatarsSection";
import { BackgroundsSection } from "./sections/BackgroundsSection";
import { GridsSection } from "./sections/GridsSection";
import { PointersSection } from "./sections/PointersSection";
import { BadgesSection } from "./sections/BadgesSection";
import { ButtonsSection } from "./sections/ButtonsSection";
import { CardsSection } from "./sections/CardsSection";
import { LoadersSection } from "./sections/LoadersSection";
import { SeparatorsSection } from "./sections/SeparatorsSection";
import { SkeletonsSection } from "./sections/SkeletonsSection";
import { TextsSection } from "./sections/TextsSection";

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
  { id: "texts", meta: textMeta, Section: TextsSection },
  { id: "loaders", meta: loaderMeta, Section: LoadersSection },
  { id: "skeletons", meta: skeletonMeta, Section: SkeletonsSection },
  { id: "separators", meta: separatorMeta, Section: SeparatorsSection },
  { id: "backgrounds", meta: backgroundMeta, Section: BackgroundsSection },
  { id: "pointers", meta: pointerMeta, Section: PointersSection },
  { id: "grids", meta: gridMeta, Section: GridsSection },
];
