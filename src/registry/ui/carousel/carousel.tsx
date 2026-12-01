import * as React from "react";
import { useReducedMotionConfig } from "motion/react";
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  ImageOff,
  Pause,
  Play,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { duration } from "@/lib/motion";
import { composeEventHandlers, dataAttr, type SlotClassNames } from "@/lib/compose";
import { useControllableState } from "@/lib/use-controllable-state";
import { useMergedRefs } from "@/lib/use-merged-refs";
import { useResizeObserver } from "@/lib/use-resize-observer";
import { useAutoplay, type AutoplayApi, type UseAutoplayOptions } from "@/lib/use-autoplay";
import { useDrag } from "@/lib/use-drag";

export { composeEventHandlers, dataAttr, type SlotClassNames } from "@/lib/compose";

/* -------------------------------------------------------------------------------------------------
 * Types
 * -----------------------------------------------------------------------------------------------*/

export type CarouselOrientation = "horizontal" | "vertical";
/**
 * `"scroll"`: native CSS scroll-snap track (touch momentum, accessible scrolling). `"transform"`:
 * stacked slides positioned with CSS transforms, for effects scrolling can't do (fade,
 * coverflow). Both expose the same API.
 */
export type CarouselEngine = "scroll" | "transform";
export type CarouselAlign = "start" | "center";
export type CarouselBreakpoint = "base" | "sm" | "md" | "lg" | "xl";
/** Slides visible at once: a number (1–6), per breakpoint, or `"auto"` (slides set their own width). */
export type CarouselSlidesPerView = number | "auto" | Partial<Record<CarouselBreakpoint, number>>;

export type CarouselAutoplayOptions = Pick<
  UseAutoplayOptions,
  | "interval"
  | "pauseOnHover"
  | "pauseOnFocus"
  | "stopOnInteraction"
  | "ignoreReducedMotion"
  | "onPlayingChange"
  | "defaultPlaying"
>;

/** Imperative API (via `apiRef`) and the value of `useCarousel()`. */
export interface CarouselApi {
  scrollTo: (index: number) => void;
  scrollPrev: () => void;
  scrollNext: () => void;
  selectedIndex: number;
  canScrollPrev: boolean;
  canScrollNext: boolean;
  slideCount: number;
  /** Slide indexes that are distinct stop positions (one dot each). */
  snaps: readonly number[];
}

type CarouselLabelProps =
  | { "aria-label": string; "aria-labelledby"?: string }
  | { "aria-label"?: string; "aria-labelledby": string };

export type CarouselProps = Omit<
  React.ComponentProps<"div">,
  "onSelect" | "dir" | "aria-label" | "aria-labelledby"
> &
  CarouselLabelProps & {
    /** Controlled selected slide (0-based). Out-of-range values are clamped (dev warning). */
    index?: number;
    defaultIndex?: number;
    /** The "select" event: fires when the selected slide changes (also during a swipe). */
    onIndexChange?: (index: number) => void;
    /** Fires once movement has stopped on a slide. */
    onSettle?: (index: number) => void;
    /** Default "horizontal". Vertical tracks need a height (`--carousel-height`, 20rem). */
    orientation?: CarouselOrientation;
    /** Default "scroll". */
    engine?: CarouselEngine;
    /** Snap alignment for the scroll engine. Default "start". */
    align?: CarouselAlign;
    /**
     * Wrap from the last slide to the first. The scroll engine rewinds with a smooth scroll (no
     * cloned slides, so nothing is duplicated for assistive tech); the transform engine wraps
     * seamlessly. Default false.
     */
    loop?: boolean;
    /** Default 1. Responsive: `{ base: 1, md: 2, lg: 3 }`. */
    slidesPerView?: CarouselSlidesPerView;
    /** Slides moved by prev / next: 1 or a "page" (everything visible). Default 1. */
    slidesToScroll?: 1 | "page";
    /** Drag with the mouse on desktop (touch always swipes). Default false. */
    draggable?: boolean;
    /**
     * Opt-in autoplay. A visible `<CarouselPlayPause />` is required (dev warning otherwise).
     * Never starts under reduced motion; stops for good after manual navigation by default.
     */
    autoplay?: boolean | CarouselAutoplayOptions;
    /** Text direction. Default: read from the DOM. */
    dir?: "ltr" | "rtl";
    /** Accessible name of each slide. Default "3 of 10". */
    getSlideLabel?: (index: number, count: number) => string;
    /** Receives the imperative API. */
    apiRef?: React.Ref<CarouselApi>;
  };

/* -------------------------------------------------------------------------------------------------
 * Slide store: registered slides in DOM order (items register from their ref callback).
 * -----------------------------------------------------------------------------------------------*/

const EMPTY: readonly string[] = [];

function byDomOrder(a: { node: HTMLElement }, b: { node: HTMLElement }) {
  return a.node.compareDocumentPosition(b.node) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1;
}

function createSlideStore() {
  let entries: { id: string; node: HTMLElement }[] = [];
  let ids: readonly string[] = EMPTY;
  const listeners = new Set<() => void>();
  const update = () => {
    entries = [...entries].sort(byDomOrder);
    const next = entries.map((e) => e.id);
    if (next.length === ids.length && next.every((id, i) => id === ids[i])) return;
    ids = next.length === 0 ? EMPTY : next;
    for (const listener of listeners) listener();
  };
  return {
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    getIds: () => ids,
    getNodes: () => entries.map((e) => e.node),
    register(id: string, node: HTMLElement) {
      entries = [...entries.filter((e) => e.id !== id), { id, node }];
      update();
      return () => {
        entries = entries.filter((e) => e.node !== node);
        update();
      };
    },
  };
}

type SlideStore = ReturnType<typeof createSlideStore>;

/* -------------------------------------------------------------------------------------------------
 * Geometry (scroll engine). Positions are logical: distance from the start edge, so RTL and
 * vertical tracks use the same maths.
 * -----------------------------------------------------------------------------------------------*/

interface Geometry {
  /** Scroll position that brings each slide to its snap point (clamped). */
  targets: number[];
  starts: number[];
  sizes: number[];
  viewport: number;
  /** Slide indexes that are distinct stops (slides near the end share the last stop). */
  snaps: number[];
  rtl: boolean;
}

