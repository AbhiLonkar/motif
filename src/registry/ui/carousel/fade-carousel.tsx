import { useReducedMotionConfig } from "motion/react";
import { cn } from "@/lib/utils";
import { type SlotClassNames } from "@/lib/compose";
import {
  Carousel,
  CarouselContent,
  CarouselDots,
  CarouselNext,
  CarouselPlayPause,
  CarouselPrevious,
  type CarouselProps,
} from "./carousel";

export type FadeCarouselSlot = "viewport" | "content" | "controls";

export type FadeCarouselProps = Omit<CarouselProps, "engine" | "slidesPerView" | "align"> & {
  classNames?: SlotClassNames<FadeCarouselSlot>;
};

/**
 * Crossfade between slides (transform engine: slides are stacked, only opacity animates).
 * Swipe or drag to change slides; loops by default. Reduced motion switches instantly.
 * The fade length is `--fade-duration` (default the slow motion token).
 *
 * Slots: `viewport` (fade-carousel-viewport), `content` (carousel-content), `controls`
 * (fade-carousel-controls).
 */
export function FadeCarousel({
  classNames,
  className,
  children,
  loop = true,
  draggable = true,
  ...props
}: FadeCarouselProps) {
  const reduceMotion = useReducedMotionConfig();
  return (
    <Carousel
      engine="transform"
      loop={loop}
      draggable={draggable}
      className={cn("flex flex-col gap-3 [--fade-duration:var(--motion-duration-slow)]", className)}
      {...props}
    >
      <div data-slot="fade-carousel-viewport" className={cn("relative", classNames?.viewport)}>
        <CarouselContent
          className={cn(
            "*:data-[slot=carousel-item]:transition-opacity *:data-[slot=carousel-item]:duration-(--fade-duration) *:data-[slot=carousel-item]:ease-motion-in-out",
            "*:data-[state=active]:opacity-100 *:data-[state=inactive]:opacity-0",
            reduceMotion && "*:data-[slot=carousel-item]:transition-none",
            classNames?.content,
          )}
        >
          {children}
        </CarouselContent>
        <CarouselPrevious className="absolute start-2 top-1/2 -translate-y-1/2" />
        <CarouselNext className="absolute end-2 top-1/2 -translate-y-1/2" />
      </div>
      <div
        data-slot="fade-carousel-controls"
        className={cn("flex items-center justify-center gap-2", classNames?.controls)}
      >
        <CarouselPlayPause className="size-8" />
        <CarouselDots />
      </div>
    </Carousel>
  );
}
