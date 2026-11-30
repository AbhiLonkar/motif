import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { useReducedMotionConfig } from "motion/react";
import { cn } from "@/lib/utils";
import { dataAttr, type SlotClassNames } from "@/lib/compose";

// Re-exported so preset files only need "./skeleton".
export { type SlotClassNames } from "@/lib/compose";

/* -------------------------------------------------------------------------------------------------
 * Shared keyframes (one copy per page, however many skeletons render)
 * -----------------------------------------------------------------------------------------------*/

/**
 * Every skeleton animates with these CSS rules (no per-element JS). React 19 hoists the
 * `<style href precedence>` tag into <head> and de-duplicates it by `href`.
 *
 * - pulse: opacity breathes.
 * - wave: the same opacity breath, delayed per block by (`--skeleton-index-offset` +
 *   `--skeleton-index`) x `--skeleton-stagger`, so lines pulse one after another. SkeletonText sets
 *   `--skeleton-index` per line; set `--skeleton-index-offset` on a container to shift a group.
 * - shimmer: a highlight band sweeps across each block on a `::after` layer (transform only).
 * - shimmer + sync: the band is a viewport-wide background (`background-attachment: fixed`), so
 *   every synced skeleton on the page shows the same band in phase. This mode animates
 *   `background-position` (paint only, no layout).
 * Reduced motion (`data-reduced-motion` or the media query) makes every skeleton static.
 */
const SPEED = "var(--skeleton-speed,calc(var(--motion-duration-slow)*4))";
const STAGGER = "var(--skeleton-stagger,var(--motion-duration-fast))";
const HIGHLIGHT = "var(--skeleton-highlight,var(--skeleton-highlight-auto))";
const EASE = "var(--motion-ease-in-out,ease-in-out)";

const KEYFRAMES = [
  "@keyframes motif-skeleton-pulse{50%{opacity:.45}}",
  "@keyframes motif-skeleton-wave{0%,60%,100%{opacity:1}30%{opacity:.4}}",
  "@keyframes motif-skeleton-shimmer{from{transform:translateX(-100%)}to{transform:translateX(100%)}}",
  "@keyframes motif-skeleton-sync{from{background-position:0 0}to{background-position:200vw 0}}",
  `[data-skeleton-animation=pulse]{animation:motif-skeleton-pulse ${SPEED} ${EASE} infinite}`,
  `[data-skeleton-animation=wave]{animation:motif-skeleton-wave ${SPEED} ${EASE} infinite;animation-delay:calc((var(--skeleton-index-offset,0) + var(--skeleton-index,0))*${STAGGER})}`,
  `[data-skeleton-animation=shimmer]:not([data-sync])::after{content:"";position:absolute;inset:0;pointer-events:none;background:linear-gradient(90deg,transparent,${HIGHLIGHT},transparent);transform:translateX(-100%);animation:motif-skeleton-shimmer ${SPEED} ${EASE} infinite}`,
  `[data-skeleton-animation=shimmer][data-sync]{background-image:linear-gradient(90deg,transparent 42%,${HIGHLIGHT} 50%,transparent 58%);background-size:200vw 100%;background-repeat:repeat-x;background-attachment:fixed;animation:motif-skeleton-sync calc(${SPEED}*2) linear infinite}`,
  "[dir=rtl] [data-skeleton-animation=shimmer]::after,[dir=rtl] [data-skeleton-animation=shimmer][data-sync]{animation-direction:reverse}",
  "[data-skeleton-animation][data-reduced-motion]{animation:none}",
  "[data-skeleton-animation][data-reduced-motion]::after{animation:none;display:none}",
  "@media (prefers-reduced-motion:reduce){[data-skeleton-animation]{animation:none!important}[data-skeleton-animation]::after{display:none}}",
].join("");

/** The family's de-duplicated style tag. Rendered by every block; React keeps one copy. */
function SkeletonStyles() {
  return (
    <style href="motif-skeleton-keyframes" precedence="motif">
      {KEYFRAMES}
    </style>
  );
}

/* -------------------------------------------------------------------------------------------------
 * Variants + helpers
 * -----------------------------------------------------------------------------------------------*/

export const skeletonVariants = cva([
  // Theme-aware highlight default: a light sheen in light mode, a faint foreground glint in dark.
  "[--skeleton-highlight-auto:color-mix(in_oklab,var(--color-background)_65%,transparent)]",
  "dark:[--skeleton-highlight-auto:color-mix(in_oklab,var(--color-foreground)_9%,transparent)]",
  "relative isolate block max-w-full shrink-0 overflow-hidden",
  // Read with fallbacks (not declared) so any ancestor can theme them.
  "rounded-[var(--skeleton-radius,max(0px,calc(var(--radius)_-_2px)))]",
  "bg-[var(--skeleton-base,color-mix(in_oklab,var(--color-foreground)_8%,var(--color-muted)))]",
]);

