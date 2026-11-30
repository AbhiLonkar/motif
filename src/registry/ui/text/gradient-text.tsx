import * as React from "react";
import { animate, type AnimationPlaybackControls } from "motion/react";
import { cn } from "@/lib/utils";
import { duration as durations } from "@/lib/motion";
import {
  TextRoot,
  toSeconds,
  useTextAnimation,
  type TextAnimationProps,
  type TextRootProps,
} from "./text";

export type GradientTextProps = TextRootProps &
  TextAnimationProps & {
    /** Content to fill with the gradient. Plain text stays plain (no splitting needed). */
    children?: React.ReactNode;
    /** Seconds per sweep. Default `duration.slow * 10` (4s). */
    duration?: number;
  };

const SWEEP = durations.slow * 10;

/**
 * Text filled with a gradient (primary → accent-foreground → primary) that sweeps continuously
 * along the reading direction (right to left in RTL). Pauses while off screen or while the tab
 * is hidden.
 *
 * Unlike the other variants, `repeat` defaults to `true` (loop forever); a number gives that many
 * extra sweeps, `false` a single sweep. `trigger="hover"` plays one sweep per hover.
 *
 * Fallback: where `background-clip: text` is unsupported, the text is a solid
 * `--gradient-text-from` colour (checked with `@supports`). Both default stops are text tokens
 * that pass AA on the background in light and dark themes. Reduced motion: static gradient.
 *
 * CSS variables:
 * - `--gradient-text-from`: outer stop and fallback colour (default `var(--color-primary)`)
 * - `--gradient-text-via`: middle stop (default `var(--color-accent-foreground)`)
 *
 * Defaults: `as="span"`, `trigger="mount"`. On a block element (`as="h2"`) the gradient spans
 * the element's width; add `w-fit` to fit it to the text. Root: `data-slot="text"`, `data-state`.
 */
export function GradientText({
  children,
  as = "span",
  duration,
  delay,
  trigger = "mount",
  play,
  once,
  repeat = true,
  repeatDelay,
  onComplete,
  handleRef,
  className,
  ref,
  onPointerEnter,
  onFocus,
  ...props
}: GradientTextProps) {
  const sweep = toSeconds(duration, SWEEP, 120) || SWEEP;
  const start = toSeconds(delay, 0);
  const gap = toSeconds(repeatDelay, 0);
  const anim = useTextAnimation({
    trigger,
    play,
    once,
    repeat: false, // repeats are native to the sweep animation below
    onComplete,
    handleRef,
    ref,
    onPointerEnter,
    onFocus,
  });
  const { node, shown, instant, cycle, complete } = anim;
  const sweeps =
    trigger === "hover"
      ? 0
      : repeat === true
        ? Infinity
        : typeof repeat === "number" && Number.isFinite(repeat)
          ? Math.max(0, Math.floor(repeat))
          : 0;

  const controlsRef = React.useRef<AnimationPlaybackControls | null>(null);

  React.useEffect(() => {
    if (!node || !shown || instant) return;
    let active = true;
    const controls = animate(
      node,
      { "--gradient-text-position": ["0%", "200%"] },
      { duration: sweep, delay: start, ease: "linear", repeat: sweeps, repeatDelay: gap },
    );
    controlsRef.current = controls;
    void controls.then(() => {
      if (active) complete();
    });
    return () => {
      active = false;
      controls.stop();
      controlsRef.current = null;
    };
  }, [node, shown, instant, cycle, sweep, start, sweeps, gap, complete]);

  // Pause off screen / hidden tab; resume where it left off.
  const running = anim.inView && anim.pageVisible;
  React.useEffect(() => {
    const controls = controlsRef.current;
    if (!controls) return;
    if (running) controls.play();
    else controls.pause();
  }, [running, node, shown, instant, cycle, sweep, start, sweeps, gap]);

  return (
    <TextRoot
      as={as}
      {...props}
      ref={anim.rootRef}
      data-slot="text"
      data-state={anim.state}
      className={cn(
        "[--gradient-text-from:var(--color-primary)] [--gradient-text-position:0%] [--gradient-text-via:var(--color-accent-foreground)]",
        // Solid fallback; the gradient only applies where text clipping is supported.
        "max-w-full box-decoration-clone text-(--gradient-text-from)",
        "[background-size:200%_100%] [background-position:calc(200%_-_var(--gradient-text-position))_50%] rtl:[background-position:var(--gradient-text-position)_50%]",
        "[@supports((background-clip:text)_or_(-webkit-background-clip:text))]:[background-image:linear-gradient(to_right,var(--gradient-text-from),var(--gradient-text-via),var(--gradient-text-from))]",
        "[@supports((background-clip:text)_or_(-webkit-background-clip:text))]:[-webkit-background-clip:text]",
        "[@supports((background-clip:text)_or_(-webkit-background-clip:text))]:[background-clip:text]",
        "[@supports((background-clip:text)_or_(-webkit-background-clip:text))]:text-transparent",
        className,
      )}
      {...anim.handlers}
    >
      {children}
    </TextRoot>
  );
}
