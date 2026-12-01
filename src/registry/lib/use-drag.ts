import * as React from "react";

export type DragAxis = "x" | "y";

/** +1 = towards the next item (content moves towards the start), -1 = previous, 0 = none. */
export type SwipeDirection = -1 | 0 | 1;

export interface DragState {
  /** Physical movement since the pointer went down (px). */
  dx: number;
  dy: number;
  /** Physical velocity (px/ms), averaged over the last ~100ms. */
  vx: number;
  vy: number;
  /** "mouse" | "pen" | "touch". */
  pointerType: string;
  /** Text direction the gesture was read with. */
  dir: "ltr" | "rtl";
}

export interface DragEndState extends DragState {
  /**
   * Logical swipe result: +1 = "next" (dragged towards the start edge: left in LTR, right in
   * RTL, up for the y axis), -1 = "previous", 0 = neither (too short and too slow).
   */
  swipe: SwipeDirection;
  /** True when the swipe came from velocity (a flick) rather than distance. */
  flick: boolean;
}

export interface UseDragOptions {
  /** Axis the gesture tracks. The other axis is left to the browser (page scroll). Default "x". */
  axis?: DragAxis;
  /** Unbind entirely while false. Default true. */
  enabled?: boolean;
  /** Accept mouse (and pen) pointers. Default true. */
  mouse?: boolean;
  /**
   * Accept touch pointers. Default true. Turn off when the element already scrolls natively
   * on touch (e.g. a scroll-snap track): touch-action is then left alone.
   */
  touch?: boolean;
  /** Movement (px) before a drag starts and the axis is locked. Default 6. */
  threshold?: number;
  /** Distance (px) that counts as a swipe on release. Default 50. */
  swipeDistance?: number;
  /** Velocity (px/ms) that counts as a flick on release. Default 0.4. */
  flickVelocity?: number;
  /** Text direction for the logical swipe. Default: read from the element when the drag starts. */
  dir?: "ltr" | "rtl";
  /** The drag started (threshold crossed on the tracked axis). */
  onDragStart?: (state: DragState, event: PointerEvent) => void;
  /** Every move while dragging. Write to motion values / CSS variables here, never React state. */
  onDrag?: (state: DragState, event: PointerEvent) => void;
  /** Released after a real drag. */
  onDragEnd?: (state: DragEndState, event: PointerEvent) => void;
  /** pointercancel, lost capture, window blur or Escape: snap back. */
  onDragCancel?: (state: DragState) => void;
}

const DEFAULT_THRESHOLD = 6;
const DEFAULT_SWIPE_DISTANCE = 50;
const DEFAULT_FLICK_VELOCITY = 0.4;
/** Velocity is measured over this window of samples. */
const VELOCITY_WINDOW_MS = 100;

const positive = (value: number, fallback: number) =>
  Number.isFinite(value) && value > 0 ? value : fallback;

interface Sample {
  x: number;
  y: number;
  t: number;
}

interface Gesture {
  id: number;
  node: HTMLElement;
  startX: number;
  startY: number;
  pointerType: string;
  dir: "ltr" | "rtl";
  /** "pending" until the threshold is crossed, then "dragging" (or dropped if the other axis won). */
  phase: "pending" | "dragging";
  samples: Sample[];
}

function velocity(samples: Sample[]) {
  const last = samples[samples.length - 1];
  if (!last) return { vx: 0, vy: 0 };
  const first = samples.find((s) => last.t - s.t <= VELOCITY_WINDOW_MS) ?? last;
  const dt = last.t - first.t;
  if (dt <= 0) return { vx: 0, vy: 0 };
  return { vx: (last.x - first.x) / dt, vy: (last.y - first.y) / dt };
}

/**
 * Compute the logical swipe for a release. Exported for tests and custom gestures.
 * Dragging towards the start edge (left in LTR, right in RTL, up on the y axis) means "next".
 */
export function getSwipe(
  state: DragState,
  axis: DragAxis,
  { swipeDistance = DEFAULT_SWIPE_DISTANCE, flickVelocity = DEFAULT_FLICK_VELOCITY } = {},
): { swipe: SwipeDirection; flick: boolean } {
  const distance = axis === "x" ? state.dx : state.dy;
  const speed = axis === "x" ? state.vx : state.vy;
  // Physical "towards the start edge" sign: negative x in LTR, positive x in RTL, negative y.
  const startward = axis === "x" && state.dir === "rtl" ? 1 : -1;
  const flick = Math.abs(speed) >= flickVelocity && Math.sign(speed) === Math.sign(distance);
  if (!flick && Math.abs(distance) < swipeDistance) return { swipe: 0, flick: false };
  const physical = flick ? Math.sign(speed) : Math.sign(distance);
  return { swipe: physical === startward ? 1 : -1, flick };
}

