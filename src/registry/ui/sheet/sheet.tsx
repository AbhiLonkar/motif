import * as React from "react";
import { cva } from "class-variance-authority";
import { X } from "lucide-react";
import {
  AnimatePresence,
  animate,
  motion,
  useMotionValue,
  useReducedMotionConfig,
} from "motion/react";
import { cn } from "@/lib/utils";
import { duration, ease, spring } from "@/lib/motion";
import { composeEventHandlers, dataAttr, type SlotClassNames } from "@/lib/compose";
import { useControllableState } from "@/lib/use-controllable-state";
import { useMergedRefs } from "@/lib/use-merged-refs";
import { useDrag, type DragState } from "@/lib/use-drag";
import { zIndexVar } from "@/lib/floating";
import {
  OverlayDepthProvider,
  OverlayPortal,
  useOverlay,
  useVisualViewportVars,
  type DismissAttemptHandler,
  type FocusTarget,
  type OverlayDismissible,
  type UseFocusTrapOptions,
} from "@/lib/overlay";

/* -------------------------------------------------------------------------------------------------
 * Pure helpers (exported for tests and custom sheets)
 * -----------------------------------------------------------------------------------------------*/

/** Physical sides plus logical `start` / `end` (left / right in LTR, flipped in RTL). */
export type SheetSide = "top" | "right" | "bottom" | "left" | "start" | "end";
export type PhysicalSheetSide = "top" | "right" | "bottom" | "left";

/** Resolve a (possibly logical) side for a text direction. */
export function resolveSheetSide(side: SheetSide, dir: "ltr" | "rtl"): PhysicalSheetSide {
  if (side === "start") return dir === "rtl" ? "right" : "left";
  if (side === "end") return dir === "rtl" ? "left" : "right";
  return side;
}

/**
 * Should a vertical drag on a bottom sheet move the sheet (true) or be left to the content's own
 * scrolling (false)? Called once the gesture direction is known.
 *
 * - From the handle / header: always.
 * - From the content: only when the scroll container is at the very top and the finger moves
 *   down (pull to close), or moves up while the sheet can still expand to a higher snap point.
 */
export function shouldStartSheetDrag({
  scrollTop,
  deltaY,
  fromHandle,
  canExpand = false,
}: {
  scrollTop: number;
  deltaY: number;
  fromHandle: boolean;
  canExpand?: boolean;
}) {
  if (fromHandle) return true;
  if (!Number.isFinite(scrollTop) || scrollTop > 0) return false;
  if (deltaY > 0) return true;
  return deltaY < 0 && canExpand;
}

/** Keep finite fractions in (0, 1], sorted ascending, without duplicates. */
export function normalizeSnapPoints(points: readonly number[] | undefined) {
  if (!points) return [];
  return [...new Set(points.filter((p) => Number.isFinite(p) && p > 0 && p <= 1))].sort(
    (a, b) => a - b,
  );
}

/** px/ms; a flick faster than this decides the release on its own. */
export const SHEET_FLICK_VELOCITY = 0.5;
/** How far (ms) the release velocity is projected to pick a snap point. */
const PROJECTION_MS = 200;
/** Fraction of the sheet's height a plain drag must cover to dismiss. */
export const SHEET_DISMISS_FRACTION = 0.35;

/**
 * Release decision for a sheet without snap points. `offset` / `velocity` are positive towards
 * the closed edge (down for a bottom sheet).
 */
export function shouldDismissOnRelease({
  offset,
  velocity,
  size,
}: {
  offset: number;
  velocity: number;
  size: number;
}) {
  if (offset <= 0) return false;
  if (velocity >= SHEET_FLICK_VELOCITY) return true;
  return size > 0 && offset >= size * SHEET_DISMISS_FRACTION;
}

export type SnapRelease = { type: "snap"; index: number } | { type: "dismiss" };

/**
 * Pick where a bottom sheet with snap points settles. `offset` is the drag distance (px, down
 * positive) from the snap point at `index`; `velocity` px/ms (down positive). The release is
 * projected forward so a flick moves one or more points; dragging well below the lowest point
 * (or flicking down from it) dismisses.
 */
