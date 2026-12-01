import * as React from "react";
import { motion, useReducedMotionConfig } from "motion/react";
import { spring } from "@/lib/motion";
import { AvatarGroup, composeEventHandlers, type AvatarGroupProps } from "./avatar";

export type HoverLiftAvatarGroupProps = Omit<AvatarGroupProps, "renderItem"> & {
  /** How far (px) the row rises while active; the hovered / focused avatar rises twice as far. */
  lift?: number;
  /** Extra space (px) opened between neighbours while active. */
  spread?: number;
};

const DEFAULT_LIFT = 3;
const DEFAULT_SPREAD = 4;
/** The avatar under the pointer (or holding focus) lifts this many times the row lift. */
const HOT_LIFT_FACTOR = 2;
const MAX_OFFSET = 24;

function resolveOffset(value: number, fallback: number) {
  if (!Number.isFinite(value)) return fallback;
  return Math.min(Math.max(value, 0), MAX_OFFSET);
}

/**
 * An AvatarGroup that lifts and fans out slightly while hovered (mouse / pen) or while focus is
 * inside it (e.g. avatars wrapped in links or buttons). The avatar under the pointer or holding
 * focus rises further and comes to the front. Transform only, so layout never shifts; with
 * reduced motion nothing moves.
 *
 * State: `data-state="active" | "idle"` on the root.
 * Slots: same as AvatarGroup; each item is a `motion.span` with `data-slot="avatar-group-item"`.
 */
export function HoverLiftAvatarGroup({
  lift = DEFAULT_LIFT,
  spread = DEFAULT_SPREAD,
  onPointerEnter,
  onPointerLeave,
  onFocus,
  onBlur,
  ...props
}: HoverLiftAvatarGroupProps) {
  const reduceMotion = useReducedMotionConfig();
  const [pointerInside, setPointerInside] = React.useState(false);
  const [focusInside, setFocusInside] = React.useState(false);
  const [hot, setHot] = React.useState<number | null>(null);

  const active = !reduceMotion && (pointerInside || focusInside);
  const rise = resolveOffset(lift, DEFAULT_LIFT);
  const gap = resolveOffset(spread, DEFAULT_SPREAD);

  return (
    <AvatarGroup
      data-state={active ? "active" : "idle"}
      {...props}
      onPointerEnter={composeEventHandlers(
        onPointerEnter,
        (event: React.PointerEvent<HTMLDivElement>) => {
          if (event.pointerType !== "touch") setPointerInside(true);
        },
      )}
      onPointerLeave={composeEventHandlers(onPointerLeave, () => {
        setPointerInside(false);
        setHot(null);
      })}
      onFocus={composeEventHandlers(onFocus, () => setFocusInside(true))}
      onBlur={composeEventHandlers(onBlur, (event: React.FocusEvent<HTMLDivElement>) => {
        if (event.currentTarget.contains(event.relatedTarget)) return;
        setFocusInside(false);
        setHot(null);
      })}
      renderItem={(item) => {
        const isHot = active && hot === item.index;
        const center = (item.count - 1) / 2;
        return (
          <motion.span
            data-slot="avatar-group-item"
            className={item.className}
            style={{ ...item.style, zIndex: isHot ? item.count + 1 : item.style.zIndex }}
            initial={false}
            animate={{
              x: active ? (item.index - center) * gap : 0,
              y: isHot ? -rise * HOT_LIFT_FACTOR : active ? -rise : 0,
            }}
            transition={spring.snappy}
            onPointerEnter={(event) => {
              if (event.pointerType !== "touch") setHot(item.index);
            }}
            onFocus={() => setHot(item.index)}
          >
            {item.children}
          </motion.span>
        );
      }}
    />
  );
}
