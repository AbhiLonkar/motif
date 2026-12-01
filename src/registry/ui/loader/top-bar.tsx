import * as React from "react";
import { useReducedMotionConfig } from "motion/react";
import { cn } from "@/lib/utils";
import { dataAttr, type SlotClassNames } from "@/lib/compose";
import { duration } from "@/lib/motion";

/* -------------------------------------------------------------------------------------------------
 * Timings (derived from the motion tokens)
 * -----------------------------------------------------------------------------------------------*/

/** How often the bar creeps forward while loading. */
const TRICKLE_MS = duration.slow * 2 * 1000;
/** Time for the bar to finish filling to 100% before it fades. */
const COMPLETE_MS = duration.slow * 1000;
/** Fade-out time; matches `duration-motion-slow` on the bar. */
const FADE_MS = duration.slow * 1000;
/** Where the bar starts, and the ceiling the trickle approaches but never reaches. */
const START = 0.08;
const TRICKLE_CEILING = 0.94;
/** Share of the remaining distance (to the ceiling) covered per trickle step. */
const TRICKLE_RATE = 0.12;

type TopBarPhase = "idle" | "pending" | "loading" | "completing" | "fading";

interface TopBarState {
  phase: TopBarPhase;
  /** 0–1, drives the indicator's scaleX. */
  progress: number;
}

const IDLE: TopBarState = { phase: "idle", progress: 0 };

/* -------------------------------------------------------------------------------------------------
 * Context
 * -----------------------------------------------------------------------------------------------*/

export interface TopBarApi {
  /** Begin a unit of work. Calls nest: the bar stays until every `start` has a matching `done`. */
  start: () => void;
  /** Finish one unit of work. The last one fills the bar to 100% and fades it. Extra calls are ignored. */
  done: () => void;
  /** Drop every pending unit of work and hide the bar immediately. */
  reset: () => void;
  /** True between the first `start` and the last `done` (including the `delay` wait). */
  isLoading: boolean;
}

const TopBarContext = React.createContext<TopBarApi | null>(null);

/**
 * Start / finish the nearest TopBarProvider's bar. Overlapping work is reference counted:
 *
 * @example
 * const bar = useTopBar();
 * async function load() {
 *   bar.start();
 *   try { await fetchPage(); } finally { bar.done(); }
 * }
 */
export function useTopBar(): TopBarApi {
  const ctx = React.useContext(TopBarContext);
  if (!ctx) throw new Error("useTopBar must be used inside a <TopBarProvider>.");
  return ctx;
}

/* -------------------------------------------------------------------------------------------------
 * Provider
 * -----------------------------------------------------------------------------------------------*/

export type TopBarSlot = "indicator";

export type TopBarProviderProps = {
  children?: React.ReactNode;
  /**
   * `fixed` (default) pins the bar to the top of the viewport (route / page loading).
   * `absolute` pins it to the nearest positioned ancestor, so wrap the provider in a
   * `relative` container to scope it to a panel.
   */
  position?: "fixed" | "absolute";
  /** Don't show the bar unless the work lasts this long (ms). Fast loads never flash. Default 0. */
  delay?: number;
  /** Accessible name of the bar and the text announced when loading starts. Default "Loading". */
  label?: string;
  /** Class name for the bar's container (position, height, z-index…). */
  className?: string;
  /** Class name for the moving `indicator`. */
  classNames?: SlotClassNames<TopBarSlot>;
  style?: React.CSSProperties;
};

interface TopBarEngine {
  /** Outstanding `start` calls without a matching `done`. */
  count: number;
  /** Whether the bar is (or is fading) on screen, as opposed to idle / waiting for `delay`. */
  shown: boolean;
  trickle: number | undefined;
  /** The single pending timeout: delay, complete or fade (they never overlap). */
  timer: number | undefined;
}

function stopEngine(engine: TopBarEngine) {
  if (engine.timer !== undefined) window.clearTimeout(engine.timer);
  if (engine.trickle !== undefined) window.clearInterval(engine.trickle);
  engine.timer = undefined;
  engine.trickle = undefined;
}

/**
 * Page-level loading bar (route progress). Renders its children plus a thin bar, and provides
 * `useTopBar()` → `{ start, done, reset, isLoading }` to everything inside.
 *
 * - **Overlapping work** is reference counted; `done()` without a pending `start()` is ignored.
 * - **Trickle:** the bar creeps toward 94% while work is pending (paused while the tab is
 *   hidden), then the last `done()` fills it to 100% and fades it out.
 * - **Independent instances:** all state lives in the provider (no module state), so several
 *   providers (e.g. one per panel with `position="absolute"`) never interfere.
 * - **Accessibility:** while visible the bar is a `role="progressbar"` (indeterminate: the
 *   trickle is an estimate, not real progress) and a polite live region announces `label`.
 * - **Reduced motion:** no growth animation; the bar jumps between steps and still fades.
 * - Every timer is cleared on `reset()` and on unmount.
 *
 * CSS variables: `--top-bar-color` (default `var(--color-primary)`), `--top-bar-height`
 * (default 3px).
 */