export type SkeletonVariantProps = VariantProps<typeof skeletonVariants>;
export type SkeletonAnimation = "pulse" | "shimmer" | "wave" | "none";
export type SkeletonSlot = "content" | "overlay" | "status";

const DEFAULT_ANIMATION: SkeletonAnimation = "pulse";

/** Clamp a count prop to an integer range; non-finite values use the fallback. */
export function resolveSkeletonCount(value: number, min: number, max: number, fallback: number) {
  if (!Number.isFinite(value)) return fallback;
  return Math.min(Math.max(Math.floor(value), min), max);
}

/** `12` → `"12px"`, strings pass through, invalid / empty → `undefined`. */
export function toCssLength(value: number | string | undefined) {
  if (typeof value === "number")
    return Number.isFinite(value) && value >= 0 ? `${value}px` : undefined;
  return value ? value : undefined;
}

/* -------------------------------------------------------------------------------------------------
 * Context: lets a loading wrapper (or your own provider) set the animation for every block inside
 * -----------------------------------------------------------------------------------------------*/

interface SkeletonContextValue {
  animation?: SkeletonAnimation;
  sync?: boolean;
  /** Stops every block inside (renders them static), e.g. while a region is offscreen. */
  paused?: boolean;
}

const SkeletonContext = React.createContext<SkeletonContextValue | null>(null);

export type SkeletonProviderProps = SkeletonContextValue & { children?: React.ReactNode };

/** Default `animation` / `sync` for every skeleton inside (each block's own props still win). */
export function SkeletonProvider({ animation, sync, paused, children }: SkeletonProviderProps) {
  const value = React.useMemo(() => ({ animation, sync, paused }), [animation, sync, paused]);
  return <SkeletonContext value={value}>{children}</SkeletonContext>;
}

/* -------------------------------------------------------------------------------------------------
 * Skeleton
 * -----------------------------------------------------------------------------------------------*/

export type SkeletonProps = React.ComponentProps<"div"> & {
  /** Default `"pulse"` (or the surrounding wrapper / SkeletonProvider's value). */
  animation?: SkeletonAnimation;
  /** Shimmer only: all synced skeletons share one viewport-wide band, so they sweep in phase. */
  sync?: boolean;
  /**
   * Turns the skeleton into a loading wrapper around `children`: while `true` the children are
   * rendered invisibly (reserving their size) and `inert`, the skeleton is overlaid in the same
   * grid cell, `aria-busy` is set and "Loading {label}" is announced once. When it turns `false`
   * the skeleton crossfades to the content (opacity only; instant with reduced motion).
   * Leave it `undefined` for a plain skeleton block.
   */
  loading?: boolean;
  /** Wrapper mode: announced as "Loading {label}". Default announcement: "Loading". */
  label?: string;
  /** Wrapper mode: optional announcement once loaded, e.g. "Profile loaded". */
  loadedLabel?: string;
  /** Wrapper mode: skeleton to overlay. Default: one block filling the children's size. */
  fallback?: React.ReactNode;
  /** Wrapper mode: class names for `content`, `overlay` and `status` (the sr-only live region). */
  classNames?: SlotClassNames<SkeletonSlot>;
};

/**
 * Loading placeholder. Two modes:
 *
 * - **Block** (no `loading` prop): a decorative, `aria-hidden` block. Size it with classes
 *   (`h-4 w-32`); children, if any, are rendered invisibly to size the block like real text.
 * - **Wrapper** (`loading={bool}`): see the `loading` prop. One `role="status"` per wrapper, never
 *   one per block. `data-state="loading" | "loaded"`.
 *
 * CSS variables (read with fallbacks, so set them on the skeleton or any ancestor):
 * - `--skeleton-base`: block colour (default: muted, nudged 8% toward the foreground).
 * - `--skeleton-highlight`: shimmer band colour (default: background sheen / foreground glint in dark).
 * - `--skeleton-radius`: corner radius (default: the `rounded-md` radius).
 * - `--skeleton-speed`: loop duration (default `--motion-duration-slow` x 4).
 * - `--skeleton-stagger`: wave delay per `--skeleton-index` step (default `--motion-duration-fast`).
 */
export function Skeleton({
  loading,
  label,
  loadedLabel,
  fallback,
  classNames,
  ...props
}: SkeletonProps) {
  if (loading === undefined) return <SkeletonBlock {...props} />;
  return (
    <SkeletonWrapper
      loading={loading}
      label={label}
      loadedLabel={loadedLabel}
      fallback={fallback}
      classNames={classNames}
      {...props}
    />
  );
}