function readPos(track: HTMLElement, vertical: boolean, rtl: boolean) {
  if (vertical) return track.scrollTop;
  return rtl ? -track.scrollLeft : track.scrollLeft;
}

function measureGeometry(
  track: HTMLElement,
  nodes: HTMLElement[],
  vertical: boolean,
  rtl: boolean,
  align: CarouselAlign,
): Geometry | null {
  const viewport = vertical ? track.clientHeight : track.clientWidth;
  if (viewport <= 0 || nodes.length === 0) return null;
  const max = Math.max(
    0,
    vertical ? track.scrollHeight - track.clientHeight : track.scrollWidth - track.clientWidth,
  );
  const box = track.getBoundingClientRect();
  const pos = readPos(track, vertical, rtl);
  const style = getComputedStyle(track);
  const padding =
    parseFloat(vertical ? style.scrollPaddingTop : style.scrollPaddingInlineStart) || 0;
  const border = vertical ? track.clientTop : track.clientLeft;
  const targets: number[] = [];
  const starts: number[] = [];
  const sizes: number[] = [];
  for (const node of nodes) {
    const rect = node.getBoundingClientRect();
    const size = vertical ? rect.height : rect.width;
    const offset = vertical
      ? rect.top - box.top
      : rtl
        ? box.right - rect.right
        : rect.left - box.left;
    const start = pos + offset - border;
    const raw = align === "center" ? start + size / 2 - viewport / 2 : start - padding;
    starts.push(start);
    sizes.push(size);
    targets.push(Math.min(Math.max(raw, 0), max));
  }
  const snaps: number[] = [];
  let last = Number.NEGATIVE_INFINITY;
  targets.forEach((target, i) => {
    if (target - last > 1) {
      snaps.push(i);
      last = target;
    }
  });
  return { targets, starts, sizes, viewport, snaps, rtl };
}

/** The track was resized since `geometry` was measured (its positions are stale). */
function isStale(geometry: Geometry, track: HTMLElement, vertical: boolean) {
  return Math.abs((vertical ? track.clientHeight : track.clientWidth) - geometry.viewport) > 0.5;
}

function nearestSnap(geometry: Geometry, pos: number) {
  let best = geometry.snaps[0] ?? 0;
  let bestDistance = Number.POSITIVE_INFINITY;
  for (const snap of geometry.snaps) {
    const distance = Math.abs((geometry.targets[snap] ?? 0) - pos);
    if (distance < bestDistance - 0.5) {
      best = snap;
      bestDistance = distance;
    }
  }
  return best;
}

/** Slides at least half visible at `pos`. */
function visibleAt(geometry: Geometry, pos: number) {
  const out: number[] = [];
  geometry.starts.forEach((start, i) => {
    const size = geometry.sizes[i] ?? 0;
    const overlap = Math.min(start + size, pos + geometry.viewport) - Math.max(start, pos);
    if (overlap >= Math.min(size, geometry.viewport) * 0.5 - 1) out.push(i);
  });
  return out;
}

/* -------------------------------------------------------------------------------------------------
 * Helpers
 * -----------------------------------------------------------------------------------------------*/

const SCROLL_SETTLE_MS = Math.round(duration.base * 1000 * 0.5);
/** Smooth scrolls that never emit scroll events still settle after this. */
const SCROLL_FALLBACK_MS = Math.round(duration.slow * 1000 * 3);
const TRANSFORM_SETTLE_MS = Math.round(duration.slow * 1000);
const MAX_PER_VIEW = 6;

function clampIndex(index: number, count: number) {
  if (count <= 0) return 0;
  const n = Number.isFinite(index) ? Math.floor(index) : 0;
  return Math.min(Math.max(n, 0), count - 1);
}

function sanitizePerView(n: number | undefined) {
  if (n === undefined || !Number.isFinite(n)) return undefined;
  return Math.min(Math.max(Math.round(n), 1), MAX_PER_VIEW);
}

// Literal class strings so Tailwind generates them.
const PER_VIEW_CLASSES: Record<CarouselBreakpoint, readonly string[]> = {
  base: [
    "[--carousel-per-view:1]",
    "[--carousel-per-view:2]",
    "[--carousel-per-view:3]",
    "[--carousel-per-view:4]",
    "[--carousel-per-view:5]",
    "[--carousel-per-view:6]",
  ],
  sm: [
    "sm:[--carousel-per-view:1]",
    "sm:[--carousel-per-view:2]",
    "sm:[--carousel-per-view:3]",
    "sm:[--carousel-per-view:4]",
    "sm:[--carousel-per-view:5]",
    "sm:[--carousel-per-view:6]",
  ],
  md: [
    "md:[--carousel-per-view:1]",
    "md:[--carousel-per-view:2]",
    "md:[--carousel-per-view:3]",
    "md:[--carousel-per-view:4]",
    "md:[--carousel-per-view:5]",
    "md:[--carousel-per-view:6]",
  ],
  lg: [
    "lg:[--carousel-per-view:1]",
    "lg:[--carousel-per-view:2]",
    "lg:[--carousel-per-view:3]",
    "lg:[--carousel-per-view:4]",
    "lg:[--carousel-per-view:5]",
    "lg:[--carousel-per-view:6]",
  ],
  xl: [
    "xl:[--carousel-per-view:1]",
    "xl:[--carousel-per-view:2]",
    "xl:[--carousel-per-view:3]",
    "xl:[--carousel-per-view:4]",
    "xl:[--carousel-per-view:5]",
    "xl:[--carousel-per-view:6]",
  ],
};

function perViewClasses(perView: CarouselSlidesPerView) {
  if (perView === "auto") return "";
  const map = typeof perView === "number" ? { base: perView } : perView;
  return (Object.keys(PER_VIEW_CLASSES) as CarouselBreakpoint[])
    .map((bp) => {
      const n = sanitizePerView(map[bp]);
      return n === undefined ? "" : PER_VIEW_CLASSES[bp][n - 1];
    })
    .join(" ");
}

/** Slides visible on the smallest screen (used before measuring and in tests). */
function basePerView(perView: CarouselSlidesPerView) {
  if (perView === "auto") return 1;
  if (typeof perView === "number") return sanitizePerView(perView) ?? 1;
  return sanitizePerView(perView.base) ?? 1;
}

