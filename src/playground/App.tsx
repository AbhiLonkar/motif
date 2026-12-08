import { useEffect, useState } from "react";
import { MotionConfig } from "motion/react";
import { Shell } from "./components/Shell";
import { families } from "./families";
import { PlaygroundSettingsProvider, usePlaygroundSettings } from "./lib/settings";
import { Diagnostics } from "./components/Diagnostics";
import { StressTest } from "./sections/StressTest";
import { usePortalScope } from "./sections/overlays/portal-scope";
import { Toaster } from "@/registry/ui/toast";
import { PlaygroundPalette } from "./components/PlaygroundPalette";

/** The one global Toaster (F8), re-applying Theme override / RTL since it is portalled. */
function PlaygroundToaster() {
  const scope = usePortalScope();
  return <Toaster className={scope.className} dir={scope.dir} />;
}

export function App() {
  return (
    <PlaygroundSettingsProvider>
      <Playground />
    </PlaygroundSettingsProvider>
  );
}

/** `?only=cards` renders a single family (handy for focused testing and screenshots). */
const only = new URLSearchParams(window.location.search).get("only");
const visibleFamilies = only ? families.filter((f) => f.id === only) : families;

function Playground() {
  const [activeId, setActiveId] = useState(visibleFamilies[0]?.id ?? "");
  // Lives in settings so the ⌘K palette can toggle it too.
  const { stressTest, mountSections, reducedMotion, set } = usePlaygroundSettings();

  // Highlight the nav item for the section nearest the top of the viewport.
  useEffect(() => {
    const sections = families
      .map((f) => document.getElementById(f.id))
      .filter((el): el is HTMLElement => el !== null);
    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((e) => e.isIntersecting)
          .sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top)[0];
        if (visible) setActiveId(visible.target.id);
      },
      { rootMargin: "-120px 0px -60% 0px" },
    );
    for (const section of sections) observer.observe(section);
    return () => observer.disconnect();
  }, [mountSections]);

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
        onReducedMotionChange={(next) => set("reducedMotion", next)}
      >
        {mountSections ? (
          <div className="space-y-16">
            {stressTest && <StressTest />}
            {visibleFamilies.map(({ id, Section }) => (
              <Section key={id} />
            ))}
          </div>
        ) : (
          <p className="rounded-lg border border-dashed border-border p-8 text-center text-muted-foreground">
            Sections unmounted (Diagnostics → Mount sections). Compare the leak counters now.
          </p>
        )}
        <Diagnostics />
        <PlaygroundToaster />
        {/* Outside the mountSections check: ⌘K must work even with the sections unmounted. */}
        <PlaygroundPalette />
      </Shell>
    </MotionConfig>
  );
}
