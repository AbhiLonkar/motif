import * as React from "react";
import { useMotionValue, type MotionValue } from "motion/react";

export interface PointerState {
  /** Viewport (client) coordinates. */
  x: number;
  y: number;
  /** Velocity in px/ms, smoothed. */
  vx: number;
  vy: number;
  /** "mouse" | "pen" | "touch" | "" (unknown yet). */
  pointerType: string;
  /** False after the pointer leaves the window (or before the first move). */
  active: boolean;
}

/*
 * Page-level subscription registry (allowed exception to "no module-level state": it holds
 * subscribers and the latest pointer reading, never per-instance component state). A single
 * passive pointermove listener on window serves every subscriber, and is removed when the
 * last one unsubscribes.
 */
type PointerListener = (state: Readonly<PointerState>, event: PointerEvent | null) => void;
const listeners = new Set<PointerListener>();
const state: PointerState = { x: 0, y: 0, vx: 0, vy: 0, pointerType: "", active: false };
let lastTime = 0;
const VELOCITY_SMOOTHING = 0.25;

function notify(event: PointerEvent | null) {
  for (const listener of listeners) listener(state, event);
}

function onPointerMove(event: PointerEvent) {
  const now = event.timeStamp;
  const dt = lastTime === 0 ? 0 : now - lastTime;
  if (dt > 0) {
    const vx = (event.clientX - state.x) / dt;
    const vy = (event.clientY - state.y) / dt;
    state.vx += (vx - state.vx) * VELOCITY_SMOOTHING;
    state.vy += (vy - state.vy) * VELOCITY_SMOOTHING;
  }
  lastTime = now;
  state.x = event.clientX;
  state.y = event.clientY;
  state.pointerType = event.pointerType;
  state.active = true;
  notify(event);
}

function onLeaveWindow(event: PointerEvent | MouseEvent) {
  // relatedTarget === null means the pointer left the document entirely.
  if (event.relatedTarget !== null) return;
  state.active = false;
  state.vx = 0;
  state.vy = 0;
  lastTime = 0;
  notify(null);
}

/** Subscribe to the shared pointer listener. Returns an unsubscribe function. */
export function subscribePointer(listener: PointerListener) {
  if (typeof window === "undefined") return () => {};
  if (listeners.size === 0) {
    window.addEventListener("pointermove", onPointerMove, { passive: true });
    document.addEventListener("pointerout", onLeaveWindow, { passive: true });
  }
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0) {
      window.removeEventListener("pointermove", onPointerMove);
      document.removeEventListener("pointerout", onLeaveWindow);
    }
  };
}

/** The latest pointer reading (read in event handlers / frame callbacks, not during render). */
export function getPointerState(): Readonly<PointerState> {
  return state;
}

export interface UsePointerOptions {
  /** Unsubscribe while false (e.g. touch device, reduced motion, offscreen). */
  enabled?: boolean;
  /** Called on every move (and on leave with `event === null`). Do not set React state here. */
  onMove?: PointerListener;
}

/**
 * Pointer position as motion values (viewport coordinates), backed by the single shared
 * listener. Never re-renders on move. `active` is 1 while the pointer is in the window.
 *
 * @example
 * const { x, y } = usePointer();
 * return <motion.div style={{ x, y }} />;
 */
export function usePointer({ enabled = true, onMove }: UsePointerOptions = {}) {
  const x = useMotionValue(0);
  const y = useMotionValue(0);
  const active = useMotionValue(0);
  const onMoveRef = React.useRef(onMove);
  React.useEffect(() => {
    onMoveRef.current = onMove;
  });

  React.useEffect(() => {
    if (!enabled) return;
    return subscribePointer((current, event) => {
      x.set(current.x);
      y.set(current.y);
      active.set(current.active ? 1 : 0);
      onMoveRef.current?.(current, event);
    });
  }, [enabled, x, y, active]);

  return { x, y, active } as const satisfies Record<string, MotionValue<number>>;
}
