import * as React from "react";
import { createPortal } from "react-dom";
import {
  arrow as arrowMiddleware,
  autoUpdate,
  flip,
  hide as hideMiddleware,
  offset as offsetMiddleware,
  shift,
  size as sizeMiddleware,
  useFloating,
  type Placement,
} from "@floating-ui/react-dom";
import { AnimatePresence, motion, useReducedMotionConfig } from "motion/react";
import { cn } from "@/lib/utils";
import { duration, ease } from "@/lib/motion";
import { mergeRefs } from "@/lib/use-merged-refs";

/* -------------------------------------------------------------------------------------------------
 * Types
 * -----------------------------------------------------------------------------------------------*/

/** Physical sides plus logical `start` / `end` (flip in RTL). */
export type FloatingSide = "top" | "bottom" | "left" | "right" | "start" | "end";
export type FloatingAlign = "start" | "center" | "end";
export type PhysicalSide = "top" | "bottom" | "left" | "right";

/**
 * A non-DOM anchor (text selection, pointer coordinates...): anything with a
 * getBoundingClientRect. `contextElement` (optional) is used for scroll ancestors and direction.
 */
export interface VirtualAnchor {
  getBoundingClientRect: () => {
    x: number;
    y: number;
    width: number;
    height: number;
    top: number;
    left: number;
    right: number;
    bottom: number;
  };
  contextElement?: Element;
}

/** A virtual anchor from viewport coordinates (e.g. a pointer position or a caret). */
export function createVirtualAnchor(
  rect: { x: number; y: number; width?: number; height?: number },
  contextElement?: Element,
): VirtualAnchor {
  const width = rect.width ?? 0;
  const height = rect.height ?? 0;
  return {
    getBoundingClientRect: () => ({
      x: rect.x,
      y: rect.y,
      width,
      height,
      top: rect.y,
      left: rect.x,
      right: rect.x + width,
      bottom: rect.y + height,
    }),
    contextElement,
  };
}

/** Why a layer asked to close. */
export type DismissReason = "escape" | "outside-press" | "focus-out";

/** z-index scale names (see `--z-*` tokens in globals.css). */
export type FloatingLayer =
  "dropdown" | "sticky" | "popover" | "overlay" | "modal" | "toast" | "tooltip";

const Z_FALLBACK: Record<FloatingLayer, number> = {
  dropdown: 1000,
  sticky: 1100,
  popover: 1200,
  overlay: 1300,
  modal: 1400,
  toast: 1500,
  tooltip: 1600,
};

/** `var(--z-popover, 1200)`: the token, with a literal fallback for projects without it. */
export function zIndexVar(layer: FloatingLayer) {
  return `var(--z-${layer}, ${Z_FALLBACK[layer]})`;
}

/**
 * z-index for a panel opened inside another layer (`depth` > 0): never below a modal surface
 * it was opened from (a Select or menu inside a Dialog / Sheet), and above its parent panel.
 * At depth 0 it is just the token.
 */
export function nestedZIndex(layer: FloatingLayer, depth: number) {
  if (depth <= 0) return zIndexVar(layer);
  return `calc(max(${zIndexVar(layer)}, ${zIndexVar("modal")}) + ${Math.min(depth, 50)})`;
}

/* -------------------------------------------------------------------------------------------------
 * Layer stack: one set of document listeners; only the top-most layer closes on Escape
 * -----------------------------------------------------------------------------------------------*/

interface Layer {
  id: symbol;
  /** Nesting depth (React tree): children always sit above their parent, whatever the effect order. */
  depth: number;
  dismiss: (reason: DismissReason) => void;
  /** True when `node` belongs to this layer (its panel or its trigger). */
  contains: (node: Node) => boolean;
  escape: boolean;
  outsidePress: boolean;
  focusOut: boolean;
  /** Modal layers stop the outside-press / focus-out walk: layers below never see the event. */
  modal: boolean;
}

/**
 * Page-level registry of open layers (the allowed kind of module-level state: it holds
 * subscribers only). Document listeners exist only while at least one layer is open.
 */
const layers: Layer[] = [];
let installed = false;

