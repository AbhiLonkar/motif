import { badgeMeta } from "@/registry/ui/badge";
import { BadgeStateMatrix } from "./badges/BadgeStateMatrix";
import {
  BadgeListDemo,
  BaseBadgeDemo,
  PulseBadgeDemo,
  ShineBadgeDemo,
} from "./badges/BadgeVariantDemos";
import { CountBadgeDemo } from "./badges/CountBadgeDemo";
import { TagListDemo } from "./badges/TagListDemo";
import { SectionHeader } from "./SectionHeader";

export function BadgesSection() {
  return (
    <section id="badges" aria-labelledby="badges-title" className="scroll-mt-32 space-y-6">
      <SectionHeader
        id="badges-title"
        title={badgeMeta.title}
        description={badgeMeta.description}
        count={badgeMeta.variants.length}
      />
      <BaseBadgeDemo />
      <BadgeStateMatrix />
      <PulseBadgeDemo />
      <CountBadgeDemo />
      <ShineBadgeDemo />
      <BadgeListDemo />
      <TagListDemo />
    </section>
  );
}
