import * as React from "react";
import { cn } from "@/lib/utils";
import { type SlotClassNames } from "@/lib/compose";
import {
  Carousel,
  CarouselContent,
  CarouselCounter,
  CarouselImage,
  CarouselItem,
  CarouselNext,
  CarouselPrevious,
  useCarousel,
  type CarouselProps,
} from "./carousel";

export interface ThumbnailCarouselImage {
  src: string;
  alt: string;
  /** Smaller image for the strip. Default `src`. */
  thumbSrc?: string;
}

export type ThumbnailCarouselSlot = "main" | "image" | "strip" | "thumb" | "counter";

export type ThumbnailCarouselProps = Omit<CarouselProps, "children" | "slidesPerView"> & {
  images: readonly ThumbnailCarouselImage[];
  /** Accessible name of each thumbnail button. Default "Show image 3: <alt>". */
  getThumbLabel?: (image: ThumbnailCarouselImage, index: number) => string;
  classNames?: SlotClassNames<ThumbnailCarouselSlot>;
};

/**
 * Gallery: a main image carousel plus a synced thumbnail strip. The strip scrolls on its own;
 * the active thumbnail (`aria-current`) is scrolled into view when the slide changes. Thumbs
 * are labelled buttons. Broken images show the fallback in both places.
 *
 * Slots: `main` (thumbnail-carousel-main), `image` (carousel-image), `strip`
 * (thumbnail-carousel-strip), `thumb` (thumbnail-carousel-thumb), `counter`.
 */
export function ThumbnailCarousel({
  images,
  getThumbLabel = (image, i) => `Show image ${i + 1}: ${image.alt}`,
  classNames,
  className,
  ...props
}: ThumbnailCarouselProps) {
  return (
    <Carousel className={cn("flex flex-col gap-3", className)} {...props}>
      <div data-slot="thumbnail-carousel-main" className={cn("relative", classNames?.main)}>
        <CarouselContent>
          {images.map((image, i) => (
            <CarouselItem key={`${image.src}-${i}`}>
              <CarouselImage
                src={image.src}
                alt={image.alt}
                className={cn("aspect-video w-full rounded-md", classNames?.image)}
              />
            </CarouselItem>
          ))}
        </CarouselContent>
        <CarouselPrevious className="absolute start-2 top-1/2 -translate-y-1/2" />
        <CarouselNext className="absolute end-2 top-1/2 -translate-y-1/2" />
        <CarouselCounter
          className={cn(
            "absolute end-2 bottom-2 rounded-full bg-background/90 px-2 py-0.5 text-xs text-foreground",
            classNames?.counter,
          )}
        />
      </div>
      <ThumbnailStrip
        images={images}
        getThumbLabel={getThumbLabel}
        className={classNames?.strip}
        thumbClassName={classNames?.thumb}
      />
    </Carousel>
  );
}

function ThumbnailStrip({
  images,
  getThumbLabel,
  className,
  thumbClassName,
}: {
  images: readonly ThumbnailCarouselImage[];
  getThumbLabel: (image: ThumbnailCarouselImage, index: number) => string;
  className?: string;
  thumbClassName?: string;
}) {
  const carousel = useCarousel();
  const stripRef = React.useRef<HTMLDivElement>(null);
  const selected = carousel.selectedIndex;
  const reduceMotion = carousel.reduceMotion;

  // Keep the active thumbnail visible (scroll the strip only, never the page).
  React.useEffect(() => {
    const strip = stripRef.current;
    const thumb = strip?.querySelector<HTMLElement>(`[data-index="${selected}"]`);
    if (!strip || !thumb || typeof strip.scrollTo !== "function") return;
    const s = strip.getBoundingClientRect();
    const t = thumb.getBoundingClientRect();
    const delta =
      t.left < s.left ? t.left - s.left - 8 : t.right > s.right ? t.right - s.right + 8 : 0;
    if (delta !== 0) {
      strip.scrollTo({
        left: strip.scrollLeft + delta,
        behavior: reduceMotion ? "instant" : "smooth",
      });
    }
  }, [selected, reduceMotion]);

  if (images.length <= 1) return null;
  return (
    <div
      ref={stripRef}
      role="group"
      aria-label="Thumbnails"
      data-slot="thumbnail-carousel-strip"
      className={cn(
        "flex [scrollbar-width:thin] gap-2 overflow-x-auto overscroll-x-contain p-1",
        className,
      )}
    >
      {images.map((image, i) => {
        const active = i === selected;
        return (
          <button
            key={`${image.src}-${i}`}
            type="button"
            data-slot="thumbnail-carousel-thumb"
            data-index={i}
            data-state={active ? "active" : "inactive"}
            aria-label={getThumbLabel(image, i)}
            aria-current={active ? "true" : undefined}
            aria-controls={carousel.trackId}
            onClick={() => carousel.goTo(i)}
            className={cn(
              "relative h-14 w-20 shrink-0 cursor-pointer overflow-hidden rounded-md opacity-60 ring-offset-background outline-none",
              "transition-opacity duration-motion-fast ease-motion-out hover:opacity-100",
              "focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2",
              "data-[state=active]:opacity-100 data-[state=active]:ring-2 data-[state=active]:ring-primary",
              thumbClassName,
            )}
          >
            <ThumbImage src={image.thumbSrc ?? image.src} />
          </button>
        );
      })}
    </div>
  );
}

/** Decorative thumbnail (the button carries the name); a muted box if it fails. */
function ThumbImage({ src }: { src: string }) {
  const [failed, setFailed] = React.useState<string | null>(null);
  if (failed === src) return <span aria-hidden className="absolute inset-0 bg-muted" />;
  return (
    <img
      src={src}
      alt=""
      loading="lazy"
      draggable={false}
      onError={() => setFailed(src)}
      className="size-full bg-muted object-cover"
    />
  );
}
