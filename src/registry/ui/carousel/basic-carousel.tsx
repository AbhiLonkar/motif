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

export type BasicCarouselSlot = "viewport" | "content" | "controls" | "previous" | "next" | "dots";

export type BasicCarouselProps = CarouselProps & {
  classNames?: SlotClassNames<BasicCarouselSlot>;
};

/**
 * One slide at a time with arrows over the slide and dots underneath. Children are
 * `<CarouselItem>`s. With `autoplay`, a play / pause button is added next to the dots.
 *
 * Slots: `viewport` (basic-carousel-viewport), `content` (carousel-content), `controls`
 * (basic-carousel-controls), `previous`, `next`, `dots`.
 */
export function BasicCarousel({ classNames, children, className, ...props }: BasicCarouselProps) {
  return (
    <Carousel className={cn("flex flex-col gap-3", className)} {...props}>
      <div data-slot="basic-carousel-viewport" className={cn("relative", classNames?.viewport)}>
        <CarouselContent className={classNames?.content}>{children}</CarouselContent>
        <CarouselPrevious
          className={cn("absolute start-2 top-1/2 -translate-y-1/2", classNames?.previous)}
        />
        <CarouselNext className={cn("absolute end-2 top-1/2 -translate-y-1/2", classNames?.next)} />
      </div>
      <div
        data-slot="basic-carousel-controls"
        className={cn("flex items-center justify-center gap-2", classNames?.controls)}
      >
        <CarouselPlayPause className="size-8" />
        <CarouselDots className={classNames?.dots} />
      </div>
    </Carousel>
  );
}
