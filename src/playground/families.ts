import type { ComponentType } from "react";
import { accordionMeta } from "@/registry/ui/accordion";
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
import { paginationMeta } from "@/registry/ui/pagination";
import { tabsMeta } from "@/registry/ui/tabs";
import { carouselMeta } from "@/registry/ui/carousel";
import { dockMeta } from "@/registry/ui/dock";
import { formMeta } from "@/registry/ui/form";
import { comboboxMeta } from "@/registry/ui/combobox";
import { commandMeta } from "@/registry/ui/command";
import { calendarMeta } from "@/registry/ui/calendar";
import { AccordionsSection } from "./sections/AccordionsSection";
import { AvatarsSection } from "./sections/AvatarsSection";
import { PaginationSection } from "./sections/PaginationSection";
import { TabsSection } from "./sections/TabsSection";
import { CarouselSection } from "./sections/CarouselSection";
import { DockSection } from "./sections/DockSection";
import { FormsSection } from "./sections/FormsSection";
import { formsMetas } from "./sections/forms/forms-metas";
import { OverlaysSection } from "./sections/OverlaysSection";
import { overlaysMetas } from "./sections/overlays/overlays-metas";
import { dialogMeta } from "@/registry/ui/dialog";
import { ExampleFormsSection } from "./sections/ExampleFormsSection";
import { examplesMeta } from "./sections/forms/examples/examples-meta";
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
import { ComboboxSection } from "./sections/ComboboxSection";
import { CommandSection } from "./sections/CommandSection";
import { DateSection } from "./sections/DateSection";
import { dateFieldsMetas } from "./sections/date/date-metas";
import { tableMeta } from "@/registry/ui/table";
import { dataTableMeta } from "@/registry/ui/data-table";
import { TablesSection } from "./sections/TablesSection";
import { barMeta } from "@/registry/ui/chart/bar";
import { ChartsSection } from "./sections/ChartsSection";
import { chartsMetas } from "./sections/charts/charts-metas";
import { DashboardSection } from "./sections/DashboardSection";
import { dashboardMeta } from "./sections/dashboard/dashboard-meta";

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
  { id: "tabs", meta: tabsMeta, Section: TabsSection },
  { id: "accordions", meta: accordionMeta, Section: AccordionsSection },
  { id: "pagination", meta: paginationMeta, Section: PaginationSection },
  { id: "carousel", meta: carouselMeta, Section: CarouselSection },
  { id: "dock", meta: dockMeta, Section: DockSection },
  {
    id: "forms",
    // One nav entry for all form families (see formsMetas).
    meta: {
      ...formMeta,
      title: "Forms",
      variants: formsMetas.flatMap((m) => m.variants),
    },
    Section: FormsSection,
  },
  { id: "examples", meta: examplesMeta, Section: ExampleFormsSection },
  {
    id: "overlays",
    // One nav entry for all overlay families (see overlaysMetas).
    meta: { ...dialogMeta, title: "Overlays", variants: overlaysMetas.flatMap((m) => m.variants) },
    Section: OverlaysSection,
  },
  { id: "combobox", meta: comboboxMeta, Section: ComboboxSection },
  { id: "command", meta: commandMeta, Section: CommandSection },
  {
    id: "date",
    // One nav entry for the whole date block (see dateFieldsMetas).
    meta: {
      ...calendarMeta,
      title: "Date & Time",
      variants: dateFieldsMetas.flatMap((m) => m.variants),
    },
    Section: DateSection,
  },
  {
    id: "tables",
    // One nav entry for the table primitives and the DataTable built on them.
    meta: {
      ...tableMeta,
      title: "Tables",
      variants: [...tableMeta.variants, ...dataTableMeta.variants],
    },
    Section: TablesSection,
  },
  {
    id: "charts",
    // One nav entry for every chart family (see chartsMetas).
    meta: { ...barMeta, title: "Charts", variants: chartsMetas.flatMap((m) => m.variants) },
    Section: ChartsSection,
  },
  { id: "dashboard", meta: dashboardMeta, Section: DashboardSection },
];
