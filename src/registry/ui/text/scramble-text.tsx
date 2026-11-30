import * as React from "react";
import { cn } from "@/lib/utils";
import { duration as durations } from "@/lib/motion";
import { countChars, splitText } from "@/lib/split-text";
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

export type ScrambleTextSlot = TextBaseSlot | "glyph";

export type ScrambleTextProps = TextRootProps &
  TextAnimationProps & {
    /** The final text. Read once by screen readers; copy/paste gives this exact string. */
    text: string;
    /** Glyphs to cycle through before each character settles. */
    charset?: string;
    /** Seconds until the last character settles (they settle in reading order). Default `duration.slow * 3`. */
    duration?: number;
    /** Use the monospace font with tabular digits (classic "decode" look). Default false. */
    mono?: boolean;
    /** `sr` (screen-reader copy), `content` (visible layer), `glyph` (a still-scrambling character). */
    classNames?: SlotClassNames<ScrambleTextSlot>;
  };

export const SCRAMBLE_CHARSET =
  "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789!<>-_/[]{}=+*^?";

const SETTLE = durations.slow * 3;
const FRAME_MS = (durations.fast / 3) * 1000;

interface ScrambleState {
  /** Run identity (cycle + text + charset); a mismatch means "not started". */
  key: string;
  settled: number;
  glyphs: string[];
}

/**
 * Characters cycle through random glyphs, then settle into the real text in reading order
 * (right to left in RTL), like a decoding display.
 *
 * No width jitter: every still-scrambling character is a cell sized by its final (invisible)
 * character, with the random glyph overlaid; settled characters are plain text again, so
 * kerning and shaping (Arabic) return as soon as a word settles. Randomness only runs in a timer,
 * never during render.
 *
 * Accessibility: full text in a visually hidden copy; the visible layer is `aria-hidden`. Reduced
 * motion shows the final text immediately.
 *
 * Defaults: `as="span"`, `trigger="inView"`, `once`.
 *
 * Slots (`classNames` / `data-slot`): `sr` (text-sr), `content` (text-content), `glyph`
 * (scramble-text-glyph). Root: `data-slot="text"`, `data-state`.
 */
export function ScrambleText({
  text,
  charset = SCRAMBLE_CHARSET,
  duration,
  mono = false,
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
  ref,
  onPointerEnter,
  onFocus,
  ...props
}: ScrambleTextProps) {
  const tokens = splitText(text);
  const total = countChars(tokens);
  const settleMs = Math.max(toSeconds(duration, SETTLE, 30) * 1000, FRAME_MS);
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
    totalDuration: total === 0 ? 0 : undefined,
  });
  const { complete } = anim;

  const runKey = `${anim.cycle}␟${charset}␟${text}`;
  const [state, setState] = React.useState<ScrambleState>({ key: "", settled: 0, glyphs: [] });
  const current = state.key === runKey ? state : null;
  const done = current !== null && current.settled >= total;
  const running = anim.shown && !anim.instant && !done && total > 0;

  React.useEffect(() => {
    if (!running) return;
    const pool = Array.from(charset.replace(/\s/g, ""));
    const pick = () => pool[Math.floor(Math.random() * pool.length)] ?? "";
    const startAt = performance.now() + delayMs;
    const tick = () => {
      const elapsed = performance.now() - startAt;
      if (elapsed < 0) return;
      const settled = Math.min(total, Math.floor((elapsed / settleMs) * total));
      const glyphs = Array.from({ length: total }, (_, i) => (i < settled ? "" : pick()));
      setState({ key: runKey, settled, glyphs });
      if (settled >= total) {
        clearInterval(interval);
        complete();
      }
    };
    const interval = setInterval(tick, FRAME_MS);
    return () => clearInterval(interval);
  }, [running, runKey, charset, total, settleMs, delayMs, complete]);

  const settledCount = anim.instant ? total : anim.shown && current ? current.settled : 0;

  return (
    <TextRoot
      as={as}
      {...props}
      ref={anim.rootRef}
      data-slot="text"
      data-state={anim.state}
      className={cn("max-w-full", mono && "font-mono tabular-nums", className)}
      {...anim.handlers}
    >
      <TextSrOnly className={classNames?.sr}>{text}</TextSrOnly>
      <TextContent className={classNames?.content}>
        <span>
          {tokens.map((token) => {
            if (token.type === "space") return token.text;
            const nodes: React.ReactNode[] = [];
            let buffer = "";
            for (const [i, char] of token.chars.entries()) {
              const index = token.charIndex + i;
              if (index < settledCount) {
                buffer += char;
                continue;
              }
              if (buffer) nodes.push(buffer);
              buffer = "";
              nodes.push(
                <span key={index} className="relative inline-block">
                  <span className="invisible">{char}</span>
                  <span
                    data-slot="scramble-text-glyph"
                    className={cn(
                      "absolute inset-0 text-center whitespace-nowrap opacity-70",
                      classNames?.glyph,
                    )}
                  >
                    {current?.glyphs[index] ?? ""}
                  </span>
                </span>,
              );
            }
            if (buffer) nodes.push(buffer);
            return (
              <span key={token.wordIndex} className="whitespace-nowrap">
                {nodes}
              </span>
            );
          })}
        </span>
      </TextContent>
    </TextRoot>
  );
}