function onKeyDown(event: KeyboardEvent) {
  if (event.key !== "Escape" || event.defaultPrevented || event.isComposing) return;
  const top = layers[layers.length - 1];
  if (!top || !top.escape) return;
  // Only the top-most layer closes; stop other document-level Escape handlers from also firing.
  event.preventDefault();
  top.dismiss("escape");
}

function onPointerDown(event: PointerEvent) {
  const target = event.target;
  if (!(target instanceof Node)) return;
  // Walk from the top: dismiss every layer the press is outside of, stop at the first it is inside.
  for (const layer of [...layers].reverse()) {
    if (layer.contains(target)) break;
    if (layer.outsidePress) layer.dismiss("outside-press");
    if (layer.modal) break;
  }
}

function onFocusIn(event: FocusEvent) {
  const target = event.target;
  if (!(target instanceof Node)) return;
  // Same walk as a press: dismiss layers (that opted in) the focus moved outside of, top first.
  for (const layer of [...layers].reverse()) {
    if (layer.contains(target)) break;
    if (layer.focusOut) layer.dismiss("focus-out");
    if (layer.modal) break;
  }
}

function install() {
  if (installed || typeof document === "undefined") return;
  installed = true;
  document.addEventListener("keydown", onKeyDown);
  document.addEventListener("pointerdown", onPointerDown, true);
  document.addEventListener("focusin", onFocusIn);
}

function uninstall() {
  if (!installed) return;
  installed = false;
  document.removeEventListener("keydown", onKeyDown);
  document.removeEventListener("pointerdown", onPointerDown, true);
  document.removeEventListener("focusin", onFocusIn);
}

function pushLayer(layer: Layer) {
  // Effects run child-first, so order by depth (stable: ties keep opening order).
  let at = layers.length;
  while (at > 0 && (layers[at - 1]?.depth ?? 0) > layer.depth) at--;
  layers.splice(at, 0, layer);
  install();
  return () => {
    const index = layers.findIndex((l) => l.id === layer.id);
    if (index !== -1) layers.splice(index, 1);
    if (layers.length === 0) uninstall();
  };
}

/** Number of currently open layers (diagnostics / tests). */
export function getOpenLayerCount() {
  return layers.length;
}

/** True when `node` is inside any open layer stacked above the layer `id`. */
function isInLayerAbove(id: symbol, node: Node) {
  const index = layers.findIndex((l) => l.id === id);
  if (index === -1) return false;
  return layers.slice(index + 1).some((layer) => layer.contains(node));
}

/**
 * Nesting depth of layers in the React tree. Every component that opens a layer and renders
 * content (FloatingPanel, dialogs, sheets) provides `depth + 1` around that content, so layers
 * opened inside it always stack above it.
 */
export const LayerDepthContext = React.createContext(0);

/** The current layer depth (0 outside any layer). */
export function useLayerDepth() {
  return React.useContext(LayerDepthContext);
}

export interface UseDismissableLayerOptions {
  open: boolean;
  /** Called with the reason. The consumer decides whether to actually close. */
  onDismiss: (reason: DismissReason) => void;
  /** Elements that count as "inside" (panel, trigger…). Read when a press happens. */
  getElements: () => (Element | null | undefined)[];
  /** Close on Escape (top-most layer only). Default true. */
  escape?: boolean;
  /** Close on pointerdown outside. Default true. */
  outsidePress?: boolean;
  /** Close when focus moves outside. Default false (selects keep focus on the trigger). */
  focusOut?: boolean;
  /**
   * Modal layer (dialogs): an outside press / focus move is never passed on to layers below.
   * Default false.
   */
  modal?: boolean;
}

/**
 * Registers an open layer in the stack: Escape closes only the top-most layer, an outside
 * pointerdown closes every layer it is outside of (top first), and focus leaving can close it.
 */
