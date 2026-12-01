import * as React from "react";
import { cn } from "@/lib/utils";
import { subscribeAnimationFrame } from "@/lib/use-animation-frame";
import {
  PointerPosition,
  PointerRoot,
  usePointerCursor,
  type PointerBaseProps,
  type SlotClassNames,
} from "./pointer";

export type TrailPointerProps = PointerBaseProps & {
  /** Number of pooled trail points, 2–24 (default 12). Invalid values fall back to 12. */
  length?: number;
  /** Class names for `dot` (every trail point; the first one is the head). */
  classNames?: SlotClassNames<"dot">;
};

const DEFAULT_LENGTH = 12;
const MIN_LENGTH = 2;
const MAX_LENGTH = 24;
/** Fraction of the gap to its predecessor each point closes per 60 fps frame. */
const FOLLOW = 0.42;
const FRAME_MS = 1000 / 60;
/** The loop stops once every point is this close (px) to the one ahead of it. */
const SETTLE_PX = 0.1;
/** The tail shrinks to this fraction of the head and fades out. */
const TAIL_SCALE = 0.3;
const TAIL_FADE = 0.9;

function resolveLength(length: number) {
  if (!Number.isFinite(length)) return DEFAULT_LENGTH;
  return Math.min(MAX_LENGTH, Math.max(MIN_LENGTH, Math.round(length)));
}

const dotClass =
  "size-(--trail-pointer-dot-size) -translate-x-1/2 -translate-y-1/2 rounded-full bg-(--pointer-color) transition-opacity duration-motion-fast group-data-native/pointer:opacity-0";

/**
 * A fading trail of points behind the pointer. The points are a fixed pool of DOM elements
 * (capped at 24) moved on the shared frame loop with `translate3d`: no React renders, no
 * allocations per frame, and the loop unsubscribes as soon as the trail has caught up (and
 * whenever the pointer is hidden). Reduced motion: a single dot exactly at the pointer.
 *
 * CSS variables:
 * - `--pointer-size`: base size (size prop: sm, md, lg)
 * - `--pointer-color`: dot colour (default foreground)
 * - `--trail-pointer-dot-size`: head diameter (default `calc(var(--pointer-size) * 0.4)`)
 *
 * Slots: `dot` (`data-slot="trail-pointer-dot"`).
 */
export function TrailPointer({
  length = DEFAULT_LENGTH,
  disabled,
  className,
  classNames,
  ...props
}: TrailPointerProps) {
  const count = resolveLength(length);
  const cursor = usePointerCursor({ disabled });
  const { enabled, reduceMotion, x, y, visible } = cursor;
  const animated = enabled && !reduceMotion;
  const nodes = React.useRef<(HTMLDivElement | null)[]>([]);

  React.useEffect(() => {
    if (!animated) return;
    // Allocated once per mount / length change, reused every frame.
    const points = new Float32Array(count * 2);
    let unsubscribe: (() => void) | null = null;

    const write = () => {
      for (let i = 0; i < count; i++) {
        const node = nodes.current[i];
        if (node) {
          node.style.transform = `translate3d(${points[i * 2] ?? 0}px, ${points[i * 2 + 1] ?? 0}px, 0)`;
        }
      }
    };

    const stop = () => {
      unsubscribe?.();
      unsubscribe = null;
    };

    const step = (_time: number, delta: number) => {
      const k = 1 - Math.pow(1 - FOLLOW, delta > 0 ? delta / FRAME_MS : 1);
      let aheadX = x.get();
      let aheadY = y.get();
      points[0] = aheadX;
      points[1] = aheadY;
      let moving = false;
      for (let i = 1; i < count; i++) {
        const px = points[i * 2] ?? aheadX;
        const py = points[i * 2 + 1] ?? aheadY;
        const nx = px + (aheadX - px) * k;
        const ny = py + (aheadY - py) * k;
        points[i * 2] = nx;
        points[i * 2 + 1] = ny;
        if (Math.abs(aheadX - nx) > SETTLE_PX || Math.abs(aheadY - ny) > SETTLE_PX) moving = true;
        aheadX = nx;
        aheadY = ny;
      }
      write();
      if (!moving) stop();
    };

    /** Collapse every point onto the pointer (on appear), so the trail never streaks in. */
    const prime = () => {
      const hx = x.get();
      const hy = y.get();
      for (let i = 0; i < count; i++) {
        points[i * 2] = hx;
        points[i * 2 + 1] = hy;
      }
      write();
    };

    /** Start the loop on movement (it stops itself once the trail has caught up). */
    const kick = () => {
      if (unsubscribe === null && visible.get() === 1) unsubscribe = subscribeAnimationFrame(step);
    };
    const offMove = x.on("change", kick);
    const offMoveY = y.on("change", kick);
    const offVisible = visible.on("change", (value) => {
      if (value === 1) prime();
      else stop();
    });

    return () => {
      offMove();
      offMoveY();
      offVisible();
      stop();
    };
  }, [animated, count, x, y, visible]);

  if (!enabled) return null;

  return (
    <PointerRoot
      cursor={cursor}
      className={cn("[--trail-pointer-dot-size:calc(var(--pointer-size)*0.4)]", className)}
      {...props}
    >
      {reduceMotion ? (
        <PointerPosition x={x} y={y}>
          <div data-slot="trail-pointer-dot" className={cn(dotClass, classNames?.dot)} />
        </PointerPosition>
      ) : (
        Array.from({ length: count }, (_, index) => {
          const t = count > 1 ? index / (count - 1) : 0;
          return (
            <div
              key={index}
              ref={(node) => {
                nodes.current[index] = node;
              }}
              className="absolute top-0 left-0 will-change-transform"
              style={{ opacity: 1 - t * TAIL_FADE }}
            >
              <div
                data-slot="trail-pointer-dot"
                className={cn(dotClass, classNames?.dot)}
                style={{ scale: String(1 - t * (1 - TAIL_SCALE)) }}
              />
            </div>
          );
        })
      )}
    </PointerRoot>
  );
}
