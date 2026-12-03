import * as React from "react";
import { ChevronLeft, ChevronRight, ZoomIn, ZoomOut } from "lucide-react";
import { AnimatePresence, motion, useReducedMotionConfig } from "motion/react";
import { cn } from "@/lib/utils";
import { duration, ease } from "@/lib/motion";
import { useControllableState } from "@/lib/use-controllable-state";
import { Dialog, DialogContent, DialogTitle, type DialogProps } from "./dialog";

export interface LightboxImage {
  src: string;
  alt: string;
  caption?: React.ReactNode;
}

export interface LightboxLabels {
  /** Visually hidden dialog title. */
  title: string;
  previous: string;
  next: string;
  zoom: string;
  close: string;
  /** Position announcement, e.g. "2 of 5". */
  counter: (position: number, total: number) => string;
}

const defaultLabels: LightboxLabels = {
  title: "Image viewer",
  previous: "Previous image",
  next: "Next image",
  zoom: "Zoom",
  close: "Close image viewer",
  counter: (position, total) => `${position} of ${total}`,
};

export type LightboxDialogProps = Omit<DialogProps, "modal"> & {
  images: readonly LightboxImage[];
  /** Selected image (controlled). Out-of-range values are clamped. */
  index?: number;
  defaultIndex?: number;
  onIndexChange?: (index: number) => void;
  /** Wrap from the last image to the first. Default true. */
  loop?: boolean;
  /** Offer a 2× zoom toggle. Default true. */
  zoom?: boolean;
  labels?: Partial<LightboxLabels>;
  /** Trigger(s): render `<DialogTrigger>`s here, or control `open` yourself. */
  children?: React.ReactNode;
  className?: string;
};

function clampIndex(index: number, count: number) {
  if (count <= 0 || !Number.isFinite(index)) return 0;
  return Math.min(Math.max(Math.round(index), 0), count - 1);
}

/**
 * A full-screen image viewer: ←/→ (flipped in RTL) or the buttons move between images,
 * Home / End jump, Escape closes, a polite counter announces the position, optional 2× zoom.
 * The image navigation is inlined here (registry families can't import Carousel).
 */