export function useDismissableLayer({
  open,
  onDismiss,
  getElements,
  escape = true,
  outsidePress = true,
  focusOut = false,
  modal = false,
}: UseDismissableLayerOptions) {
  const depth = React.useContext(LayerDepthContext);
  const latest = React.useRef({ onDismiss, getElements });
  const idRef = React.useRef<symbol | null>(null);
  React.useEffect(() => {
    latest.current = { onDismiss, getElements };
  });

  React.useEffect(() => {
    if (!open) return;
    const id = Symbol("layer");
    idRef.current = id;
    const pop = pushLayer({
      id,
      depth,
      dismiss: (reason) => latest.current.onDismiss(reason),
      contains: (node) =>
        latest.current.getElements().some((element) => element?.contains(node) ?? false),
      escape,
      outsidePress,
      focusOut,
      modal,
    });
    return () => {
      pop();
      if (idRef.current === id) idRef.current = null;
    };
  }, [open, depth, escape, outsidePress, focusOut, modal]);

  return {
    /** True when `node` belongs to a layer opened above this one (e.g. a popover in a dialog). */
    isInLayerAbove: React.useCallback((node: Node) => {
      const id = idRef.current;
      return id ? isInLayerAbove(id, node) : false;
    }, []),
  };
}

/* -------------------------------------------------------------------------------------------------
 * Placement helpers
 * -----------------------------------------------------------------------------------------------*/

/** Resolve a (side, align) pair to a floating-ui placement for a text direction. */
export function resolvePlacement(
  side: FloatingSide,
  align: FloatingAlign,
  dir: "ltr" | "rtl",
): Placement {
  const physical: PhysicalSide =
    side === "start"
      ? dir === "rtl"
        ? "right"
        : "left"
      : side === "end"
        ? dir === "rtl"
          ? "left"
          : "right"
        : side;
  return (align === "center" ? physical : `${physical}-${align}`) as Placement;
}

/** The side a placement ended up on (after flipping) and its alignment. */
export function parsePlacement(placement: Placement): { side: PhysicalSide; align: FloatingAlign } {
  const [side, align] = placement.split("-") as [PhysicalSide, "start" | "end" | undefined];
  return { side, align: align ?? "center" };
}

/** transform-origin that grows the panel out of its trigger, based on the actual placement. */
export function getTransformOrigin(side: PhysicalSide, align: FloatingAlign, dir: "ltr" | "rtl") {
  const startKeyword = dir === "rtl" ? "right" : "left";
  const endKeyword = dir === "rtl" ? "left" : "right";
  if (side === "top" || side === "bottom") {
    const x = align === "start" ? startKeyword : align === "end" ? endKeyword : "center";
    return `${x} ${side === "top" ? "bottom" : "top"}`;
  }
  // Physical left / right: `start` / `end` are vertical here.
  const y = align === "start" ? "top" : align === "end" ? "bottom" : "center";
  return `${side === "left" ? "right" : "left"} ${y}`;
}

/* -------------------------------------------------------------------------------------------------
 * useFloatingPanel
 * -----------------------------------------------------------------------------------------------*/

export interface UseFloatingPanelOptions {
  open: boolean;
  /** Preferred side. Default "bottom". */
  side?: FloatingSide;
  /** Alignment along the side. Default "start". */
  align?: FloatingAlign;
  /** Distance from the trigger in px. Default 6. */
  offset?: number;
  /** Flip to the opposite side when there is no room. Default true. */
  flip?: boolean;
  /** Shift along the side to stay in view. Default true. */
  shift?: boolean;
  /** Keep this many px from the viewport edges. Default 8. */
  collisionPadding?: number;
  /** Limit height (and width) to the space available. Default true. */
  fitViewport?: boolean;
  /** Make the panel at least as wide as the trigger. Default false. */
  matchTriggerWidth?: boolean;
  /** Reserve space for an arrow of this size (px) and compute its position. */
  arrow?: boolean | number;
  /** Text direction. Default: read from the trigger. */
  dir?: "ltr" | "rtl";
  /** Reposition on scroll, resize and layout changes while open. Default true. */
  autoUpdate?: boolean;
  /** Hide the panel (visibility) while its anchor is scrolled out of view. Default false. */
  hideWhenDetached?: boolean;
}

/**
 * Positions a floating panel against a trigger with floating-ui: side + align, offset, flip,
 * shift, size (max height to the available space, optional trigger-width match), arrow,
 * collision padding, RTL, and autoUpdate on scroll / resize / layout changes.
 *
 * Use it directly when you need full control, or render `<FloatingPanel>` which adds the
 * portal, z-index, animation and dismiss behaviour. This is the ONLY way floating UI is
 * positioned in the library.
 */
