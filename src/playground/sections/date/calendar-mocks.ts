import { SLOW_NETWORK_MS } from "@/playground/lib/mock";
import { addDays, dayOfWeek, daysInMonth, toISODate, type PlainDate } from "@/lib/date";
import type { BookingDay, CalendarEvent } from "@/registry/ui/calendar";

const LATENCY_MS = 400;

export interface NetworkFlags {
  slow: boolean;
  fail: boolean;
}

/**
 * Settles after the simulated latency, or rejects when "Fail requests" is on. Rejects with a
 * real `AbortError` on abort, so the calendar's stale-response handling is exercised rather
 * than bypassed.
 */
function respond<T>(value: T, flags: NetworkFlags, signal: AbortSignal): Promise<T> {
  const delay = LATENCY_MS + (flags.slow ? SLOW_NETWORK_MS : 0);
  return new Promise<T>((resolve, reject) => {
    if (signal.aborted) {
      reject(new DOMException("Aborted", "AbortError"));
      return;
    }
    const onAbort = () => {
      window.clearTimeout(timer);
      reject(new DOMException("Aborted", "AbortError"));
    };
    const timer = window.setTimeout(() => {
      signal.removeEventListener("abort", onAbort);
      if (flags.fail) reject(new Error("Couldn't load this month (playground: Fail requests)."));
      else resolve(value);
    }, delay);
    signal.addEventListener("abort", onAbort, { once: true });
  });
}

/**
 * A deterministic pseudo-random number in [0, 1) for a date.
 *
 * Deterministic on purpose: prices and availability must not change when a month is revisited,
 * or the cache would look broken and the demo would be impossible to reason about.
 */
function hash(date: PlainDate, salt: number): number {
  let value = (date.year * 10_000 + date.month * 100 + date.day) * 2_654_435_761 + salt;
  value = (value ^ (value >>> 15)) >>> 0;
  value = (value * 1_597_334_677) >>> 0;
  return ((value ^ (value >>> 13)) >>> 0) / 4_294_967_296;
}

/** Nightly prices plus a scattering of booked days. */
export function makeLoadBookingMonth(flags: NetworkFlags, currency = "£") {
  return (month: PlainDate, context: { signal: AbortSignal }) => {
    const data: Record<string, BookingDay> = {};
    const total = daysInMonth(month.year, month.month);
    for (let day = 1; day <= total; day++) {
      const date: PlainDate = { year: month.year, month: month.month, day };
      const roll = hash(date, 1);
      // Roughly one night in six is booked, and weekends cost more. dayOfWeek, not a Date:
      // the Dates rule applies to playground code too.
      const weekend = dayOfWeek(date) === 0 || dayOfWeek(date) === 6;
      data[toISODate(date)] = {
        unavailable: roll < 0.16,
        price: `${currency}${Math.round(90 + hash(date, 2) * 60 + (weekend ? 40 : 0))}`,
      };
    }
    return respond(data, flags, context.signal);
  };
}

const TITLES = [
  "Standup",
  "Design review",
  "1:1 with Sam",
  "Release planning",
  "Customer call",
  "Retro",
  "Lunch & learn",
];

/** Zero to three events per day, stable per date. */
export function makeLoadEventMonth(flags: NetworkFlags) {
  return (month: PlainDate, context: { signal: AbortSignal }) => {
    const data: Record<string, CalendarEvent[]> = {};
    const total = daysInMonth(month.year, month.month);
    for (let day = 1; day <= total; day++) {
      const date: PlainDate = { year: month.year, month: month.month, day };
      const count = Math.floor(hash(date, 3) * 4);
      if (count === 0) continue;
      data[toISODate(date)] = Array.from({ length: count }, (_, index) => ({
        id: `${toISODate(date)}-${index}`,
        title: TITLES[(day + index) % TITLES.length] ?? "Meeting",
        time: `${String(9 + index * 2).padStart(2, "0")}:00`,
      }));
    }
    return respond(data, flags, context.signal);
  };
}

/** A few days around `from` marked unavailable, for the static demos. */
export function unavailableAround(from: PlainDate, offsets: readonly number[]): Set<string> {
  return new Set(offsets.map((offset) => toISODate(addDays(from, offset))));
}
