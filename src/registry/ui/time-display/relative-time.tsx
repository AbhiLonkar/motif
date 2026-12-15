import * as React from "react";
import { cn } from "@/lib/utils";
import { useLocale } from "@/lib/locale";
import { tickIntervalFor, useTicker } from "@/lib/use-ticker";
import { MS_PER_DAY, MS_PER_HOUR, MS_PER_MINUTE, MS_PER_SECOND } from "@/lib/datetime";
import { toEpochMs, type ZonedDateTime } from "@/lib/timezone";
import {
  TimeDisplay,
  formatInstant,
  type TimeDisplayProps,
  type TimeValue,
} from "./time-display";

/**
 * "in 3 hours", "2 days ago" — a live relative time that costs almost nothing to keep honest.
 *
 * Three things make this harder than `Intl.RelativeTimeFormat(…).format(n, unit)`:
 *
 * 1. **It has to keep updating, and must not burn the page doing it.** "in 30 seconds" is wrong one
 *    second later; "in 3 months" is right for weeks. The interval therefore comes from
 *    `tickIntervalFor(distance)` — seconds near zero, minutes within the hour, hours beyond — on the
 *    one shared ticker (`@/lib/use-ticker`), which is also paused while the tab is hidden. A page
 *    with fifty of these runs **one** timer, not fifty, and none while nobody is looking.
 * 2. **It must not shout at screen-reader users.** A live region that re-announces "in 4 minutes…
 *    in 3 minutes… in 2 minutes" is a denial-of-service on a screen reader, and the information was
 *    never urgent. So there is **no live region by default**: the text updates silently and is read
 *    whenever the user next passes over it. `announce` opts in for the rare case that warrants it
 *    (a countdown the user is waiting on), and even then it is polite.
 * 3. **It must render the same string on the server and on the first client paint.** `useTicker`'s
 *    server snapshot is a fixed `0`, so "now" is not knowable during SSR or hydration. Rendering
 *    from it anyway produces a hydration mismatch on every page with a timestamp. Instead the
 *    component renders the **absolute** form until it has mounted, then swaps to the relative one —
 *    the absolute form is derived purely from `value`, so both passes agree.
 *
 * Beyond `threshold` it stops being relative at all: "4 August 2024" is more useful than
 * "2 years ago", and a component past the threshold **unsubscribes from the ticker entirely** rather
 * than ticking and ignoring the result.
 */

/* -------------------------------------------------------------------------------------------------
 * The unit ladder
 * -----------------------------------------------------------------------------------------------*/

interface UnitStep {
  unit: Intl.RelativeTimeFormatUnit;
  ms: number;
}

/**
 * Where `Intl.RelativeTimeFormat` changes unit, largest first.
 *
 * Months and years are approximations (30.44 and 365.25 days) because a relative phrase is an
 * approximation: nobody reading "3 months ago" expects it to flip on the calendar-month boundary,
 * and computing exact calendar months here would make "in 1 month" jump to "in 4 weeks" and back as
 * the clock crosses midnight.
 */
const UNITS: UnitStep[] = [
  { unit: "year", ms: 365.25 * MS_PER_DAY },
  { unit: "month", ms: 30.44 * MS_PER_DAY },
  { unit: "week", ms: 7 * MS_PER_DAY },
  { unit: "day", ms: MS_PER_DAY },
  { unit: "hour", ms: MS_PER_HOUR },
  { unit: "minute", ms: MS_PER_MINUTE },
  { unit: "second", ms: MS_PER_SECOND },
];

const relativeFormatters = new Map<string, Intl.RelativeTimeFormat>();

function relativeFormatter(locale: string | undefined, numeric: "auto" | "always") {
  const key = `${locale ?? ""}|${numeric}`;
  const cached = relativeFormatters.get(key);
  if (cached) return cached;
  const made = new Intl.RelativeTimeFormat(locale, { numeric, style: "long" });
  relativeFormatters.set(key, made);
  return made;
}

/**
 * The relative phrase for a signed distance in milliseconds.
 *
 * `numeric: "auto"` is the default because it produces "yesterday" and "tomorrow" rather than
 * "1 day ago" and "in 1 day", which is what a reader expects — and it is locale-aware about which
 * languages have such words at all.
 *
 * Rounding is `Math.round` rather than truncation so 50 minutes reads "in 1 hour", not "in 0
 * hours". A distance under one second is "now", because every rounding rule produces something
 * silly there.
 */