export function useFloatingPanel({
  open,
  side = "bottom",
  align = "start",
  offset = 6,
  flip: flipEnabled = true,
  shift: shiftEnabled = true,
  collisionPadding = 8,
  fitViewport = true,
  matchTriggerWidth = false,
  arrow = false,
  dir: dirProp,
  autoUpdate: autoUpdateEnabled = true,
  hideWhenDetached = false,
}: UseFloatingPanelOptions) {
  const arrowRef = React.useRef<HTMLElement | null>(null);
  const arrowSize = arrow === true ? 8 : arrow === false ? 0 : arrow;
  const [detectedDir, setDetectedDir] = React.useState<"ltr" | "rtl">("ltr");
  const dir = dirProp ?? detectedDir;

  const floating = useFloating({
    open,
    placement: resolvePlacement(side, align, dir),
    strategy: "fixed",
    whileElementsMounted: autoUpdateEnabled
      ? (reference, panel, update) =>
          autoUpdate(reference, panel, update, { animationFrame: false, layoutShift: true })
      : undefined,
    middleware: [
      offsetMiddleware(offset + arrowSize / 2),
      ...(flipEnabled ? [flip({ padding: collisionPadding })] : []),
      ...(shiftEnabled ? [shift({ padding: collisionPadding })] : []),
      sizeMiddleware({
        padding: collisionPadding,
        apply({ availableHeight, availableWidth, rects, elements }) {
          const style = elements.floating.style;
          style.setProperty("--floating-trigger-width", `${rects.reference.width}px`);
          if (fitViewport) {
            style.setProperty("--floating-available-height", `${Math.max(0, availableHeight)}px`);
            style.setProperty("--floating-available-width", `${Math.max(0, availableWidth)}px`);
          }
        },
      }),
      ...(arrowSize > 0
        ? [arrowMiddleware({ element: arrowRef, padding: Math.max(arrowSize, 8) })]
        : []),
      ...(hideWhenDetached ? [hideMiddleware({ strategy: "referenceHidden" })] : []),
    ],
  });

  const { refs, placement, middlewareData } = floating;
  const reference = refs.reference.current;
  React.useLayoutEffect(() => {
    if (dirProp || !open || !reference) return;
    const element =
      reference instanceof Element
        ? reference
        : ((reference as { contextElement?: Element }).contextElement ?? null);
    if (!element) return;
    const next = getComputedStyle(element).direction === "rtl" ? "rtl" : "ltr";
    setDetectedDir((current) => (current === next ? current : next));
  }, [dirProp, open, reference]);

  const resolved = parsePlacement(placement);
  const arrowData = middlewareData.arrow;
  const arrowStyle: React.CSSProperties = {
    position: "absolute",
    width: arrowSize,
    height: arrowSize,
    left: arrowData?.x != null ? arrowData.x : undefined,
    top: arrowData?.y != null ? arrowData.y : undefined,
    [resolved.side === "top"
      ? "bottom"
      : resolved.side === "bottom"
        ? "top"
        : resolved.side === "left"
          ? "right"
          : "left"]: -arrowSize / 2,
  };

  return {
    /** Callback ref for the trigger (or any anchor element). */
    setReference: floating.refs.setReference,
    /** Callback ref for the panel wrapper. */
    setFloating: floating.refs.setFloating,
    arrowRef,
    floatingStyles: floating.floatingStyles,
    /** Side after flipping, e.g. "top" when it flipped above the trigger. */
    side: resolved.side,
    align: resolved.align,
    placement,
    dir,
    arrowSize,
    arrowStyle,
    /** False until the first position is computed (keeps the panel invisible, no jump). */
    isPositioned: floating.isPositioned,
    update: floating.update,
    transformOrigin: getTransformOrigin(resolved.side, resolved.align, dir),
    /** True while the anchor is scrolled out of view (only with `hideWhenDetached`). */
    referenceHidden: Boolean(middlewareData.hide?.referenceHidden),
  };
}

/* -------------------------------------------------------------------------------------------------
 * FloatingPanel
 * -----------------------------------------------------------------------------------------------*/