type SkeletonBlockProps = React.ComponentProps<"div"> & {
  animation?: SkeletonAnimation;
  sync?: boolean;
};

function SkeletonBlock({ animation, sync, className, children, ...props }: SkeletonBlockProps) {
  const ctx = React.useContext(SkeletonContext);
  const reduceMotion = useReducedMotionConfig();
  const effective: SkeletonAnimation = ctx?.paused
    ? "none"
    : (animation ?? ctx?.animation ?? DEFAULT_ANIMATION);
  const synced = effective === "shimmer" && (sync ?? ctx?.sync ?? false);
  const hasChildren = children !== undefined && children !== null && children !== false;

  return (
    <>
      <SkeletonStyles />
      <div
        aria-hidden
        data-slot="skeleton"
        data-skeleton-animation={effective}
        data-sync={dataAttr(synced)}
        data-reduced-motion={dataAttr(Boolean(reduceMotion))}
        className={cn(skeletonVariants(), className)}
        {...props}
      >
        {hasChildren && <span className="invisible">{children}</span>}
      </div>
    </>
  );
}

type SkeletonWrapperProps = SkeletonBlockProps & {
  loading: boolean;
  label?: string;
  loadedLabel?: string;
  fallback?: React.ReactNode;
  classNames?: SlotClassNames<SkeletonSlot>;
};

function SkeletonWrapper({
  loading,
  label,
  loadedLabel,
  fallback,
  animation,
  sync,
  className,
  classNames,
  children,
  ...props
}: SkeletonWrapperProps) {
  const reduceMotion = Boolean(useReducedMotionConfig());
  // The overlay stays mounted after loading ends until its fade-out finishes. Derived during
  // render (no effect): turning loading on mounts it again immediately.
  const [overlayMounted, setOverlayMounted] = React.useState(loading);
  if (loading && !overlayMounted) setOverlayMounted(true);
  const showOverlay = loading || (overlayMounted && !reduceMotion);

  const fade = cn(
    "min-w-0 transition-opacity duration-motion-base ease-motion-out",
    reduceMotion && "transition-none",
  );
  const message = loading ? (label ? `Loading ${label}` : "Loading") : (loadedLabel ?? "");

  return (
    <div
      data-slot="skeleton-wrapper"
      data-state={loading ? "loading" : "loaded"}
      data-loading={dataAttr(loading)}
      aria-busy={loading || undefined}
      className={cn("relative grid min-w-0 *:col-start-1 *:row-start-1", className)}
      {...props}
    >
      <div
        data-slot="skeleton-content"
        inert={loading}
        className={cn(fade, loading ? "opacity-0" : "opacity-100", classNames?.content)}
      >
        {children}
      </div>
      {showOverlay && (
        // Blocks keep animating during the fade-out (stopping would make pulses jump to full
        // opacity); the overlay unmounts when the fade ends.
        <SkeletonProvider animation={animation} sync={sync}>
          <div
            aria-hidden
            data-slot="skeleton-overlay"
            className={cn(
              fade,
              "pointer-events-none",
              loading ? "opacity-100" : "opacity-0",
              classNames?.overlay,
            )}
            onTransitionEnd={(event) => {
              if (event.target !== event.currentTarget || event.propertyName !== "opacity") return;
              if (!loading) setOverlayMounted(false);
            }}
          >
            {fallback ?? <SkeletonBlock className="size-full" />}
          </div>
        </SkeletonProvider>
      )}
      <span role="status" data-slot="skeleton-status" className={cn("sr-only", classNames?.status)}>
        {message}
      </span>
    </div>
  );
}

/* -------------------------------------------------------------------------------------------------
 * Shapes
 * -----------------------------------------------------------------------------------------------*/

/** Props shared by shapes: a block's props, without wrapper mode. */
export type SkeletonShapeProps = Omit<React.ComponentProps<"div">, "children"> & {
  animation?: SkeletonAnimation;
  sync?: boolean;
};

export type SkeletonTextProps = SkeletonShapeProps & {
  /** Number of lines, 1–20. Default 3. */
  lines?: number;
  /** Width of the last line when there is more than one (any CSS width). Default `"60%"`. */
  lastLineWidth?: string;
  /** Class names for `line` (each block). */
  classNames?: SlotClassNames<"line">;
};

const DEFAULT_TEXT_LINES = 3;
const MAX_TEXT_LINES = 20;

/**
 * Lines of text. Each row is exactly one line box tall (`--skeleton-line-height`, default `1lh`)
 * and each bar is `--skeleton-text-height` (default `0.7em`) tall, so it inherits the size of the
 * text it replaces: put the same font-size / line-height classes on it (`text-sm leading-relaxed`).
 */
