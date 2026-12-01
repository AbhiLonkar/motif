import * as React from "react";
import { useReducedMotionConfig } from "motion/react";
import { cn } from "@/lib/utils";
import { duration } from "@/lib/motion";
import { composeEventHandlers, type SlotClassNames } from "@/lib/compose";
import { useInView } from "@/lib/use-in-view";
import { useMergedRefs } from "@/lib/use-merged-refs";

export type { SlotClassNames };

/* -------------------------------------------------------------------------------------------------
 * Shared plumbing for the Texts family: polymorphic root, trigger handling, accessible copies.
 * Every animated text variant imports this file (registry id "text/default").
 * -----------------------------------------------------------------------------------------------*/

/** Elements a text component can render as (`as` prop). */
export type TextTag = "h1" | "h2" | "h3" | "h4" | "h5" | "h6" | "p" | "span";

/**
 * When the animation plays:
 * - `"mount"`: as soon as the component mounts (after `delay`).
 * - `"inView"`: when it scrolls into view (`once` keeps it played; `once={false}` resets it when
 *   it leaves and plays again when it returns).
 * - `"hover"`: the final text shows immediately; pointer hover (or keyboard focus inside) replays.
 * - `"manual"`: plays when the `play` prop becomes true (false resets it), and whenever the
 *   imperative `handleRef.current.replay()` is called.
 */
export type TextTrigger = "mount" | "inView" | "hover" | "manual";

/** `data-state` on every text root: not triggered yet, running, or finished. */
export type TextState = "idle" | "animating" | "complete";

/** Imperative handle (`handleRef`), the same for every variant. */
export interface TextAnimationHandle {
  /** Restart the animation from the beginning (any trigger). Resets the repeat count. */
  replay: () => void;
}

/** Trigger / timing props shared by every animated text variant. */
export interface TextAnimationProps {
  /** When to play. Each variant documents its default. */
  trigger?: TextTrigger;
  /** `trigger="manual"` only: true plays, false resets to the start state. */
  play?: boolean;
  /** `trigger="inView"` only: play the first time it enters the view and stay. Default true. */
  once?: boolean;
  /**
   * Play again after finishing: `true` forever, a number for that many extra plays. Repeats
   * pause while off screen or while the tab is hidden. Default false.
   */
  repeat?: boolean | number;
  /** Seconds between repeats. Default `duration.slow * 5` (2s). */
  repeatDelay?: number;
  /** Seconds before the animation starts. Default 0. */
  delay?: number;
  /** Called each time a play finishes (immediately with reduced motion). */
  onComplete?: () => void;
  /** Imperative handle: `handleRef.current?.replay()`. */
  handleRef?: React.Ref<TextAnimationHandle>;
}

/** Native props + `as` + `ref` for the root element. */
export type TextRootProps = Omit<React.HTMLAttributes<HTMLElement>, "children"> & {
  /** Rendered element. Each variant documents its default. */
  as?: TextTag;
  ref?: React.Ref<HTMLElement>;
};

/** Parts shared by the split variants: the screen-reader copy and the visible, aria-hidden layer. */
export type TextBaseSlot = "sr" | "content";

/** Non-finite or negative seconds -> fallback; clamped to `max`. */
export function toSeconds(value: number | undefined, fallback: number, max = 60) {
  if (value === undefined || !Number.isFinite(value) || value < 0) return fallback;
  return Math.min(value, max);
}

/** Longest total stagger spread, so long paragraphs don't take forever to reveal. */
const MAX_STAGGER_SPREAD = duration.slow * 5;

/** Per-unit stagger, shrunk when `units` would spread past MAX_STAGGER_SPREAD seconds. */
export function capStagger(stagger: number, units: number) {
  if (units <= 1) return stagger;
  return Math.min(stagger, MAX_STAGGER_SPREAD / (units - 1));
}

// Arabic, Syriac, Thaana, NKo, Indic scripts and Mongolian join or shape across characters, so
// wrapping each character in its own inline-block would break the glyphs.
const JOINING_SCRIPT = /[؀-߿ऀ-෿᠀-᢯]/;

