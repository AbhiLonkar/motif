import * as React from "react";
import { AnimatePresence, motion } from "motion/react";
import { cn } from "@/lib/utils";
import { duration as durations, ease } from "@/lib/motion";
import {
  TextContent,
  TextRoot,
  TextSrOnly,
  toSeconds,
  useTextAnimation,
  type SlotClassNames,
  type TextAnimationProps,
  type TextBaseSlot,
  type TextRootProps,
} from "./text";

export type RotatingWordsTextSlot = TextBaseSlot | "slot" | "word";

export type RotatingWordsTextProps = TextRootProps &
  TextAnimationProps & {
    /** Words (or short phrases) shown one at a time in the slot. */
    words: readonly string[];
    /** Fixed text before the slot, e.g. "Build". */
    before?: string;
    /** Fixed text after the slot. */
    after?: string;
    /** Seconds each word stays. Default `duration.slow * 5` (2s). */
    interval?: number;
    /** Seconds for the swap (slide + width). Default `duration.slow`. */
    duration?: number;
    /** Start over after the last word. Default true; false stops on the last word. */
    loop?: boolean;
    /**
     * Announce the whole sentence through a polite live region whenever the word changes.
     * Off by default (a rotating announcement every few seconds is noisy).
     */
    announce?: boolean;
    /** `sr`, `content`, `slot` (the width-animating box), `word` (the visible word). */
    classNames?: SlotClassNames<RotatingWordsTextSlot>;
  };

const INTERVAL = durations.slow * 5;

interface RotationState {
  /** Run identity (cycle + words); a mismatch means "back to the first word". */
  key: string;
  step: number;
}

/**
 * A fixed sentence with a rotating slot: "Build [faster | better | together]". The incoming word
 * slides up while the slot's width animates smoothly to fit it, so the text after the slot glides
 * instead of jumping. Word widths are measured (ResizeObserver), so it adapts to any font.
 * Rotation pauses while off screen or while the tab is hidden.
 *
 * Accessibility: a visually hidden copy holds the current sentence; the visible layer is
 * `aria-hidden`. No live region unless `announce`. Reduced motion swaps words instantly (no slide
 * or width animation).
 *
 * Defaults: `as="h2"`, `trigger="mount"`, `loop`.
 *
 * Slots (`classNames` / `data-slot`): `sr` (text-sr), `content` (text-content), `slot`
 * (rotating-words-text-slot), `word` (rotating-words-text-word). Root: `data-slot="text"`,
 * `data-state`, `data-index`.
 */
export function RotatingWordsText({
  words,
  before,
  after,
  interval,
  duration,
  loop = true,
  announce = false,
  as = "h2",
  delay,
  trigger = "mount",
  play,
  once,
  repeat,
  repeatDelay,
  onComplete,
  handleRef,
  className,
  classNames,
  ref,
  onPointerEnter,
  onFocus,
  ...props
}: RotatingWordsTextProps) {
  const count = words.length;
  const intervalMs = Math.max(toSeconds(interval, INTERVAL, 60), durations.fast) * 1000;
  const swap = toSeconds(duration, durations.slow, 5);
  const delayMs = toSeconds(delay, 0) * 1000;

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
    totalDuration: count <= 1 ? 0 : undefined,
  });
  const { complete } = anim;

  const wordsKey = words.join("␟");
  const runKey = `${anim.cycle}␟${wordsKey}`;
  const [state, setState] = React.useState<RotationState>({ key: runKey, step: 0 });
  const step = state.key === runKey ? state.step : 0;
  const index = count > 0 ? step % count : 0;
  const word = words[index] ?? "";

  const idle = anim.instant && !anim.reduceMotion;
  const rotating =
    anim.shown &&
    !idle &&
    anim.inView &&
    anim.pageVisible &&
    count > 1 &&
    (loop || step < count - 1);

  React.useEffect(() => {
    if (!rotating) return;
    const timer = setTimeout(
      () => {
        const next = step + 1;
        setState({ key: runKey, step: next });
        if (!loop && next >= count - 1) complete();
      },
      intervalMs + (step === 0 ? delayMs : 0),
    );
    return () => clearTimeout(timer);
  }, [rotating, runKey, step, count, loop, intervalMs, delayMs, complete]);

  // Measure every word's width so the slot can animate between exact sizes.
  const [measureEl, setMeasureEl] = React.useState<HTMLSpanElement | null>(null);
  const [widths, setWidths] = React.useState<number[]>([]);
  React.useEffect(() => {
    if (!measureEl || typeof ResizeObserver === "undefined") return;
    const read = () =>
      setWidths(Array.from(measureEl.children, (child) => child.getBoundingClientRect().width));
    const observer = new ResizeObserver(read);
    for (const child of Array.from(measureEl.children)) observer.observe(child);
    return () => observer.disconnect();
  }, [measureEl, wordsKey]);
  const width = widths[index];

  const animated = !anim.reduceMotion;
  const swapTransition = animated ? { duration: swap, ease: ease.out } : { duration: 0 };
  const sentence = [before, word, after].filter(Boolean).join(" ");

  return (
    <TextRoot
      as={as}
      {...props}
      ref={anim.rootRef}
      data-slot="text"
      data-state={anim.state}
      data-index={index}
      className={cn("max-w-full", className)}
      {...anim.handlers}
    >
      <TextSrOnly live={announce} className={classNames?.sr}>
        {sentence}
      </TextSrOnly>
      <TextContent className={classNames?.content}>
        <span>
          {before ? `${before} ` : null}
          <motion.span
            data-slot="rotating-words-text-slot"
            className={cn(
              "relative inline-block text-start whitespace-nowrap [clip-path:inset(0_-0.15em)]",
              classNames?.slot,
            )}
            initial={false}
            animate={width === undefined ? undefined : { width }}
            transition={swapTransition}
          >
            {/* In-flow copy: gives the slot its baseline and height. */}
            <span className="invisible select-none">{word || " "}</span>
            <AnimatePresence initial={false}>
              <motion.span
                key={`${runKey}␟${step}`}
                data-slot="rotating-words-text-word"
                className={cn("absolute inset-x-0 top-0", classNames?.word)}
                initial={animated ? { y: "100%", opacity: 0 } : false}
                animate={{ y: "0%", opacity: 1 }}
                exit={animated ? { y: "-100%", opacity: 0 } : { opacity: 0 }}
                transition={swapTransition}
              >
                {word}
              </motion.span>
            </AnimatePresence>
            {/* Measurer: every word at its natural width, zero height, never visible. */}
            <span
              ref={setMeasureEl}
              className="invisible absolute start-0 top-0 flex h-0 w-max flex-col items-start overflow-hidden select-none"
            >
              {words.map((w, i) => (
                <span key={i}>{w}</span>
              ))}
            </span>
          </motion.span>
          {after ? ` ${after}` : null}
        </span>
      </TextContent>
    </TextRoot>
  );
}