export function SkeletonText({
  lines = DEFAULT_TEXT_LINES,
  lastLineWidth = "60%",
  animation,
  sync,
  className,
  classNames,
  style,
  ...props
}: SkeletonTextProps) {
  const count = resolveSkeletonCount(lines, 1, MAX_TEXT_LINES, DEFAULT_TEXT_LINES);
  return (
    <div
      aria-hidden
      data-slot="skeleton-text"
      className={cn("flex w-full min-w-0 flex-col", className)}
      style={{ ...style, "--skeleton-last-line-width": lastLineWidth } as React.CSSProperties}
      {...props}
    >
      {Array.from({ length: count }, (_, i) => (
        <div
          key={i}
          data-slot="skeleton-text-line"
          className="flex h-[var(--skeleton-line-height,1lh)] min-w-0 items-center"
        >
          <SkeletonBlock
            animation={animation}
            sync={sync}
            className={cn(
              "h-[var(--skeleton-text-height,0.7em)] w-full",
              count > 1 && i === count - 1 && "w-(--skeleton-last-line-width)",
              classNames?.line,
            )}
            style={{ "--skeleton-index": i } as React.CSSProperties}
          />
        </div>
      ))}
    </div>
  );
}

export type SkeletonCircleProps = SkeletonShapeProps & {
  /** Diameter: a number (px) or any CSS length. Default `2.5rem` (`--skeleton-size`). */
  size?: number | string;
};

export function SkeletonCircle({ size, className, style, ...props }: SkeletonCircleProps) {
  const length = toCssLength(size);
  return (
    <SkeletonBlock
      className={cn("[--skeleton-size:2.5rem]", "size-(--skeleton-size) rounded-full", className)}
      style={length ? ({ ...style, "--skeleton-size": length } as React.CSSProperties) : style}
      {...props}
    />
  );
}

export type SkeletonRectProps = SkeletonShapeProps & {
  /** Number (px) or CSS length. Default `100%` (`--skeleton-width`). */
  width?: number | string;
  /** Number (px) or CSS length. Default `8rem` (`--skeleton-height`). Ignored with `ratio`. */
  height?: number | string;
  /** Aspect ratio, e.g. `16 / 9`. Non-finite or <= 0 is ignored. */
  ratio?: number;
};

export function SkeletonRect({
  width,
  height,
  ratio,
  className,
  style,
  ...props
}: SkeletonRectProps) {
  const validRatio = ratio !== undefined && Number.isFinite(ratio) && ratio > 0;
  const vars: Record<string, string> = {};
  const w = toCssLength(width);
  const h = validRatio ? "auto" : toCssLength(height);
  if (w) vars["--skeleton-width"] = w;
  if (h) vars["--skeleton-height"] = h;
  return (
    <SkeletonBlock
      className={cn(
        "[--skeleton-height:8rem] [--skeleton-width:100%]",
        "h-(--skeleton-height) w-(--skeleton-width)",
        className,
      )}
      style={
        {
          ...style,
          ...vars,
          ...(validRatio ? { aspectRatio: String(ratio) } : {}),
        } as React.CSSProperties
      }
      {...props}
    />
  );
}

export const skeletonAvatarVariants = cva("size-(--avatar-size) [--avatar-size:2.5rem]", {
  variants: {
    size: {
      xs: "[--avatar-size:1.5rem]",
      sm: "[--avatar-size:2rem]",
      md: "[--avatar-size:2.5rem]",
      lg: "[--avatar-size:3rem]",
      xl: "[--avatar-size:4rem]",
    },
    shape: {
      circle: "rounded-full",
      rounded: "rounded-[min(var(--radius),25%)]",
      square: "rounded-none",
    },
  },
  defaultVariants: { size: "md", shape: "circle" },
});

type SkeletonAvatarCva = VariantProps<typeof skeletonAvatarVariants>;
export type SkeletonAvatarSize = NonNullable<SkeletonAvatarCva["size"]>;
export type SkeletonAvatarShape = NonNullable<SkeletonAvatarCva["shape"]>;

export type SkeletonAvatarProps = SkeletonShapeProps & {
  /** Same scale as Avatar (xs 1.5rem … xl 4rem); `--avatar-size` overrides. Default `"md"`. */
  size?: SkeletonAvatarSize | null;
  /** Same shapes as Avatar. Default `"circle"`. */
  shape?: SkeletonAvatarShape | null;
};

/** Placeholder sized and shaped like an Avatar (same `--avatar-size` scale). */
export function SkeletonAvatar({ size, shape, className, ...props }: SkeletonAvatarProps) {
  return (
    <SkeletonBlock className={cn(skeletonAvatarVariants({ size, shape }), className)} {...props} />
  );
}
