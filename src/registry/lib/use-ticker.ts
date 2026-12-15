import * as React from "react";

/**
 * One timer for every live clock on the page.
 *
 * **Why a registry at module level.** A TimeZoneSelect showing the current time beside four
 * hundred zones, plus a dozen `RelativeTime`s, is four hundred and twelve `setInterval`s if each
 * component runs its own — four hundred and twelve wake-ups a minute, four hundred and twelve
 * timers to clean up, and four hundred and twelve chances to leak one. It is also four hundred and
 * twelve *independent* schedules, so the row at the top of the list updates a fraction of a second
 * before the row below it and the column visibly shimmers.
 *
 * This is the same exception `@/lib/use-animation-frame` and `@/lib/use-pointer` take, for the same
 * reason and under the same rule: a page-level **subscription registry** may live at module scope.
 * It holds subscribers and the latest reading, never per-instance component state, so two
 * independent instances still cannot affect one another.
 *
 * **Aligned to the wall clock.** Each tick is scheduled for the next whole interval boundary, not
 * `interval` milliseconds from now. A minute ticker therefore fires at :00 of every minute, which
 * is when a displayed "9:07" actually becomes "9:08" — a drifting timer shows the wrong minute for
 * up to a minute, which is the entire minute it is wrong for.
 *
 * **Paused when hidden.** No timer runs while `document.hidden`, and subscribers are re-notified
 * on the way back, so a tab left open for an hour shows the right time the instant it is focused
 * rather than at the next boundary.
 */

type Listener = () => void;

interface Group {
  listeners: Set<Listener>;
  timer: ReturnType<typeof setTimeout> | null;
}

/** One group per interval length, so a seconds ticker and a minutes ticker share nothing. */
const groups = new Map<number, Group>();

const MINUTE = 60_000;

function schedule(interval: number, group: Group) {
  if (group.timer !== null) return;
  if (typeof document !== "undefined" && document.hidden) return;
  if (group.listeners.size === 0) return;

  // Align to the next boundary. +1ms so a timer that fires a hair early does not land on the same
  // interval twice and skip a tick.
  const now = Date.now();
  const delay = interval - (now % interval) + 1;

  group.timer = setTimeout(() => {
    group.timer = null;
    for (const listener of [...group.listeners]) listener();
    schedule(interval, group);
  }, delay);
}

function stop(group: Group) {
  if (group.timer === null) return;
  try {
    clearTimeout(group.timer);
  } catch {
    // A timer id the current implementation does not recognise (see `resetTickers`). The id is
    // dropped either way, which is the part that matters.
  }
  group.timer = null;
}

let visibilityBound = false;

function bindVisibility() {
  if (visibilityBound || typeof document === "undefined") return;
  visibilityBound = true;
  document.addEventListener("visibilitychange", () => {
    for (const [interval, group] of groups) {
      if (document.hidden) {
        stop(group);
      } else {
        // Catch up immediately: the displayed time is stale by however long the tab was away.
        for (const listener of [...group.listeners]) listener();
        schedule(interval, group);
      }
    }
  });
}

/**
 * Subscribes to a wall-clock-aligned tick. Returns an unsubscribe function.
 *
 * Usable outside React, which is why it is separate from the hook.
 */
export function subscribeTicker(listener: Listener, interval = MINUTE): () => void {
  const safe = Number.isFinite(interval) && interval >= 250 ? Math.floor(interval) : MINUTE;
  bindVisibility();

  let group = groups.get(safe);
  if (!group) {
    group = { listeners: new Set(), timer: null };
    groups.set(safe, group);
  }
  group.listeners.add(listener);
  schedule(safe, group);

  return () => {
    const found = groups.get(safe);
    if (!found) return;
    found.listeners.delete(listener);
    if (found.listeners.size === 0) {
      stop(found);
      // Drop the group entirely, so the Diagnostics panel's counts return to where they started.
      groups.delete(safe);
    }
  };
}

/**
 * Re-renders the component on every tick, and gives the current time in epoch milliseconds.
 *
 * `interval` is how often it ticks; `enabled` turns the subscription off entirely (a
 * `RelativeTime` past its absolute-date threshold never needs to tick again, and an unsubscribed
 * component must do **no work at all**, not merely ignore the result).
 *
 * The value is read through `useSyncExternalStore`, so a server render and the first client render
 * agree: the server snapshot is a fixed 0, and the component is expected to render an absolute
 * string from its `value` prop rather than anything derived from "now" until it has mounted.
 */
export function useTicker(interval = MINUTE, enabled = true): number {
  const subscribe = React.useCallback(
    (onChange: () => void) => (enabled ? subscribeTicker(onChange, interval) : () => {}),
    [interval, enabled],
  );

  return React.useSyncExternalStore(subscribe, getNow, getServerNow);
}

/**
 * `Date.now()` changes on every call, which `useSyncExternalStore` would treat as a changed
 * snapshot and loop on. Quantising to the tick boundary makes the snapshot stable between ticks.
 */
let cached = 0;

function getNow(): number {
  const now = Date.now();
  // Only advance the cached reading when a whole second has passed; sub-second churn is never
  // what a ticker subscriber is displaying.
  //
  // `Math.abs` rather than a forward-only comparison, because the clock can also move BACKWARDS:
  // a test rewinding a fake timer, an NTP correction, or a user changing the system clock. A
  // forward-only check would pin the snapshot at the old, higher reading, `useSyncExternalStore`
  // would see it unchanged, and every subscriber would stop re-rendering until real time caught
  // up — which in a test is never.
  if (Math.abs(now - cached) >= 1000) cached = now;
  return cached;
}

function getServerNow(): number {
  return 0;
}

/**
 * How often a relative time needs to update, given how far away it is.
 *
 * "in 30 seconds" has to tick every second to stay honest; "in 3 hours" changing once an hour is
 * plenty, and ticking it every second would wake the page 3,600 times to render the same string.
 * The thresholds match where `Intl.RelativeTimeFormat`'s own unit changes.
 */
export function tickIntervalFor(distanceMs: number): number {
  const distance = Math.abs(distanceMs);
  if (distance < MINUTE) return 1_000;
  if (distance < 60 * MINUTE) return MINUTE;
  return 60 * MINUTE;
}

export const TICK_MINUTE = MINUTE;
export const TICK_SECOND = 1_000;

/**
 * Drops every group and its timer. **For tests only.**
 *
 * A module-level registry outlives an individual test, and a suite that swaps the timer
 * implementation (`vi.useFakeTimers()` / `vi.useRealTimers()`) leaves behind a timer id issued by
 * the *previous* implementation: `clearTimeout` on the new one does not recognise it, so the group
 * keeps a non-null `timer` and `schedule` declines to start another one forever after. That is an
 * artifact of the swap and cannot happen in a browser, where there is one timer implementation for
 * the life of the page — but it makes every test after the first in a file fail silently, so the
 * escape hatch is worth its four lines.
 *
 * Call it in `beforeEach`. It is a no-op in a real page with live subscribers, which would simply
 * re-subscribe on their next render.
 */
export function resetTickers(): void {
  for (const group of groups.values()) stop(group);
  groups.clear();
  // The quantised "now" snapshot is module-level too, and a test that rewinds the clock would
  // otherwise keep reading the previous test's later reading.
  cached = 0;
}
