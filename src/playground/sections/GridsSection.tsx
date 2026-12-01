import { gridMeta } from "@/registry/ui/grid";
import {
  BentoDemo,
  FilterableDemo,
  GridDemo,
  InfiniteDemo,
  MasonryDemo,
  VirtualDemo,
} from "./grids/GridDemos";
import { SectionHeader } from "./SectionHeader";

export { MasonryStress } from "./grids/GridDemos";

export function GridsSection() {
  return (
    <section id="grids" aria-labelledby="grids-title" className="scroll-mt-32 space-y-6">
      <SectionHeader
        id="grids-title"
        title={gridMeta.title}
        description={gridMeta.description}
        count={gridMeta.variants.length}
      />
      <GridDemo />
      <BentoDemo />
      <MasonryDemo />
      <FilterableDemo />
      <InfiniteDemo />
      <VirtualDemo />
    </section>
  );
}
