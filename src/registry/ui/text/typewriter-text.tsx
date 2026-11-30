import * as React from "react";
import { motion } from "motion/react";
import { cn } from "@/lib/utils";
import { duration as durations } from "@/lib/motion";
import { splitText } from "@/lib/split-text";
import {
  TextContent,
  TextReserve,
  TextRoot,
  TextSrOnly,
  toSeconds,
  useTextAnimation,
  type SlotClassNames,
  type TextAnimationProps,
  type TextBaseSlot,
  type TextRootProps,
} from "./text";

export type TypewriterTextSlot = TextBaseSlot | "cursor";

export type TypewriterTextProps = TextRootProps &
  TextAnimationProps & {
    /**
     * One phrase, or several to cycle through (type, pause, delete, next). Changing it restarts
     * cleanly from the first phrase.
     */
    text: string | readonly string[];
    /** Show a blinking caret at the end of the typed text. Default true. */
    cursor?: boolean;
    /** Keep cycling (after the last phrase, start again). Default: true with 2+ phrases. */
    loop?: boolean;
    /** Seconds per typed character. Default `duration.fast / 3`. */
    typeSpeed?: number;
    /** Seconds per deleted character. Default `duration.fast / 6`. */
    deleteSpeed?: number;
    /** Seconds a finished phrase stays before deleting. Default `duration.slow * 5`. */
    pauseDuration?: number;
    /**
     * Announce each new phrase (whole phrase, never keystrokes) through a polite live region.
     * Off by default: screen readers read the current phrase when they reach it.
     */
    announce?: boolean;
    /** `sr` (screen-reader copy), `content` (visible layer), `cursor` (the caret bar). */
    classNames?: SlotClassNames<TypewriterTextSlot>;
  };

const TYPE_SPEED = durations.fast / 3;
const DELETE_SPEED = durations.fast / 6;
const PAUSE = durations.slow * 5;
const BLINK = durations.slow * 2.5;

type Phase = "typing" | "deleting" | "done";

interface TypeState {
  /** Run identity (cycle + phrases); a mismatch means "start over". */
  key: string;
  phrase: number;
  count: number;
  phase: Phase;
}

/**
 * Types text out character by character (grapheme clusters, so emoji and accents stay whole),
 * optionally cycling through several phrases. Pauses while off screen or while the tab is hidden.
 * The size of the longest phrase is reserved from the start, so nothing shifts while typing.
 *
 * Accessibility: screen readers get the full current phrase from a visually hidden copy, never
 * individual keystrokes; `announce` opts into a polite live region for phrase changes. The caret
 * is decorative and sits at the logical end of the text (left in RTL). Reduced motion shows whole
 * phrases without typing (and swaps them every `pauseDuration` when looping).
 *
 * Defaults: `as="span"`, `trigger="inView"`.
 *
 * Slots (`classNames` / `data-slot`): `sr` (text-sr), `content` (text-content), `cursor`
 * (typewriter-text-cursor). Root: `data-slot="text"`, `data-state`, `data-phrase` (index).
 */
export function TypewriterText({
  text,
  as = "span",
  cursor = true,
  loop,
  typeSpeed,
  deleteSpeed,
  pauseDuration,
  announce = false,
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
}: TypewriterTextProps) {
  const phrases: readonly string[] = typeof text === "string" ? [text] : text;
  const phraseCount = phrases.length;
  const looping = loop ?? phraseCount > 1;
  const typeMs = toSeconds(typeSpeed, TYPE_SPEED, 2) * 1000;
  const deleteMs = toSeconds(deleteSpeed, DELETE_SPEED, 2) * 1000;
  const pauseMs = toSeconds(pauseDuration, PAUSE) * 1000;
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
  });
  const { complete } = anim;

  const runKey = `${anim.cycle}␟${phrases.join("␟")}`;
  const [state, setState] = React.useState<TypeState>({
    key: runKey,
    phrase: 0,
    count: 0,
    phase: "typing",
  });
  // Derived reset: a new cycle or new phrases start over without an effect.
  const current: TypeState =
    state.key === runKey ? state : { key: runKey, phrase: 0, count: 0, phase: "typing" };
  const { phrase, count, phase } = current;

  const phraseText = phrases[phrase] ?? "";
  const graphemes = splitText(phraseText).flatMap((token) => token.chars);
  const length = graphemes.length;

  const live = anim.inView && anim.pageVisible;
  const typing = anim.shown && !anim.instant && live && phraseCount > 0;
  const rotateReduced = anim.reduceMotion && live && looping && phraseCount > 1;

  // Typing machine: one timer per step, re-armed on every state change.
  React.useEffect(() => {
    if (!typing || phase === "done") return;
    const at = (ms: number, next: Omit<TypeState, "key">) => {
      const timer = setTimeout(() => {
        setState({ key: runKey, ...next });
        if (next.phase === "done") complete();
      }, ms);
      return () => clearTimeout(timer);
    };
    if (phase === "typing") {
      if (count < length) {
        const first = phrase === 0 && count === 0;
        return at((first ? delayMs : 0) + typeMs, { phrase, count: count + 1, phase });
      }
      const last = phrase === phraseCount - 1;
      if (last && !looping) return at(0, { phrase, count, phase: "done" });
      return at(pauseMs, { phrase, count, phase: "deleting" });
    }
    if (phase === "deleting") {
      if (count > 0) return at(deleteMs, { phrase, count: count - 1, phase });
      return at(typeMs, { phrase: (phrase + 1) % phraseCount, count: 0, phase: "typing" });
    }
    return undefined;
  }, [
    typing,
    runKey,
    phrase,
    count,
    phase,
    length,
    phraseCount,
    looping,
    typeMs,
    deleteMs,
    pauseMs,
    delayMs,
    complete,
  ]);

  // Reduced motion + looping: swap whole phrases, no typing.
  React.useEffect(() => {
    if (!rotateReduced) return;
    const timer = setTimeout(
      () => setState({ key: runKey, phrase: (phrase + 1) % phraseCount, count: 0, phase }),
      pauseMs,
    );
    return () => clearTimeout(timer);
  }, [rotateReduced, runKey, phrase, phraseCount, phase, pauseMs]);

  const shownCount = anim.instant ? length : anim.shown ? count : 0;
  const typed = graphemes.slice(0, shownCount).join("");

  return (
    <TextRoot
      as={as}
      {...props}
      ref={anim.rootRef}
      data-slot="text"
      data-state={anim.state}
      data-phrase={phrase}
      className={cn("max-w-full", className)}
      {...anim.handlers}
    >
      <TextSrOnly live={announce} className={classNames?.sr}>
        {phraseText}
      </TextSrOnly>
      <TextContent className={cn("text-start", classNames?.content)}>
        {phrases.map((p, i) => (
          <TextReserve key={i}>{p || " "}</TextReserve>
        ))}
        <span>
          {typed}
          {cursor && (
            <span className="relative inline-block h-[1em] w-0 align-[-0.12em]">
              <motion.span
                data-slot="typewriter-text-cursor"
                className={cn(
                  "absolute inset-y-0 start-[0.06em] w-[0.08em] min-w-px rounded-full bg-current",
                  classNames?.cursor,
                )}
                animate={anim.reduceMotion ? { opacity: 1 } : { opacity: [1, 1, 0, 0] }}
                transition={
                  anim.reduceMotion
                    ? { duration: 0 }
                    : { duration: BLINK, times: [0, 0.5, 0.5, 1], repeat: Infinity }
                }
              />
            </span>
          )}
        </span>
      </TextContent>
    </TextRoot>
  );
}
