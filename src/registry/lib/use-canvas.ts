import * as React from "react";
import { subscribeAnimationFrame } from "./use-animation-frame";

export interface CanvasFrame {
  ctx: CanvasRenderingContext2D;
  /** CSS pixel size of the canvas (drawing is pre-scaled by dpr). */
  width: number;
  height: number;
  dpr: number;
  /** rAF timestamp in ms (0 for a static frame). */
  time: number;
  /** ms since previous frame (0 on the first frame after a pause or for a static frame). */
  delta: number;
}

export interface UseCanvasOptions {
  /** Draw one frame. Called every frame while animating, or once per resize when static. */
  draw: (frame: CanvasFrame) => void;
  /** Called after every resize (before draw), e.g. to (re)create particles for the new size. */
  onResize?: (frame: CanvasFrame) => void;
  /** Animate continuously. `false` (e.g. reduced motion) draws a single static frame. */
  animate?: boolean;
  /** Pause without unmounting (e.g. while inert). Static frame stays on screen. */
  paused?: boolean;
  /** Cap for devicePixelRatio. Default 2. */
  maxDpr?: number;
}

/**
 * A 2D canvas sized to its parent element × devicePixelRatio (capped), redrawn on resize.
 * Animation runs on the shared frame loop only while the canvas is on screen and the tab is
 * visible; everything (observers, loop subscription) is cleaned up on unmount. No React state
 * changes per frame.
 *
 * Render `<canvas ref={ref} />` inside a sized, positioned parent (the canvas fills it).
 */
export function useCanvas({
  draw,
  onResize,
  animate = true,
  paused = false,
  maxDpr = 2,
}: UseCanvasOptions) {
  const [canvas, setCanvas] = React.useState<HTMLCanvasElement | null>(null);
  const drawRef = React.useRef(draw);
  const onResizeRef = React.useRef(onResize);
  React.useEffect(() => {
    drawRef.current = draw;
    onResizeRef.current = onResize;
  });

  React.useEffect(() => {
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    const parent = canvas.parentElement;
    if (!ctx || !parent) return;

    const dprCap = Number.isFinite(maxDpr) && maxDpr > 0 ? maxDpr : 2;
    let width = 0;
    let height = 0;
    let dpr = 1;
    let visible = true;
    let unsubscribe: (() => void) | null = null;

    const frame = (time: number, delta: number): CanvasFrame => ({
      ctx,
      width,
      height,
      dpr,
      time,
      delta,
    });

    const paint = (time: number, delta: number) => {
      if (width === 0 || height === 0) return;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      drawRef.current(frame(time, delta));
    };

    const syncLoop = () => {
      const shouldRun = animate && !paused && visible;
      if (shouldRun && !unsubscribe) unsubscribe = subscribeAnimationFrame(paint);
      if (!shouldRun && unsubscribe) {
        unsubscribe();
        unsubscribe = null;
      }
    };

    const resize = () => {
      const rect = parent.getBoundingClientRect();
      width = rect.width;
      height = rect.height;
      dpr = Math.min(window.devicePixelRatio || 1, dprCap);
      canvas.width = Math.max(1, Math.round(width * dpr));
      canvas.height = Math.max(1, Math.round(height * dpr));
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      onResizeRef.current?.(frame(0, 0));
      // Static (or paused / offscreen) canvases still show a complete frame after resizing.
      if (!unsubscribe) paint(0, 0);
    };

    let resizeFrame = 0;
    const resizeObserver = new ResizeObserver(() => {
      if (resizeFrame === 0) {
        resizeFrame = requestAnimationFrame(() => {
          resizeFrame = 0;
          resize();
        });
      }
    });
    resizeObserver.observe(parent);

    const intersection =
      typeof IntersectionObserver === "undefined"
        ? null
        : new IntersectionObserver((entries) => {
            const entry = entries[entries.length - 1];
            if (!entry) return;
            visible = entry.isIntersecting;
            syncLoop();
          });
    intersection?.observe(canvas);

    resize();
    syncLoop();

    return () => {
      resizeObserver.disconnect();
      intersection?.disconnect();
      if (resizeFrame !== 0) cancelAnimationFrame(resizeFrame);
      unsubscribe?.();
      unsubscribe = null;
    };
  }, [canvas, animate, paused, maxDpr]);

  const ref = React.useCallback((element: HTMLCanvasElement | null) => setCanvas(element), []);
  return { ref, canvas } as const;
}