export function getSnapRelease({
  snapPoints,
  index,
  offset,
  velocity,
  viewportHeight,
  dismissible = true,
}: {
  snapPoints: readonly number[];
  index: number;
  offset: number;
  velocity: number;
  viewportHeight: number;
  dismissible?: boolean;
}): SnapRelease {
  const heights = snapPoints.map((p) => p * viewportHeight);
  const lowest = heights[0];
  if (lowest === undefined) return { type: "dismiss" };
  const safeIndex = Math.min(Math.max(index, 0), heights.length - 1);
  const current = (heights[safeIndex] ?? lowest) - offset;
  const projected = current - velocity * PROJECTION_MS;
  if (dismissible) {
    const flickDownFromLowest = safeIndex === 0 && velocity >= SHEET_FLICK_VELOCITY && offset > 0;
    if (flickDownFromLowest || projected < lowest / 2) return { type: "dismiss" };
  }
  let best = 0;
  heights.forEach((h, i) => {
    if (Math.abs(h - projected) < Math.abs((heights[best] ?? h) - projected)) best = i;
  });
  return { type: "snap", index: best };
}

/** Default accessible text for a snap point, e.g. 0.5 → "Half height". */
export function defaultSnapLabel(fraction: number) {
  if (fraction >= 0.99) return "Full height";
  if (Math.abs(fraction - 0.5) < 0.01) return "Half height";
  return `${Math.round(fraction * 100)}% height`;
}

/* -------------------------------------------------------------------------------------------------
 * Context
 * -----------------------------------------------------------------------------------------------*/

interface SheetContextValue {
  open: boolean;
  setOpen: (open: boolean) => void;
  modal: boolean;
  contentId: string;
  titleId: string;
  descriptionId: string;
  trigger: HTMLElement | null;
  setTrigger: (node: HTMLElement | null) => void;
  hasTitle: boolean;
  hasDescription: boolean;
  registerPart: (part: "title" | "description") => () => void;
}

const SheetContext = React.createContext<SheetContextValue | null>(null);

function useSheetContextOrThrow(component: string) {
  const ctx = React.useContext(SheetContext);
  if (!ctx) throw new Error(`<${component}> must be used inside <Sheet>.`);
  return ctx;
}

/** Sheet state for custom parts: `open`, `setOpen` (bypasses dismissal checks), ids. */
export function useSheet() {
  return useSheetContextOrThrow("useSheet");
}

/** Set by SheetContent: close requests from inside go through the dismissal checks. */
const SheetCloseContext = React.createContext<((source: "close-button") => void) | null>(null);

/** Close the surrounding sheet through its dismissal checks (`onDismissAttempt`). */
export function useSheetClose() {
  const requestClose = React.useContext(SheetCloseContext);
  const sheet = React.useContext(SheetContext);
  return React.useCallback(() => {
    if (requestClose) requestClose("close-button");
    else sheet?.setOpen(false);
  }, [requestClose, sheet]);
}

/* -------------------------------------------------------------------------------------------------
 * Sheet (root)
 * -----------------------------------------------------------------------------------------------*/

export interface SheetProps {
  open?: boolean;
  defaultOpen?: boolean;
  onOpenChange?: (open: boolean) => void;
  /**
   * Modal (default): focus trap, inert background, scroll lock, backdrop. `false` makes a
   * persistent panel: no trap, the page stays usable, outside presses don't close it.
   */
  modal?: boolean;
  children?: React.ReactNode;
}

