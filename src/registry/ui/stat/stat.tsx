import * as React from "react";
import { animate, motion, useMotionValue, useReducedMotionConfig } from "motion/react";
import { cva, type VariantProps } from "class-variance-authority";
import { ArrowDown, ArrowUp, CircleAlert, Info, Minus } from "lucide-react";
import { cn } from "@/lib/utils";
import { dataAttr, type SlotClassNames } from "@/lib/compose";
import { duration, ease } from "@/lib/motion";
import { useMessages, useResolvedLocale } from "@/lib/locale";
import { useInView } from "@/lib/use-in-view";
import { TooltipPanel, useTooltip } from "@/lib/tooltip";
import { getNumberFormat } from "@/lib/chart-format";

/**
 * Stat: one KPI as a card. A label, a formatted (and animated) value, a delta against a previous
 * value with direction semantics, an optional info tooltip and an optional stretched link.
 *
 * **Built on Card, the number ticker and Sparkline, without importing them.** A registry family
 * may not import another (check:registry), so:
 * - the surface reuses Card's tokens and variant names (`default | outline | elevated | ghost`,
 *   plus `plain` for a Stat placed *inside* a Card),
 * - the value counts with the number ticker's technique (a motion value formatted per frame,
 *   invisible copies reserving the widest text, a screen-reader copy of the target only),
 * - the trend line is a slot: `sparkline={<Sparkline … />}`.
 *
 * **Semantics.** The label and value are a term and its description, so the body is a `<dl>`:
 * `<dt>` label, `<dd>` value, `<dd>` delta. A screen reader reads "Revenue, $12,400, up 12% vs
 * last month, favourable". The visible delta (arrow, colour, short number) is `aria-hidden`; the
 * spoken sentence carries the direction **and** whether it is good, so neither rests on colour.
 *
 * **Direction vs sentiment.** `direction` is arithmetic (up / down / flat); `sentiment` is what
 * it means (`positiveDirection="down"` for churn, latency, cost). Colours come from
 * `--stat-positive-color` / `--stat-negative-color` (default `--chart-positive` /
 * `--chart-negative`, both ≥ 4.5:1 as text on `--card` in every theme scope).
 *
 * **Values.** `null`, `undefined`, NaN and ±Infinity are "no data" (an em dash, spoken
 * "No data"). Compact notation ("$1.2M") starts at `compactThreshold` (1,000,000); the full value
 * is spoken and shown in a `title`.
 */

/* -------------------------------------------------------------------------------------------------
 * Messages
 * -----------------------------------------------------------------------------------------------*/

export type StatDirection = "up" | "down" | "flat";
export type StatSentiment = "positive" | "negative" | "neutral";
/** Which direction is good. `"neutral"`: neither (colour stays muted). */
export type StatPositiveDirection = "up" | "down" | "neutral";

export interface StatDeltaLabelInfo {
  direction: StatDirection;
  sentiment: StatSentiment;
  /** Relative change, formatted ("12.5%"), when it exists (previous ≠ 0) and is shown. */
  percent?: string;
  /** Absolute change, formatted without sign ("1,240", "3.1 percentage points"), when shown. */
  absolute?: string;
  /** The comparison period, e.g. "vs last month". */
  period?: string;
}

export interface StatMessages {
  noData: string;
  loading: string;
  error: string;
  retry: string;
  partial: string;
  /** Visible badge when the previous value was 0 and the current one is not. */
  newBadge: string;
  /** Spoken for the "New" badge. */
  newValue: (period: string | undefined) => string;
  /** Spoken when a previous value was given but no change can be computed. */
  noComparison: string;
  /** The whole spoken delta sentence. One function, so a translator owns the word order. */
  deltaLabel: (info: StatDeltaLabelInfo) => string;
  /** Visible absolute change of a percentage, in percentage points. */
  points: (value: string) => string;
  /** Spoken form of `points`. */
  pointsLong: (value: string) => string;
  /** Accessible name of the info button. */
  info: (label: string) => string;
  /** Polite announcement in live mode. */
  liveUpdate: (label: string, value: string) => string;
}

export const DEFAULT_STAT_MESSAGES: StatMessages = {
  noData: "No data",
  loading: "Loading",
  error: "Couldn't load this metric",
  retry: "Retry",
  partial: "Partial data",
  newBadge: "New",
  newValue: (period) => (period ? `New ${period}, no previous value to compare` : "New, no previous value to compare"),
  noComparison: "No comparison available",
  deltaLabel: ({ direction, sentiment, percent, absolute, period }) => {
    const amount = percent && absolute ? `${percent} (${absolute})` : (percent ?? absolute ?? "");
    const head =
      direction === "up" ? `Up ${amount}` : direction === "down" ? `Down ${amount}` : "No change";
    const tail = period ? ` ${period}` : "";
    const mood =
      sentiment === "positive" ? ", favourable" : sentiment === "negative" ? ", unfavourable" : "";
    return `${head}${tail}${mood}`;
  },
  points: (value) => `${value} pts`,
  pointsLong: (value) => `${value} percentage points`,
  info: (label) => `About ${label}`,
  liveUpdate: (label, value) => `${label}: ${value}`,
};

/* -------------------------------------------------------------------------------------------------
 * Delta maths (pure)
 * -----------------------------------------------------------------------------------------------*/

export interface StatDelta {
  current: number;
  previous: number;
  /** current − previous. */
  absolute: number;
  /**
   * (current − previous) / |previous|, as a fraction (0.125 = 12.5%). `null` when previous is 0:
   * a change from nothing has no percentage, and "+Infinity%" helps nobody.
   * Dividing by |previous| keeps the sign meaningful for negative baselines: −10 → −5 is +50%.
   */
  percent: number | null;
  direction: StatDirection;
  /** previous = 0 and current ≠ 0: shown as "New". */
  isNew: boolean;
}

