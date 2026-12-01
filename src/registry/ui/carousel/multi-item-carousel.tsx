import type * as React from "react";
import { cn } from "@/lib/utils";
import { type SlotClassNames } from "@/lib/compose";
import {
  Carousel,
  CarouselContent,
  CarouselNext,
  CarouselPrevious,
  type CarouselProps,
} from "./carousel";

export type MultiItemCarouselSlot = "header" | "title" | "controls" | "content";

export type MultiItemCarouselProps = CarouselProps & {
  /** Heading shown at the start of the header row (e.g. "Recommended"). */
  title?: React.ReactNode;
  classNames?: SlotClassNames<MultiItemCarouselSlot>;
};

/**
 * A product rail: several slides per view (default 1 + a peek of the next on phones, 2 from
 * `sm`, 3 from `lg`), arrows in the header, page-wise stepping and mouse drag. Children are
 * `<CarouselItem>`s; override the layout with `slidesPerView` and `--carousel-peek`.
 *
 * Slots: `header` (multi-item-carousel-header), `title` (multi-item-carousel-title),
 * `controls` (multi-item-carousel-controls), `content` (carousel-content).
 */
export function MultiItemCarousel({
  title,
  classNames,
  className,
  children,
  slidesPerView = { base: 1, sm: 2, lg: 3 },
  slidesToScroll = "page",
  draggable = true,
  ...props
}: MultiItemCarouselProps) {
  return (
    <Carousel
      slidesPerView={slidesPerView}
      slidesToScroll={slidesToScroll}
      draggable={draggable}
      className={cn(
        "flex flex-col gap-3 [--carousel-peek:15%] sm:[--carousel-peek:0px]",
        className,
      )}
      {...props}
    >
      <div
        data-slot="multi-item-carousel-header"
        className={cn("flex min-w-0 items-center justify-between gap-3", classNames?.header)}
      >
        <div
          data-slot="multi-item-carousel-title"
          className={cn("min-w-0 truncate text-lg font-semibold", classNames?.title)}
        >
          {title}
        </div>
        <div
          data-slot="multi-item-carousel-controls"
          className={cn("flex shrink-0 gap-2", classNames?.controls)}
        >
          <CarouselPrevious />
          <CarouselNext />
        </div>
      </div>
      <CarouselContent className={classNames?.content}>{children}</CarouselContent>
    </Carousel>
  );
}