export function TopBarProvider({
  children,
  position = "fixed",
  delay = 0,
  label = "Loading",
  className,
  classNames,
  style,
}: TopBarProviderProps) {
  const reduceMotion = useReducedMotionConfig() ?? false;
  const [bar, setBar] = React.useState<TopBarState>(IDLE);
  const engine = React.useRef<TopBarEngine>({
    count: 0,
    shown: false,
    trickle: undefined,
    timer: undefined,
  });
  const delayMs = Number.isFinite(delay) && delay > 0 ? delay : 0;

  const actions = React.useMemo(() => {
    const clearTimer = () => {
      const e = engine.current;
      if (e.timer !== undefined) window.clearTimeout(e.timer);
      e.timer = undefined;
    };

    const stopTrickle = () => {
      const e = engine.current;
      if (e.trickle !== undefined) window.clearInterval(e.trickle);
      e.trickle = undefined;
    };

    const show = () => {
      const e = engine.current;
      e.shown = true;
      setBar({ phase: "loading", progress: START });
      stopTrickle();
      e.trickle = window.setInterval(() => {
        // JS-driven, so it pauses while the tab is hidden.
        if (document.hidden) return;
        setBar((prev) =>
          prev.phase === "loading"
            ? {
                phase: "loading",
                progress: prev.progress + (TRICKLE_CEILING - prev.progress) * TRICKLE_RATE,
              }
            : prev,
        );
      }, TRICKLE_MS);
    };

    const start = () => {
      const e = engine.current;
      e.count += 1;
      if (e.count > 1) return;
      clearTimer();
      if (!e.shown && delayMs > 0) {
        setBar({ phase: "pending", progress: 0 });
        e.timer = window.setTimeout(() => {
          e.timer = undefined;
          show();
        }, delayMs);
        return;
      }
      // First start, or a new start while the previous run is still completing / fading.
      show();
    };

    const done = () => {
      const e = engine.current;
      if (e.count === 0) return;
      e.count -= 1;
      if (e.count > 0) return;
      clearTimer();
      stopTrickle();
      if (!e.shown) {
        // Finished inside the delay: the bar never appeared.
        setBar(IDLE);
        return;
      }
      setBar({ phase: "completing", progress: 1 });
      e.timer = window.setTimeout(() => {
        setBar({ phase: "fading", progress: 1 });
        e.timer = window.setTimeout(() => {
          e.timer = undefined;
          e.shown = false;
          setBar(IDLE);
        }, FADE_MS);
      }, COMPLETE_MS);
    };

    const reset = () => {
      const e = engine.current;
      stopEngine(e);
      e.count = 0;
      e.shown = false;
      setBar(IDLE);
    };

    return { start, done, reset };
  }, [delayMs]);

  // Clear every timer on unmount.
  React.useEffect(() => {
    const e = engine.current;
    return () => {
      stopEngine(e);
      e.count = 0;
      e.shown = false;
    };
  }, []);

  const isLoading = bar.phase === "pending" || bar.phase === "loading";
  const api = React.useMemo<TopBarApi>(() => ({ ...actions, isLoading }), [actions, isLoading]);

  const active = bar.phase === "loading" || bar.phase === "completing";

  return (
    <TopBarContext value={api}>
      {children}
      <div
        role={active ? "progressbar" : undefined}
        aria-label={active ? label : undefined}
        aria-hidden={active ? undefined : true}
        data-slot="top-bar"
        data-state={bar.phase}
        data-reduced-motion={dataAttr(reduceMotion)}
        className={cn(
          "[--top-bar-color:var(--color-primary)] [--top-bar-height:3px]",
          "pointer-events-none inset-x-0 top-0 z-50 h-(--top-bar-height) overflow-hidden",
          position === "fixed" ? "fixed" : "absolute",
          "transition-opacity duration-motion-slow ease-motion-out",
          active ? "opacity-100" : "opacity-0",
          className,
        )}
        style={style}
      >
        <div
          data-slot="top-bar-indicator"
          className={cn(
            "h-full w-full origin-left bg-(--top-bar-color) rtl:origin-right",
            !reduceMotion &&
              bar.phase !== "idle" &&
              "transition-[scale] duration-motion-slow ease-motion-out",
            classNames?.indicator,
          )}
          style={{ scale: `${bar.progress} 1` }}
        />
      </div>
      <span role="status" aria-live="polite" className="sr-only">
        {active ? label : ""}
      </span>
    </TopBarContext>
  );
}
