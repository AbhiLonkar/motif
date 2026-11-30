import { useState } from "react";
import { MotionConfig } from "motion/react";
import { Shell } from "./components/Shell";
import { families } from "./families";

export function App() {
  // Forces the reduced-motion path in every component via MotionConfig.
  const [reducedMotion, setReducedMotion] = useState(false);
  const [activeId] = useState(families[0]?.id ?? "");

  return (
    <MotionConfig reducedMotion={reducedMotion ? "always" : "user"}>
      <Shell
        nav={families.map((f) => ({
          id: f.id,
          title: f.meta.title,
          count: f.meta.variants.length,
        }))}
        activeId={activeId}
        reducedMotion={reducedMotion}
        onReducedMotionChange={setReducedMotion}
      >
        <div className="space-y-16">
          {families.map(({ id, Section }) => (
            <Section key={id} />
          ))}
        </div>
      </Shell>
    </MotionConfig>
  );
}