/** Root: holds the open state (controlled / uncontrolled) and the ARIA ids. Renders no DOM. */
export function Sheet({
  open: openProp,
  defaultOpen = false,
  onOpenChange,
  modal = true,
  children,
}: SheetProps) {
  const [open, setOpen] = useControllableState({
    value: openProp,
    defaultValue: defaultOpen,
    onChange: onOpenChange,
  });
  const baseId = React.useId();
  const [trigger, setTrigger] = React.useState<HTMLElement | null>(null);
  const [parts, setParts] = React.useState({ title: 0, description: 0 });
  const registerPart = React.useCallback((part: "title" | "description") => {
    setParts((p) => ({ ...p, [part]: p[part] + 1 }));
    return () => setParts((p) => ({ ...p, [part]: p[part] - 1 }));
  }, []);

  const value = React.useMemo<SheetContextValue>(
    () => ({
      open,
      setOpen,
      modal,
      contentId: `${baseId}-content`,
      titleId: `${baseId}-title`,
      descriptionId: `${baseId}-description`,
      trigger,
      setTrigger,
      hasTitle: parts.title > 0,
      hasDescription: parts.description > 0,
      registerPart,
    }),
    [open, setOpen, modal, baseId, trigger, parts.title, parts.description, registerPart],
  );
  return <SheetContext.Provider value={value}>{children}</SheetContext.Provider>;
}

/* -------------------------------------------------------------------------------------------------
 * Trigger / Close
 * -----------------------------------------------------------------------------------------------*/

const buttonBase =
  "inline-flex items-center justify-center gap-2 rounded-md text-sm font-medium outline-none transition-colors duration-motion-fast ease-motion-out focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background disabled:pointer-events-none disabled:opacity-50";

export type SheetTriggerProps = React.ComponentProps<"button">;

/** Opens the sheet. `aria-haspopup="dialog"`, `aria-expanded`, `aria-controls` while open. */
export function SheetTrigger({
  className,
  onClick,
  ref,
  type = "button",
  ...props
}: SheetTriggerProps) {
  const sheet = useSheetContextOrThrow("SheetTrigger");
  const mergedRef = useMergedRefs<HTMLButtonElement>(ref, sheet.setTrigger);
  return (
    <button
      type={type}
      ref={mergedRef}
      data-slot="sheet-trigger"
      data-state={sheet.open ? "open" : "closed"}
      aria-haspopup="dialog"
      aria-expanded={sheet.open}
      aria-controls={sheet.open ? sheet.contentId : undefined}
      className={cn(
        buttonBase,
        "h-10 border border-border bg-background px-4 text-foreground hover:bg-accent hover:text-accent-foreground",
        className,
      )}
      onClick={composeEventHandlers(onClick, () => sheet.setOpen(!sheet.open))}
      {...props}
    />
  );
}

export type SheetCloseProps = React.ComponentProps<"button">;

/** Closes the sheet (through `onDismissAttempt`). Unstyled apart from focus: style it freely. */
export function SheetClose({ className, onClick, type = "button", ...props }: SheetCloseProps) {
  const close = useSheetClose();
  return (
    <button
      type={type}
      data-slot="sheet-close"
      className={cn(buttonBase, className)}
      onClick={composeEventHandlers(onClick, close)}
      {...props}
    />
  );
}

/* -------------------------------------------------------------------------------------------------
 * Content
 * -----------------------------------------------------------------------------------------------*/

export const sheetVariants = cva(
  [
    "[--sheet-radius:calc(var(--radius)*1.5)] [--sheet-size:24rem]",
    "relative flex flex-col bg-background text-foreground shadow-xl outline-none",
    "border-border",
  ],
  {
    variants: {
      side: {
        right: "h-full w-[min(var(--sheet-size),calc(100vw-3rem))] border-s",
        left: "h-full w-[min(var(--sheet-size),calc(100vw-3rem))] border-e",
        top: "max-h-[calc(var(--visual-viewport-height,100dvh)*0.9)] w-full rounded-b-(--sheet-radius) border-b",
        bottom:
          "max-h-[calc(var(--visual-viewport-height,100dvh)*0.9)] w-full rounded-t-(--sheet-radius) border-t pb-[env(safe-area-inset-bottom)]",
      },
      size: {
        sm: "[--sheet-size:20rem]",
        md: "[--sheet-size:24rem]",
        lg: "[--sheet-size:32rem]",
        xl: "[--sheet-size:40rem]",
        full: "[--sheet-size:100vw]",
      },
    },
    defaultVariants: { side: "right", size: "md" },
  },
);