/** Signed shortest distance from the selected slide (wraps when looping). */
export function getSlideOffset(index: number, selected: number, count: number, loop: boolean) {
  const raw = index - selected;
  if (!loop || count <= 0) return raw;
  const half = count / 2;
  if (raw > half) return raw - count;
  if (raw < -half) return raw + count;
  return raw;
}

const range = (n: number) => Array.from({ length: Math.max(0, n) }, (_, i) => i);

/* -------------------------------------------------------------------------------------------------
 * Context
 * -----------------------------------------------------------------------------------------------*/

interface CarouselContextValue extends CarouselApi {
  baseId: string;
  trackId: string;
  engine: CarouselEngine;
  orientation: CarouselOrientation;
  align: CarouselAlign;
  loop: boolean;
  draggable: boolean;
  reduceMotion: boolean;
  store: SlideStore;
  isVisible: (index: number) => boolean;
  /** Slides around the selection whose images load eagerly. */
  preloadRadius: number;
  getSlideLabel: (index: number, count: number) => string;
  autoplay: AutoplayApi | null;
  registerPlayPause: () => () => void;
  /** Ref + props for the track (CarouselContent). */
  trackRef: React.RefCallback<HTMLDivElement>;
  trackBind: ReturnType<typeof useDrag>["bind"];
  onTrackKeyDown: (event: React.KeyboardEvent<HTMLDivElement>) => void;
  /** Manual navigation (stops autoplay). */
  goTo: (index: number) => void;
}

const CarouselContext = React.createContext<CarouselContextValue | null>(null);

function useCarouselContext(component: string) {
  const ctx = React.useContext(CarouselContext);
  if (!ctx) throw new Error(`<${component}> must be used inside <Carousel>.`);
  return ctx;
}

/** The carousel API and state, for custom controls inside `<Carousel>`. */
export function useCarousel() {
  return useCarouselContext("useCarousel consumer");
}

interface CarouselItemContextValue {
  index: number;
  active: boolean;
  visible: boolean;
  offset: number;
}

const CarouselItemContext = React.createContext<CarouselItemContextValue | null>(null);

/** Inside a `<CarouselItem>`: its index, whether it is selected / visible and its offset. */
export function useCarouselItem() {
  const ctx = React.useContext(CarouselItemContext);
  if (!ctx) throw new Error("useCarouselItem must be used inside <CarouselItem>.");
  return ctx;
}

/* -------------------------------------------------------------------------------------------------
 * Carousel (root)
 * -----------------------------------------------------------------------------------------------*/

/**
 * Carousel following the WAI-ARIA APG "Carousel" pattern.
 *
 * - Root: `role="region"` + `aria-roledescription="carousel"` + a required label. Slides:
 *   `role="group"` + `aria-roledescription="slide"` + "3 of 10". Slides that aren't visible
 *   are `inert`, so Tab only reaches the current slide(s).
 * - The track is a polite live region, switched off while autoplay is rotating (APG).
 * - Keys (track focused): ←/→ (↑/↓ when vertical; RTL flips ←/→), Home / End.
 * - Scroll engine: native scroll-snap (touch momentum, wheel, scrollbars); JS keeps the index
 *   in sync, stays on the same slide across resizes and slide changes, and queues rapid
 *   clicks so every click moves exactly one step.
 *
 * CSS variables: `--carousel-gap` (1rem), `--carousel-peek` (0px: width left for the next
 * slide to peek in), `--carousel-height` (20rem, vertical only), `--carousel-per-view` (set
 * from `slidesPerView`).
 */