/** True when per-character animation would break shaping; variants fall back to words. */
export function hasJoiningScript(text: string) {
  return JOINING_SCRIPT.test(text);
}

/** Polymorphic root: renders `as` (default span) with every prop passed through. */
export function TextRoot({
  as = "span",
  children,
  ...props
}: TextRootProps & { children?: React.ReactNode }) {
  return React.createElement(as, props, children);
}

/**
 * Visually hidden copy of the full text, read by screen readers once. `select-none` keeps it out
 * of copy/paste, so selecting the visible text yields the normal string exactly once.
 * Pass `live` to make it a polite live region (announces the whole phrase when it changes).
 */
export function TextSrOnly({
  children,
  live = false,
  className,
}: {
  children: React.ReactNode;
  live?: boolean;
  className?: string;
}) {
  return (
    <span
      data-slot="text-sr"
      aria-live={live ? "polite" : undefined}
      aria-atomic={live ? true : undefined}
      className={cn("sr-only select-none", className)}
    >
      {children}
    </span>
  );
}

/**
 * The visible layer: aria-hidden (the sr-only copy is the accessible text), an inline grid so a
 * reserve copy and the animated text can share one cell (`[grid-area:1/1]`) without layout shift.
 */
export function TextContent({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <span
      aria-hidden
      data-slot="text-content"
      className={cn("inline-grid max-w-full [&>*]:[grid-area:1/1]", className)}
    >
      {children}
    </span>
  );
}

/** Invisible copy that reserves the final size. Not selectable, not read. */
export function TextReserve({ children }: { children: React.ReactNode }) {
  return <span className="invisible select-none">{children}</span>;
}

/* Page visibility ---------------------------------------------------------------------------- */

function subscribeVisibility(callback: () => void) {
  document.addEventListener("visibilitychange", callback);
  return () => document.removeEventListener("visibilitychange", callback);
}
const getVisible = () => !document.hidden;
const getServerVisible = () => true;

/** False while the tab is hidden (visibilitychange). Use it to pause JS-driven loops. */
export function usePageVisible() {
  return React.useSyncExternalStore(subscribeVisibility, getVisible, getServerVisible);
}

/* Trigger handling --------------------------------------------------------------------------- */

const DEFAULT_REPEAT_DELAY = duration.slow * 5;

export interface UseTextAnimationOptions extends TextAnimationProps {
  trigger: TextTrigger;
  /** Consumer's `ref`, merged with the in-view observer. */
  ref?: React.Ref<HTMLElement>;
  /**
   * Total seconds of one play (delay included). When set, completion is detected with a timer;
   * otherwise the variant calls `complete()` itself.
   */
  totalDuration?: number;
  onPointerEnter?: React.PointerEventHandler<HTMLElement>;
  onFocus?: React.FocusEventHandler<HTMLElement>;
}

/**
 * Turns the shared trigger props into render state for a variant:
 * - `shown`: render the final/visible target (false = start state, e.g. before entering view)
 * - `instant`: show the final state without animating (reduced motion, or hover before a hover)
 * - `cycle`: increments on every replay / repeat; use it as a key or effect dependency
 * - `complete()`: call when a play finishes (unless `totalDuration` is given)
 * - `inView` / `pageVisible`: pause loops while false
 */