export type FloatingPanelProps = Omit<React.ComponentProps<"div">, "children"> &
  Omit<UseFloatingPanelOptions, "open"> & {
    open: boolean;
    /** Called with the new state and why (escape, outside-press, focus-out). */
    onOpenChange?: (open: boolean, reason: DismissReason) => void;
    /** The trigger / anchor element (or a virtual anchor) the panel is positioned against. */
    anchor: HTMLElement | VirtualAnchor | null;
    children?: React.ReactNode;
    /** Portal target. Default document.body. `null` renders in place (no portal). */
    container?: HTMLElement | null;
    /** Which z-index token to use. Default "popover". */
    layer?: FloatingLayer;
    /** Close on Escape (top-most layer only). Default true. */
    escapeDismiss?: boolean;
    /** Close on pointerdown outside the panel and the anchor. Default true. */
    outsideDismiss?: boolean;
    /** Close when focus moves outside the panel and the anchor. Default false. */
    focusOutDismiss?: boolean;
    /** Return focus to the anchor when closed by Escape or by the consumer. Default true. */
    returnFocus?: boolean;
    /** Keep the panel in the DOM while closed (hidden). Default false. */
    keepMounted?: boolean;
    /** Render an arrow (px size, or true for 8). Style it with `arrowClassName`. */
    arrowClassName?: string;
    /** Extra elements that count as "inside" for outside-press (e.g. a sibling toolbar). */
    insideElements?: (Element | null | undefined)[];
    /** Modal layer: outside presses / focus moves are never passed to layers below. */
    modal?: boolean;
    /** Animate enter / exit. Default true (false: appear instantly, e.g. switching tooltips). */
    animate?: boolean;
  };

/** Layer info for code rendered inside a FloatingPanel (focus traps, nested layers). */
export interface FloatingLayerInfo {
  /** True when `node` belongs to a layer opened above this panel. */
  isInLayerAbove: (node: Node) => boolean;
  /**
   * The panel has its first position and is visible. Move focus into it only after this: before
   * it the panel is `visibility: hidden` and nothing inside can take focus.
   */
  isPositioned: boolean;
}

const FloatingLayerContext = React.createContext<FloatingLayerInfo | null>(null);

/** The surrounding FloatingPanel's layer (null outside one). */
export function useFloatingLayer() {
  return React.useContext(FloatingLayerContext);
}

/**
 * A positioned, portalled, animated, dismissable panel. Handles flip / shift / size / arrow,
 * the z-index token, the layer stack (Escape closes only the top-most panel; nested panels
 * close one at a time), outside press, optional focus-out dismiss and focus return.
 *
 * It does not manage ARIA relationships: the consumer sets `role`, `id` and the trigger's
 * `aria-controls` / `aria-expanded` / `aria-haspopup`.
 */