export function formatRelative(
  deltaMs: number,
  locale: string | undefined,
  numeric: "auto" | "always" = "auto",
): string {
  if (!Number.isFinite(deltaMs)) return "";
  const distance = Math.abs(deltaMs);

  try {
    const format = relativeFormatter(locale, numeric);
    if (distance < MS_PER_SECOND) {
      // "now" in the locale's own words, via a zero-second delta.
      return format.format(0, "second");
    }
    for (const step of UNITS) {
      if (distance >= step.ms) {
        return format.format(Math.round(deltaMs / step.ms), step.unit);
      }
    }
    return format.format(Math.round(deltaMs / MS_PER_SECOND), "second");
  } catch {
    // An engine without RelativeTimeFormat: a bare count beats an exception.
    const seconds = Math.round(deltaMs / MS_PER_SECOND);
    return seconds >= 0 ? `in ${seconds}s` : `${-seconds}s ago`;
  }
}

/* -------------------------------------------------------------------------------------------------
 * Reading an instant out of a value
 * -----------------------------------------------------------------------------------------------*/

/**
 * The instant a value names, or null when it does not name one.
 *
 * A `PlainDate` / `PlainDateTime` has no instant by itself, so it needs `timeZone`; that is the
 * boundary rule from CLAUDE.md, enforced by returning null rather than guessing the viewer's zone.
 */
function instantOf(value: TimeValue | null | undefined, timeZone: string | undefined): number | null {
  if (value === null || value === undefined) return null;
  if (typeof value === "number") return Number.isFinite(value) ? value : null;
  if (typeof value !== "object") return null;
  if ("timeZone" in value && "dateTime" in value) return toEpochMs(value as ZonedDateTime);

  const record = value as unknown as Partial<Record<string, number>>;
  const { year, month, day } = record;
  if (typeof year !== "number" || typeof month !== "number" || typeof day !== "number") {
    return null;
  }
  if (timeZone) return null;
  // A wall clock with no zone: read it as UTC rather than as the viewer's zone, so the result is
  // at least deterministic and the same on the server.
  return Date.UTC(
    year,
    month - 1,
    day,
    record.hour ?? 0,
    record.minute ?? 0,
    record.second ?? 0,
    record.millisecond ?? 0,
  );
}

/* -------------------------------------------------------------------------------------------------
 * RelativeTime
 * -----------------------------------------------------------------------------------------------*/

export type RelativeTimeProps = Omit<
  TimeDisplayProps,
  "format" | "formatOptions" | "children"
> & {
  /** Show an absolute date once the value is further away than this, in ms. Default 30 days. */
  threshold?: number;
  /** The format used past the threshold and before mount. Default "medium". */
  absoluteFormat?: TimeDisplayProps["format"];
  /** "auto" (default) yields "yesterday" / "tomorrow"; "always" forces "1 day ago". */
  numeric?: "auto" | "always";
  /**
   * Announce each update in a polite live region. Default **false**: a timestamp that
   * re-announces itself every minute is noise, and the text is read whenever the user reaches it.
   */
  announce?: boolean;
  /** Override "now", in epoch ms. For tests and for a server-supplied clock. */
  now?: number;
};

/**
 * A live relative timestamp.
 *
 * Renders a `<time>` through `TimeDisplay` (so the machine-readable `dateTime` is always the exact
 * value, whatever the visible phrase says) with the relative phrase as its text.
 */
export function RelativeTime({
  value,
  timeZone: timeZoneProp,
  locale: localeProp,
  threshold = 30 * MS_PER_DAY,
  absoluteFormat = "medium",
  numeric = "auto",
  announce = false,
  now: nowProp,
  tooltip,
  className,
  ...rest
}: RelativeTimeProps) {
  const localeConfig = useLocale();
  const locale = localeProp ?? localeConfig.locale;
  const timeZone = timeZoneProp ?? localeConfig.timeZone;

  const instant = instantOf(value, timeZone);

  /**
   * Mounted-on-the-client, without an effect (`useSyncExternalStore` with a never-changing store):
   * `false` on the server and through hydration, `true` after. The first client render therefore
   * matches the server's exactly, and the swap to the relative phrase happens in the commit that
   * follows — no mismatch warning, no flash of a wrong time.
   */
  const mounted = React.useSyncExternalStore(subscribeNever, getTrue, getFalse);

  /**
   * "Now" for the purpose of **deciding** what to do: the caller's override, else the real clock.
   *
   * Read during render rather than from the ticker, because of a genuine chicken and egg — the
   * distance decides both the tick interval and whether to tick at all, so it cannot itself come
   * from the tick. The ticker's job here is only to *trigger* a re-render; this value is what each
   * render is computed from. Both see the same clock, so they never disagree.
   */
  const reference = nowProp ?? (mounted ? Date.now() : 0);
  const rawDelta = instant === null || !mounted ? 0 : instant - reference;
  const beyond = instant !== null && mounted && Math.abs(rawDelta) > threshold;

  // Past the threshold the phrase never changes again, and a fixed `now` never moves, so the
  // component must do NO work: not subscribe and ignore the result, but not subscribe at all.
  const live = mounted && instant !== null && nowProp === undefined && !beyond;
  const interval = live ? tickIntervalFor(rawDelta) : MS_PER_MINUTE;
  // Subscribing re-renders on each tick; the phrase is recomputed from `reference` above.
  useTicker(interval, live);

  const delta = rawDelta;

  // Before mount, and past the threshold, show the absolute form — both are derived from `value`
  // alone, so the server and the client agree.
  const showAbsolute = !mounted || beyond || instant === null;
  const text = showAbsolute ? undefined : formatRelative(delta, locale, numeric);

  if (showAbsolute) {
    return (
      <TimeDisplay
        {...rest}
        value={value}
        timeZone={timeZone}
        locale={locale}
        format={absoluteFormat}
        tooltip={tooltip}
        data-slot="relative-time"
        data-absolute=""
        className={className}
      />
    );
  }

  return (
    <>
      <TimeDisplay
        {...rest}
        value={value}
        timeZone={timeZone}
        locale={locale}
        format={absoluteFormat}
        tooltip={tooltip}
        data-slot="relative-time"
        data-unit={unitOf(delta)}
        className={className}
      >
        {text}
      </TimeDisplay>
      {announce && (
        <span role="status" aria-live="polite" className="sr-only">
          {text}
        </span>
      )}
    </>
  );
}