export type SheetSize = "sm" | "md" | "lg" | "xl" | "full";

export type SheetContentSlot = "overlay" | "positioner" | "handle" | "close";

export type SheetContentProps = Omit<
  React.ComponentProps<"div">,
  "onDrag" | "onDragStart" | "onDragEnd" | "onAnimationStart" | "dir"
> & {
  /** Edge the sheet slides from. `start` / `end` follow the text direction. Default "end". */
  side?: SheetSide;
  /** Text direction for `start` / `end`. Default: read from the trigger (or <html>). */
  dir?: "ltr" | "rtl";
  /** Width of side sheets (`--sheet-size`). Default "md". */
  size?: SheetSize;
  /** Render the close (×) button. Default true. */
  showClose?: boolean;
  /** Accessible name of the close button. Default "Close". */
  closeLabel?: string;
  /** Portal target. Default document.body. */
  container?: HTMLElement | null;
  /** Which sources may close it (escape / outsidePress / closeButton). Default all (modal). */
  dismissible?: OverlayDismissible;
  /** Return false / Promise<false> to stay open (e.g. confirm unsaved changes). */
  onDismissAttempt?: DismissAttemptHandler;
  initialFocus?: UseFocusTrapOptions["initialFocus"];
  finalFocus?: FocusTarget;
  /**
   * Bottom sheets: snap heights as fractions of the viewport, e.g. `[0.25, 0.5, 0.9]`.
   * The handle becomes a keyboard slider between them.
   */
  snapPoints?: readonly number[];
  /** Controlled snap point (one of `snapPoints`). */
  snapPoint?: number;
  defaultSnapPoint?: number;
  onSnapPointChange?: (snapPoint: number) => void;
  /** Accessible text per snap point. Default "25% height", "Half height", "Full height". */
  getSnapPointLabel?: (snapPoint: number) => string;
  /** Accessible name of the snap handle. Default "Sheet height". */
  handleLabel?: string;
  /** Bottom sheets: show the drag handle. Default true. */
  handle?: boolean;
  /** Bottom sheets: drag down to dismiss (through `onDismissAttempt`). Default true. */
  dragToDismiss?: boolean;
  /**
   * "App shell" effect: scale this element (or `[data-sheet-background]`) down slightly while
   * open. Off with reduced motion. Default false.
   */
  scaleBackground?: boolean | React.RefObject<HTMLElement | null>;
  classNames?: SlotClassNames<SheetContentSlot>;
};

const ENTER = duration.base;
const EXIT = duration.fast * 1.5;

function hiddenTransform(side: PhysicalSheetSide) {
  if (side === "right") return { x: "100%" };
  if (side === "left") return { x: "-100%" };
  if (side === "top") return { y: "-100%" };
  return { y: "100%" };
}

function readDir(node: Element | null): "ltr" | "rtl" {
  if (typeof document === "undefined") return "ltr";
  const source = node ?? document.documentElement;
  return getComputedStyle(source).direction === "rtl" ? "rtl" : "ltr";
}

/**
 * The sheet panel: portalled, layered, animated. Registers with the layer stack and the overlay
 * foundations (focus trap, inert background, scroll lock, dismissal interception) when modal.
 */
