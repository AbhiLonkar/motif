import { pointerMeta } from "@/registry/ui/pointer";
import { useIsTouch } from "@/lib/use-media-query";
import { GlobalPointerDemo } from "./pointers/GlobalPointerDemo";
import {
  BasePointerDemo,
  BlendDemo,
  DotRingDemo,
  FollowerDemo,
  LabelDemo,
  MagneticDemo,
  SpotlightRevealDemo,
  TrailDemo,
} from "./pointers/PointerDemos";
import { SectionHeader } from "./SectionHeader";

export { GlobalPointerStress } from "./pointers/GlobalPointerDemo";

export function PointersSection() {
  const isTouch = useIsTouch();
  return (
    <section id="pointers" aria-labelledby="pointers-title" className="scroll-mt-32 space-y-6">
      <SectionHeader
        id="pointers-title"
        title={pointerMeta.title}
        description={pointerMeta.description}
        count={pointerMeta.variants.length}
      />
      {isTouch && (
        <p
          role="note"
          className="rounded-lg border border-border bg-muted px-4 py-3 text-sm text-muted-foreground"
        >
          Custom pointers are disabled on touch devices. The demos below show the native behaviour;
          Spotlight Reveal still works through its Reveal button.
        </p>
      )}
      <BasePointerDemo />
      <DotRingDemo />
      <BlendDemo />
      <TrailDemo />
      <LabelDemo />
      <MagneticDemo />
      <SpotlightRevealDemo />
      <FollowerDemo />
      <GlobalPointerDemo />
    </section>
  );
}
