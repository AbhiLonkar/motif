import type { ComponentType } from "react";
import { buttonMeta } from "@/registry/ui/button";
import type { RegistryItemMeta } from "@/registry/types";
import { ButtonsSection } from "./sections/ButtonsSection";

export interface Family {
  /** Anchor id, used by the left nav. */
  id: string;
  meta: RegistryItemMeta;
  Section: ComponentType;
}

/** Add a new component family here to show it in the playground. */
export const families: Family[] = [{ id: "buttons", meta: buttonMeta, Section: ButtonsSection }];
