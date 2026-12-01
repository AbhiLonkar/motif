import * as React from "react";
import {
  animate,
  motion,
  useMotionTemplate,
  useMotionValue,
  useReducedMotionConfig,
} from "motion/react";
import { Eye, EyeOff } from "lucide-react";
import { cn } from "@/lib/utils";
import { composeEventHandlers, dataAttr, type SlotClassNames } from "@/lib/compose";
import { duration, ease } from "@/lib/motion";
import { useControllableState } from "@/lib/use-controllable-state";
import { useIsTouch } from "@/lib/use-media-query";

export type SpotlightRevealSlot = "base" | "layer" | "toggle";

export type SpotlightRevealProps = Omit<React.ComponentProps<"div">, "children"> & {
  /** The visible content. */
  children: React.ReactNode;
  /** The alternate content revealed under the spotlight (and fully by the toggle). */
  reveal: React.ReactNode;
  /** Controlled "fully revealed" state (the toggle). */
  revealed?: boolean;
  defaultRevealed?: boolean;
  onRevealedChange?: (revealed: boolean) => void;
  /** Visible text of the toggle button. Default "Reveal". */
  toggleLabel?: string;
  /** Turns the pointer spotlight off (the toggle keeps working). */
  disabled?: boolean;
  /** Class names for `base`, `layer` (the alternate content) and `toggle`. */
  classNames?: SlotClassNames<SpotlightRevealSlot>;
};

const FADE = { duration: duration.base, ease: ease.out };

/**
 * Reveals an alternate layer inside a circle that follows the pointer (a CSS `mask-image`
 * whose position is written by motion values, so moving never re-renders). Keyboard and
 * touch users get a real toggle button ("Reveal", `aria-pressed`) that shows the whole
 * alternate layer. While not revealed by the toggle, the alternate layer is `aria-hidden` and
 * `inert` (the peek is decorative); once revealed it is exposed and the base becomes
 * `aria-hidden` / `inert` instead. No spotlight on touch or while disabled; with reduced motion
 * it appears and disappears without a fade.
 *
 * CSS variables:
 * - `--spotlight-reveal-size`: spotlight radius (default 6rem)
 * - `--spotlight-reveal-softness`: width of the soft edge (default 1.5rem)
 *
 * Slots: root `data-slot="spotlight-reveal"` (`data-state="revealed|hidden"`), `base`
 * (`spotlight-reveal-base`), `layer` (`spotlight-reveal-layer`), `toggle`
 * (`spotlight-reveal-toggle`).
 */
export function SpotlightReveal({
  children,
  reveal,
  revealed: revealedProp,
  defaultRevealed = false,
  onRevealedChange,
  toggleLabel = "Reveal",
  disabled = false,
  className,
  classNames,
  onPointerMove,
  onPointerLeave,
  ...props
}: SpotlightRevealProps) {
  const [revealed, setRevealed] = useControllableState({
    value: revealedProp,
    defaultValue: defaultRevealed,
    onChange: onRevealedChange,
  });
  const reduceMotion = useReducedMotionConfig() ?? false;
  const isTouch = useIsTouch();
  const spotlightOff = disabled || isTouch || revealed;

  const x = useMotionValue(0);
  const y = useMotionValue(0);
  const opacity = useMotionValue(0);
  const maskImage = useMotionTemplate`radial-gradient(circle var(--spotlight-reveal-size) at ${x}px ${y}px, black calc(100% - var(--spotlight-reveal-softness)), transparent 100%)`;
  const shown = React.useRef(false);
  const fadeRef = React.useRef<ReturnType<typeof animate> | null>(null);

  const fade = React.useCallback(
    (visible: boolean) => {
      if (shown.current === visible) return;
      shown.current = visible;
      fadeRef.current?.stop();
      if (reduceMotion) opacity.jump(visible ? 1 : 0);
      else fadeRef.current = animate(opacity, visible ? 1 : 0, FADE);
    },
    [opacity, reduceMotion],
  );

  // Hide the peek as soon as the spotlight stops being allowed; stop any fade on unmount.
  React.useEffect(() => {
    if (spotlightOff) fade(false);
  }, [spotlightOff, fade]);
  React.useEffect(() => {
    const controls = fadeRef;
    return () => controls.current?.stop();
  }, []);

  return (
    <div
      data-slot="spotlight-reveal"
      data-state={revealed ? "revealed" : "hidden"}
      data-disabled={dataAttr(disabled)}
      className={cn(
        "relative isolate overflow-hidden [--spotlight-reveal-size:6rem] [--spotlight-reveal-softness:1.5rem]",
        className,
      )}
      {...props}
      onPointerMove={composeEventHandlers(
        onPointerMove,
        (event: React.PointerEvent<HTMLDivElement>) => {
          if (spotlightOff || event.pointerType === "touch") return;
          const rect = event.currentTarget.getBoundingClientRect();
          x.set(event.clientX - rect.left);
          y.set(event.clientY - rect.top);
          fade(true);
        },
      )}
      onPointerLeave={composeEventHandlers(onPointerLeave, () => fade(false))}
    >
      <div
        data-slot="spotlight-reveal-base"
        aria-hidden={revealed || undefined}
        inert={revealed}
        className={cn("h-full", classNames?.base)}
      >
        {children}
      </div>
      <motion.div
        data-slot="spotlight-reveal-layer"
        aria-hidden={!revealed || undefined}
        inert={!revealed}
        className={cn(
          "absolute inset-0 overflow-auto bg-background",
          !revealed && "pointer-events-none",
          classNames?.layer,
        )}
        style={revealed ? { opacity: 1 } : { maskImage, WebkitMaskImage: maskImage, opacity }}
      >
        {reveal}
      </motion.div>
      <button
        type="button"
        data-slot="spotlight-reveal-toggle"
        aria-pressed={revealed}
        onClick={() => setRevealed(!revealed)}
        className={cn(
          "absolute end-2 top-2 z-10 inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-md border border-border bg-background/90 px-2.5 text-xs font-medium text-foreground shadow-xs",
          "transition-colors duration-motion-fast hover:bg-accent hover:text-accent-foreground",
          "outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
          "[&_svg]:size-3.5 [&_svg]:shrink-0",
          classNames?.toggle,
        )}
      >
        {revealed ? <EyeOff aria-hidden /> : <Eye aria-hidden />}
        {toggleLabel}
      </button>
    </div>
  );
}
