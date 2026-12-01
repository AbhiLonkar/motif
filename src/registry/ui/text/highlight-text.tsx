import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";
import { duration as durations } from "@/lib/motion";
import {
  TextRoot,
  toSeconds,
  useTextAnimation,
  type SlotClassNames,
  type TextAnimationProps,
  type TextRootProps,
} from "./text";

/** Root-level defaults for the highlight's CSS variables, per visual variant. */
export const highlightTextVariants = cva("max-w-full", {
  variants: {
    variant: {
      marker:
        "[--highlight-color:color-mix(in_oklab,var(--color-primary)_28%,transparent)] [--highlight-height:100%] [--highlight-inset:0.15em]",
      underline:
        "[--highlight-color:var(--color-primary)] [--highlight-height:0.12em] [--highlight-inset:0em]",
    },
  },
  defaultVariants: { variant: "marker" },
});

export type HighlightTextVariant = NonNullable<
  VariantProps<typeof highlightTextVariants>["variant"]
>;

export type HighlightTextProps = TextRootProps &
  TextAnimationProps & {
    /** The highlighted phrase. Any inline content; wraps across lines. */
    children?: React.ReactNode;
    /** `marker` (soft highlighter behind the text) or `underline` (thin bar). Default marker. */
    variant?: HighlightTextVariant | null;
    /** Seconds to draw. Default `duration.slow * 2`. */
    duration?: number;
    /** `mark` (the element that carries the highlight). */
    classNames?: SlotClassNames<"mark">;
  };

const DRAW = durations.slow * 2;
const FRAME = durations.fast / 4; // allowance for the two-frame arm before the transition starts

/**
 * A marker highlight or underline drawn behind a phrase, from the start of the line (right in
 * RTL), when it comes into view. Works across line wraps: each line fragment draws its own
 * highlight (`box-decoration-break: clone`, animating `background-size`). Text and copy/paste are
 * untouched, so no screen-reader copy is needed.
 *
 * CSS variables (set on the root; override with `className="[--highlight-color:…]"` or `style`):
 * - `--highlight-color`: marker 28% primary, underline primary
 * - `--highlight-height`: marker `100%`, underline `0.12em`
 * - `--highlight-inset`: horizontal padding that extends past the text (marker `0.15em`)
 *
 * Defaults: `as="span"`, `trigger="inView"`, `once`. Reduced motion: drawn immediately.
 *
 * Slots (`classNames` / `data-slot`): `mark` (highlight-text-mark). Root: `data-slot="text"`,
 * `data-state`, `data-variant`.
 */
export function HighlightText({
  children,
  variant,
  duration,
  as = "span",
  delay,
  trigger = "inView",
  play,
  once,
  repeat,
  repeatDelay,
  onComplete,
  handleRef,
  className,
  classNames,
  style,
  ref,
  onPointerEnter,
  onFocus,
  ...props
}: HighlightTextProps) {
  const draw = toSeconds(duration, DRAW, 10);
  const wait = toSeconds(delay, 0);
  const anim = useTextAnimation({
    trigger,
    play,
    once,
    repeat,
    repeatDelay,
    onComplete,
    handleRef,
    ref,
    onPointerEnter,
    onFocus,
    totalDuration: wait + draw + FRAME,
  });
  const { shown, instant, cycle } = anim;

  // Arm the transition two frames after (re)starting, so it always draws from 0%.
  const [armedCycle, setArmedCycle] = React.useState(-1);
  React.useEffect(() => {
    if (!shown || instant || armedCycle === cycle) return;
    let second = 0;
    const first = requestAnimationFrame(() => {
      second = requestAnimationFrame(() => setArmedCycle(cycle));
    });
    return () => {
      cancelAnimationFrame(first);
      cancelAnimationFrame(second);
    };
  }, [shown, instant, cycle, armedCycle]);
  const drawn = shown && (instant || armedCycle === cycle);
  const animating = drawn && !instant;

  return (
    <TextRoot
      as={as}
      {...props}
      ref={anim.rootRef}
      data-slot="text"
      data-state={anim.state}
      data-variant={variant ?? "marker"}
      className={cn(highlightTextVariants({ variant }), className)}
      style={style}
      {...anim.handlers}
    >
      <span
        data-slot="highlight-text-mark"
        className={cn(
          "rounded-xs box-decoration-clone bg-no-repeat",
          "mx-[calc(var(--highlight-inset)*-1)] px-(--highlight-inset)",
          "[background-image:linear-gradient(var(--highlight-color),var(--highlight-color))]",
          "[background-position:0_100%] rtl:[background-position:100%_100%]",
          drawn
            ? "[background-size:100%_var(--highlight-height)]"
            : "[background-size:0%_var(--highlight-height)]",
          animating ? "transition-[background-size] ease-motion-out" : "transition-none",
          classNames?.mark,
        )}
        style={
          animating ? { transitionDuration: `${draw}s`, transitionDelay: `${wait}s` } : undefined
        }
      >
        {children}
      </span>
    </TextRoot>
  );
}