export function SheetContent({
  side = "end",
  dir: dirProp,
  size,
  showClose = true,
  closeLabel = "Close",
  container,
  dismissible,
  onDismissAttempt,
  initialFocus,
  finalFocus,
  snapPoints: snapPointsProp,
  snapPoint: snapPointProp,
  defaultSnapPoint,
  onSnapPointChange,
  getSnapPointLabel = defaultSnapLabel,
  handleLabel = "Sheet height",
  handle = true,
  dragToDismiss = true,
  scaleBackground = false,
  classNames,
  className,
  style,
  children,
  onPointerDown,
  ref,
  ...props
}: SheetContentProps) {
  const sheet = useSheetContextOrThrow("SheetContent");
  const reduceMotion = useReducedMotionConfig() ?? false;
  const { open, modal } = sheet;

  const [detectedDir, setDetectedDir] = React.useState<"ltr" | "rtl">("ltr");
  const { trigger } = sheet;
  React.useLayoutEffect(() => {
    if (dirProp || !open) return;
    const next = readDir(trigger);
    setDetectedDir((current) => (current === next ? current : next));
  }, [dirProp, open, trigger]);
  const physical = resolveSheetSide(side, dirProp ?? detectedDir);
  const isBottom = physical === "bottom";

  const [root, setRoot] = React.useState<HTMLDivElement | null>(null);
  const [panel, setPanel] = React.useState<HTMLDivElement | null>(null);
  const panelRef = useMergedRefs<HTMLDivElement>(ref, setPanel);

  const { requestClose } = useOverlay({
    open,
    onClose: () => sheet.setOpen(false),
    element: panel,
    root,
    modal,
    // A persistent (non-modal) panel stays open when the page is used.
    dismissible: dismissible ?? (modal ? true : { outsidePress: false }),
    onDismissAttempt,
    initialFocus,
    finalFocus,
    fallbackFocus: trigger,
    getInsideElements: () => [trigger],
  });
  useVisualViewportVars(open, root);

  /* ---- snap points ---- */
  const snapPoints = normalizeSnapPoints(isBottom ? snapPointsProp : undefined);
  const hasSnaps = snapPoints.length > 0;
  const maxSnap = snapPoints[snapPoints.length - 1] ?? 1;
  const [snapPoint, setSnapPoint] = useControllableState<number>({
    value: snapPointProp,
    defaultValue: defaultSnapPoint ?? snapPoints[0] ?? 1,
    onChange: onSnapPointChange,
  });
  const snapIndexRaw = snapPoints.findIndex((p) => Math.abs(p - snapPoint) < 1e-6);
  const snapIndex = snapIndexRaw === -1 ? 0 : snapIndexRaw;

  // Vertical offset of the positioner (px): snap offset + live drag. A motion value: no renders.
  const offsetY = useMotionValue(0);
  const viewportRef = React.useRef(0);
  const baseOffset = React.useCallback(
    (index: number) => {
      const vh = viewportRef.current;
      const fraction = snapPoints[index] ?? maxSnap;
      return hasSnaps ? (maxSnap - fraction) * vh : 0;
    },
    // snapPoints is derived each render; its content is what matters.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [hasSnaps, maxSnap, snapPoints.join(",")],
  );

  // Measure the viewport and move to the current snap point (on open, resize, snap change).
  React.useLayoutEffect(() => {
    if (!open || !isBottom) return;
    const measure = () => {
      viewportRef.current = window.visualViewport?.height ?? window.innerHeight;
      root?.style.setProperty("--sheet-max-height", `${maxSnap * viewportRef.current}px`);
    };
    measure();
    const target = baseOffset(snapIndex);
    let controls: ReturnType<typeof animate> | undefined;
    if (reduceMotion) offsetY.set(target);
    else controls = animate(offsetY, target, spring.snappy);
    const onResize = () => {
      measure();
      offsetY.set(baseOffset(snapIndex));
    };
    window.addEventListener("resize", onResize);
    return () => {
      controls?.stop();
      window.removeEventListener("resize", onResize);
    };
  }, [open, isBottom, root, maxSnap, snapIndex, baseOffset, offsetY, reduceMotion]);

  /* ---- drag (bottom sheets) ---- */
  const gestureRef = React.useRef({ fromHandle: false, scrollTop: 0 });
  const settle = (target: number) => {
    if (reduceMotion) offsetY.set(target);
    else animate(offsetY, target, spring.snappy);
  };
  const drag = useDrag({
    axis: "y",
    enabled: open && isBottom && (dragToDismiss || hasSnaps),
    threshold: 8,
    onDragStart: (state) => {
      const allowed = shouldStartSheetDrag({
        scrollTop: gestureRef.current.scrollTop,
        deltaY: state.dy,
        fromHandle: gestureRef.current.fromHandle,
        canExpand: hasSnaps && snapIndex < snapPoints.length - 1,
      });
      if (!allowed) drag.cancel();
    },
    onDrag: (state: DragState) => {
      const base = baseOffset(snapIndex);
      const next = base + state.dy;
      // Rubber band above the highest point.
      offsetY.set(next < 0 ? next * 0.2 : next);
    },
    onDragCancel: () => settle(baseOffset(snapIndex)),
    onDragEnd: (state) => {
      const base = baseOffset(snapIndex);
      const closeIt = () => {
        void requestClose("close-button").then((closed) => {
          if (!closed) settle(base);
        });
      };
      if (hasSnaps) {
        const release = getSnapRelease({
          snapPoints,
          index: snapIndex,
          offset: state.dy,
          velocity: state.vy,
          viewportHeight: viewportRef.current,
          dismissible: dragToDismiss,
        });
        if (release.type === "dismiss") return closeIt();
        const next = snapPoints[release.index];
        if (next !== undefined && release.index !== snapIndex) setSnapPoint(next);
        else settle(base);
        return;
      }
      const size = panel?.getBoundingClientRect().height ?? 0;
      if (dragToDismiss && shouldDismissOnRelease({ offset: state.dy, velocity: state.vy, size })) {
        closeIt();
      } else {
        settle(0);
      }
    },
  });
  const onPanelPointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
    const target = event.target instanceof Element ? event.target : null;
    const scroller = target?.closest<HTMLElement>("[data-sheet-scroll]");
    gestureRef.current = {
      fromHandle: Boolean(target?.closest('[data-slot="sheet-handle"],[data-slot="sheet-header"]')),
      scrollTop: scroller?.scrollTop ?? 0,
    };
    // Real controls keep their own pointer behaviour (no drag from inputs / buttons).
    if (
      target?.closest(
        "input,textarea,select,[contenteditable],button:not([data-slot=sheet-handle])",
      )
    )
      return;
    drag.bind.onPointerDown(event);
  };

  /* ---- keyboard alternative for snap points ---- */
  const moveSnap = (index: number) => {
    const clamped = Math.min(Math.max(index, 0), snapPoints.length - 1);
    const next = snapPoints[clamped];
    if (next !== undefined) setSnapPoint(next);
  };
  const onHandleKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (!hasSnaps) return;
    const keys: Record<string, number> = {
      ArrowUp: snapIndex + 1,
      ArrowRight: snapIndex + 1,
      PageUp: snapIndex + 1,
      ArrowDown: snapIndex - 1,
      ArrowLeft: snapIndex - 1,
      PageDown: snapIndex - 1,
      Home: 0,
      End: snapPoints.length - 1,
    };
    const target = keys[event.key];
    if (target === undefined) return;
    event.preventDefault();
    moveSnap(target);
  };

  /* ---- "app shell" background scale ---- */
  React.useEffect(() => {
    if (!open || !scaleBackground || reduceMotion) return;
    const target =
      typeof scaleBackground === "object"
        ? scaleBackground.current
        : document.querySelector<HTMLElement>("[data-sheet-background]");
    if (!target) return;
    const previous = {
      transform: target.style.transform,
      transition: target.style.transition,
      borderRadius: target.style.borderRadius,
      transformOrigin: target.style.transformOrigin,
    };
    target.style.transition = `transform var(--motion-duration-base, 250ms) var(--motion-ease-out, ease-out), border-radius var(--motion-duration-base, 250ms)`;
    target.style.transformOrigin = "center top";
    target.style.transform = "scale(0.95) translateY(0.5rem)";
    target.style.borderRadius = "calc(var(--radius) * 1.5)";
    return () => {
      target.style.transform = previous.transform;
      target.style.borderRadius = previous.borderRadius;
      // Keep the transition until it has animated back, then restore the original.
      window.setTimeout(() => {
        target.style.transition = previous.transition;
        target.style.transformOrigin = previous.transformOrigin;
      }, duration.base * 1000);
    };
  }, [open, scaleBackground, reduceMotion]);

  /* ---- dev warning: no accessible name ---- */
  const labelled = Boolean(props["aria-label"] || props["aria-labelledby"]);
  const { hasTitle } = sheet;
  React.useEffect(() => {
    if (open && panel && !hasTitle && !labelled) {
      console.warn(
        '[Sheet] SheetContent has no accessible name. Add a <SheetTitle> (it may be visually hidden with className="sr-only") or aria-label.',
      );
    }
  }, [open, panel, hasTitle, labelled]);

  const hidden = hiddenTransform(physical);
  const transition = { duration: ENTER, ease: ease.out };

  const positionerClass = {
    right: "inset-y-0 right-0 flex justify-end",
    left: "inset-y-0 left-0 flex justify-start",
    top: "inset-x-0 top-0",
    bottom: "inset-x-0 bottom-0",
  }[physical];

  return (
    <OverlayPortal container={container}>
      <AnimatePresence>
        {open ? (
          <div
            key="sheet"
            ref={setRoot}
            data-slot="sheet-portal"
            data-state="open"
            className={cn("fixed inset-0", !modal && "pointer-events-none")}
            style={{ zIndex: zIndexVar(modal ? "modal" : "overlay") }}
          >
            {modal ? (
              <motion.div
                data-slot="sheet-overlay"
                aria-hidden="true"
                className={cn(
                  "[--sheet-overlay:color-mix(in_oklab,var(--color-foreground)_40%,transparent)]",
                  "absolute inset-0 bg-(--sheet-overlay) supports-[backdrop-filter]:backdrop-blur-[2px]",
                  classNames?.overlay,
                )}
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0, transition: { duration: EXIT, ease: ease.in } }}
                transition={transition}
              />
            ) : null}
            <motion.div
              data-slot="sheet-positioner"
              className={cn(
                "pointer-events-none absolute",
                positionerClass,
                classNames?.positioner,
              )}
              style={isBottom ? { y: offsetY } : undefined}
            >
              <motion.div
                {...props}
                ref={panelRef}
                id={sheet.contentId}
                role="dialog"
                aria-modal={modal ? true : undefined}
                aria-labelledby={props["aria-labelledby"] ?? (hasTitle ? sheet.titleId : undefined)}
                aria-describedby={
                  props["aria-describedby"] ??
                  (sheet.hasDescription ? sheet.descriptionId : undefined)
                }
                tabIndex={-1}
                data-slot="sheet-content"
                data-state="open"
                data-side={physical}
                data-logical-side={side}
                data-modal={dataAttr(modal)}
                data-snap-index={hasSnaps ? snapIndex : undefined}
                className={cn(
                  sheetVariants({ side: physical, size }),
                  "pointer-events-auto",
                  hasSnaps && "h-(--sheet-max-height) max-h-none",
                  isBottom && "touch-pan-x select-none data-dragging:cursor-grabbing",
                  isBottom && "[&_[data-sheet-scroll]]:select-text",
                  className,
                )}
                style={{ ...drag.bind.style, ...style }}
                onPointerDown={composeEventHandlers(onPointerDown, onPanelPointerDown)}
                onPointerMove={drag.bind.onPointerMove}
                onPointerUp={drag.bind.onPointerUp}
                onPointerCancel={drag.bind.onPointerCancel}
                onLostPointerCapture={drag.bind.onLostPointerCapture}
                onClickCapture={drag.bind.onClickCapture}
                initial={reduceMotion ? { opacity: 0 } : hidden}
                animate={reduceMotion ? { opacity: 1 } : { x: 0, y: 0 }}
                exit={
                  reduceMotion
                    ? { opacity: 0, transition: { duration: duration.fast } }
                    : { ...hidden, transition: { duration: EXIT, ease: ease.in } }
                }
                transition={reduceMotion ? { duration: duration.fast } : transition}
              >
                <SheetCloseContext.Provider value={(source) => void requestClose(source)}>
                  <OverlayDepthProvider>
                    {isBottom && handle ? (
                      <div
                        data-slot="sheet-handle"
                        role={hasSnaps ? "slider" : undefined}
                        tabIndex={hasSnaps ? 0 : undefined}
                        aria-hidden={hasSnaps ? undefined : true}
                        aria-label={hasSnaps ? handleLabel : undefined}
                        aria-orientation={hasSnaps ? "vertical" : undefined}
                        aria-valuemin={hasSnaps ? 0 : undefined}
                        aria-valuemax={hasSnaps ? snapPoints.length - 1 : undefined}
                        aria-valuenow={hasSnaps ? snapIndex : undefined}
                        aria-valuetext={hasSnaps ? getSnapPointLabel(snapPoint) : undefined}
                        onKeyDown={onHandleKeyDown}
                        className={cn(
                          "order-first flex shrink-0 cursor-grab touch-none justify-center rounded-t-(--sheet-radius) py-3 outline-none",
                          "focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset",
                          classNames?.handle,
                        )}
                      >
                        <span
                          aria-hidden="true"
                          className="h-1.5 w-10 rounded-full bg-muted-foreground/40"
                        />
                      </div>
                    ) : null}
                    {children}
                    {showClose ? (
                      <SheetClose
                        aria-label={closeLabel}
                        className={cn(
                          "absolute end-3 top-3 size-8 text-muted-foreground hover:bg-accent hover:text-accent-foreground",
                          classNames?.close,
                        )}
                      >
                        <X aria-hidden="true" className="size-4" />
                      </SheetClose>
                    ) : null}
                  </OverlayDepthProvider>
                </SheetCloseContext.Provider>
              </motion.div>
            </motion.div>
          </div>
        ) : null}
      </AnimatePresence>
    </OverlayPortal>
  );
}