export interface ComputeDeltaOptions {
  /**
   * A change whose relative size is at most this fraction counts as flat (e.g. 0.005: under
   * 0.5%). Default 0: only an exact match (within float noise) is flat.
   */
  flatThreshold?: number;
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

/**
 * The change from `previous` to `current`. `null` when either is missing or non-finite, or the
 * difference overflows. Never returns NaN or ±Infinity in any field.
 */
export function computeDelta(
  current: number | null | undefined,
  previous: number | null | undefined,
  { flatThreshold = 0 }: ComputeDeltaOptions = {},
): StatDelta | null {
  if (!isFiniteNumber(current) || !isFiniteNumber(previous)) return null;
  const absolute = current - previous;
  if (!Number.isFinite(absolute)) return null;
  const rawPercent = previous === 0 ? null : absolute / Math.abs(previous);
  const percent = rawPercent !== null && Number.isFinite(rawPercent) ? rawPercent : null;
  // Float noise (0.1 + 0.2 − 0.3) is not a change.
  const noise = 4 * Number.EPSILON * Math.max(Math.abs(current), Math.abs(previous));
  const threshold = isFiniteNumber(flatThreshold) && flatThreshold > 0 ? flatThreshold : 0;
  const flat =
    Math.abs(absolute) <= noise || (percent !== null && threshold > 0 && Math.abs(percent) <= threshold);
  return {
    current,
    previous,
    absolute: flat ? 0 : absolute,
    percent: flat && percent !== null ? 0 : percent,
    direction: flat ? "flat" : absolute > 0 ? "up" : "down",
    isNew: previous === 0 && !flat,
  };
}

/** What a direction means, given which way is good. */
export function deltaSentiment(
  direction: StatDirection,
  positiveDirection: StatPositiveDirection = "up",
): StatSentiment {
  if (direction === "flat" || positiveDirection === "neutral") return "neutral";
  return direction === positiveDirection ? "positive" : "negative";
}

/* -------------------------------------------------------------------------------------------------
 * Formatting (pure)
 * -----------------------------------------------------------------------------------------------*/

/**
 * - `"number"` (default): up to 2 fraction digits.
 * - `"percent"`: the value is a **fraction** (0.42 → "42%"), as in `Intl.NumberFormat`.
 * - `"compact"`: always compact ("12K").
 * - `"duration"`: the value is **seconds** ("2 hr 5 min", spoken "2 hours, 5 minutes").
 * - `"bytes"`: SI bytes, base 1000 ("1.2 GB"), the unit `Intl` names.
 * - `Intl.NumberFormatOptions`: currency, units, digits…
 * - a function: your own text (no compacting is applied).
 */
export type StatFormat =
  | "number"
  | "percent"
  | "compact"
  | "duration"
  | "bytes"
  | Intl.NumberFormatOptions
  | ((value: number) => string);

export interface StatFormatOptions {
  locale?: string;
  /** Switch to compact notation from this magnitude. `false`: never. Default 1,000,000. */
  compactThreshold?: number | false;
  /** Decide compacting from this value instead (keeps an animating count in one notation). */
  compactBasis?: number;
}

export interface FormattedStatValue {
  /** What is shown. */
  text: string;
  /** The unabbreviated form: spoken, and the `title` when `compact` is true. */
  full: string;
  compact: boolean;
}

const DEFAULT_COMPACT_THRESHOLD = 1_000_000;

const DURATION_UNITS = [
  ["day", 86_400],
  ["hour", 3_600],
  ["minute", 60],
  ["second", 1],
] as const;

type DurationUnit = (typeof DURATION_UNITS)[number][0];

const DURATION_FIELD = { day: "days", hour: "hours", minute: "minutes", second: "seconds" } as const;

export interface StatDurationOptions {
  locale?: string;
  /** Default "short" ("2 hr 5 min"); "long" is the spoken form ("2 hours, 5 minutes"). */
  unitDisplay?: "long" | "short" | "narrow";
  /** Most units shown, largest first; the last one is rounded. Default 2. */
  maxUnits?: number;
  /** Use `Intl.DurationFormat` when the engine has it. Default true. */
  native?: boolean;
}

type DurationFormatCtor = new (
  locale?: string,
  options?: Record<string, unknown>,
) => { format: (value: Partial<Record<"days" | "hours" | "minutes" | "seconds", number>>) => string };

const listFormats = new Map<string, Intl.ListFormat>();

function getListFormat(locale: string | undefined, style: Intl.ListFormatStyle) {
  const key = `${locale ?? ""}|${style}`;
  let format = listFormats.get(key);
  if (!format) {
    try {
      format = new Intl.ListFormat(locale, { type: "unit", style });
    } catch {
      format = new Intl.ListFormat(undefined, { type: "unit", style });
    }
    listFormats.set(key, format);
  }
  return format;
}

/** The locale's sign for a number ("+", "-", "−"…), or "" for zero. */
function signOf(value: number, locale: string | undefined): string {
  if (value === 0) return "";
  const parts = getNumberFormat(locale, { signDisplay: "always" }).formatToParts(value > 0 ? 1 : -1);
  return parts.find((part) => part.type === "plusSign" || part.type === "minusSign")?.value ?? "";
}

/**
 * Seconds as a localized duration: "2 hr 5 min", "45 sec", "320 ms" below a second. At most
 * `maxUnits` units, largest first, with the last rounded (3,725 s → "1 hr 2 min"); zero units
 * are dropped ("2 hr", not "2 hr 0 min"). Uses `Intl.DurationFormat` when present, else
 * `Intl.NumberFormat` units joined with `Intl.ListFormat`, so the fallback is still localized.
 */
export function formatStatDuration(
  seconds: number,
  { locale, unitDisplay = "short", maxUnits = 2, native = true }: StatDurationOptions = {},
): string {
  if (!isFiniteNumber(seconds)) return "";
  const prefix = seconds < 0 ? signOf(-1, locale) : "";
  const magnitude = Math.abs(seconds);

  if (magnitude > 0 && magnitude < 1) {
    const ms = Math.max(1, Math.round(magnitude * 1000));
    return (
      prefix +
      getNumberFormat(locale, { style: "unit", unit: "millisecond", unitDisplay }).format(ms)
    );
  }

  const units = Math.min(4, Math.max(1, Number.isFinite(maxUnits) ? Math.floor(maxUnits) : 2));
  let rest = Math.round(magnitude);
  const first = DURATION_UNITS.findIndex(([, size]) => rest >= size);
  const firstIndex = first === -1 ? DURATION_UNITS.length - 1 : first;
  const smallest = DURATION_UNITS[Math.min(DURATION_UNITS.length - 1, firstIndex + units - 1)] ?? DURATION_UNITS[3];
  rest = Math.round(rest / smallest[1]) * smallest[1];

  const parts: [DurationUnit, number][] = [];
  for (const [unit, size] of DURATION_UNITS) {
    if (size < smallest[1]) break;
    const count = Math.floor(rest / size);
    rest -= count * size;
    if (count > 0) parts.push([unit, count]);
  }
  if (parts.length === 0) parts.push(["second", 0]);

  const DurationFormat = native
    ? (Intl as unknown as { DurationFormat?: DurationFormatCtor }).DurationFormat
    : undefined;
  if (DurationFormat) {
    try {
      const record: Partial<Record<"days" | "hours" | "minutes" | "seconds", number>> = {};
      for (const [unit, count] of parts) record[DURATION_FIELD[unit]] = count;
      return prefix + new DurationFormat(locale, { style: unitDisplay }).format(record);
    } catch {
      // Fall through to the NumberFormat path.
    }
  }
  const texts = parts.map(([unit, count]) =>
    getNumberFormat(locale, { style: "unit", unit, unitDisplay }).format(count),
  );
  return prefix + getListFormat(locale, unitDisplay).format(texts);
}

const BYTE_UNITS = ["byte", "kilobyte", "megabyte", "gigabyte", "terabyte", "petabyte"] as const;

/** Bytes in SI units (base 1000, what Intl's "kB / MB / GB" mean): "1.2 GB". */
export function formatStatBytes(
  bytes: number,
  { locale, unitDisplay = "short" }: { locale?: string; unitDisplay?: "long" | "short" | "narrow" } = {},
): string {
  if (!isFiniteNumber(bytes)) return "";
  let value = Math.abs(bytes);
  let unit = 0;
  while (value >= 1000 && unit < BYTE_UNITS.length - 1) {
    value /= 1000;
    unit++;
  }
  const digits = unit === 0 ? 0 : value < 10 ? 1 : 0;
  return getNumberFormat(locale, {
    style: "unit",
    unit: BYTE_UNITS[unit] ?? "byte",
    unitDisplay,
    maximumFractionDigits: digits,
  }).format(bytes < 0 ? -value : value);
}

function numberOptions(format: StatFormat): Intl.NumberFormatOptions | null {
  if (format === "number") return { maximumFractionDigits: 2 };
  if (format === "percent") return { style: "percent", maximumFractionDigits: 1 };
  if (format === "compact") return { notation: "compact", maximumFractionDigits: 1 };
  if (typeof format === "object") return format;
  return null;
}

/** Format a stat value: shown text, full (spoken) text, and whether it was compacted. */
export function formatStatValue(
  value: number | null | undefined,
  format: StatFormat = "number",
  { locale, compactThreshold = DEFAULT_COMPACT_THRESHOLD, compactBasis }: StatFormatOptions = {},
): FormattedStatValue {
  if (!isFiniteNumber(value)) return { text: "", full: "", compact: false };
  if (typeof format === "function") {
    const text = format(value);
    return { text, full: text, compact: false };
  }
  if (format === "duration") {
    return {
      text: formatStatDuration(value, { locale }),
      full: formatStatDuration(value, { locale, unitDisplay: "long", maxUnits: 3 }),
      compact: false,
    };
  }
  if (format === "bytes") {
    return {
      text: formatStatBytes(value, { locale }),
      full: formatStatBytes(value, { locale, unitDisplay: "long" }),
      compact: false,
    };
  }
  const options = numberOptions(format) ?? {};
  const full = getNumberFormat(locale, options).format(value);
  const basis = isFiniteNumber(compactBasis) ? compactBasis : value;
  const alreadyCompact = options.notation === "compact";
  if (
    !alreadyCompact &&
    options.style !== "percent" &&
    compactThreshold !== false &&
    isFiniteNumber(compactThreshold) &&
    Math.abs(basis) >= compactThreshold
  ) {
    const text = getNumberFormat(locale, {
      ...options,
      notation: "compact",
      minimumFractionDigits: 0,
      maximumFractionDigits: 1,
    }).format(value);
    return { text, full, compact: true };
  }
  return { text: full, full, compact: alreadyCompact };
}

/** Unsigned, formatted size of a change, in the value's own unit. */
function formatAbsoluteChange(
  change: number,
  format: StatFormat,
  locale: string | undefined,
  messages: StatMessages,
  compactThreshold: number | false,
): { text: string; spoken: string } {
  const magnitude = Math.abs(change);
  if (format === "percent") {
    // The difference of two percentages is in percentage points, not percent.
    const n = getNumberFormat(locale, { maximumFractionDigits: 1 }).format(magnitude * 100);
    return { text: messages.points(n), spoken: messages.pointsLong(n) };
  }
  const formatted = formatStatValue(magnitude, format, { locale, compactThreshold });
  return { text: formatted.text, spoken: formatted.full };
}

/* -------------------------------------------------------------------------------------------------
 * Animated value
 * -----------------------------------------------------------------------------------------------*/

/** Seconds a value takes to count to its new target. */
export const STAT_COUNT_DURATION = duration.slow * 2;

function decimalsOf(value: number) {
  if (!Number.isFinite(value)) return 0;
  const [mantissa = "", exponent] = String(value).split("e");
  const fraction = mantissa.split(".")[1]?.length ?? 0;
  const shift = exponent === undefined ? 0 : -Number(exponent);
  return Math.min(20, Math.max(0, fraction + shift));
}

/**
 * The format used for in-between frames: a plain number keeps the target's own fraction digits
 * on every frame, so counting to 500 never flickers through "347.81".
 */
function frameFormat(format: StatFormat, target: number): StatFormat {
  const options = numberOptions(format);
  if (!options || format === "percent" || format === "compact") return format;
  if (
    options.minimumFractionDigits !== undefined ||
    options.maximumSignificantDigits !== undefined ||
    options.style === "currency" ||
    options.notation === "compact"
  ) {
    return format;
  }
  const max = options.maximumFractionDigits ?? 2;
  const digits = Math.min(max, decimalsOf(target));
  return { ...options, minimumFractionDigits: digits, maximumFractionDigits: digits };
}

export type StatValueSlot = "sr" | "visible";

export interface StatValueProps extends Omit<React.ComponentProps<"span">, "children" | "ref"> {
  value: number | null | undefined;
  format?: StatFormat;
  locale?: string;
  compactThreshold?: number | false;
  /** Count up from 0 the first time the value scrolls into view. Default true. */
  animateOnMount?: boolean;
  /** Count between values when the value changes. Default true. */
  animate?: boolean;
  /** Visible text when there is no value. Default "—". */
  fallback?: string;
  messages?: Partial<StatMessages>;
  classNames?: SlotClassNames<StatValueSlot>;
}

/**
 * A formatted number that counts to each new value. Frames write a motion value (no React
 * renders); invisible copies of the target and the previous value reserve the width, digits are
 * tabular, and screen readers only ever get the target, from a visually hidden copy.
 * Reduced motion: the target is shown at once.
 */
export function StatValue({
  value,
  format = "number",
  locale: localeProp,
  compactThreshold = DEFAULT_COMPACT_THRESHOLD,
  animateOnMount = true,
  animate: animateChanges = true,
  fallback = "—",
  messages: messagesProp,
  classNames,
  className,
  title,
  ...props
}: StatValueProps) {
  const messages = useMessages(DEFAULT_STAT_MESSAGES, messagesProp);
  const locale = useResolvedLocale(localeProp);
  const reduced = useReducedMotionConfig() ?? false;
  const target = isFiniteNumber(value) ? value : null;
  const { ref: viewRef, inView } = useInView<HTMLSpanElement>({ once: true });

  const countUp = animateOnMount && animateChanges && !reduced;
  const count = useMotionValue(countUp ? 0 : (target ?? 0));

  const formatted = formatStatValue(target, format, { locale, compactThreshold });
  const formatFrame = (n: number) =>
    formatStatValue(n, frameFormat(format, target ?? n), {
      locale,
      compactThreshold,
      compactBasis: target ?? n,
    }).text;

  // The latest formatter, read by the per-frame subscription.
  const formatRef = React.useRef(formatFrame);
  const text = useMotionValue(formatFrame(count.get()));
  React.useEffect(() => {
    formatRef.current = formatFrame;
    text.set(formatFrame(count.get()));
  });
  React.useEffect(() => count.on("change", (latest) => text.set(formatRef.current(latest))), [count, text]);

  // The previous target (derived during render) keeps its width reserved while counting away.
  const [lastTarget, setLastTarget] = React.useState(target);
  const [previousTarget, setPreviousTarget] = React.useState<number | null>(null);
  if (!Object.is(lastTarget, target)) {
    setPreviousTarget(lastTarget);
    setLastTarget(target);
  }

  const started = React.useRef(false);
  React.useEffect(() => {
    if (target === null) return;
    if (reduced || !animateChanges) {
      started.current = true;
      count.jump(target);
      return;
    }
    if (!started.current) {
      if (countUp && !inView) return; // wait until it can be seen
      started.current = true;
      if (!countUp) {
        count.jump(target);
        return;
      }
    }
    const controls = animate(count, target, { duration: STAT_COUNT_DURATION, ease: ease.out });
    return () => controls.stop();
  }, [target, reduced, animateChanges, countUp, inView, count]);

  const reserves = [target, previousTarget, countUp ? 0 : null].filter(
    (n): n is number => n !== null,
  );

  return (
    <span
      ref={viewRef}
      data-slot="stat-value"
      data-compact={dataAttr(formatted.compact)}
      data-empty={dataAttr(target === null)}
      title={title ?? (formatted.compact ? formatted.full : undefined)}
      className={cn("inline-block max-w-full tabular-nums", className)}
      {...props}
    >
      <span data-slot="stat-value-sr" className={cn("sr-only", classNames?.sr)}>
        {target === null ? messages.noData : formatted.full}
      </span>
      <span
        aria-hidden
        data-slot="stat-value-visible"
        className={cn("inline-grid whitespace-nowrap", classNames?.visible)}
      >
        {target === null ? (
          <span>{fallback}</span>
        ) : (
          <>
            {reserves.map((n, i) => (
              <span key={i} className="invisible col-start-1 row-start-1">
                {formatFrame(n)}
              </span>
            ))}
            <motion.span className="col-start-1 row-start-1">{text}</motion.span>
          </>
        )}
      </span>
    </span>
  );
}

/* -------------------------------------------------------------------------------------------------
 * Delta
 * -----------------------------------------------------------------------------------------------*/

export type StatDeltaDisplay = "percent" | "absolute" | "both";

export type StatDeltaSlot = "icon" | "text" | "period" | "sr";

export interface StatDeltaProps extends Omit<React.ComponentProps<"span">, "children"> {
  value: number | null | undefined;
  previous: number | null | undefined;
  positiveDirection?: StatPositiveDirection;
  /** What to show. Default "percent" ("absolute" for `format="percent"`, in points). */
  display?: StatDeltaDisplay;
  /** Format of the underlying values (the absolute change uses it). */
  format?: StatFormat;
  locale?: string;
  compactThreshold?: number | false;
  /** "vs last month". Shown after the change and spoken in the sentence. */
  period?: string;
  /** Show the period visibly. Default true. */
  showPeriod?: boolean;
  flatThreshold?: number;
  messages?: Partial<StatMessages>;
  classNames?: SlotClassNames<StatDeltaSlot>;
}

/** The change from `previous` to `value`: arrow + short number visibly, a full sentence spoken. */
export function StatDelta({
  value,
  previous,
  positiveDirection = "up",
  display: displayProp,
  format = "number",
  locale: localeProp,
  compactThreshold = DEFAULT_COMPACT_THRESHOLD,
  period,
  showPeriod = true,
  flatThreshold,
  messages: messagesProp,
  classNames,
  className,
  ...props
}: StatDeltaProps) {
  const messages = useMessages(DEFAULT_STAT_MESSAGES, messagesProp);
  const locale = useResolvedLocale(localeProp);
  const delta = computeDelta(value, previous, { flatThreshold });
  const display = displayProp ?? (format === "percent" ? "absolute" : "percent");

  let visible: React.ReactNode;
  let spoken: string;
  let direction: StatDirection | undefined;
  let sentiment: StatSentiment = "neutral";

  if (!delta) {
    visible = "—";
    spoken = messages.noComparison;
  } else if (delta.isNew) {
    direction = delta.direction;
    sentiment = deltaSentiment(delta.direction, positiveDirection);
    visible = (
      <span className="rounded-sm bg-primary/10 px-1.5 py-0.5 text-xs font-medium text-primary">
        {messages.newBadge}
      </span>
    );
    spoken = messages.newValue(period);
  } else {
    direction = delta.direction;
    sentiment = deltaSentiment(delta.direction, positiveDirection);
    const percentText =
      delta.percent === null
        ? undefined
        : getNumberFormat(locale, { style: "percent", maximumFractionDigits: 1 }).format(
            Math.abs(delta.percent),
          );
    const absolute = formatAbsoluteChange(delta.absolute, format, locale, messages, compactThreshold);
    // previous = 0 and current = 0: no percentage exists, so the (zero) absolute is used.
    const wantPercent = display !== "absolute" && percentText !== undefined;
    const wantAbsolute = display !== "percent" || percentText === undefined;
    if (delta.direction === "flat") {
      visible = wantPercent ? percentText : "—";
    } else {
      visible =
        wantPercent && wantAbsolute
          ? `${percentText} (${absolute.text})`
          : wantPercent
            ? percentText
            : absolute.text;
    }
    spoken = messages.deltaLabel({
      direction: delta.direction,
      sentiment,
      percent: wantPercent ? percentText : undefined,
      absolute: wantAbsolute ? absolute.spoken : undefined,
      period,
    });
  }

  const Icon = direction === "up" ? ArrowUp : direction === "down" ? ArrowDown : Minus;

  return (
    <span
      data-slot="stat-delta"
      data-direction={direction ?? "none"}
      data-sentiment={sentiment}
      data-new={dataAttr(delta?.isNew ?? false)}
      className={cn(
        "inline-flex max-w-full min-w-0 flex-wrap items-center gap-x-1 text-sm",
        "text-muted-foreground",
        "data-[sentiment=positive]:text-(--stat-positive-color,var(--chart-positive))",
        "data-[sentiment=negative]:text-(--stat-negative-color,var(--chart-negative))",
        className,
      )}
      {...props}
    >
      <span className={cn("sr-only", classNames?.sr)} data-slot="stat-delta-sr">
        {spoken}
      </span>
      <span aria-hidden className="inline-flex items-center gap-0.5 font-medium tabular-nums">
        {direction && !delta?.isNew ? (
          <Icon data-slot="stat-delta-icon" className={cn("size-3.5 shrink-0", classNames?.icon)} />
        ) : null}
        <span data-slot="stat-delta-text" className={classNames?.text}>
          {visible}
        </span>
      </span>
      {period && showPeriod ? (
        <span
          aria-hidden
          data-slot="stat-delta-period"
          className={cn("text-muted-foreground", classNames?.period)}
        >
          {period}
        </span>
      ) : null}
    </span>
  );
}

/* -------------------------------------------------------------------------------------------------
 * Info tooltip
 * -----------------------------------------------------------------------------------------------*/

export interface StatInfoProps extends Omit<React.ComponentProps<"button">, "children" | "ref"> {
  /** The metric's label (the button is named "About <label>"). */
  label: string;
  /** Supplementary text. Never put the only copy of essential information here. */
  description: React.ReactNode;
  /** Touch: show on long press (ms or true). Default false: no tooltip on tap (Motif rule). */
  longPress?: boolean | number;
  messages?: Partial<StatMessages>;
  /** Class for the tooltip surface. */
  contentClassName?: string;
}

/**
 * An info button with a description tooltip (`@/lib/tooltip`): opens on hover after the delay and
 * at once on keyboard focus, stays while hovered, Escape closes it without closing a parent
 * dialog. The description is also a hidden `aria-describedby` copy, so it is available the moment
 * focus lands. `relative z-10` keeps it clickable above a stretched link.
 */
export function StatInfo({
  label,
  description,
  longPress,
  messages: messagesProp,
  contentClassName,
  className,
  ...props
}: StatInfoProps) {
  const messages = useMessages(DEFAULT_STAT_MESSAGES, messagesProp);
  const tooltip = useTooltip({ longPress });
  const descriptionId = `${React.useId()}-description`;
  const { onPointerEnter, onPointerLeave, onPointerDown, onPointerUp, onPointerCancel, onFocus, onBlur } =
    props;
  const handlers = tooltip.triggerHandlers;

  return (
    <>
      <button
        type="button"
        data-slot="stat-info"
        aria-label={messages.info(label)}
        aria-describedby={descriptionId}
        {...props}
        ref={tooltip.setAnchor}
        onPointerEnter={(event) => {
          onPointerEnter?.(event);
          handlers.onPointerEnter(event);
        }}
        onPointerLeave={(event) => {
          onPointerLeave?.(event);
          handlers.onPointerLeave(event);
        }}
        onPointerDown={(event) => {
          onPointerDown?.(event);
          handlers.onPointerDown(event);
        }}
        onPointerUp={(event) => {
          onPointerUp?.(event);
          handlers.onPointerUp();
        }}
        onPointerCancel={(event) => {
          onPointerCancel?.(event);
          handlers.onPointerCancel();
        }}
        onFocus={(event) => {
          onFocus?.(event);
          handlers.onFocus();
        }}
        onBlur={(event) => {
          onBlur?.(event);
          handlers.onBlur();
        }}
        className={cn(
          "relative z-10 inline-flex size-6 shrink-0 items-center justify-center rounded-full text-muted-foreground outline-none",
          "transition-colors duration-motion-fast ease-motion-out hover:text-foreground",
          "focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
          className,
        )}
      >
        <Info aria-hidden className="size-3.5" />
      </button>
      <span id={descriptionId} hidden>
        {description}
      </span>
      <TooltipPanel tooltip={tooltip}>
        <div
          role="tooltip"
          aria-hidden
          data-slot="stat-info-content"
          className={cn(
            "w-max max-w-64 rounded-md bg-foreground px-2.5 py-1.5 text-xs leading-snug font-medium text-pretty break-words text-background shadow-md",
            contentClassName,
          )}
        >
          {description}
        </div>
      </TooltipPanel>
    </>
  );
}

/* -------------------------------------------------------------------------------------------------
 * Stat
 * -----------------------------------------------------------------------------------------------*/

export const statVariants = cva(
  [
    "group/stat relative isolate flex max-w-full min-w-0 flex-col text-card-foreground",
    "[--stat-gap:0.375rem] [--stat-padding:1.25rem] [--stat-value-size:1.875rem]",
    "[--stat-positive-color:var(--chart-positive)] [--stat-negative-color:var(--chart-negative)]",
    "gap-(--stat-gap) rounded-xl p-(--stat-padding)",
    "transition-[border-color,box-shadow,background-color] duration-motion-fast ease-motion-out",
    // A stretched link draws the ring on the whole card.
    "has-[[data-slot=stat-link]:focus-visible]:ring-2 has-[[data-slot=stat-link]:focus-visible]:ring-ring",
    "has-[[data-slot=stat-link]:focus-visible]:ring-offset-2 has-[[data-slot=stat-link]:focus-visible]:ring-offset-background",
    "has-[[data-slot=stat-link]]:hover:border-primary/40",
  ],
  {
    variants: {
      variant: {
        default: "border border-border bg-card shadow-xs",
        outline: "border border-border bg-background",
        elevated:
          "border border-transparent bg-card shadow-lg shadow-foreground/5 dark:border-border dark:shadow-none",
        ghost: "border border-transparent bg-transparent",
        /** No surface or padding: for a Stat inside a Card or a toolbar. */
        plain: "rounded-none border-0 bg-transparent p-0",
      },
      size: {
        sm: "[--stat-padding:1rem] [--stat-value-size:1.5rem]",
        md: "[--stat-padding:1.25rem] [--stat-value-size:1.875rem]",
        lg: "[--stat-padding:1.5rem] [--stat-value-size:2.25rem]",
      },
    },
    defaultVariants: { variant: "default", size: "md" },
  },
);

export type StatVariant = NonNullable<VariantProps<typeof statVariants>["variant"]>;
export type StatSize = NonNullable<VariantProps<typeof statVariants>["size"]>;

export type StatStatus = "ready" | "loading" | "refetching" | "error";

export type StatSlot =
  | "body"
  | "label"
  | "link"
  | "icon"
  | "value"
  | "delta"
  | "note"
  | "skeleton"
  | "error"
  | "retry"
  | "sparkline"
  | "progress"
  | "footer";

export interface StatProps extends Omit<React.ComponentProps<"div">, "children"> {
  /** The metric's name. A string, so it can name the info button and live announcements. */
  label: string;
  value: number | null | undefined;
  /** The comparison value. Omit for no delta; `null` shows "—" (no comparison available). */
  previous?: number | null;
  positiveDirection?: StatPositiveDirection;
  deltaDisplay?: StatDeltaDisplay;
  /** "vs last month". */
  period?: string;
  /** Changes at most this relative size count as flat. */
  flatThreshold?: number;
  format?: StatFormat;
  locale?: string;
  compactThreshold?: number | false;
  /** Count up on first view. Default true (reduced motion: off). */
  animateOnMount?: boolean;
  /** Supplementary explanation in an info tooltip. */
  description?: React.ReactNode;
  /** Makes the whole card a link (a real `<a>` on the label, stretched over the card). */
  href?: string;
  linkProps?: Omit<React.ComponentProps<"a">, "href" | "children">;
  /** Decorative icon at the end of the label row. */
  icon?: React.ReactNode;
  status?: StatStatus;
  /** Message shown in the error state. */
  error?: React.ReactNode;
  onRetry?: () => void;
  /** The value covers incomplete data: `true` shows "Partial data", or pass your own note. */
  partial?: boolean | React.ReactNode;
  /** Shown under the dash when there is no value. */
  emptyDescription?: React.ReactNode;
  /** Announce value changes politely (debounced). */
  live?: boolean;
  /** Minimum ms between live announcements. Default 1000. */
  liveDebounce?: number;
  /** Trend slot, e.g. `<Sparkline data={…} />`. */
  sparkline?: React.ReactNode;
  /** "bottom" (default) or "side" (sparkline beside the value from a 20rem width up). */
  layout?: "bottom" | "side";
  /** Progress slot (GoalStat puts its bar here). */
  progress?: React.ReactNode;
  footer?: React.ReactNode;
  /** Extra content after the delta (inside the card, outside the definition list). */
  children?: React.ReactNode;
  variant?: StatVariant | null;
  size?: StatSize | null;
  messages?: Partial<StatMessages>;
  classNames?: SlotClassNames<StatSlot>;
}

/**
 * A KPI card. See the file header for semantics, delta rules and formatting.
 *
 * State attributes on the root: `data-state="loading | error | empty | partial | ready"`,
 * `data-direction`, `data-sentiment`, `data-refetching`, `data-live`, plus `aria-busy`.
 */
export function Stat({
  label,
  value,
  previous,
  positiveDirection = "up",
  deltaDisplay,
  period,
  flatThreshold,
  format = "number",
  locale: localeProp,
  compactThreshold = DEFAULT_COMPACT_THRESHOLD,
  animateOnMount = true,
  description,
  href,
  linkProps,
  icon,
  status = "ready",
  error,
  onRetry,
  partial,
  emptyDescription,
  live = false,
  liveDebounce = 1000,
  sparkline,
  layout = "bottom",
  progress,
  footer,
  children,
  variant,
  size,
  messages: messagesProp,
  classNames,
  className,
  ...props
}: StatProps) {
  const messages = useMessages(DEFAULT_STAT_MESSAGES, messagesProp);
  const locale = useResolvedLocale(localeProp);
  const reduced = useReducedMotionConfig() ?? false;

  const hasValue = isFiniteNumber(value);
  const loading = status === "loading";
  const failed = status === "error";
  const hasPartial = partial !== undefined && partial !== false && partial !== null;
  const state = loading
    ? "loading"
    : failed
      ? "error"
      : !hasValue
        ? "empty"
        : hasPartial
          ? "partial"
          : "ready";

  const delta = hasValue ? computeDelta(value, previous, { flatThreshold }) : null;
  const direction = delta?.direction;
  const sentiment = direction ? deltaSentiment(direction, positiveDirection) : undefined;
  const showDelta = previous !== undefined && hasValue && !loading;

  // One polite region, written imperatively (no render per announcement).
  const regionRef = React.useRef<HTMLSpanElement>(null);
  const liveTimer = React.useRef(0);
  const formattedFull = formatStatValue(value, format, { locale, compactThreshold }).full;
  const errorText = typeof error === "string" ? error : messages.error;

  React.useEffect(() => {
    if (!failed || !regionRef.current) return;
    regionRef.current.textContent = errorText;
  }, [failed, errorText]);

  // Live announcements are throttled, not debounced: a stream that changes faster than
  // `liveDebounce` would otherwise reset the timer forever and never be announced. The first
  // change arms one timer; when it fires it announces the value *current at that moment*, so a
  // burst of updates is spoken once, as where it ended up.
  const lastAnnounced = React.useRef(formattedFull);
  const liveLatest = React.useRef({ text: formattedFull, label, messages, enabled: false });
  const liveEnabled = live && hasValue && !loading && !failed;
  React.useEffect(() => {
    liveLatest.current = { text: formattedFull, label, messages, enabled: liveEnabled };
  });
  React.useEffect(() => {
    if (!liveEnabled) return;
    // The first value (e.g. after loading) is the baseline, not news.
    if (lastAnnounced.current === "") {
      lastAnnounced.current = formattedFull;
      return;
    }
    if (lastAnnounced.current === formattedFull || liveTimer.current !== 0) return;
    const wait = isFiniteNumber(liveDebounce) ? Math.max(0, liveDebounce) : 1000;
    liveTimer.current = window.setTimeout(() => {
      liveTimer.current = 0;
      const latest = liveLatest.current;
      if (!latest.enabled || latest.text === lastAnnounced.current) return;
      lastAnnounced.current = latest.text;
      if (regionRef.current) regionRef.current.textContent = latest.messages.liveUpdate(latest.label, latest.text);
    }, wait);
  }, [liveEnabled, formattedFull, liveDebounce]);
  React.useEffect(
    () => () => {
      window.clearTimeout(liveTimer.current);
      liveTimer.current = 0;
    },
    [],
  );

  const retryButton = onRetry ? (
    <button
      type="button"
      data-slot="stat-retry"
      onClick={onRetry}
      className={cn(
        "relative z-10 rounded-sm font-medium text-primary underline-offset-4 outline-none hover:underline",
        "focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
        classNames?.retry,
      )}
    >
      {messages.retry}
    </button>
  ) : null;

  const pulse = reduced ? "" : "animate-pulse";

  let valueContent: React.ReactNode;
  if (loading) {
    valueContent = (
      <>
        <span className="sr-only">{messages.loading}</span>
        <span
          aria-hidden
          data-slot="stat-skeleton"
          className={cn(
            "block h-(--stat-value-size) w-28 max-w-full rounded-md bg-muted",
            pulse,
            classNames?.skeleton,
          )}
        />
      </>
    );
  } else if (failed && !hasValue) {
    valueContent = (
      <span
        data-slot="stat-error"
        className={cn("flex flex-wrap items-center gap-x-2 gap-y-1 text-sm", classNames?.error)}
      >
        <CircleAlert aria-hidden className="size-4 shrink-0 text-destructive" />
        <span className="text-foreground">{error ?? messages.error}</span>
        {retryButton}
      </span>
    );
  } else {
    valueContent = (
      <StatValue
        value={value}
        format={format}
        locale={locale}
        compactThreshold={compactThreshold}
        animateOnMount={animateOnMount}
        messages={messagesProp}
        className={cn(
          "text-(length:--stat-value-size) leading-tight font-semibold tracking-tight",
          classNames?.value,
        )}
      />
    );
  }

  const body = (
    <dl data-slot="stat-body" className={cn("flex min-w-0 flex-col gap-(--stat-gap)", layout === "side" && "flex-1", classNames?.body)}>
      <dt
        data-slot="stat-label"
        className={cn("flex min-w-0 items-center gap-1 text-sm font-medium text-muted-foreground", classNames?.label)}
      >
        {href ? (
          <a
            href={href}
            data-slot="stat-link"
            {...linkProps}
            className={cn(
              "min-w-0 truncate rounded-sm outline-none after:absolute after:inset-0 after:z-0 after:rounded-[inherit] after:content-['']",
              "hover:text-foreground",
              classNames?.link,
              linkProps?.className,
            )}
          >
            {label}
          </a>
        ) : (
          <span className="min-w-0 truncate">{label}</span>
        )}
        {description ? <StatInfo label={label} description={description} messages={messagesProp} /> : null}
        {icon ? (
          <span
            aria-hidden
            data-slot="stat-icon"
            className={cn(
              "ms-auto inline-flex size-8 shrink-0 items-center justify-center rounded-md bg-muted text-muted-foreground [&_svg]:size-4",
              classNames?.icon,
            )}
          >
            {icon}
          </span>
        ) : null}
      </dt>
      <dd className="min-w-0">{valueContent}</dd>
      {loading && previous !== undefined ? (
        <dd aria-hidden>
          <span className={cn("block h-4 w-20 rounded-sm bg-muted", pulse)} />
        </dd>
      ) : null}
      {showDelta ? (
        <dd className="min-w-0">
          <StatDelta
            value={value}
            previous={previous}
            positiveDirection={positiveDirection}
            display={deltaDisplay}
            format={format}
            locale={locale}
            compactThreshold={compactThreshold}
            period={period}
            flatThreshold={flatThreshold}
            messages={messagesProp}
            className={classNames?.delta}
          />
        </dd>
      ) : null}
      {!loading && !failed && !hasValue && emptyDescription ? (
        <dd data-slot="stat-note" className={cn("text-sm text-muted-foreground", classNames?.note)}>
          {emptyDescription}
        </dd>
      ) : null}
      {!loading && hasPartial && hasValue ? (
        <dd
          data-slot="stat-note"
          className={cn("flex items-center gap-1 text-xs text-muted-foreground", classNames?.note)}
        >
          <CircleAlert aria-hidden className="size-3.5 shrink-0" />
          {partial === true ? messages.partial : partial}
        </dd>
      ) : null}
      {failed && hasValue ? (
        <dd
          data-slot="stat-error"
          className={cn("flex flex-wrap items-center gap-x-2 gap-y-1 text-xs", classNames?.error)}
        >
          <CircleAlert aria-hidden className="size-3.5 shrink-0 text-destructive" />
          <span className="text-foreground">{error ?? messages.error}</span>
          {retryButton}
        </dd>
      ) : null}
    </dl>
  );

  return (
    <div
      data-slot="stat"
      data-state={state}
      data-direction={direction}
      data-sentiment={sentiment}
      data-refetching={dataAttr(status === "refetching")}
      data-live={dataAttr(live)}
      data-layout={layout}
      aria-busy={loading || status === "refetching" ? true : undefined}
      className={cn(
        statVariants({ variant, size }),
        layout === "side" && "@container flex-row flex-wrap items-end gap-x-4",
        className,
      )}
      {...props}
    >
      {body}
      {sparkline ? (
        <div
          data-slot="stat-sparkline"
          className={cn(
            "min-w-0",
            layout === "side" ? "max-w-1/2 min-w-24 flex-1 self-end" : "w-full",
            loading && "opacity-50",
            classNames?.sparkline,
          )}
        >
          {sparkline}
        </div>
      ) : null}
      {progress ? (
        <div data-slot="stat-progress" className={cn("w-full min-w-0", classNames?.progress)}>
          {progress}
        </div>
      ) : null}
      {children}
      {footer ? (
        <div
          data-slot="stat-footer"
          className={cn("relative z-10 w-full min-w-0 text-xs text-muted-foreground", classNames?.footer)}
        >
          {footer}
        </div>
      ) : null}
      <span ref={regionRef} role="status" aria-live="polite" className="sr-only" />
    </div>
  );
}

/* -------------------------------------------------------------------------------------------------
 * StatGrid
 * -----------------------------------------------------------------------------------------------*/

export type StatGridSlot = "list" | "item";

export interface StatGridProps extends Omit<React.ComponentProps<"div">, "children"> {
  /** Names the list ("Key metrics"). Recommended when the page has several grids. */
  label?: string;
  /**
   * `"auto"` (default): as many columns of at least `--stat-grid-min` (12rem) as fit.
   * A number: 1 column in a narrow container, 2 from 24rem, `columns` from 48rem.
   */
  columns?: "auto" | number;
  children?: React.ReactNode;
  classNames?: SlotClassNames<StatGridSlot>;
}

/**
 * Lays stats out as a list: `<ul role="list">` with one `<li>` per child, so a screen reader
 * announces "list, 4 items" and the user can skip the group or know how many metrics it holds.
 * (`role="list"` restores list semantics Safari drops from `list-style: none` lists.) Columns
 * follow the **container** width (container queries), so a grid in a sidebar stacks even on a
 * wide screen. Rows are equal height.
 */
export function StatGrid({ label, columns = "auto", children, classNames, className, style, ...props }: StatGridProps) {
  const items = React.Children.toArray(children);
  const count =
    typeof columns === "number" && Number.isFinite(columns) ? Math.min(12, Math.max(1, Math.round(columns))) : null;
  return (
    <div
      data-slot="stat-grid"
      className={cn("@container min-w-0 [--stat-grid-gap:1rem] [--stat-grid-min:12rem]", className)}
      style={
        count === null
          ? style
          : ({ ...style, "--stat-grid-columns": `repeat(${count}, minmax(0, 1fr))` } as React.CSSProperties)
      }
      {...props}
    >
      <ul
        role="list"
        aria-label={label}
        data-slot="stat-grid-list"
        className={cn(
          "m-0 grid list-none auto-rows-fr gap-(--stat-grid-gap) p-0",
          count === null
            ? "grid-cols-[repeat(auto-fit,minmax(min(100%,var(--stat-grid-min)),1fr))]"
            : cn("grid-cols-1", count > 1 && "@sm:grid-cols-2", count > 2 && "@3xl:grid-cols-(--stat-grid-columns)"),
          classNames?.list,
        )}
      >
        {items.map((child, index) => (
          <li
            key={React.isValidElement(child) && child.key !== null ? child.key : index}
            data-slot="stat-grid-item"
            className={cn("flex min-w-0 *:flex-1", classNames?.item)}
          >
            {child}
          </li>
        ))}
      </ul>
    </div>
  );
}
