import * as React from "react";
import { useReducedMotionConfig } from "motion/react";
import { Pause, Play } from "lucide-react";
import { cn } from "@/lib/utils";
import { dataAttr, type SlotClassNames } from "@/lib/compose";
import { useControllableState } from "@/lib/use-controllable-state";
import { useResizeObserver } from "@/lib/use-resize-observer";

export type MarqueeSlot = "track" | "content" | "control";

export type MarqueeProps = Omit<React.ComponentProps<"div">, "children"> & {
  /** The items (logos, testimonials…). Any widths. */
  children: React.ReactNode;
  /** Default "horizontal". Vertical marquees need a height. */
  orientation?: "horizontal" | "vertical";
  /** "forward" moves towards the start edge (left in LTR, right in RTL, up). Default "forward". */
  direction?: "forward" | "reverse";
  /** Pixels per second; the loop duration follows the content size. Default 40. */
  speed?: number;
  /** Pause while hovered or while focus is inside. Default true. */
  pauseOnHover?: boolean;
  /** Controlled paused state (e.g. from your own button). */
  paused?: boolean;
  defaultPaused?: boolean;
  onPausedChange?: (paused: boolean) => void;
  /**
   * Render a visible pause / play button (WCAG 2.2.2: moving content that lasts more than 5s
   * needs a way to pause it beyond hover). Default false.
   */
  showControl?: boolean;
  /** Fade the edges with a mask. Default true. */
  fade?: boolean;
  /** Reduced motion: a static wrapping row (default) or a scrollable list. */
  reducedMotionFallback?: "wrap" | "scroll";
  classNames?: SlotClassNames<MarqueeSlot>;
};

const KEYFRAMES = [
  "@keyframes motif-marquee-x{from{transform:translate3d(0,0,0)}to{transform:translate3d(calc(var(--marquee-sign)*100%/var(--marquee-copies)),0,0)}}",
  "@keyframes motif-marquee-y{from{transform:translate3d(0,0,0)}to{transform:translate3d(0,calc(-100%/var(--marquee-copies)),0)}}",
  "@media (prefers-reduced-motion: reduce){[data-slot=marquee-track]{animation:none!important}}",
].join("");

const DEFAULT_SPEED = 40;
const MAX_COPIES = 12;

/**
 * Infinite ticker (logos, testimonials). CSS-animated, so many instances stay cheap; the
 * keyframes ship inside the file (one de-duplicated style tag).
 *
 * - The content is repeated just enough to fill the container (at least twice); repeats are
 *   `aria-hidden` and `inert`, so assistive tech reads and Tab reaches each item once.
 * - Each copy carries a trailing gap and the track moves by exactly one copy, so there is
 *   no jump at the loop point, whatever the item widths.
 * - Speed in px/s (`speed`), or set `--marquee-duration` directly. RTL flips the direction.
 * - Pauses on hover / focus-within; optional visible pause button (`showControl`).
 * - Reduced motion: no animation; a single static wrapping row (or a scrollable list).
 *
 * CSS variables: `--marquee-gap` (2rem), `--marquee-duration` (computed from `speed`; 20s
 * before measuring).
 */
