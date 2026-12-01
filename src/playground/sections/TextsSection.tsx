import { SplitRevealText, textMeta } from "@/registry/ui/text";
import { SectionHeader } from "./SectionHeader";
import {
  BlurInDemo,
  GradientDemo,
  HighlightDemo,
  NumberTickerDemo,
  RotatingWordsDemo,
  ScrambleDemo,
  SplitRevealDemo,
  TypewriterDemo,
} from "./texts/TextVariantDemos";

/** Animated variants only (the "default" entry is shared plumbing, not a visible component). */
const componentCount = textMeta.variants.filter((v) => v.name !== "default").length;

export function TextsSection() {
  return (
    <section id="texts" aria-labelledby="texts-title" className="scroll-mt-32 space-y-6">
      <SectionHeader
        id="texts-title"
        title={textMeta.title}
        description={textMeta.description}
        count={componentCount}
      />
      <SplitRevealDemo />
      <TypewriterDemo />
      <ScrambleDemo />
      <GradientDemo />
      <RotatingWordsDemo />
      <NumberTickerDemo />
      <HighlightDemo />
      <BlurInDemo />
    </section>
  );
}

/**
 * One split-reveal heading for the stress-test section (render many with different indexes).
 * Character mode on purpose: it's the heaviest variant (one motion span per character).
 */
export function TextStressItem({ index }: { index: number }) {
  return (
    <SplitRevealText
      as="h3"
      mode="chars"
      text={`Stress heading ${index + 1}: every character rises 🚀`}
      className="text-lg font-semibold text-foreground"
    />
  );
}
