import * as React from "react";
import { useMotionValue, useReducedMotionConfig } from "motion/react";
import { useAnimationFrame } from "@/lib/use-animation-frame";
import { useInView } from "@/lib/use-in-view";

export interface UseAutoplayOptions {
  /** Called when the interval elapses (advance the carousel here). */
  onTick: () => void;
  /** Milliseconds per step. Non-finite or < 500 falls back to 5000. */
  interval?: number;
  /** Start playing on mount (subject to reduced motion). Default true. */
  defaultPlaying?: boolean;
  /** Turn autoplay off entirely (e.g. one slide). Default true. */
  enabled?: boolean;
  /** Pause while the pointer is over the root. Default true. */
  pauseOnHover?: boolean;
  /** Pause while focus is inside the root. Default true. */
  pauseOnFocus?: boolean;
  /**
   * After `interact()` (manual navigation, drag, user scroll), stop for good: the user must
   * press Play to restart. `false` only restarts the current interval. Default true.
   */
  stopOnInteraction?: boolean;
  /**
   * Run even when reduced motion is on. Default false: with reduced motion autoplay starts
   * paused (pressing Play is an explicit choice and does run it).
   */
  ignoreReducedMotion?: boolean;
  /** Fired when the playing intent changes (Play / Pause, stop on interaction). */
  onPlayingChange?: (playing: boolean) => void;
}

const DEFAULT_INTERVAL = 5000;
const MIN_INTERVAL = 500;

/**
 * Responsible autoplay timer for carousels and rotating content.
 *
 * - Runs on the shared frame loop (`useAnimationFrame`), so it stops while the tab is hidden
 *   and costs nothing when paused. `progress` (0→1 motion value) drives progress UIs without
 *   React renders.
 * - Pauses (keeping its progress) on hover, on focus inside, when offscreen and while a
 *   pointer is pressed inside; resumes when those end.
 * - `interact()` stops it for good (or restarts the step with `stopOnInteraction: false`).
 * - Never starts under reduced motion unless `ignoreReducedMotion` (or the user presses Play).
 *
 * Spread `rootProps` and `ref` on the element that contains the slides and the controls.
 */
export function useAutoplay({
  onTick,
  interval: intervalProp = DEFAULT_INTERVAL,
  defaultPlaying = true,
  enabled = true,
  pauseOnHover = true,
  pauseOnFocus = true,
  stopOnInteraction = true,
  ignoreReducedMotion = false,
  onPlayingChange,
}: UseAutoplayOptions) {
  const interval =
    Number.isFinite(intervalProp) && intervalProp >= MIN_INTERVAL ? intervalProp : DEFAULT_INTERVAL;
  const reduceMotion = Boolean(useReducedMotionConfig()) && !ignoreReducedMotion;

  // null = follow the default (defaultPlaying, unless reduced motion); boolean = user's choice.
  const [choice, setChoice] = React.useState<boolean | null>(null);
  const playing = enabled && (choice ?? (defaultPlaying && !reduceMotion));

  const [hovered, setHovered] = React.useState(false);
  const [focused, setFocused] = React.useState(false);
  const [pressed, setPressed] = React.useState(false);
  const { ref, inView } = useInView<HTMLElement>({ initialInView: true });

  const running =
    playing && inView && !pressed && !(pauseOnHover && hovered) && !(pauseOnFocus && focused);

  const progress = useMotionValue(0);
  const elapsedRef = React.useRef(0);
  const onTickRef = React.useRef(onTick);
  const onPlayingChangeRef = React.useRef(onPlayingChange);
  React.useEffect(() => {
    onTickRef.current = onTick;
    onPlayingChangeRef.current = onPlayingChange;
  });

  useAnimationFrame(
    (_time, delta) => {
      elapsedRef.current += delta;
      if (elapsedRef.current >= interval) {
        elapsedRef.current = 0;
        progress.set(0);
        onTickRef.current();
        return;
      }
      progress.set(elapsedRef.current / interval);
    },
    { enabled: running },
  );

  const restart = React.useCallback(() => {
    elapsedRef.current = 0;
    progress.set(0);
  }, [progress]);

  const setPlaying = React.useCallback(
    (next: boolean) => {
      setChoice(next);
      if (next !== playing) onPlayingChangeRef.current?.(next);
      if (!next) restart();
    },
    [playing, restart],
  );

  const play = React.useCallback(() => setPlaying(true), [setPlaying]);
  const pause = React.useCallback(() => setPlaying(false), [setPlaying]);
  const toggle = React.useCallback(() => setPlaying(!playing), [setPlaying, playing]);
  /** Call on manual navigation: stops (stopOnInteraction) or restarts the current step. */
  const interact = React.useCallback(() => {
    if (stopOnInteraction && playing) setPlaying(false);
    else restart();
  }, [stopOnInteraction, playing, setPlaying, restart]);

  const rootProps = {
    onPointerEnter: (event: React.PointerEvent) => {
      if (event.pointerType === "mouse") setHovered(true);
    },
    onPointerLeave: () => {
      setHovered(false);
      setPressed(false);
    },
    onPointerDown: () => setPressed(true),
    onPointerUp: () => setPressed(false),
    onPointerCancel: () => setPressed(false),
    onFocus: () => setFocused(true),
    onBlur: (event: React.FocusEvent) => {
      const next = event.relatedTarget;
      if (next instanceof Node && event.currentTarget.contains(next)) return;
      setFocused(false);
    },
  };

  return {
    /** Attach to the root (offscreen detection). */
    ref,
    /** Spread on the root (hover / focus / press pausing). */
    rootProps,
    /** The user-facing state: drives the Play / Pause button label. */
    isPlaying: playing,
    /** Actually advancing right now (playing and not paused by hover, focus, offscreen…). */
    isRunning: running,
    /** 0 → 1 through the current step. */
    progress,
    play,
    pause,
    toggle,
    interact,
    /** Restart the current step from 0 (e.g. after the slide changed by other means). */
    restart,
    interval,
  } as const;
}

export type AutoplayApi = ReturnType<typeof useAutoplay>;
