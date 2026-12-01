import { motion } from "motion/react";
import { cn } from "@/lib/utils";
import { type SlotClassNames } from "@/lib/compose";
import {
  Carousel,
  CarouselContent,
  CarouselPlayPause,
  useCarousel,
  type CarouselProps,
} from "./carousel";

export type AutoplayProgressCarouselSlot = "viewport" | "content" | "controls" | "segment";

export type AutoplayProgressCarouselProps = Omit<CarouselProps, "slidesPerView"> & {
  /** Accessible name of each progress segment button. Default "Slide 3 of 5". */
  getSegmentLabel?: (index: number, count: number) => string;
  classNames?: SlotClassNames<AutoplayProgressCarouselSlot>;
};

/**
 * Hero carousel with autoplay on by default and a progress bar per slide (stories-style):
 * past slides are full, the current one fills from `useAutoplay`'s progress motion value (no
 * React renders while it fills), and each segment is a button that jumps to its slide. The
 * play / pause button is always shown. Reduced motion: autoplay starts paused.
 *
 * Slots: `viewport` (autoplay-progress-carousel-viewport), `content` (carousel-content),
 * `controls` (autoplay-progress-carousel-controls), `segment`
 * (autoplay-progress-carousel-segment).
 */
export function AutoplayProgressCarousel({
  getSegmentLabel = (i, n) => `Slide ${i + 1} of ${n}`,
  classNames,
  className,
  children,
  autoplay = true,
  loop = true,
  ...props
}: AutoplayProgressCarouselProps) {
  return (
    <Carousel autoplay={autoplay} loop={loop} className={cn("relative", className)} {...props}>
      <div
        data-slot="autoplay-progress-carousel-viewport"
        className={cn("relative", classNames?.viewport)}
      >
        <CarouselContent className={classNames?.content}>{children}</CarouselContent>
      </div>
      <div
        data-slot="autoplay-progress-carousel-controls"
        className={cn(
          "absolute inset-x-3 bottom-3 flex items-center gap-2 rounded-full bg-background/80 p-1.5 ps-3 shadow-sm backdrop-blur",
          classNames?.controls,
        )}
      >
        <ProgressSegments getLabel={getSegmentLabel} className={classNames?.segment} />
        <CarouselPlayPause className="size-8 border-none bg-transparent shadow-none" />
      </div>
    </Carousel>
  );
}

function ProgressSegments({
  getLabel,
  className,
}: {
  getLabel: (index: number, count: number) => string;
  className?: string;
}) {
  const carousel = useCarousel();
  const autoplay = carousel.autoplay;
  if (carousel.slideCount <= 1) return null;
  return (
    <div role="group" aria-label="Choose slide" className="flex min-w-0 flex-1 gap-1.5">
      {Array.from({ length: carousel.slideCount }, (_, i) => {
        const current = i === carousel.selectedIndex;
        const past = i < carousel.selectedIndex;
        return (
          <button
            key={i}
            type="button"
            data-slot="autoplay-progress-carousel-segment"
            data-state={current ? "active" : past ? "past" : "upcoming"}
            aria-label={getLabel(i, carousel.slideCount)}
            aria-current={current ? "true" : undefined}
            aria-controls={carousel.trackId}
            onClick={() => carousel.goTo(i)}
            className={cn(
              "group relative flex h-6 min-w-0 flex-1 cursor-pointer items-center rounded-full outline-none",
              "focus-visible:ring-2 focus-visible:ring-ring",
              className,
            )}
          >
            <span
              aria-hidden
              className="relative h-1 w-full overflow-hidden rounded-full bg-foreground/20"
            >
              {current && autoplay?.isPlaying ? (
                <motion.span
                  className="absolute inset-0 origin-left rounded-full bg-primary rtl:origin-right"
                  style={{ scaleX: autoplay.progress }}
                />
              ) : (
                <span
                  className={cn(
                    "absolute inset-0 rounded-full bg-primary",
                    current || past ? "opacity-100" : "opacity-0",
                  )}
                />
              )}
            </span>
          </button>
        );
      })}
    </div>
  );
}