/**
 * Pointer-Events drag / swipe gesture for one element. Returns props to spread on it.
 *
 * - **Axis lock:** nothing happens until the pointer moves `threshold` px; if the other axis
 *   dominates, the gesture is dropped so the page can scroll. For touch, `touch-action:
 *   pan-y` (x axis) / `pan-x` (y axis) lets the browser keep vertical / horizontal scrolling.
 * - **Pointer capture** once dragging, so the gesture continues outside the element. No
 *   window `pointermove` listener (only a `blur` / Escape listener while a drag is active).
 * - **Velocity** over the last 100ms, **swipe** on distance or flick, RTL-aware direction.
 * - **Cancels** on `pointercancel`, lost capture, window blur and Escape.
 * - **Click suppression:** after a real drag, the click that follows is swallowed in the
 *   capture phase, so links and buttons inside the element don't fire.
 * - While dragging, the element gets `data-dragging` (style `cursor-grabbing`, `select-none`)
 *   and text selection is cleared. No React state changes during the gesture.
 */
export function useDrag({
  axis = "x",
  enabled = true,
  mouse = true,
  touch = true,
  threshold: thresholdProp = DEFAULT_THRESHOLD,
  swipeDistance: swipeDistanceProp = DEFAULT_SWIPE_DISTANCE,
  flickVelocity: flickVelocityProp = DEFAULT_FLICK_VELOCITY,
  dir,
  onDragStart,
  onDrag,
  onDragEnd,
  onDragCancel,
}: UseDragOptions = {}) {
  const threshold = positive(thresholdProp, DEFAULT_THRESHOLD);
  const swipeDistance = positive(swipeDistanceProp, DEFAULT_SWIPE_DISTANCE);
  const flickVelocity = positive(flickVelocityProp, DEFAULT_FLICK_VELOCITY);

  const gestureRef = React.useRef<Gesture | null>(null);
  const suppressClickRef = React.useRef(false);
  const timerRef = React.useRef(0);
  const detachRef = React.useRef<(() => void) | null>(null);
  const callbacks = React.useRef({ onDragStart, onDrag, onDragEnd, onDragCancel });
  React.useEffect(() => {
    callbacks.current = { onDragStart, onDrag, onDragEnd, onDragCancel };
  });

  const stateOf = (gesture: Gesture, x: number, y: number): DragState => ({
    dx: x - gesture.startX,
    dy: y - gesture.startY,
    ...velocity(gesture.samples),
    pointerType: gesture.pointerType,
    dir: gesture.dir,
  });

  const finish = (gesture: Gesture) => {
    gestureRef.current = null;
    detachRef.current?.();
    detachRef.current = null;
    delete gesture.node.dataset.dragging;
    if (gesture.node.hasPointerCapture(gesture.id)) gesture.node.releasePointerCapture(gesture.id);
  };

  const cancel = () => {
    const gesture = gestureRef.current;
    if (!gesture) return;
    const wasDragging = gesture.phase === "dragging";
    const last = gesture.samples[gesture.samples.length - 1];
    finish(gesture);
    if (wasDragging && last) callbacks.current.onDragCancel?.(stateOf(gesture, last.x, last.y));
  };
  const cancelRef = React.useRef(cancel);
  React.useEffect(() => {
    cancelRef.current = cancel;
  });

  // Unmount (or disable) mid-gesture: drop it and clear timers.
  React.useEffect(() => {
    if (!enabled) cancelRef.current();
    return () => {
      cancelRef.current();
      window.clearTimeout(timerRef.current);
    };
  }, [enabled]);

  const accepts = (pointerType: string) => (pointerType === "touch" ? touch : mouse);

  const onPointerDown = (event: React.PointerEvent<HTMLElement>) => {
    if (!enabled || !accepts(event.pointerType) || gestureRef.current) return;
    if (event.pointerType === "mouse" && event.button !== 0) return;
    suppressClickRef.current = false;
    const node = event.currentTarget;
    gestureRef.current = {
      id: event.pointerId,
      node,
      startX: event.clientX,
      startY: event.clientY,
      pointerType: event.pointerType,
      dir: dir ?? (getComputedStyle(node).direction === "rtl" ? "rtl" : "ltr"),
      phase: "pending",
      samples: [{ x: event.clientX, y: event.clientY, t: event.timeStamp }],
    };
  };

  const onPointerMove = (event: React.PointerEvent<HTMLElement>) => {
    const gesture = gestureRef.current;
    if (!gesture || event.pointerId !== gesture.id) return;
    gesture.samples.push({ x: event.clientX, y: event.clientY, t: event.timeStamp });
    if (gesture.samples.length > 20) gesture.samples.shift();
    const dx = event.clientX - gesture.startX;
    const dy = event.clientY - gesture.startY;

    if (gesture.phase === "pending") {
      if (Math.max(Math.abs(dx), Math.abs(dy)) < threshold) return;
      const main = axis === "x" ? Math.abs(dx) : Math.abs(dy);
      const cross = axis === "x" ? Math.abs(dy) : Math.abs(dx);
      if (cross > main) {
        // The other axis won: let the page scroll.
        gestureRef.current = null;
        return;
      }
      gesture.phase = "dragging";
      gesture.node.dataset.dragging = "";
      gesture.node.setPointerCapture(gesture.id);
      window.getSelection()?.removeAllRanges();
      const onBlur = () => cancelRef.current();
      const onKey = (e: KeyboardEvent) => {
        if (e.key === "Escape") cancelRef.current();
      };
      window.addEventListener("blur", onBlur);
      window.addEventListener("keydown", onKey);
      detachRef.current = () => {
        window.removeEventListener("blur", onBlur);
        window.removeEventListener("keydown", onKey);
      };
      callbacks.current.onDragStart?.(
        stateOf(gesture, event.clientX, event.clientY),
        event.nativeEvent,
      );
    }
    callbacks.current.onDrag?.(stateOf(gesture, event.clientX, event.clientY), event.nativeEvent);
  };

  const onPointerUp = (event: React.PointerEvent<HTMLElement>) => {
    const gesture = gestureRef.current;
    if (!gesture || event.pointerId !== gesture.id) return;
    const wasDragging = gesture.phase === "dragging";
    const state = stateOf(gesture, event.clientX, event.clientY);
    finish(gesture);
    if (!wasDragging) return;
    // Swallow the click the browser fires right after this pointerup.
    suppressClickRef.current = true;
    window.clearTimeout(timerRef.current);
    timerRef.current = window.setTimeout(() => {
      suppressClickRef.current = false;
    }, 0);
    callbacks.current.onDragEnd?.(
      { ...state, ...getSwipe(state, axis, { swipeDistance, flickVelocity }) },
      event.nativeEvent,
    );
  };

  const onPointerCancel = (event: React.PointerEvent<HTMLElement>) => {
    if (gestureRef.current?.id === event.pointerId) cancel();
  };

  const onLostPointerCapture = (event: React.PointerEvent<HTMLElement>) => {
    // Only a loss on the element we captured cancels. Touch pointers start implicitly captured
    // by the child under the finger; taking capture fires (and bubbles) its lostpointercapture.
    const gesture = gestureRef.current;
    if (
      gesture?.id === event.pointerId &&
      gesture.phase === "dragging" &&
      event.target === gesture.node
    ) {
      cancel();
    }
  };

  const onClickCapture = (event: React.MouseEvent<HTMLElement>) => {
    if (!suppressClickRef.current) return;
    suppressClickRef.current = false;
    event.preventDefault();
    event.stopPropagation();
  };

  /** Native HTML drag (images, links) would hijack the gesture. */
  const onDragStartNative = (event: React.DragEvent<HTMLElement>) => {
    if (enabled && mouse) event.preventDefault();
  };

  const touchAction: React.CSSProperties["touchAction"] =
    enabled && touch ? (axis === "x" ? "pan-y" : "pan-x") : undefined;

  return {
    /** Spread on the dragged element (merge `style` with your own if you set one). */
    bind: {
      onPointerDown,
      onPointerMove,
      onPointerUp,
      onPointerCancel,
      onLostPointerCapture,
      onClickCapture,
      onDragStart: onDragStartNative,
      style: touchAction ? { touchAction } : undefined,
    },
    /** True between the threshold and release (read in handlers, not during render). */
    isDragging: () => gestureRef.current?.phase === "dragging",
    /** Abort the current gesture (fires onDragCancel if it had started). */
    cancel,
  } as const;
}
