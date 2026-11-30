import { motion, type Variants } from "motion/react";
import { cn } from "@/lib/utils";
import { duration as durations, ease } from "@/lib/motion";
import { splitText } from "@/lib/split-text";
import {
  capStagger,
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

export type BlurInTextSlot = TextBaseSlot | "word";

export type BlurInTextProps = TextRootProps &
  TextAnimationProps & {
    /** The text. Read once by screen readers; copy/paste gives this exact string. */
    text: string;
    /** Seconds each word takes to sharpen. Default `duration.slow * 1.5`. */
    duration?: number;
    /** Seconds between words. Default `duration.fast / 2`; total spread capped at 2s. */
    stagger?: number;
    /** Starting blur radius in px (0–40). Default 8. */
    blur?: number;
    /** `sr` (screen-reader copy), `content` (visible layer), `word`. */
    classNames?: SlotClassNames<BlurInTextSlot>;
  };

const WORD_DURATION = durations.slow * 1.5;
const WORD_STAGGER = durations.fast / 2;
const DEFAULT_BLUR = 8;

interface WordTiming {
  delay: number;
  duration: number;
  blur: number;
}

const wordVariants: Variants = {
  hidden: ({ blur }: WordTiming) => ({
    opacity: 0,
    filter: `blur(${blur}px)`,
    transition: { duration: 0 },
  }),
  visible: ({ delay, duration }: WordTiming) => ({
    opacity: 1,
    filter: "blur(0px)",
    // Drop the filter afterwards so finished text doesn't keep a compositing layer.
    transitionEnd: { filter: "none" },
    transition: { delay, duration, ease: ease.out },
  }),
};

/**
 * Text sharpens word by word from a blur while fading in. Words never break across lines
 * (`splitText`), emoji stay whole, and the final layout is reserved from the start (only
 * opacity and filter animate).
 *
 * Accessibility: full text in a visually hidden copy, animated words `aria-hidden` with real text
 * and spaces, so copy/paste gives the normal string. Reduced motion shows the text immediately.
 *
 * Defaults: `as="p"`, `trigger="inView"`, `once`.
 *
 * Slots (`classNames` / `data-slot`): `sr` (text-sr), `content` (text-content), `word`
 * (blur-in-text-word). Root: `data-slot="text"`, `data-state`.
 */
export function BlurInText({
  text,
  as = "p",
  duration,
  stagger,
  blur,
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
  ref,
  onPointerEnter,
  onFocus,
  ...props
}: BlurInTextProps) {
  const tokens = splitText(text);
  const words = tokens.filter((t) => t.type === "word").length;
  const wordDuration = toSeconds(duration, WORD_DURATION, 10);
  const gap = capStagger(toSeconds(stagger, WORD_STAGGER, 2), words);
  const start = toSeconds(delay, 0);
  const radius = Math.min(toSeconds(blur, DEFAULT_BLUR), 40);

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
    totalDuration: start + wordDuration + gap * Math.max(0, words - 1),
  });

  return (
    <TextRoot
      as={as}
      {...props}
      ref={anim.rootRef}
      data-slot="text"
      data-state={anim.state}
      className={cn("max-w-full", className)}
      {...anim.handlers}
    >
      <TextSrOnly className={classNames?.sr}>{text}</TextSrOnly>
      <TextContent className={classNames?.content}>
        <span key={anim.cycle}>
          {tokens.map((token) =>
            token.type === "space" ? (
              token.text
            ) : (
              <motion.span
                key={token.wordIndex}
                data-slot="blur-in-text-word"
                className={cn("inline-block whitespace-nowrap", classNames?.word)}
                custom={
                  {
                    delay: start + token.wordIndex * gap,
                    duration: wordDuration,
                    blur: radius,
                  } satisfies WordTiming
                }
                variants={wordVariants}
                initial={anim.instant ? false : "hidden"}
                animate={anim.shown ? "visible" : "hidden"}
              >
                {token.text}
              </motion.span>
            ),
          )}
        </span>
      </TextContent>
    </TextRoot>
  );
}