export function useTextAnimation({
  trigger,
  play,
  once = true,
  repeat = false,
  repeatDelay,
  onComplete,
  handleRef,
  ref,
  totalDuration,
  onPointerEnter,
  onFocus,
}: UseTextAnimationOptions) {
  const reduceMotion = Boolean(useReducedMotionConfig());
  const { ref: inViewRef, inView, node } = useInView<HTMLElement>({ threshold: 0.2 });
  const rootRef = useMergedRefs<HTMLElement>(inViewRef, ref);
  const pageVisible = usePageVisible();

  const [cycle, setCycle] = React.useState(0);
  const [completedCycle, setCompletedCycle] = React.useState(-1);
  const [replayed, setReplayed] = React.useState(false);
  const repeatsRef = React.useRef(0);
  const firedRef = React.useRef(-1);

  // "Seen" for once-only in-view reveals, derived during render.
  const [seen, setSeen] = React.useState(false);
  if (inView && !seen) setSeen(true);

  // A change of `play` hands control back to the prop (replay() only sticks until then).
  const [lastPlay, setLastPlay] = React.useState(play);
  if (lastPlay !== play) {
    setLastPlay(play);
    setReplayed(false);
  }

  const triggered =
    trigger === "inView"
      ? once
        ? seen || inView
        : inView
      : trigger === "manual"
        ? play === true || replayed
        : true;
  // Un-triggering (leaving the view with once=false, play -> false) starts a fresh cycle, so the
  // next trigger plays from the beginning in every variant.
  const [wasTriggered, setWasTriggered] = React.useState(triggered);
  if (wasTriggered !== triggered) {
    setWasTriggered(triggered);
    if (!triggered) setCycle((c) => c + 1);
  }
  const shown = reduceMotion || triggered;
  const idle = !reduceMotion && trigger === "hover" && cycle === 0;
  const instant = reduceMotion || idle;
  const done = idle || completedCycle === cycle;
  const state: TextState = !shown ? "idle" : done ? "complete" : "animating";

  const complete = React.useCallback(() => setCompletedCycle(cycle), [cycle]);

  const replay = React.useCallback(() => {
    repeatsRef.current = 0;
    setReplayed(true);
    setCycle((c) => c + 1);
  }, []);
  React.useImperativeHandle(handleRef, () => ({ replay }), [replay]);

  // Timer-based completion for variants with a known duration; with reduced motion every
  // variant completes at once (the final state is already shown).
  const autoDuration = reduceMotion ? 0 : totalDuration;
  React.useEffect(() => {
    if (autoDuration === undefined || !shown || idle || completedCycle === cycle) return;
    const ms = Math.max(0, autoDuration) * 1000;
    const timer = setTimeout(() => setCompletedCycle(cycle), ms);
    return () => clearTimeout(timer);
  }, [autoDuration, shown, idle, completedCycle, cycle]);

  // onComplete (once per cycle) + repeat scheduling (paused off screen / hidden tab).
  const fireComplete = React.useEffectEvent(() => onComplete?.());
  const gap = toSeconds(repeatDelay, DEFAULT_REPEAT_DELAY);
  const maxRepeats =
    repeat === true
      ? Infinity
      : typeof repeat === "number" && Number.isFinite(repeat)
        ? Math.max(0, Math.floor(repeat))
        : 0;
  React.useEffect(() => {
    if (!shown || idle || completedCycle !== cycle) return;
    if (firedRef.current !== cycle) {
      firedRef.current = cycle;
      fireComplete();
    }
    if (reduceMotion || !inView || !pageVisible || repeatsRef.current >= maxRepeats) return;
    const timer = setTimeout(() => {
      repeatsRef.current += 1;
      setCycle((c) => c + 1);
    }, gap * 1000);
    return () => clearTimeout(timer);
  }, [shown, idle, completedCycle, cycle, reduceMotion, inView, pageVisible, maxRepeats, gap]);

  // Hover / keyboard-focus replay. Doesn't interrupt a running play.
  const replayOnHover = () => {
    if (trigger !== "hover" || reduceMotion) return;
    if (cycle === 0 || completedCycle === cycle) setCycle((c) => c + 1);
  };

  return {
    rootRef,
    node,
    shown,
    instant,
    cycle,
    state,
    complete,
    replay,
    reduceMotion,
    inView,
    pageVisible,
    handlers: {
      onPointerEnter: composeEventHandlers(onPointerEnter, replayOnHover),
      onFocus: composeEventHandlers(onFocus, (event: React.FocusEvent<HTMLElement>) => {
        if (event.target instanceof Element && event.target.matches(":focus-visible")) {
          replayOnHover();
        }
      }),
    },
  };
}