/* -------------------------------------------------------------------------------------------------
 * Layout parts
 * -----------------------------------------------------------------------------------------------*/

export type SheetHeaderProps = React.ComponentProps<"div">;

export function SheetHeader({ className, ...props }: SheetHeaderProps) {
  return (
    <div
      data-slot="sheet-header"
      className={cn("flex shrink-0 flex-col gap-1.5 p-6 pe-12 pb-4", className)}
      {...props}
    />
  );
}

export type SheetTitleProps = React.ComponentProps<"h2">;

/** The sheet's accessible name. Hide it visually with `className="sr-only"` if needed. */
export function SheetTitle({ className, id, ...props }: SheetTitleProps) {
  const sheet = useSheetContextOrThrow("SheetTitle");
  const { registerPart } = sheet;
  React.useEffect(() => registerPart("title"), [registerPart]);
  return (
    <h2
      id={id ?? sheet.titleId}
      data-slot="sheet-title"
      className={cn("text-lg leading-tight font-semibold tracking-tight", className)}
      {...props}
    />
  );
}

export type SheetDescriptionProps = React.ComponentProps<"p">;

export function SheetDescription({ className, id, ...props }: SheetDescriptionProps) {
  const sheet = useSheetContextOrThrow("SheetDescription");
  const { registerPart } = sheet;
  React.useEffect(() => registerPart("description"), [registerPart]);
  return (
    <p
      id={id ?? sheet.descriptionId}
      data-slot="sheet-description"
      className={cn("text-sm text-muted-foreground", className)}
      {...props}
    />
  );
}

export type SheetBodyProps = React.ComponentProps<"div">;

/**
 * The scrolling region. Bottom-sheet drags that start here only move the sheet when it is
 * scrolled to the top (see `shouldStartSheetDrag`).
 */
export function SheetBody({ className, ...props }: SheetBodyProps) {
  return (
    <div
      data-slot="sheet-body"
      data-sheet-scroll=""
      className={cn(
        "min-h-0 flex-1 touch-pan-y overflow-y-auto overscroll-contain px-6 py-2",
        className,
      )}
      {...props}
    />
  );
}

export type SheetFooterProps = React.ComponentProps<"div">;

export function SheetFooter({ className, ...props }: SheetFooterProps) {
  return (
    <div
      data-slot="sheet-footer"
      className={cn(
        "flex shrink-0 flex-col-reverse gap-2 border-t border-border p-4 sm:flex-row sm:justify-end",
        className,
      )}
      {...props}
    />
  );
}
