import type { ReactNode } from "react";
import {
  AuroraBackground,
  BeamsBackground,
  DotGridBackground,
  LineGridBackground,
  NoiseBackground,
  ParticlesBackground,
  RetroGridBackground,
  SpotlightBackground,
  backgroundMeta,
} from "@/registry/ui/background";
import { useIsTouch } from "@/lib/use-media-query";
import { PreviewFrame } from "@/playground/components/PreviewFrame";
import { RenderProbe } from "@/playground/components/RenderProbe";
import {
  AuroraDemo,
  BeamsDemo,
  DotGridDemo,
  LineGridDemo,
  NoiseDemo,
  ParticlesDemo,
  RetroGridDemo,
  SpotlightDemo,
} from "./backgrounds/BackgroundDemos";
import { FullPageDemo } from "./backgrounds/FullPageDemo";
import { SectionHeader } from "./SectionHeader";

export function BackgroundsSection() {
  const touch = useIsTouch();
  return (
    <section
      id="backgrounds"
      aria-labelledby="backgrounds-title"
      className="scroll-mt-32 space-y-6"
    >
      <SectionHeader
        id="backgrounds-title"
        title={backgroundMeta.title}
        description={backgroundMeta.description}
        count={backgroundMeta.variants.length}
      />
      {touch && (
        <p
          role="note"
          className="rounded-lg border border-border bg-muted px-4 py-3 text-sm text-muted-foreground"
        >
          Touch device detected: pointer-reactive features use their idle modes here. The dot-grid
          glow and particle repulsion are off, and the spotlight drifts on its own. Click ripples
          still work.
        </p>
      )}
      <DotGridDemo />
      <LineGridDemo />
      <AuroraDemo />
      <NoiseDemo />
      <ParticlesDemo />
      <BeamsDemo />
      <SpotlightDemo />
      <RetroGridDemo />
      <FullPageDemo />
    </section>
  );
}

/* Stress test --------------------------------------------------------------------------------- */

const STRESS_ITEMS: readonly { title: string; layer: ReactNode }[] = [
  { title: "Dot grid + glow", layer: <DotGridBackground glow /> },
  { title: "Line grid floor", layer: <LineGridBackground floor /> },
  { title: "Aurora", layer: <AuroraBackground /> },
  { title: "Noise", layer: <NoiseBackground className="[--bg-opacity:0.15]" /> },
  { title: "Particles", layer: <ParticlesBackground max={150} /> },
  { title: "Beams", layer: <BeamsBackground /> },
  { title: "Spotlight", layer: <SpotlightBackground /> },
  { title: "Retro grid + ripple", layer: <RetroGridBackground ripple /> },
];

/**
 * Every background variant at once, stacked as hero blocks, for the stress-test section. Watch
 * the FPS meter while scrolling (offscreen layers pause) and moving the pointer (render count
 * must not grow).
 */
export function BackgroundsStress() {
  return (
    <PreviewFrame
      title={`${STRESS_ITEMS.length} backgrounds`}
      description="Every background variant mounted at once. Offscreen ones pause; pointer moves cause no renders."
      previewClassName="block space-y-3"
    >
      <RenderProbe label="Backgrounds renders">
        {STRESS_ITEMS.map((item) => (
          <div
            key={item.title}
            className="relative isolate flex min-h-48 items-center justify-center overflow-hidden rounded-lg border border-border bg-background p-6"
          >
            {item.layer}
            <p className="text-xl font-semibold tracking-[-0.02em]">{item.title}</p>
          </div>
        ))}
      </RenderProbe>
    </PreviewFrame>
  );
}
