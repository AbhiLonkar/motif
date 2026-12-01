import type * as React from "react";
import { cn } from "@/lib/utils";
import { type SlotClassNames } from "@/lib/compose";
import {
  Carousel,
  CarouselContent,
  CarouselItem,
  CarouselNext,
  CarouselPrevious,
  useCarousel,
  useCarouselItem,
  type CarouselItemProps,
  type CarouselProps,
} from "./carousel";

export type CoverflowCarouselSlot = "viewport" | "content" | "controls";

export type CoverflowCarouselProps = Omit<CarouselProps, "engine" | "slidesPerView" | "align"> & {
  classNames?: SlotClassNames<CoverflowCarouselSlot>;
};

/** Slides further than this from the centre are hidden. */
const VISIBLE_RADIUS = 2;
const SCALE_STEP = 0.12;

/**
 * Coverflow / 3D: the selected slide faces the viewer, neighbours are angled and pushed back.
 * Use `<CoverflowCarouselItem>` for slides. Transform engine; loops by default; swipe / drag,
 * arrows and ←/→ move. Reduced motion turns it into a plain slider (no angle, instant).
 *
 * CSS variables: `--coverflow-spacing` (55%: horizontal distance per step),
 * `--coverflow-rotate` (40deg), `--coverflow-perspective` (1000px).
 *
 * Slots: `viewport` (coverflow-carousel-viewport), `content` (carousel-content), `controls`
 * (coverflow-carousel-controls).
 */
export function CoverflowCarousel({
  classNames,
  className,
  children,
  loop = true,
  draggable = true,
  ...props
}: CoverflowCarouselProps) {
  return (
    <Carousel
      engine="transform"
      loop={loop}
      draggable={draggable}
      className={cn(
        "[--carousel-dir:1] [--coverflow-perspective:1000px] [--coverflow-rotate:40deg] [--coverflow-spacing:55%] rtl:[--carousel-dir:-1]",
        "flex flex-col gap-3",
        className,
      )}
      {...props}
    >
      <div
        data-slot="coverflow-carousel-viewport"
        className={cn("relative overflow-hidden", classNames?.viewport)}
      >
        <CarouselContent className={cn("overflow-visible py-4", classNames?.content)}>
          {children}
        </CarouselContent>
      </div>
      <div
        data-slot="coverflow-carousel-controls"
        className={cn("flex items-center justify-center gap-2", classNames?.controls)}
      >
        <CarouselPrevious />
        <CarouselNext />
      </div>
    </Carousel>
  );
}

export type CoverflowCarouselItemProps = CarouselItemProps & {
  /** Classes for the transformed face (size it here, e.g. `w-3/5 mx-auto`). */
  faceClassName?: string;
};

/** A coverflow slide. The face is centred and transformed from the slide's offset. */
export function CoverflowCarouselItem({
  faceClassName,
  className,
  children,
  ...props
}: CoverflowCarouselItemProps) {
  return (
    <CarouselItem className={cn("flex justify-center", className)} {...props}>
      <CoverflowFace className={faceClassName}>{children}</CoverflowFace>
    </CarouselItem>
  );
}

function CoverflowFace({
  className,
  children,
}: {
  className?: string;
  children?: React.ReactNode;
}) {
  const { offset } = useCarouselItem();
  const { reduceMotion } = useCarousel();
  const abs = Math.abs(offset);
  const hidden = abs > VISIBLE_RADIUS;

  const style: React.CSSProperties = reduceMotion
    ? {
        transform: `translateX(calc(${offset} * 100% * var(--carousel-dir)))`,
        opacity: offset === 0 ? 1 : 0,
      }
    : {
        transform: [
          "perspective(var(--coverflow-perspective))",
          `translateX(calc(${offset} * var(--coverflow-spacing) * var(--carousel-dir) + var(--carousel-drag)))`,
          `rotateY(calc(${-offset} * var(--coverflow-rotate) * var(--carousel-dir)))`,
          `scale(${1 - Math.min(abs, VISIBLE_RADIUS + 1) * SCALE_STEP})`,
        ].join(" "),
        opacity: hidden ? 0 : 1,
        zIndex: 10 - Math.min(abs, 10),
      };

  return (
    <div
      data-slot="coverflow-carousel-face"
      style={style}
      className={cn(
        "relative w-3/5 max-w-full origin-center",
        reduceMotion
          ? "transition-none"
          : "transition-[transform,opacity] duration-motion-slow ease-motion-out [[data-dragging]_&]:transition-none",
        className,
      )}
    >
      {children}
    </div>
  );
}
