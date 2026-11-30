import { cardMeta } from "@/registry/ui/card";
import { BaseCardDemo } from "./cards/BaseCardDemo";
import { CardStates } from "./cards/CardStates";
import {
  ExpandableDemo,
  FlipDemo,
  GlassDemo,
  GradientBorderDemo,
  RevealDemo,
  SpotlightDemo,
  TiltDemo,
} from "./cards/CardVariantDemos";
import { ProductGrid } from "./cards/ProductGrid";
import { SectionHeader } from "./SectionHeader";

export function CardsSection() {
  return (
    <section id="cards" aria-labelledby="cards-title" className="scroll-mt-32 space-y-6">
      <SectionHeader
        id="cards-title"
        title={cardMeta.title}
        description={cardMeta.description}
        count={cardMeta.variants.length}
      />
      <BaseCardDemo />
      <CardStates />
      <SpotlightDemo />
      <TiltDemo />
      <GlassDemo />
      <GradientBorderDemo />
      <RevealDemo />
      <ExpandableDemo />
      <FlipDemo />
      <ProductGrid />
    </section>
  );
}