export function LightboxDialog({
  images,
  index: indexProp,
  defaultIndex = 0,
  onIndexChange,
  loop = true,
  zoom = true,
  labels: labelsProp,
  children,
  className,
  ...dialogProps
}: LightboxDialogProps) {
  const labels = { ...defaultLabels, ...labelsProp };
  const count = images.length;
  const [rawIndex, setIndex] = useControllableState({
    value: indexProp,
    defaultValue: defaultIndex,
    onChange: onIndexChange,
  });
  const index = clampIndex(rawIndex, count);
  const [zoomed, setZoomed] = React.useState(false);
  const [direction, setDirection] = React.useState(1);
  const reduced = useReducedMotionConfig() ?? false;
  const image = images[index];

  const go = (step: number) => {
    if (count === 0) return;
    let next = index + step;
    if (loop) next = (next + count) % count;
    next = clampIndex(next, count);
    if (next === index) return;
    setDirection(step > 0 ? 1 : -1);
    setZoomed(false);
    setIndex(next);
  };
  const jump = (target: number) => {
    const next = clampIndex(target, count);
    if (next === index) return;
    setDirection(next > index ? 1 : -1);
    setZoomed(false);
    setIndex(next);
  };

  const onKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (event.defaultPrevented || event.altKey || event.metaKey || event.ctrlKey) return;
    const rtl = getComputedStyle(event.currentTarget).direction === "rtl";
    if (event.key === "ArrowRight") go(rtl ? -1 : 1);
    else if (event.key === "ArrowLeft") go(rtl ? 1 : -1);
    else if (event.key === "Home") jump(0);
    else if (event.key === "End") jump(count - 1);
    else return;
    event.preventDefault();
  };

  const canPrev = loop ? count > 1 : index > 0;
  const canNext = loop ? count > 1 : index < count - 1;
  const navButton =
    "inline-flex size-11 cursor-pointer items-center justify-center rounded-full bg-background/80 text-foreground shadow-md backdrop-blur outline-none transition-[background-color,opacity] duration-motion-fast hover:bg-background focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-40";

  return (
    <Dialog {...dialogProps}>
      {children}
      <DialogContent
        size="full"
        mobile="fullscreen"
        closeLabel={labels.close}
        data-variant="lightbox"
        aria-roledescription="image viewer"
        initialFocus="container"
        onKeyDown={onKeyDown}
        className={cn(
          "bg-background/95 [--dialog-padding:1rem] max-sm:h-(--visual-viewport-height,100dvh)",
          className,
        )}
        classNames={{ close: "z-10 bg-background/80" }}
      >
        <DialogTitle srOnly>{labels.title}</DialogTitle>
        <div
          data-slot="lightbox-stage"
          className="relative flex min-h-0 flex-1 items-center justify-center overflow-hidden p-(--dialog-padding)"
        >
          <AnimatePresence initial={false} custom={direction} mode="popLayout">
            {image ? (
              <motion.figure
                key={index}
                data-slot="lightbox-figure"
                className="m-0 flex max-h-full max-w-full flex-col items-center gap-2"
                initial={reduced ? { opacity: 0 } : { opacity: 0, x: direction * 40 }}
                animate={{ opacity: 1, x: 0 }}
                exit={reduced ? { opacity: 0 } : { opacity: 0, x: direction * -40 }}
                transition={{ duration: reduced ? duration.fast : duration.base, ease: ease.out }}
              >
                <motion.img
                  src={image.src}
                  alt={image.alt}
                  draggable={false}
                  data-slot="lightbox-image"
                  data-zoomed={zoomed ? "" : undefined}
                  className={cn(
                    "max-h-[calc(var(--visual-viewport-height,100dvh)-9rem)] max-w-full rounded-md object-contain select-none",
                    zoomed ? "cursor-zoom-out" : zoom && "cursor-zoom-in",
                  )}
                  animate={{ scale: zoomed ? 2 : 1 }}
                  transition={{ duration: reduced ? 0 : duration.base, ease: ease.out }}
                  onClick={() => zoom && setZoomed((z) => !z)}
                />
                {image.caption ? (
                  <figcaption className="text-center text-sm text-muted-foreground">
                    {image.caption}
                  </figcaption>
                ) : null}
              </motion.figure>
            ) : null}
          </AnimatePresence>
        </div>
        <div
          data-slot="lightbox-controls"
          className="flex shrink-0 items-center justify-center gap-3 p-(--dialog-padding) pt-0"
        >
          <button
            type="button"
            aria-label={labels.previous}
            disabled={!canPrev}
            onClick={() => go(-1)}
            className={navButton}
          >
            <ChevronLeft aria-hidden="true" className="size-5 rtl:-scale-x-100" />
          </button>
          <p
            data-slot="lightbox-counter"
            aria-live="polite"
            aria-atomic="true"
            className="min-w-16 text-center text-sm text-muted-foreground tabular-nums"
          >
            {count > 0 ? labels.counter(index + 1, count) : ""}
          </p>
          <button
            type="button"
            aria-label={labels.next}
            disabled={!canNext}
            onClick={() => go(1)}
            className={navButton}
          >
            <ChevronRight aria-hidden="true" className="size-5 rtl:-scale-x-100" />
          </button>
          {zoom ? (
            <button
              type="button"
              aria-label={labels.zoom}
              aria-pressed={zoomed}
              onClick={() => setZoomed((z) => !z)}
              className={navButton}
            >
              {zoomed ? (
                <ZoomOut aria-hidden="true" className="size-5" />
              ) : (
                <ZoomIn aria-hidden="true" className="size-5" />
              )}
            </button>
          ) : null}
        </div>
      </DialogContent>
    </Dialog>
  );
}
