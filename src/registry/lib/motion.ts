import type { Transition } from "motion/react";

/**
 * Motif motion tokens. Mirrors the --motion-* CSS variables in globals.css.
 * Components use these instead of magic numbers.
 * Durations are in seconds (motion's unit); CSS equivalents are in ms.
 */
export const duration = {
  fast: 0.15,
  base: 0.25,
  slow: 0.4,
} as const;

export const ease = {
  /** Decelerate: entering / responding to input. */
  out: [0.22, 1, 0.36, 1],
  /** Symmetric: looping or travelling elements. */
  inOut: [0.65, 0, 0.35, 1],
  /** Accelerate: leaving the screen. */
  in: [0.55, 0, 1, 0.45],
} as const satisfies Record<string, readonly [number, number, number, number]>;

export const spring = {
  /** Quick, almost no overshoot: presses, toggles. */
  snappy: { type: "spring", stiffness: 520, damping: 32, mass: 0.6 },
  /** Soft follow: magnetic / cursor-tracking elements. */
  gentle: { type: "spring", stiffness: 180, damping: 18, mass: 0.5 },
  /** Playful overshoot: icons and small accents. */
  bouncy: { type: "spring", stiffness: 420, damping: 14, mass: 0.7 },
} as const satisfies Record<string, Transition>;

export const motionTokens = { duration, ease, spring } as const;
