import * as React from "react";

/** `time`: rAF timestamp (ms). `delta`: ms since the previous frame (0 on the first frame after a pause). */
export type FrameCallback = (time: number, delta: number) => void;

/*
 * Page-level subscription registry (allowed exception to "no module-level state": it holds
 * subscribers only, never per-instance component state). One requestAnimationFrame loop is
 * shared by every subscriber, runs only while there are subscribers, and stops entirely while
 * the document is hidden.
 */
const subscribers = new Set<FrameCallback>();
let rafId = 0;
let lastTime = 0;

function loop(time: number) {
  const delta = lastTime === 0 ? 0 : time - lastTime;
  lastTime = time;
  for (const callback of subscribers) callback(time, delta);
  rafId = subscribers.size > 0 && !document.hidden ? requestAnimationFrame(loop) : 0;
}

function start() {
  if (rafId !== 0 || subscribers.size === 0 || document.hidden) return;
  lastTime = 0;
  rafId = requestAnimationFrame(loop);
}

function stop() {
  if (rafId !== 0) cancelAnimationFrame(rafId);
  rafId = 0;
}

function onVisibilityChange() {
  if (document.hidden) stop();
  else start();
}

/** Subscribe to the shared frame loop. Returns an unsubscribe function. */
export function subscribeAnimationFrame(callback: FrameCallback) {
  if (typeof document === "undefined") return () => {};
  if (subscribers.size === 0) document.addEventListener("visibilitychange", onVisibilityChange);
  subscribers.add(callback);
  start();
  return () => {
    subscribers.delete(callback);
    if (subscribers.size === 0) {
      stop();
      document.removeEventListener("visibilitychange", onVisibilityChange);
    }
  };
}

/**
 * Run `callback` every frame on the shared loop. Never triggers React renders by itself:
 * write to motion values, refs, CSS variables or a canvas inside the callback.
 * Pass `enabled: false` (offscreen, reduced motion, inert) to unsubscribe.
 */
export function useAnimationFrame(callback: FrameCallback, { enabled = true } = {}) {
  const callbackRef = React.useRef(callback);
  React.useEffect(() => {
    callbackRef.current = callback;
  });

  React.useEffect(() => {
    if (!enabled) return;
    return subscribeAnimationFrame((time, delta) => callbackRef.current(time, delta));
  }, [enabled]);
}
