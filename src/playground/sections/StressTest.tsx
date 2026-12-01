import { memo, useEffect, useState } from "react";
import { PreviewFrame } from "@/playground/components/PreviewFrame";
import { RenderProbe } from "@/playground/components/RenderProbe";
import { AutoplayProgressCarousel } from "@/registry/ui/carousel";
import { HeroSlides, LogoMarquee } from "./CarouselSection";
import { AppDock } from "./DockSection";
import { BackgroundsStress } from "./BackgroundsSection";
import { MasonryStress } from "./GridsSection";
import { LoaderStressItem } from "./loaders/LoaderStressItem";
import { GlobalPointerStress } from "./PointersSection";
import { SkeletonStressItem } from "./skeletons/SkeletonStressItem";
import { TextStressItem } from "./TextsSection";

const SKELETONS = 200;
const LOADERS = 50;
const HEADINGS = 20;
/** FPS is averaged over this window. */
const SAMPLE_MS = 1000;

/** Frames per second via requestAnimationFrame; also tracks the worst frame in the window. */
function useFps() {
  const [stats, setStats] = useState({ fps: 0, worstFrameMs: 0 });

  useEffect(() => {
    let frames = 0;
    let worst = 0;
    let last = performance.now();
    let windowStart = last;
    let raf = requestAnimationFrame(function tick(now) {
      frames += 1;
      worst = Math.max(worst, now - last);
      last = now;
      if (now - windowStart >= SAMPLE_MS) {
        setStats({
          fps: Math.round((frames * 1000) / (now - windowStart)),
          worstFrameMs: Math.round(worst),
        });
        frames = 0;
        worst = 0;
        windowStart = now;
      }
      raf = requestAnimationFrame(tick);
    });
    return () => cancelAnimationFrame(raf);
  }, []);

  return stats;
}

const range = (n: number) => Array.from({ length: n }, (_, i) => i);

/**
 * Stress test (header toggle "Stress test", or `?stress=1`): many animated nodes at once
 * to check that shared keyframes and CSS-only loaders stay smooth.
 */
export function StressTest() {
  const { fps, worstFrameMs } = useFps();

  return (
    <section id="stress-test" aria-labelledby="stress-title" className="scroll-mt-32 space-y-4">
      <div className="flex flex-wrap items-baseline gap-3">
        <h2 id="stress-title" className="text-3xl">
          Stress test
        </h2>
        <p
          className="rounded-full bg-accent px-2.5 py-0.5 font-mono text-xs text-accent-foreground tabular-nums"
          aria-live="off"
        >
          {fps} fps · worst frame {worstFrameMs}ms
        </p>
      </div>
      <p className="max-w-2xl text-muted-foreground">
        {SKELETONS} skeletons, {LOADERS} loaders, {HEADINGS} split-text headings, every background,
        a global pointer and a 1,000-item masonry grid. Scroll, move the pointer and toggle Reduce
        motion while watching the meter.
      </p>

      <PreviewFrame title={`${HEADINGS} split-text headings`} previewClassName="block space-y-2">
        {range(HEADINGS).map((i) => (
          <TextStressItem key={i} index={i} />
        ))}
      </PreviewFrame>

      <PreviewFrame
        title={`${LOADERS} loaders`}
        previewClassName="grid grid-cols-5 gap-4 sm:grid-cols-10"
      >
        {range(LOADERS).map((i) => (
          <LoaderStressItem key={i} index={i} />
        ))}
      </PreviewFrame>

      {/* Day 6: autoplaying carousels, a marquee and a magnify dock on one page. */}
      <CarouselDockStress />

      {/* Day 4: every background, one global pointer, and masonry with 1,000 items. */}
      <GlobalPointerStress />
      <BackgroundsStress />
      <MasonryStress />

      <PreviewFrame
        title={`${SKELETONS} skeletons`}
        previewClassName="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4"
      >
        {range(SKELETONS).map((i) => (
          <SkeletonStressItem key={i} index={i} />
        ))}
      </PreviewFrame>
    </section>
  );
}

/**
 * Memoised so the FPS meter's once-a-second update doesn't re-render it: its render probes
 * then count only the components' own renders (slide changes), never frames or pointer moves.
 */
const CarouselDockStress = memo(function CarouselDockStress() {
  return (
    <PreviewFrame
      title="3 autoplay carousels + marquee + magnify dock"
      description="Each render probe must stay still while slides advance, progress bars fill, the marquee scrolls and the pointer moves over the dock (renders only on slide changes)."
      previewClassName="block space-y-4"
    >
      <div className="grid gap-4 md:grid-cols-3">
        {[0, 1, 2].map((i) => (
          <RenderProbe key={i} label={`carousel ${i + 1}`} className="inline-block">
            <AutoplayProgressCarousel
              aria-label={`Stress carousel ${i + 1}`}
              autoplay={{ interval: 2000 + i * 500 }}
            >
              <HeroSlides prefix={`stress-${i}`} />
            </AutoplayProgressCarousel>
          </RenderProbe>
        ))}
      </div>
      <RenderProbe label="marquee" className="inline-block">
        <LogoMarquee />
      </RenderProbe>
      <div className="flex justify-center pt-16">
        <RenderProbe label="dock">
          <AppDock />
        </RenderProbe>
      </div>
    </PreviewFrame>
  );
});