export function FloatingPanel({
  open,
  onOpenChange,
  anchor,
  children,
  container,
  layer = "popover",
  side,
  align,
  offset,
  flip: flipProp,
  shift: shiftProp,
  collisionPadding,
  fitViewport,
  matchTriggerWidth,
  arrow,
  arrowClassName,
  dir,
  autoUpdate: autoUpdateProp,
  hideWhenDetached,
  modal = false,
  animate = true,
  escapeDismiss = true,
  outsideDismiss = true,
  focusOutDismiss = false,
  returnFocus = true,
  keepMounted = false,
  insideElements,
  className,
  style,
  ref,
  ...props
}: FloatingPanelProps) {
  const reduceMotion = useReducedMotionConfig();
  const position = useFloatingPanel({
    open,
    side,
    align,
    offset,
    flip: flipProp,
    shift: shiftProp,
    collisionPadding,
    fitViewport,
    matchTriggerWidth,
    arrow,
    dir,
    autoUpdate: autoUpdateProp,
    hideWhenDetached,
  });
  const { setReference } = position;
  React.useLayoutEffect(() => {
    setReference(anchor);
  }, [anchor, setReference]);

  const panelRef = React.useRef<HTMLDivElement | null>(null);
  const lastReason = React.useRef<DismissReason | null>(null);
  const focusWasInside = React.useRef(false);

  const onOpenChangeRef = React.useRef(onOpenChange);
  React.useEffect(() => {
    onOpenChangeRef.current = onOpenChange;
  });

  const anchorElement = anchor instanceof HTMLElement ? anchor : null;
  const layerApi = useDismissableLayer({
    open,
    escape: escapeDismiss,
    outsidePress: outsideDismiss,
    focusOut: focusOutDismiss,
    modal,
    getElements: () => [panelRef.current, anchorElement, ...(insideElements ?? [])],
    onDismiss: (reason) => {
      lastReason.current = reason;
      onOpenChangeRef.current?.(false, reason);
    },
  });

  // Track whether focus is inside the panel so closing can hand it back to the trigger.
  React.useEffect(() => {
    if (!open) return;
    const onFocusIn = (event: FocusEvent) => {
      focusWasInside.current = panelRef.current?.contains(event.target as Node) ?? false;
    };
    document.addEventListener("focusin", onFocusIn);
    return () => document.removeEventListener("focusin", onFocusIn);
  }, [open]);

  const wasOpen = React.useRef(open);
  React.useEffect(() => {
    if (wasOpen.current && !open) {
      const reason = lastReason.current;
      const active = document.activeElement;
      const lostFocus = !active || active === document.body;
      // A press / focus move elsewhere keeps focus where the user put it.
      if (returnFocus && reason !== "outside-press" && reason !== "focus-out") {
        if ((focusWasInside.current || lostFocus) && anchorElement?.isConnected) {
          anchorElement.focus({ preventScroll: true });
        }
      }
      lastReason.current = null;
      focusWasInside.current = false;
    }
    wasOpen.current = open;
  }, [open, returnFocus, anchorElement]);

  const mounted = open || keepMounted;
  const target =
    container === undefined ? (typeof document === "undefined" ? null : document.body) : container;

  const wrapperRef = React.useMemo(
    () => mergeRefs<HTMLDivElement>(position.setFloating, panelRef, ref),
    [position.setFloating, ref],
  );
  const arrowEnabled = position.arrowSize > 0;
  const depth = React.useContext(LayerDepthContext);
  const { isInLayerAbove: layerAbove } = layerApi;
  const positioned = position.isPositioned;
  const layerInfo = React.useMemo<FloatingLayerInfo>(
    () => ({ isInLayerAbove: layerAbove, isPositioned: positioned }),
    [layerAbove, positioned],
  );
  const hiddenWhileDetached = position.referenceHidden;
  const enter = reduceMotion ? { opacity: 0 } : { opacity: 0, scale: 0.96 };

  const content = (
    <AnimatePresence>
      {mounted ? (
        <div
          key="floating-panel"
          data-slot="floating-panel"
          data-side={position.side}
          data-align={position.align}
          data-state={open ? "open" : "closed"}
          data-positioned={position.isPositioned ? "" : undefined}
          data-detached={hiddenWhileDetached ? "" : undefined}
          hidden={!open && keepMounted ? true : undefined}
          ref={wrapperRef}
          style={{
            ...position.floatingStyles,
            // Invisible until the first position is known: no flash at the origin.
            visibility:
              (position.isPositioned || !open) && !hiddenWhileDetached ? undefined : "hidden",
            // Nested inside a dialog / sheet / panel: stack above it (see nestedZIndex).
            zIndex: nestedZIndex(layer, depth),
            ...(matchTriggerWidth ? { minWidth: "var(--floating-trigger-width)" } : null),
            ...style,
          }}
          className={cn("max-w-(--floating-available-width)", className)}
          {...props}
        >
          <motion.div
            data-slot="floating-panel-content"
            className="max-h-(--floating-available-height) max-w-full outline-none"
            style={{ transformOrigin: position.transformOrigin }}
            initial={animate ? enter : false}
            animate={reduceMotion ? { opacity: 1 } : { opacity: 1, scale: 1 }}
            exit={animate ? enter : { opacity: 0, transition: { duration: 0 } }}
            transition={{
              duration: duration.fast,
              ease: ease.out,
            }}
          >
            <FloatingLayerContext.Provider value={layerInfo}>
              <LayerDepthContext.Provider value={depth + 1}>{children}</LayerDepthContext.Provider>
            </FloatingLayerContext.Provider>
          </motion.div>
          {arrowEnabled ? (
            <div
              ref={(node) => {
                position.arrowRef.current = node;
              }}
              data-slot="floating-arrow"
              aria-hidden="true"
              className={cn("rotate-45", arrowClassName)}
              style={position.arrowStyle}
            />
          ) : null}
        </div>
      ) : null}
    </AnimatePresence>
  );

  return target ? createPortal(content, target) : content;
}
