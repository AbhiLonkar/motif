import * as React from "react";
import { animate, motion, useMotionValue, useTransform } from "motion/react";
import { cn } from "@/lib/utils";
import { duration as durations, ease } from "@/lib/motion";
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

export type NumberTickerTextProps = TextRootProps &
  TextAnimationProps & {
    /** Target number. NaN / ±Infinity render `fallback` instead. */
    value: number;
    /** Starting number for each play. Non-finite falls back to 0. Default 0. */
    from?: number;
    /** BCP 47 locale for Intl.NumberFormat, e.g. "de-DE". Default: the user's locale. */
    locale?: string;
    /**
     * Intl.NumberFormat options: currency (`{ style: "currency", currency: "EUR" }`), percent,
     * compact (`{ notation: "compact" }`), units, signDisplay… Invalid options fall back to a plain
     * number instead of throwing.
     */
    format?: Intl.NumberFormatOptions;
    /**
     * Fixed fraction digits (0–20) for every frame. Default: taken from `format`, else from the
     * number of decimals in `value`, so "1,234" never flickers through "1,233.871".
     */
    decimals?: number;
    /** Shown (and read) when `value` isn't finite. Default "—". */
    fallback?: string;
    /** Seconds per count. Default `duration.slow * 4`. */
    duration?: number;
    /** `sr` (screen-reader copy), `content` (visible layer). */
    classNames?: SlotClassNames<TextBaseSlot>;
  };

const COUNT = durations.slow * 4;

function decimalsOf(value: number) {
  if (!Number.isFinite(value)) return 0;
  const [mantissa = "", exponent] = String(value).split("e");
  const fraction = mantissa.split(".")[1]?.length ?? 0;
  const shift = exponent === undefined ? 0 : -Number(exponent);
  return Math.min(20, Math.max(0, fraction + shift));
}

function createFormatter(locale: string | undefined, optionsKey: string, digits?: number) {
  const options = JSON.parse(optionsKey) as Intl.NumberFormatOptions;
  const merged: Intl.NumberFormatOptions =
    digits === undefined
      ? options
      : { ...options, minimumFractionDigits: digits, maximumFractionDigits: digits };
  try {
    return new Intl.NumberFormat(locale, merged);
  } catch {
    try {
      return new Intl.NumberFormat(locale);
    } catch {
      return new Intl.NumberFormat();
    }
  }
}

/** True when the options already decide fraction digits (currency, percent, compact…). */
function formatOwnsDigits(format: Intl.NumberFormatOptions | undefined) {
  if (!format) return false;
  return (
    format.minimumFractionDigits !== undefined ||
    format.maximumFractionDigits !== undefined ||
    format.maximumSignificantDigits !== undefined ||
    format.style === "currency" ||
    format.style === "percent" ||
    format.notation === "compact"
  );
}

/**
 * Counts up (or down) to `value`, formatted with Intl.NumberFormat on every frame (locale,
 * currency, percent, compact, decimals). When `value` changes mid-count it continues from the
 * number currently shown. Negative numbers work; non-finite input shows `fallback`.
 *
 * No layout shift: digits are tabular, and invisible copies of the start, previous and target
 * values reserve the widest size in the same grid cell (aligned to the end).
 * Frames update a motion value, not React state, so counting doesn't re-render.
 *
 * Accessibility: screen readers get the formatted target value from a visually hidden copy, never
 * the intermediate frames. Reduced motion shows the target immediately.
 *
 * Defaults: `as="span"`, `trigger="inView"`, `once`.
 *
 * Slots (`classNames` / `data-slot`): `sr` (text-sr), `content` (text-content). Root:
 * `data-slot="text"`, `data-state`, `data-invalid` when the value isn't finite.
 */
export function NumberTickerText({
  value,
  from = 0,
  locale,
  format,
  decimals,
  fallback = "—",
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
  ref,
  onPointerEnter,
  onFocus,
  ...props
}: NumberTickerTextProps) {
  const finite = Number.isFinite(value);
  const start = Number.isFinite(from) ? from : 0;
  const seconds = toSeconds(duration, COUNT, 30);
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
    totalDuration: finite ? undefined : 0,
  });
  const { shown, instant, cycle, complete } = anim;

  const digits =
    decimals !== undefined && Number.isFinite(decimals)
      ? Math.min(20, Math.max(0, Math.floor(decimals)))
      : formatOwnsDigits(format)
        ? undefined
        : Math.max(decimalsOf(value), decimalsOf(start));
  const optionsKey = JSON.stringify(format ?? {});
  const formatter = React.useMemo(
    () => createFormatter(locale, optionsKey, digits),
    [locale, optionsKey, digits],
  );

  const count = useMotionValue(instant && finite ? value : start);
  const text = useTransform(count, (latest) => formatter.format(latest));

  // Previous target (derived during render) so its width stays reserved while counting away.
  const [lastValue, setLastValue] = React.useState(value);
  const [previousValue, setPreviousValue] = React.useState<number | null>(null);
  if (!Object.is(lastValue, value)) {
    setPreviousValue(lastValue);
    setLastValue(value);
  }

  const lastCycle = React.useRef(-1);
  React.useEffect(() => {
    if (!finite) return;
    const newCycle = lastCycle.current !== cycle;
    lastCycle.current = cycle;
    if (!shown) {
      count.jump(start);
      return;
    }
    if (instant) {
      count.jump(value);
      return;
    }
    // A new play starts from `from`; a new value mid-count continues from what's shown.
    if (newCycle) count.jump(start);
    const controls = animate(count, value, {
      duration: seconds,
      delay: wait,
      ease: ease.out,
      onComplete: complete,
    });
    return () => controls.stop();
  }, [finite, value, start, shown, instant, cycle, seconds, wait, complete, count]);

  const target = finite ? formatter.format(value) : fallback;
  const reserves = [value, start, previousValue].filter(
    (n): n is number => n !== null && Number.isFinite(n),
  );

  return (
    <TextRoot
      as={as}
      {...props}
      ref={anim.rootRef}
      data-slot="text"
      data-state={anim.state}
      data-invalid={finite ? undefined : ""}
      className={cn("max-w-full tabular-nums", className)}
      {...anim.handlers}
    >
      <TextSrOnly className={classNames?.sr}>{target}</TextSrOnly>
      <TextContent className={cn("text-end whitespace-nowrap", classNames?.content)}>
        {finite ? (
          <>
            {reserves.map((n, i) => (
              <TextReserve key={i}>{formatter.format(n)}</TextReserve>
            ))}
            <motion.span>{text}</motion.span>
          </>
        ) : (
          <span>{fallback}</span>
        )}
      </TextContent>
    </TextRoot>
  );
}