export function Carousel({
  index: indexProp,
  defaultIndex = 0,
  onIndexChange,
  onSettle,
  orientation = "horizontal",
  engine = "scroll",
  align = "start",
  loop = false,
  slidesPerView = 1,
  slidesToScroll = 1,
  draggable = false,
  autoplay: autoplayProp = false,
  dir,
  getSlideLabel = (i, n) => `${i + 1} of ${n}`,
  apiRef,
  className,
  children,
  ref,
  onPointerEnter,
  onPointerLeave,
  onPointerDown,
  onPointerUp,
  onPointerCancel,
  onFocus,
  onBlur,
  ...props
}: CarouselProps) {
  const baseId = React.useId();
  const trackId = `${baseId}-track`;
  const vertical = orientation === "vertical";
  const transform = engine === "transform";
  const reduceMotion = Boolean(useReducedMotionConfig());

  const [store] = React.useState(createSlideStore);
  const ids = React.useSyncExternalStore(store.subscribe, store.getIds, store.getIds);
  const count = ids.length;

  const [indexRaw, setIndexRaw] = useControllableState<number>({
    value: indexProp,
    defaultValue: defaultIndex,
    onChange: onIndexChange,
  });
  const selectedIndex = clampIndex(indexRaw, count);

  // State for effect dependencies; the ref for reads / writes in handlers.
  const [track, setTrack] = React.useState<HTMLDivElement | null>(null);
  const trackElRef = React.useRef<HTMLDivElement | null>(null);
  const setTrackNode = React.useCallback((node: HTMLDivElement | null) => {
    trackElRef.current = node;
    setTrack(node);
  }, []);
  // Measured stops / visible slides. null = not measured: every slide is a stop, and the
  // visible slides are derived from the selection (also the path used in jsdom).
  const [measuredSnaps, setMeasuredSnaps] = React.useState<readonly number[] | null>(null);
  const [measuredVisible, setMeasuredVisible] = React.useState<readonly number[] | null>(null);

  const snaps =
    !transform && measuredSnaps !== null && measuredSnaps.every((s) => s < count)
      ? measuredSnaps
      : range(count);
  const perViewBase = transform ? 1 : basePerView(slidesPerView);
  const visibleList =
    !transform && measuredVisible !== null
      ? measuredVisible
      : range(perViewBase).map((i) => selectedIndex + i);
  const isVisible = (i: number) => visibleList.includes(i);

  // Position of the selection among the stops (the last stop at or before it).
  const snapPosition = Math.max(
    0,
    snaps.reduce((acc, s, k) => (s <= selectedIndex ? k : acc), 0),
  );
  const canScrollPrev = count > 1 && (loop || snapPosition > 0);
  const canScrollNext = count > 1 && (loop || snapPosition < snaps.length - 1);

  /* ---- mutable engine state (handlers / effects only) ---- */
  const geometryRef = React.useRef<Geometry | null>(null);
  /** Where the DOM is (or is heading): the base for rapid consecutive clicks. */
  const domIndexRef = React.useRef(-1);
  const pendingRef = React.useRef(false);
  const userScrollRef = React.useRef(false);
  const settleTimerRef = React.useRef(0);
  const dragStartPosRef = React.useRef(0);
  const playPauseCountRef = React.useRef(0);
  const latest = React.useRef({
    indexRaw,
    selectedIndex,
    count,
    snaps,
    controlled: indexProp !== undefined,
    onSettle,
  });
  React.useEffect(() => {
    latest.current = {
      indexRaw,
      selectedIndex,
      count,
      snaps,
      controlled: indexProp !== undefined,
      onSettle,
    };
  });

  const isRtl = (node: HTMLElement | null) =>
    dir ? dir === "rtl" : node ? getComputedStyle(node).direction === "rtl" : false;

  const commit = (next: number) => {
    domIndexRef.current = next;
    setIndexRaw(next);
  };

  const remeasure = () => {
    const el = trackElRef.current;
    if (transform || !el) return null;
    const geometry = measureGeometry(el, store.getNodes(), vertical, isRtl(el), align);
    geometryRef.current = geometry;
    if (!geometry) {
      setMeasuredSnaps(null);
      setMeasuredVisible(null);
      return null;
    }
    setMeasuredSnaps((prev) =>
      prev && prev.length === geometry.snaps.length && prev.every((s, i) => s === geometry.snaps[i])
        ? prev
        : geometry.snaps,
    );
    return geometry;
  };

  const updateVisible = (geometry: Geometry) => {
    const el = trackElRef.current;
    if (!el) return;
    const next = visibleAt(geometry, readPos(el, vertical, geometry.rtl));
    setMeasuredVisible((prev) =>
      prev && prev.length === next.length && prev.every((v, i) => v === next[i]) ? prev : next,
    );
  };

  const settle = () => {
    window.clearTimeout(settleTimerRef.current);
    pendingRef.current = false;
    userScrollRef.current = false;
    const { selectedIndex: wanted, controlled, onSettle: settleCallback } = latest.current;
    let geometry = geometryRef.current;
    const el = trackElRef.current;
    if (transform || !geometry || !el) {
      settleCallback?.(domIndexRef.current);
      return;
    }
    if (isStale(geometry, el, vertical)) {
      // A resize moved things (the browser re-snaps): stay on the wanted slide.
      geometry = remeasure();
      if (geometry) {
        scrollDom(clampIndex(wanted, latest.current.count), true);
        updateVisible(geometry);
      }
      return;
    }
    const at = nearestSnap(geometry, readPos(el, vertical, geometry.rtl));
    domIndexRef.current = at;
    updateVisible(geometry);
    if (at !== wanted) {
      // Controlled and the parent kept its value: go back to it.
      if (controlled) {
        scrollDom(wanted, false);
        return;
      }
      commit(at);
    }
    settleCallback?.(at);
  };

  const scheduleSettle = (ms: number) => {
    window.clearTimeout(settleTimerRef.current);
    settleTimerRef.current = window.setTimeout(settle, ms);
  };

  /** Move the DOM to slide `i` (no state change). */
  const scrollDom = (i: number, instant: boolean) => {
    domIndexRef.current = i;
    const geometry = geometryRef.current;
    const el = trackElRef.current;
    if (transform || !el || !geometry || typeof el.scrollTo !== "function") {
      scheduleSettle(transform ? TRANSFORM_SETTLE_MS : 0);
      return;
    }
    const target = geometry.targets[i] ?? 0;
    const pos = readPos(el, vertical, geometry.rtl);
    pendingRef.current = true;
    if (Math.abs(target - pos) < 1) {
      scheduleSettle(0);
      return;
    }
    const physical = vertical || !geometry.rtl ? target : -target;
    el.scrollTo({
      [vertical ? "top" : "left"]: physical,
      behavior: instant || reduceMotion ? "instant" : "smooth",
    });
    scheduleSettle(SCROLL_FALLBACK_MS);
  };

  /** Next / previous stop from `from`, or null at an end without wrapping. */
  const step = (from: number, delta: 1 | -1, wrap: boolean): number | null => {
    const stops = latest.current.snaps;
    if (stops.length <= 1) return null;
    const position = Math.max(
      0,
      stops.reduce((acc, s, k) => (s <= from ? k : acc), 0),
    );
    let k: number;
    if (slidesToScroll === "page") {
      const geometry = geometryRef.current;
      const perPage = geometry
        ? Math.max(1, visibleAt(geometry, geometry.targets[from] ?? 0).length)
        : perViewBase;
      const targetSlide = from + delta * perPage;
      k =
        delta > 0
          ? Math.max(
              position + 1,
              stops.reduce((acc, s, j) => (s <= targetSlide ? j : acc), 0),
            )
          : Math.min(
              position - 1,
              stops.reduce((acc, s, j) => (s <= Math.max(targetSlide, 0) ? j : acc), 0),
            );
    } else {
      k = position + delta;
    }
    if (k > stops.length - 1) return wrap ? (stops[0] ?? 0) : null;
    if (k < 0) return wrap ? (stops[stops.length - 1] ?? 0) : null;
    return stops[k] ?? null;
  };

  const navigate = (target: number, instant = false) => {
    const next = clampIndex(target, latest.current.count);
    commit(next);
    scrollDom(next, instant);
  };

  const autoplayOptions: CarouselAutoplayOptions =
    typeof autoplayProp === "object" ? autoplayProp : {};
  const autoplayOn = autoplayProp !== false && count > 1;
  const autoplay = useAutoplay({
    ...autoplayOptions,
    enabled: autoplayOn,
    onTick: () => {
      const base = pendingRef.current ? domIndexRef.current : latest.current.selectedIndex;
      const next = step(base, 1, true);
      if (next !== null) navigate(next);
    },
  });

  /** Manual navigation: stops / restarts autoplay. */
  const goTo = (i: number) => {
    if (autoplayOn) autoplay.interact();
    navigate(i);
  };
  const scrollBy = (delta: 1 | -1) => {
    const base = pendingRef.current ? domIndexRef.current : latest.current.selectedIndex;
    const next = step(base, delta, loop);
    if (next !== null) goTo(next);
  };
  const scrollPrev = () => scrollBy(-1);
  const scrollNext = () => scrollBy(1);

  /* ---- scroll engine: listen to the track ---- */
  React.useEffect(() => {
    if (transform || !track) return;
    const onScroll = () => {
      const current = geometryRef.current;
      // Our own scroll, or a re-snap caused by a resize: not the user.
      if (pendingRef.current || (current && isStale(current, track, vertical))) {
        scheduleSettle(SCROLL_SETTLE_MS);
        return;
      }
      // A scroll we didn't start: the user is swiping / wheeling.
      if (!userScrollRef.current) {
        userScrollRef.current = true;
        if (autoplayOn) autoplay.interact();
      }
      const geometry = geometryRef.current;
      if (geometry) {
        const at = nearestSnap(geometry, readPos(track, vertical, geometry.rtl));
        if (at !== domIndexRef.current) commit(at);
      }
      scheduleSettle(SCROLL_SETTLE_MS);
    };
    const onScrollEnd = () => {
      if (!pendingRef.current && !userScrollRef.current) return;
      settle();
    };
    track.addEventListener("scroll", onScroll, { passive: true });
    track.addEventListener("scrollend", onScrollEnd);
    return () => {
      track.removeEventListener("scroll", onScroll);
      track.removeEventListener("scrollend", onScrollEnd);
    };
  });

  // Re-measure when slides are added / removed and stay on the (clamped) slide, without a jump.
  React.useEffect(() => {
    if (transform) return;
    let frame = 0;
    const sync = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const geometry = remeasure();
        const wanted = clampIndex(latest.current.selectedIndex, store.getIds().length);
        if (geometry) {
          scrollDom(wanted, true);
          updateVisible(geometry);
        }
      });
    };
    sync();
    // Slides removed: commit the clamped index (after the commit settles, so swapping slides
    // in one render doesn't clamp on a transient count).
    let previousCount = store.getIds().length;
    const onSlidesChange = () => {
      const nextCount = store.getIds().length;
      const shrank = nextCount < previousCount;
      previousCount = nextCount;
      if (shrank) {
        queueMicrotask(() => {
          const finalCount = store.getIds().length;
          const { indexRaw: raw } = latest.current;
          if (finalCount > 0 && raw >= finalCount) commit(finalCount - 1);
        });
      }
      sync();
    };
    const unsubscribe = store.subscribe(onSlidesChange);
    return () => {
      unsubscribe();
      cancelAnimationFrame(frame);
    };
    // Re-run when the track or layout-affecting props change.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [track, transform, vertical, align, store]);

  // Container resize / orientation change: re-measure and stay on the same slide.
  const { ref: resizeRef } = useResizeObserver<HTMLDivElement>(() => {
    if (transform) return;
    const geometry = remeasure();
    if (geometry) {
      scrollDom(clampIndex(latest.current.selectedIndex, latest.current.count), true);
      updateVisible(geometry);
    }
  });

  // External index changes (controlled prop, clamping after removal) move the DOM.
  React.useEffect(() => {
    if (count === 0) return;
    if (selectedIndex !== domIndexRef.current) {
      scrollDom(selectedIndex, domIndexRef.current === -1);
    }
    // scrollDom only reads refs / props.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedIndex, count]);

  // Dev warnings: out-of-range index, autoplay without a visible pause control.
  const requested = indexProp ?? defaultIndex;
  React.useEffect(() => {
    if (count > 0 && Number.isFinite(requested) && (requested < 0 || requested >= count)) {
      console.warn(`[Carousel] index ${requested} is out of range (0–${count - 1}); clamped.`);
    }
    // Only when the requested index changes (not when slides are removed afterwards).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [requested, count > 0]);
  React.useEffect(() => {
    if (autoplayOn && playPauseCountRef.current === 0) {
      console.warn(
        "[Carousel] autoplay is on but no <CarouselPlayPause /> is rendered. A visible pause control is required (WCAG 2.2.2).",
      );
    }
  }, [autoplayOn]);

  React.useEffect(() => () => window.clearTimeout(settleTimerRef.current), []);

  const registerPlayPause = React.useCallback(() => {
    playPauseCountRef.current += 1;
    return () => {
      playPauseCountRef.current -= 1;
    };
  }, []);

  /* ---- drag ---- */
  const drag = useDrag({
    axis: vertical ? "y" : "x",
    enabled: count > 1 && (transform || draggable),
    mouse: draggable,
    touch: transform, // the scroll engine swipes natively on touch
    dir,
    onDragStart: () => {
      if (autoplayOn) autoplay.interact();
      const el = trackElRef.current;
      if (!transform && el) {
        const geometry = geometryRef.current ?? remeasure();
        dragStartPosRef.current = readPos(el, vertical, geometry?.rtl ?? isRtl(el));
      }
    },
    onDrag: (state) => {
      const el = trackElRef.current;
      if (!el) return;
      const delta = vertical ? state.dy : state.dx;
      if (transform) {
        el.style.setProperty("--carousel-drag", `${delta}px`);
        return;
      }
      const logical = vertical || state.dir === "ltr" ? delta : -delta;
      const pos = dragStartPosRef.current - logical;
      if (vertical) el.scrollTop = pos;
      else el.scrollLeft = state.dir === "rtl" ? -pos : pos;
    },
    onDragEnd: (state) => {
      const el = trackElRef.current;
      el?.style.setProperty("--carousel-drag", "0px");
      const geometry = geometryRef.current;
      const from =
        !transform && geometry
          ? nearestSnap(geometry, dragStartPosRef.current)
          : latest.current.selectedIndex;
      if (state.swipe !== 0) {
        const next = step(from, state.swipe, loop);
        navigate(next ?? from);
      } else if (!transform && geometry && el) {
        navigate(nearestSnap(geometry, readPos(el, vertical, geometry.rtl)));
      } else {
        navigate(from);
      }
    },
    onDragCancel: () => {
      trackElRef.current?.style.setProperty("--carousel-drag", "0px");
      navigate(latest.current.selectedIndex);
    },
  });

  const onTrackKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (event.target !== event.currentTarget || count <= 1) return;
    const rtl = isRtl(event.currentTarget);
    const prevKey = vertical ? "ArrowUp" : rtl ? "ArrowRight" : "ArrowLeft";
    const nextKey = vertical ? "ArrowDown" : rtl ? "ArrowLeft" : "ArrowRight";
    if (event.key === prevKey) scrollPrev();
    else if (event.key === nextKey) scrollNext();
    else if (event.key === "Home") goTo(snaps[0] ?? 0);
    else if (event.key === "End") goTo(snaps[snaps.length - 1] ?? 0);
    else return;
    event.preventDefault();
  };

  const trackRef = useMergedRefs<HTMLDivElement>(setTrackNode, resizeRef);
  const rootRef = useMergedRefs<HTMLDivElement>(autoplay.ref, ref);

  const api: CarouselApi = {
    scrollTo: (i: number) => goTo(i),
    scrollPrev,
    scrollNext,
    selectedIndex,
    canScrollPrev,
    canScrollNext,
    slideCount: count,
    snaps,
  };
  React.useImperativeHandle(apiRef, () => api);

  const loopRadius = loop ? count : 0;
  const ctx: CarouselContextValue = {
    ...api,
    baseId,
    trackId,
    engine,
    orientation,
    align,
    loop,
    draggable: draggable && count > 1,
    reduceMotion,
    store,
    isVisible,
    preloadRadius: Math.max(perViewBase, 1) + Math.min(loopRadius, 1),
    getSlideLabel,
    autoplay: autoplayOn ? autoplay : null,
    registerPlayPause,
    trackRef,
    trackBind: drag.bind,
    onTrackKeyDown,
    goTo,
  };

  const r = autoplayOn ? autoplay.rootProps : null;

  return (
    <div
      ref={rootRef}
      role="region"
      aria-roledescription="carousel"
      data-slot="carousel"
      data-orientation={orientation}
      data-engine={engine}
      data-autoplay={autoplayOn ? (autoplay.isPlaying ? "playing" : "paused") : undefined}
      dir={dir}
      className={cn(
        "[--carousel-gap:1rem] [--carousel-height:20rem] [--carousel-peek:0px]",
        transform ? "" : perViewClasses(slidesPerView),
        "relative max-w-full min-w-0",
        className,
      )}
      onPointerEnter={r ? composeEventHandlers(onPointerEnter, r.onPointerEnter) : onPointerEnter}
      onPointerLeave={r ? composeEventHandlers(onPointerLeave, r.onPointerLeave) : onPointerLeave}
      onPointerDown={r ? composeEventHandlers(onPointerDown, r.onPointerDown) : onPointerDown}
      onPointerUp={r ? composeEventHandlers(onPointerUp, r.onPointerUp) : onPointerUp}
      onPointerCancel={
        r ? composeEventHandlers(onPointerCancel, r.onPointerCancel) : onPointerCancel
      }
      onFocus={r ? composeEventHandlers(onFocus, r.onFocus) : onFocus}
      onBlur={r ? composeEventHandlers(onBlur, r.onBlur) : onBlur}
      {...props}
    >
      <CarouselContext value={ctx}>{children}</CarouselContext>
    </div>
  );
}

/* -------------------------------------------------------------------------------------------------
 * CarouselContent (track)
 * -----------------------------------------------------------------------------------------------*/

export type CarouselContentProps = React.ComponentProps<"div">;

/**
 * The track: a focusable scroll-snap container (scroll engine) or a stacking grid (transform
 * engine). It is the polite live region (off while autoplay rotates).
 */
export function CarouselContent({
  className,
  ref,
  style,
  onKeyDown,
  children,
  ...props
}: CarouselContentProps) {
  const ctx = useCarouselContext("CarouselContent");
  const merged = useMergedRefs<HTMLDivElement>(ctx.trackRef, ref);
  const vertical = ctx.orientation === "vertical";
  const transform = ctx.engine === "transform";
  const bind = ctx.trackBind;
  const live = ctx.autoplay?.isRunning ? "off" : "polite";

  return (
    <div
      ref={merged}
      id={ctx.trackId}
      data-slot="carousel-content"
      data-orientation={ctx.orientation}
      data-draggable={dataAttr(ctx.draggable)}
      aria-live={live}
      aria-atomic={false}
      tabIndex={ctx.slideCount > 0 ? 0 : undefined}
      onPointerDown={bind.onPointerDown}
      onPointerMove={bind.onPointerMove}
      onPointerUp={bind.onPointerUp}
      onPointerCancel={bind.onPointerCancel}
      onLostPointerCapture={bind.onLostPointerCapture}
      onClickCapture={bind.onClickCapture}
      onDragStart={bind.onDragStart}
      onKeyDown={composeEventHandlers(onKeyDown, ctx.onTrackKeyDown)}
      style={{ ...bind.style, ...style }}
      className={cn(
        "rounded-md outline-none [--carousel-drag:0px]",
        "focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
        transform
          ? "relative grid overflow-hidden"
          : [
              "flex [scrollbar-width:none] gap-(--carousel-gap) [&::-webkit-scrollbar]:hidden",
              vertical
                ? "h-(--carousel-height) snap-y snap-mandatory flex-col overflow-y-auto overscroll-y-contain"
                : "snap-x snap-mandatory overflow-x-auto overscroll-x-contain",
              "data-dragging:snap-none",
            ],
        ctx.draggable && "cursor-grab data-dragging:cursor-grabbing data-dragging:select-none",
        className,
      )}
      {...props}
    >
      {children}
    </div>
  );
}

/* -------------------------------------------------------------------------------------------------
 * CarouselItem
 * -----------------------------------------------------------------------------------------------*/

export type CarouselItemProps = React.ComponentProps<"div"> & {
  /** Accessible name. Default from `getSlideLabel` ("3 of 10"). */
  label?: string;
};

/**
 * One slide: `role="group"`, `aria-roledescription="slide"`, labelled "3 of 10"; `inert`
 * while not visible. Sets `data-state="active|inactive"` and, in the transform engine, the
 * CSS variables `--slide-offset` (signed distance from the selected slide) and `--slide-abs`.
 */
export function CarouselItem({
  label,
  className,
  style,
  ref,
  children,
  ...props
}: CarouselItemProps) {
  const ctx = useCarouselContext("CarouselItem");
  const id = React.useId();
  const ids = React.useSyncExternalStore(ctx.store.subscribe, ctx.store.getIds, ctx.store.getIds);
  const index = ids.indexOf(id);
  const store = ctx.store;
  const register = React.useCallback(
    (node: HTMLDivElement | null) => (node ? store.register(id, node) : undefined),
    [store, id],
  );
  const merged = useMergedRefs<HTMLDivElement>(register, ref);
  const transform = ctx.engine === "transform";
  const active = index === ctx.selectedIndex;
  const visible = index >= 0 && (transform ? active : ctx.isVisible(index));
  const offset = getSlideOffset(index, ctx.selectedIndex, ctx.slideCount, ctx.loop);
  const itemCtx = { index, active, visible, offset };

  return (
    <div
      ref={merged}
      role="group"
      aria-roledescription="slide"
      aria-label={label ?? (index >= 0 ? ctx.getSlideLabel(index, ctx.slideCount) : undefined)}
      data-slot="carousel-item"
      data-state={active ? "active" : "inactive"}
      data-index={index}
      inert={!visible || undefined}
      style={
        transform
          ? ({
              "--slide-offset": offset,
              "--slide-abs": Math.abs(offset),
              ...style,
            } as React.CSSProperties)
          : style
      }
      className={cn(
        "min-w-0",
        transform
          ? "[grid-area:1/1]"
          : [
              "shrink-0 grow-0",
              ctx.align === "center" ? "snap-center" : "snap-start",
              "basis-[calc((100%_-_var(--carousel-peek)_-_(var(--carousel-per-view,1)_-_1)_*_var(--carousel-gap))_/_var(--carousel-per-view,1))]",
            ],
        className,
      )}
      {...props}
    >
      <CarouselItemContext value={itemCtx}>{children}</CarouselItemContext>
    </div>
  );
}

/* -------------------------------------------------------------------------------------------------
 * Controls
 * -----------------------------------------------------------------------------------------------*/

const controlClassName = cn(
  "inline-flex size-9 shrink-0 cursor-pointer items-center justify-center rounded-full border border-border bg-background/90 text-foreground shadow-sm",
  "transition-[background-color,opacity,scale] duration-motion-fast ease-motion-out hover:bg-accent hover:text-accent-foreground active:scale-95",
  "outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
  "data-disabled:cursor-not-allowed data-disabled:opacity-40 data-disabled:hover:bg-background/90 data-disabled:active:scale-100",
  "[&_svg]:size-4 [&_svg]:shrink-0",
);

export type CarouselControlProps = React.ComponentProps<"button">;

function CarouselArrow({
  direction,
  className,
  onClick,
  children,
  "aria-label": ariaLabel,
  ...props
}: CarouselControlProps & { direction: "prev" | "next" }) {
  const ctx = useCarouselContext(direction === "prev" ? "CarouselPrevious" : "CarouselNext");
  if (ctx.slideCount <= 1) return null;
  const prev = direction === "prev";
  const disabled = prev ? !ctx.canScrollPrev : !ctx.canScrollNext;
  const vertical = ctx.orientation === "vertical";
  const icon = vertical ? (
    prev ? (
      <ChevronUp aria-hidden />
    ) : (
      <ChevronDown aria-hidden />
    )
  ) : prev ? (
    <ChevronLeft aria-hidden className="rtl:-scale-x-100" />
  ) : (
    <ChevronRight aria-hidden className="rtl:-scale-x-100" />
  );
  return (
    <button
      type="button"
      data-slot={prev ? "carousel-previous" : "carousel-next"}
      aria-label={ariaLabel ?? (prev ? "Previous slide" : "Next slide")}
      aria-controls={ctx.trackId}
      aria-disabled={disabled || undefined}
      data-disabled={dataAttr(disabled)}
      onClick={composeEventHandlers(onClick, () => {
        if (disabled) return;
        if (prev) ctx.scrollPrev();
        else ctx.scrollNext();
      })}
      className={cn(controlClassName, className)}
      {...props}
    >
      {children ?? icon}
    </button>
  );
}

/** "Previous slide" button. Soft-disabled at the start (stays focusable); hidden with ≤ 1 slide. */
export function CarouselPrevious(props: CarouselControlProps) {
  return <CarouselArrow direction="prev" {...props} />;
}

/** "Next slide" button. Soft-disabled at the end (stays focusable); hidden with ≤ 1 slide. */
export function CarouselNext(props: CarouselControlProps) {
  return <CarouselArrow direction="next" {...props} />;
}

export type CarouselPlayPauseProps = React.ComponentProps<"button"> & {
  labels?: { play?: string; pause?: string };
};

/**
 * The autoplay control (APG rotation control). Required whenever `autoplay` is on. Its label
 * reflects the action: "Stop automatic slide show" / "Start automatic slide show".
 */
export function CarouselPlayPause({
  labels,
  className,
  onClick,
  children,
  ...props
}: CarouselPlayPauseProps) {
  const ctx = useCarouselContext("CarouselPlayPause");
  const register = ctx.registerPlayPause;
  React.useEffect(() => register(), [register]);
  const autoplay = ctx.autoplay;
  if (!autoplay) return null;
  const playing = autoplay.isPlaying;
  return (
    <button
      type="button"
      data-slot="carousel-play-pause"
      data-state={playing ? "playing" : "paused"}
      aria-label={
        playing
          ? (labels?.pause ?? "Stop automatic slide show")
          : (labels?.play ?? "Start automatic slide show")
      }
      aria-controls={ctx.trackId}
      onClick={composeEventHandlers(onClick, () => autoplay.toggle())}
      className={cn(controlClassName, className)}
      {...props}
    >
      {children ?? (playing ? <Pause aria-hidden /> : <Play aria-hidden />)}
    </button>
  );
}

export type CarouselDotsProps = Omit<React.ComponentProps<"div">, "children"> & {
  /** Accessible name per dot. Default "Slide 3 of 10". */
  getLabel?: (index: number, count: number) => string;
  /** Accessible name of the group. Default "Choose slide". */
  label?: string;
  classNames?: SlotClassNames<"dot">;
};

/**
 * One dot per stop. Mirrors the Pagination family's DotsPagination (same `--dots-*`
 * variables and look) but reads the carousel state, so it ships without a cross-family import.
 */
export function CarouselDots({
  getLabel = (i, n) => `Slide ${i + 1} of ${n}`,
  label = "Choose slide",
  classNames,
  className,
  ...props
}: CarouselDotsProps) {
  const ctx = useCarouselContext("CarouselDots");
  if (ctx.slideCount <= 1) return null;
  const active = ctx.snaps.reduce((acc, s) => (s <= ctx.selectedIndex ? s : acc), 0);
  return (
    <div
      role="group"
      aria-label={label}
      data-slot="carousel-dots"
      className={cn(
        "[--dots-color:var(--color-primary)] [--dots-inactive:var(--color-muted-foreground)] [--dots-size:0.5rem]",
        "inline-flex flex-wrap items-center justify-center",
        className,
      )}
      {...props}
    >
      {ctx.snaps.map((snap) => {
        const selected = snap === active;
        return (
          <button
            key={snap}
            type="button"
            data-slot="carousel-dot"
            data-state={selected ? "active" : "inactive"}
            aria-label={getLabel(snap, ctx.slideCount)}
            aria-current={selected ? "true" : undefined}
            aria-controls={ctx.trackId}
            onClick={() => ctx.goTo(snap)}
            className={cn(
              "group inline-flex size-6 cursor-pointer items-center justify-center rounded-full outline-none",
              "focus-visible:ring-2 focus-visible:ring-ring",
              classNames?.dot,
            )}
          >
            <span
              aria-hidden
              className={cn(
                "size-(--dots-size) rounded-full bg-(--dots-inactive)/40 transition-[transform,background-color] duration-motion-fast ease-motion-out",
                "group-hover:bg-(--dots-inactive)/70",
                "group-data-[state=active]:scale-125 group-data-[state=active]:bg-(--dots-color)",
              )}
            />
          </button>
        );
      })}
    </div>
  );
}

export type CarouselCounterProps = Omit<React.ComponentProps<"span">, "children"> & {
  /** Hidden text for screen readers. Default "Slide 3 of 10". */
  getLabel?: (index: number, count: number) => string;
};

/** "3 / 10". The visible text is aria-hidden; a hidden "Slide 3 of 10" is read instead. */
export function CarouselCounter({
  getLabel = (i, n) => `Slide ${i + 1} of ${n}`,
  className,
  ...props
}: CarouselCounterProps) {
  const ctx = useCarouselContext("CarouselCounter");
  if (ctx.slideCount === 0) return null;
  return (
    <span
      data-slot="carousel-counter"
      className={cn("text-sm text-muted-foreground tabular-nums", className)}
      {...props}
    >
      <span aria-hidden>
        {ctx.selectedIndex + 1} / {ctx.slideCount}
      </span>
      <span className="sr-only">{getLabel(ctx.selectedIndex, ctx.slideCount)}</span>
    </span>
  );
}

/* -------------------------------------------------------------------------------------------------
 * CarouselImage
 * -----------------------------------------------------------------------------------------------*/

export type CarouselImageProps = Omit<React.ComponentProps<"img">, "loading" | "children"> & {
  /** Shown when the image fails or `src` is missing. Default: an image-off icon. */
  fallback?: React.ReactNode;
  /** Classes for `image` (the img) and `fallback`. The root takes `className`. */
  classNames?: SlotClassNames<"image" | "fallback">;
};

type ImageState = "loading" | "loaded" | "error";

/**
 * Slide image: `loading="lazy"`, switched to eager for the selected slide and its neighbours
 * (so the next swipe never shows a blank), a muted placeholder while loading and a fallback
 * (keeping `alt` as its accessible name) when the URL is missing or broken.
 * Use inside `<CarouselItem>`; size the root with `className` (e.g. `aspect-video`).
 */
export function CarouselImage({
  src,
  alt = "",
  fallback,
  classNames,
  className,
  onLoad,
  onError,
  ...props
}: CarouselImageProps) {
  const ctx = useCarouselContext("CarouselImage");
  const item = React.useContext(CarouselItemContext);
  const [state, setState] = React.useState<{ src: typeof src; status: ImageState }>({
    src,
    status: src ? "loading" : "error",
  });
  let status = state.status;
  if (state.src !== src) {
    status = src ? "loading" : "error";
    setState({ src, status });
  }
  const distance = item
    ? Math.abs(getSlideOffset(item.index, ctx.selectedIndex, ctx.slideCount, ctx.loop))
    : 0;
  const near = !item || item.index < 0 || distance <= ctx.preloadRadius;

  // Cached images can finish before React attaches onLoad.
  const imageRef = React.useCallback(
    (node: HTMLImageElement | null) => {
      if (!node || !node.complete || !src) return;
      setState((prev) =>
        prev.src === src ? { src, status: node.naturalWidth > 0 ? "loaded" : "error" } : prev,
      );
    },
    [src],
  );

  return (
    <div
      data-slot="carousel-image"
      data-state={status}
      className={cn("relative overflow-hidden bg-muted", className)}
    >
      {status !== "error" && (
        <img
          ref={imageRef}
          src={src}
          alt={alt}
          loading={near ? "eager" : "lazy"}
          decoding="async"
          draggable={false}
          data-slot="carousel-image-img"
          onLoad={composeEventHandlers(onLoad, () =>
            setState((prev) => (prev.src === src ? { src, status: "loaded" } : prev)),
          )}
          onError={composeEventHandlers(onError, () =>
            setState((prev) => (prev.src === src ? { src, status: "error" } : prev)),
          )}
          className={cn(
            "size-full object-cover transition-opacity duration-motion-base ease-motion-out",
            status === "loaded" ? "opacity-100" : "opacity-0",
            ctx.reduceMotion && "transition-none",
            classNames?.image,
          )}
          {...props}
        />
      )}
      {status === "loading" && (
        <span aria-hidden className="absolute inset-0 animate-pulse bg-muted" />
      )}
      {status === "error" && (
        <div
          data-slot="carousel-image-fallback"
          role={alt ? "img" : undefined}
          aria-label={alt || undefined}
          aria-hidden={alt ? undefined : true}
          className={cn(
            "absolute inset-0 flex items-center justify-center text-muted-foreground [&_svg]:size-8",
            classNames?.fallback,
          )}
        >
          {fallback ?? <ImageOff aria-hidden />}
        </div>
      )}
    </div>
  );
}
