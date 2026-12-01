import * as React from "react";
import { motion, useReducedMotionConfig } from "motion/react";
import { cn } from "@/lib/utils";
import { duration, ease, spring } from "@/lib/motion";
import {
  AVATAR_STATUS_LABELS,
  Avatar,
  avatarStatusVariants,
  type AvatarPresence,
  type AvatarProps,
  type SlotClassNames,
} from "./avatar";

export type PresenceAvatarSlot = "status" | "pulse" | "announcer";

export interface PresenceAnnouncement {
  status: AvatarPresence;
  label: string;
  name: string | undefined;
}

export type PresenceAvatarProps = AvatarProps & {
  status: AvatarPresence;
  /** Screen-reader label for the current status. Default from `AVATAR_STATUS_LABELS`. */
  statusLabel?: string;
  /**
   * Message announced (politely) when `status` changes. Default "Ada Lovelace is now online".
   * `false` disables announcements. Nothing is announced on mount.
   */
  announce?: false | ((change: PresenceAnnouncement) => string);
  /** Class names for `status` (the dot), `pulse` (the one-shot ring) and `announcer` (live region). */
  classNames?: SlotClassNames<PresenceAvatarSlot>;
};

/** The dot pops in from this scale when the status changes. */
const POP_FROM = 0.5;
const PULSE_SCALE = 2.6;
const PULSE_OPACITY = 0.55;
const PULSE = { duration: duration.slow * 2, ease: ease.out };

function defaultAnnouncement({ label, name }: PresenceAnnouncement) {
  const subject = name?.trim();
  return subject ? `${subject} is now ${label.toLowerCase()}` : `Now ${label.toLowerCase()}`;
}

/**
 * An Avatar whose status dot animates when `status` changes: the dot pops and a ring pulses out
 * once (no loop). The change is announced through a visually hidden polite live region,
 * rendered next to the avatar. With reduced motion the dot just changes colour.
 *
 * Children are the usual Avatar parts (`AvatarImage`, `AvatarFallback`), without `AvatarStatus`.
 * The root also carries `data-status`.
 *
 * Slots: `status` → `avatar-status`, `pulse` → `presence-avatar-pulse`,
 * `announcer` → `presence-avatar-announcer`.
 */
export function PresenceAvatar({
  status,
  statusLabel,
  announce,
  classNames,
  name,
  children,
  ...props
}: PresenceAvatarProps) {
  const reduceMotion = useReducedMotionConfig();

  // Count status changes during render (no effect): the count keys the one-shot animations.
  const [tracked, setTracked] = React.useState({ status, changes: 0 });
  let current = tracked;
  if (tracked.status !== status) {
    current = { status, changes: tracked.changes + 1 };
    setTracked(current);
  }

  const changed = current.changes > 0;
  const label = statusLabel ?? AVATAR_STATUS_LABELS[status];
  const change: PresenceAnnouncement = { status, label, name };
  const message = !changed || announce === false ? "" : (announce ?? defaultAnnouncement)(change);

  return (
    <>
      <Avatar name={name} data-status={status} {...props}>
        {children}
        {changed && !reduceMotion && (
          <motion.span
            key={`pulse-${current.changes}`}
            aria-hidden
            data-slot="presence-avatar-pulse"
            className={cn(
              avatarStatusVariants({ status }),
              "[box-shadow:none] after:hidden",
              classNames?.pulse,
            )}
            initial={{ scale: 1, opacity: PULSE_OPACITY }}
            animate={{ scale: PULSE_SCALE, opacity: 0 }}
            transition={PULSE}
          />
        )}
        <motion.span
          key={`dot-${current.changes}`}
          data-slot="avatar-status"
          data-status={status}
          className={cn(avatarStatusVariants({ status }), classNames?.status)}
          initial={changed && !reduceMotion ? { scale: POP_FROM } : false}
          animate={{ scale: 1 }}
          transition={spring.bouncy}
        >
          <span className="sr-only">{label}</span>
        </motion.span>
      </Avatar>
      <span
        role="status"
        aria-live="polite"
        aria-atomic
        data-slot="presence-avatar-announcer"
        className={cn("sr-only", classNames?.announcer)}
      >
        {message}
      </span>
    </>
  );
}
