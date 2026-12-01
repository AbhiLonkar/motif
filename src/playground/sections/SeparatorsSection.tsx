import { separatorMeta } from "@/registry/ui/separator";
import { SectionHeader } from "./SectionHeader";
import {
  AnimatedDrawSeparatorDemo,
  BaseSeparatorDemo,
  DashedSeparatorDemo,
  DottedSeparatorDemo,
  GlowSeparatorDemo,
  GradientFadeSeparatorDemo,
  OrnamentSeparatorDemo,
} from "./separators/SeparatorDemos";
import {
  SeparatorFormDemo,
  SeparatorListDemo,
  SeparatorToolbarDemo,
} from "./separators/SeparatorUsageDemos";

export function SeparatorsSection() {
  return (
    <section id="separators" aria-labelledby="separators-title" className="scroll-mt-32 space-y-6">
      <SectionHeader
        id="separators-title"
        title={separatorMeta.title}
        description={separatorMeta.description}
        count={separatorMeta.variants.length}
      />
      <BaseSeparatorDemo />
      <DashedSeparatorDemo />
      <DottedSeparatorDemo />
      <GradientFadeSeparatorDemo />
      <AnimatedDrawSeparatorDemo />
      <GlowSeparatorDemo />
      <OrnamentSeparatorDemo />
      <SeparatorToolbarDemo />
      <SeparatorFormDemo />
      <SeparatorListDemo />
    </section>
  );
}
