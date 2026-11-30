import { skeletonMeta } from "@/registry/ui/skeleton";
import { SectionHeader } from "./SectionHeader";
import {
  BaseSkeletonDemo,
  SkeletonCardDemo,
  SkeletonFormDemo,
  SkeletonListItemDemo,
  SkeletonShapesDemo,
  SkeletonTableDemo,
  SkeletonTextDemo,
  SkeletonWrapperDemo,
} from "./skeletons/SkeletonDemos";
import { SkeletonRealData } from "./skeletons/SkeletonRealData";

export function SkeletonsSection() {
  return (
    <section id="skeletons" aria-labelledby="skeletons-title" className="scroll-mt-32 space-y-6">
      <SectionHeader
        id="skeletons-title"
        title={skeletonMeta.title}
        description={skeletonMeta.description}
        count={skeletonMeta.variants.length}
      />
      <BaseSkeletonDemo />
      <SkeletonTextDemo />
      <SkeletonShapesDemo />
      <SkeletonWrapperDemo />
      <SkeletonCardDemo />
      <SkeletonListItemDemo />
      <SkeletonTableDemo />
      <SkeletonFormDemo />
      <SkeletonRealData />
    </section>
  );
}