/** Which unit the phrase is currently using, for styling and for tests. */
function unitOf(deltaMs: number): string {
  const distance = Math.abs(deltaMs);
  for (const step of UNITS) if (distance >= step.ms) return step.unit;
  return "second";
}

const subscribeNever = () => () => {};
const getTrue = () => true;
const getFalse = () => false;

/* -------------------------------------------------------------------------------------------------
 * Countdown
 * -----------------------------------------------------------------------------------------------*/

export interface UseCountdownResult {
  /** Milliseconds remaining, never negative. */
  remainingMs: number;
  /** True once the deadline has passed. */
  expired: boolean;
  /** "02:59:31", for the common fixed-width countdown. */
  text: string;
}

/**
 * Milliseconds until a deadline, on the shared ticker at second resolution.
 *
 * Separate from `RelativeTime` because a countdown is a different thing: it wants exact remaining
 * time in a fixed-width form, not a rounded phrase, and it has a definite end. Like `RelativeTime`
 * it stops subscribing once it is done.
 */
export function useCountdown(deadlineMs: number | null | undefined): UseCountdownResult {
  const valid = typeof deadlineMs === "number" && Number.isFinite(deadlineMs);
  const mounted = React.useSyncExternalStore(subscribeNever, getTrue, getFalse);

  // Read during render, for the same reason `RelativeTime` does: the remaining time decides
  // whether to keep ticking, so it cannot come from the tick.
  const remainingMs =
    !valid || !mounted ? 0 : Math.max(0, (deadlineMs as number) - Date.now());
  const expired = valid && mounted && remainingMs === 0;

  // An expired countdown has nothing left to count: it unsubscribes rather than ticking silently.
  useTicker(MS_PER_SECOND, mounted && valid && !expired);

  return { remainingMs, expired, text: formatCountdown(remainingMs) };
}

/** "59:31" under an hour, "02:59:31" beyond it. */
export function formatCountdown(remainingMs: number): string {
  const total = Math.max(0, Math.floor(remainingMs / MS_PER_SECOND));
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const seconds = total % 60;
  const pad = (value: number) => String(value).padStart(2, "0");
  return hours > 0 ? `${hours}:${pad(minutes)}:${pad(seconds)}` : `${pad(minutes)}:${pad(seconds)}`;
}

export type CountdownProps = Omit<React.ComponentProps<"span">, "children"> & {
  /** The deadline, in epoch milliseconds. */
  deadline: number | null | undefined;
  /** Shown once the deadline passes. */
  expiredLabel?: React.ReactNode;
  locale?: string;
};

/**
 * A fixed-width countdown.
 *
 * `aria-live` is deliberately absent for the same reason `RelativeTime` has none: a per-second
 * announcement is unusable. The surrounding UI announces the *outcome* ("Time's up") instead, which
 * is what the user actually needs to hear.
 */
export function Countdown({
  deadline,
  expiredLabel = "0:00",
  locale: localeProp,
  className,
  ...rest
}: CountdownProps) {
  const localeConfig = useLocale();
  const locale = localeProp ?? localeConfig.locale;
  const { text, expired, remainingMs } = useCountdown(deadline);

  return (
    <span
      {...rest}
      data-slot="countdown"
      data-state={expired ? "expired" : "running"}
      // The spoken form is the full phrase; the visible one is the compact clock.
      aria-label={
        expired
          ? undefined
          : formatInstant(locale, { minute: "numeric", second: "numeric" }, remainingMs)
      }
      className={cn("tabular-nums", className)}
    >
      {expired ? expiredLabel : text}
    </span>
  );
}
