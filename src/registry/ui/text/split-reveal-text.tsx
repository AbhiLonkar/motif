import { motion, type Variants } from "motion/react";
import { cn } from "@/lib/utils";
import { duration as durations, ease } from "@/lib/motion";
import { countChars, splitText } from "@/lib/split-text";
import {
  capStagger,
  hasJoiningScript,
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

export type SplitRevealTextSlot = TextBaseSlot | "word" | "char";

export type SplitRevealTextProps = TextRootProps &
  TextAnimationProps & {
    /** The text. Read once by screen readers; copy/paste gives this exact string. */
    text: string;
    /**
     * Animate whole words or single characters (grapheme clusters, so emoji stay intact).
     * Text in joining scripts (Arabic, Indic…) always animates by word. Default "words".
     */
    mode?: "words" | "chars";
    /** Seconds each word / char takes to rise in. Default `duration.slow`. */
    duration?: number;
    /**
     * Seconds between units. Default `duration.fast / 2` (words) or `/ 6` (chars). The total
     * spread is capped at 2s so long text stays quick.
     */
    stagger?: number;
    /** `sr` (screen-reader copy), `content` (visible layer), `word`, `char`. */
    classNames?: SlotClassNames<SplitRevealTextSlot>;
  };

const WORD_STAGGER = durations.fast / 2;
const CHAR_STAGGER = durations.fast / 6;

interface UnitTiming {
  delay: number;
  duration: number;
}

const unitVariants: Variants = {
  hidden: { opacity: 0, y: "0.4em", transition: { duration: 0 } },
  visible: ({ delay, duration }: UnitTiming) => ({
    opacity: 1,
    y: 0,
    transition: { delay, duration, ease: ease.out },
  }),
};

/**
 * Words or characters rise and fade in with a stagger. Built on `splitText`, so words never
 * break across lines and emoji / combining marks stay whole.
 *
 * Accessibility: the full text is in a visually hidden copy (read once); the animated spans are
 * `aria-hidden` and contain real text nodes with real spaces, so selection and copy give the
 * normal string. Only transform / opacity animate, so the final layout is reserved from the start.
 * Reduced motion shows the text immediately.
 *
 * Defaults: `as="h2"`, `trigger="inView"`, `once`.
 *
 * Slots (`classNames` / `data-slot`): `sr` (text-sr), `content` (text-content), `word`
 * (split-reveal-text-word), `char` (split-reveal-text-char). Root: `data-slot="text"`,
 * `data-state="idle|animating|complete"`.
 *
 * @example
 * <SplitRevealText as="h1" text="Ship interfaces that feel alive" mode="chars" />
 */
export function SplitRevealText({
  text,
  mode = "words",
  as = "h2",
  duration,
  stagger,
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
}: SplitRevealTextProps) {
  const tokens = splitText(text);
  const byChar = mode === "chars" && !hasJoiningScript(text);
  const units = byChar ? countChars(tokens) : tokens.filter((t) => t.type === "word").length;
  const unitDuration = toSeconds(duration, durations.slow, 10);
  const gap = capStagger(toSeconds(stagger, byChar ? CHAR_STAGGER : WORD_STAGGER, 2), units);
  const start = toSeconds(delay, 0);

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
    totalDuration: start + unitDuration + gap * Math.max(0, units - 1),
  });

  const unitProps = (index: number) => ({
    custom: { delay: start + index * gap, duration: unitDuration } satisfies UnitTiming,
    variants: unitVariants,
    initial: anim.instant ? (false as const) : "hidden",
    animate: anim.shown ? "visible" : "hidden",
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
          {tokens.map((token) => {
            if (token.type === "space") return token.text;
            if (!byChar) {
              return (
                <motion.span
                  key={`w${token.wordIndex}`}
                  data-slot="split-reveal-text-word"
                  className={cn("inline-block whitespace-nowrap", classNames?.word)}
                  {...unitProps(token.wordIndex)}
                >
                  {token.text}
                </motion.span>
              );
            }
            return (
              <span
                key={`w${token.wordIndex}`}
                data-slot="split-reveal-text-word"
                className={cn("inline-block whitespace-nowrap", classNames?.word)}
              >
                {token.chars.map((char, i) => (
                  <motion.span
                    key={i}
                    data-slot="split-reveal-text-char"
                    className={cn("inline-block", classNames?.char)}
                    {...unitProps(token.charIndex + i)}
                  >
                    {char}
                  </motion.span>
                ))}
              </span>
            );
          })}
        </span>
      </TextContent>
    </TextRoot>
  );
}
