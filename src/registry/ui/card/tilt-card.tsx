import * as React from "react";
import { useMotionValueEvent, useReducedMotionConfig, useSpring } from "motion/react";
import { cn } from "@/lib/utils";
import { spring } from "@/lib/motion";
import { useCanHover } from "@/lib/use-media-query";
import { useMergedRefs } from "@/lib/use-merged-refs";
import { Card, composeEventHandlers, type CardProps } from "./card";

export type TiltCardProps = CardProps & {
  /**
   * Maximum tilt in degrees toward the pointer. Non-finite falls back to the default (8),
   * values are clamped to 0–30. Sets `--tilt-max` inline; omit it to use the CSS variable.
   */
  maxTilt?: number;
};

const DEFAULT_MAX_TILT = 8;
const MAX_TILT_LIMIT = 30;

function resolveMaxTilt(value: number) {
  if (!Number.isFinite(value)) return DEFAULT_MAX_TILT;
  return Math.min(Math.max(value, 0), MAX_TILT_LIMIT);
}

/**
 * A card that tilts in 3D toward the pointer and springs back on leave. The pointer position
 * is written to CSS variables from motion values, so there is no React render per move.
 * Disabled on touch-only devices (useCanHover), with reduced motion, and while the card is
 * disabled or loading.
 *
 * CSS variables (override with a className like `[--tilt-max:12deg]` or `style`):
 * - `--tilt-max`: maximum rotation (default `8deg`; the `maxTilt` prop sets it inline).
 * - `--tilt-perspective`: perspective distance (default `800px`; smaller = more dramatic).
 *
 * All Card parts work inside.
 */
export function TiltCard({
  className,
  style,
  maxTilt,
  disabled,
  loading,
  ref,
  onPointerMove,
  onPointerLeave,
  ...props
}: TiltCardProps) {
  const reduceMotion = useReducedMotionConfig();
  const canHover = useCanHover();
  const enabled = canHover && !reduceMotion && !disabled && !loading;
  const local = React.useRef<HTMLDivElement>(null);
  const mergedRef = useMergedRefs(local, ref);
  // Normalised pointer offset from the centre, -1…1 on each axis.
  const tiltX = useSpring(0, spring.gentle);
  const tiltY = useSpring(0, spring.gentle);

  useMotionValueEvent(tiltX, "change", (value) => {
    local.current?.style.setProperty("--tilt-x", value.toFixed(4));
  });
  useMotionValueEvent(tiltY, "change", (value) => {
    local.current?.style.setProperty("--tilt-y", value.toFixed(4));
  });

  // Flatten immediately when tilting stops being allowed (a disabled card gets no pointerleave).
  React.useEffect(() => {
    if (enabled) return;
    tiltX.jump(0);
    tiltY.jump(0);
    local.current?.style.setProperty("--tilt-x", "0");
    local.current?.style.setProperty("--tilt-y", "0");
  }, [enabled, tiltX, tiltY]);

  const mergedStyle =
    maxTilt === undefined
      ? style
      : ({ ...style, "--tilt-max": `${resolveMaxTilt(maxTilt)}deg` } as React.CSSProperties);

  return (
    <Card
      className={cn(
        "[--tilt-max:8deg] [--tilt-perspective:800px] [--tilt-x:0] [--tilt-y:0]",
        "[transform:perspective(var(--tilt-perspective))_rotateX(calc(var(--tilt-y)*-1*var(--tilt-max)))_rotateY(calc(var(--tilt-x)*var(--tilt-max)))]",
        enabled && "will-change-transform",
        className,
      )}
      style={mergedStyle}
      disabled={disabled}
      loading={loading}
      {...props}
      ref={mergedRef}
      onPointerMove={composeEventHandlers(
        onPointerMove,
        (event: React.PointerEvent<HTMLDivElement>) => {
          if (!enabled || event.pointerType === "touch") return;
          const rect = event.currentTarget.getBoundingClientRect();
          if (rect.width === 0 || rect.height === 0) return;
          tiltX.set(((event.clientX - rect.left) / rect.width) * 2 - 1);
          tiltY.set(((event.clientY - rect.top) / rect.height) * 2 - 1);
        },
      )}
      onPointerLeave={composeEventHandlers(onPointerLeave, () => {
        tiltX.set(0);
        tiltY.set(0);
      })}
    />
  );
}