export function Marquee({
  children,
  orientation = "horizontal",
  direction = "forward",
  speed: speedProp = DEFAULT_SPEED,
  pauseOnHover = true,
  paused: pausedProp,
  defaultPaused = false,
  onPausedChange,
  showControl = false,
  fade = true,
  reducedMotionFallback = "wrap",
  classNames,
  className,
  style,
  ...props
}: MarqueeProps) {
  const reduceMotion = Boolean(useReducedMotionConfig());
  const vertical = orientation === "vertical";
  const speed = Number.isFinite(speedProp) && speedProp > 0 ? speedProp : DEFAULT_SPEED;
  const [paused, setPaused] = useControllableState({
    value: pausedProp,
    defaultValue: defaultPaused,
    onChange: onPausedChange,
  });
  const [copies, setCopies] = React.useState(2);
  const rootSizeRef = React.useRef(0);
  const contentSizeRef = React.useRef(0);
  const rootNodeRef = React.useRef<HTMLDivElement | null>(null);

  // Measured sizes: copies is state (changes rarely); the duration is written as a CSS variable.
  const update = () => {
    const content = contentSizeRef.current;
    const root = rootSizeRef.current;
    if (content <= 0) return;
    const next = Math.min(MAX_COPIES, Math.max(2, Math.ceil(root / content) + 1));
    setCopies((prev) => (prev === next ? prev : next));
    rootNodeRef.current?.style.setProperty("--marquee-duration", `${content / speed}s`);
  };
  const { ref: rootResizeRef } = useResizeObserver<HTMLDivElement>((size, node) => {
    rootNodeRef.current = node;
    rootSizeRef.current = vertical ? size.height : size.width;
    update();
  });
  const { ref: contentResizeRef } = useResizeObserver<HTMLDivElement>((_size, node) => {
    // Include the trailing gap: measure the box, not the content rect.
    contentSizeRef.current = vertical ? node.offsetHeight : node.offsetWidth;
    update();
  });

  const setRootRef = React.useCallback(
    (node: HTMLDivElement | null) => {
      rootNodeRef.current = node;
      rootResizeRef(node);
    },
    [rootResizeRef],
  );

  const copyClassName = cn(
    "flex shrink-0 items-center gap-(--marquee-gap)",
    vertical ? "flex-col pb-(--marquee-gap)" : "pe-(--marquee-gap)",
    classNames?.content,
  );

  const control = showControl ? (
    <button
      type="button"
      data-slot="marquee-control"
      aria-label={paused ? "Play" : "Pause"}
      aria-pressed={paused}
      onClick={() => setPaused(!paused)}
      className={cn(
        "absolute end-2 top-1/2 z-10 inline-flex size-7 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full border border-border bg-background text-foreground shadow-sm",
        "outline-none focus-visible:ring-2 focus-visible:ring-ring [&_svg]:size-3.5",
        classNames?.control,
      )}
    >
      {paused ? <Play aria-hidden /> : <Pause aria-hidden />}
    </button>
  ) : null;

  if (reduceMotion) {
    const scroll = reducedMotionFallback === "scroll";
    return (
      <div
        data-slot="marquee"
        data-reduced-motion=""
        data-orientation={orientation}
        className={cn("[--marquee-gap:2rem]", "relative max-w-full min-w-0", className)}
        style={style}
        {...props}
      >
        <div
          data-slot="marquee-track"
          tabIndex={scroll ? 0 : undefined}
          className={cn(
            "flex gap-(--marquee-gap)",
            vertical ? "flex-col" : "items-center",
            scroll
              ? cn(
                  vertical ? "overflow-y-auto" : "overflow-x-auto",
                  "rounded-md outline-none focus-visible:ring-2 focus-visible:ring-ring",
                )
              : cn(!vertical && "flex-wrap justify-center"),
            classNames?.track,
          )}
        >
          <div
            data-slot="marquee-content"
            className={cn(
              copyClassName,
              "pe-0 pb-0",
              !scroll && !vertical && "flex-wrap justify-center",
            )}
          >
            {children}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      ref={setRootRef}
      data-slot="marquee"
      data-orientation={orientation}
      data-paused={dataAttr(paused)}
      className={cn(
        "[--marquee-duration:20s] [--marquee-gap:2rem] [--marquee-sign:-1] rtl:[--marquee-sign:1]",
        "group/marquee relative max-w-full min-w-0",
        className,
      )}
      style={{ ...style, "--marquee-copies": copies } as React.CSSProperties}
      {...props}
    >
      <style href="motif-marquee-keyframes" precedence="motif">
        {KEYFRAMES}
      </style>
      <div
        data-slot="marquee-viewport"
        className={cn(
          "flex size-full overflow-hidden",
          vertical && "flex-col",
          fade &&
            (vertical
              ? "[mask-image:linear-gradient(to_bottom,transparent,black_12%,black_88%,transparent)]"
              : "[mask-image:linear-gradient(to_right,transparent,black_8%,black_92%,transparent)]"),
        )}
      >
        <div
          data-slot="marquee-track"
          className={cn(
            "flex w-max shrink-0 will-change-transform",
            vertical && "h-max flex-col",
            vertical
              ? "[animation:motif-marquee-y_var(--marquee-duration)_linear_infinite]"
              : "[animation:motif-marquee-x_var(--marquee-duration)_linear_infinite]",
            direction === "reverse" && "[animation-direction:reverse]",
            pauseOnHover &&
              "group-focus-within/marquee:[animation-play-state:paused] group-hover/marquee:[animation-play-state:paused]",
            paused && "[animation-play-state:paused]",
            classNames?.track,
          )}
        >
          <div ref={contentResizeRef} data-slot="marquee-content" className={copyClassName}>
            {children}
          </div>
          {Array.from({ length: copies - 1 }, (_, i) => (
            <div
              key={i}
              aria-hidden
              inert
              data-slot="marquee-content"
              data-copy=""
              className={copyClassName}
            >
              {children}
            </div>
          ))}
        </div>
      </div>
      {control}
    </div>
  );
}
