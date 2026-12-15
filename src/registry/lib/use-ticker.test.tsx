import * as React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, render, screen } from "@testing-library/react";
import {
  TICK_MINUTE,
  TICK_SECOND,
  resetTickers,
  subscribeTicker,
  tickIntervalFor,
  useTicker,
} from "./use-ticker";

beforeEach(() => {
  // The registry is module-level by design (see the file's note). Swapping the timer
  // implementation between tests strands the previous one's timer id, so each test starts from a
  // clean registry.
  resetTickers();
});

afterEach(() => {
  resetTickers();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

/** Counts how many timers are outstanding, which is what "one shared ticker" means in practice. */
function pendingTimers(): number {
  return vi.getTimerCount();
}

describe("subscribeTicker", () => {
  it("fires on the wall-clock boundary, not `interval` from now", () => {
    vi.useFakeTimers();
    // 20 seconds past the minute: the first tick is due in 40 seconds, not 60.
    vi.setSystemTime(new Date(Date.UTC(2026, 11, 10, 9, 0, 20)));
    const listener = vi.fn();
    const stop = subscribeTicker(listener, TICK_MINUTE);

    vi.advanceTimersByTime(39_000);
    expect(listener).not.toHaveBeenCalled();
    vi.advanceTimersByTime(2_000);
    expect(listener).toHaveBeenCalledTimes(1);

    stop();
  });

  it("keeps ticking on each subsequent boundary", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(Date.UTC(2026, 11, 10, 9, 0, 0)));
    const listener = vi.fn();
    const stop = subscribeTicker(listener, TICK_MINUTE);

    vi.advanceTimersByTime(3 * TICK_MINUTE + 10);
    expect(listener).toHaveBeenCalledTimes(3);

    stop();
  });

  it("runs ONE timer for many subscribers at the same interval", () => {
    // The acceptance criterion: four hundred zone rows must not be four hundred timers.
    vi.useFakeTimers();
    vi.setSystemTime(new Date(Date.UTC(2026, 11, 10, 9, 0, 0)));

    const listeners = Array.from({ length: 50 }, () => vi.fn());
    const stops = listeners.map((listener) => subscribeTicker(listener, TICK_MINUTE));

    expect(pendingTimers()).toBe(1);

    vi.advanceTimersByTime(TICK_MINUTE + 10);
    // All fifty were notified by that single timer.
    for (const listener of listeners) expect(listener).toHaveBeenCalledTimes(1);

    for (const stop of stops) stop();
  });

  it("keeps separate groups for different intervals", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(Date.UTC(2026, 11, 10, 9, 0, 0)));
    const perSecond = vi.fn();
    const perMinute = vi.fn();
    const stopA = subscribeTicker(perSecond, TICK_SECOND);
    const stopB = subscribeTicker(perMinute, TICK_MINUTE);

    expect(pendingTimers()).toBe(2);
    // Each tick is scheduled for the boundary +1ms, so five whole seconds plus a little covers
    // exactly five ticks of the per-second group and none of the per-minute one.
    vi.advanceTimersByTime(5_000 + 10);
    expect(perSecond).toHaveBeenCalledTimes(5);
    expect(perMinute).not.toHaveBeenCalled();

    stopA();
    stopB();
  });

  it("stops the timer entirely when the last subscriber leaves", () => {
    // The leak check: unmounting everything must return the counts to where they started.
    vi.useFakeTimers();
    vi.setSystemTime(new Date(Date.UTC(2026, 11, 10, 9, 0, 0)));
    const before = pendingTimers();

    const stops = [vi.fn(), vi.fn(), vi.fn()].map((listener) =>
      subscribeTicker(listener, TICK_MINUTE),
    );
    expect(pendingTimers()).toBe(before + 1);

    for (const stop of stops) stop();
    expect(pendingTimers()).toBe(before);
  });

  it("is safe to unsubscribe twice", () => {
    vi.useFakeTimers();
    const stop = subscribeTicker(vi.fn(), TICK_MINUTE);
    stop();
    expect(() => {
      stop();
    }).not.toThrow();
  });

  it("falls back to a minute for a nonsense interval", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(Date.UTC(2026, 11, 10, 9, 0, 0)));
    const listener = vi.fn();
    const stop = subscribeTicker(listener, Number.NaN);
    vi.advanceTimersByTime(TICK_MINUTE + 10);
    expect(listener).toHaveBeenCalledTimes(1);
    stop();
  });

  it("does not start a timer while the tab is hidden, and catches up on return", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(Date.UTC(2026, 11, 10, 9, 0, 0)));
    const hidden = vi.spyOn(document, "hidden", "get").mockReturnValue(true);

    const listener = vi.fn();
    const stop = subscribeTicker(listener, TICK_MINUTE);
    // Hidden means NO work at all, not merely an ignored result.
    expect(pendingTimers()).toBe(0);
    vi.advanceTimersByTime(5 * TICK_MINUTE);
    expect(listener).not.toHaveBeenCalled();

    hidden.mockReturnValue(false);
    act(() => {
      document.dispatchEvent(new Event("visibilitychange"));
    });
    // The displayed time was stale for five minutes, so it updates immediately rather than at
    // the next boundary.
    expect(listener).toHaveBeenCalledTimes(1);
    expect(pendingTimers()).toBe(1);

    stop();
  });
});

describe("useTicker", () => {
  function Clock({ interval = TICK_MINUTE, enabled = true }: { interval?: number; enabled?: boolean }) {
    const renders = React.useRef(0);
    renders.current += 1;
    useTicker(interval, enabled);
    return <span data-testid="renders">{renders.current}</span>;
  }

  it("re-renders the component on each tick", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(Date.UTC(2026, 11, 10, 9, 0, 0)));
    render(<Clock interval={TICK_SECOND} />);
    const before = Number(screen.getByTestId("renders").textContent);

    act(() => {
      vi.advanceTimersByTime(3_000);
    });
    expect(Number(screen.getByTestId("renders").textContent)).toBeGreaterThan(before);
  });

  it("does NO work at all when disabled", () => {
    // A RelativeTime past its absolute threshold never needs to tick again.
    vi.useFakeTimers();
    vi.setSystemTime(new Date(Date.UTC(2026, 11, 10, 9, 0, 0)));
    const before = pendingTimers();
    render(<Clock enabled={false} />);
    expect(pendingTimers()).toBe(before);
  });

  it("shares one timer across many mounted components", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(Date.UTC(2026, 11, 10, 9, 0, 0)));
    const before = pendingTimers();
    render(
      <>
        {Array.from({ length: 20 }, (_, index) => (
          <Clock key={index} />
        ))}
      </>,
    );
    expect(pendingTimers()).toBe(before + 1);
  });

  it("unsubscribes on unmount, leaving no timer behind", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(Date.UTC(2026, 11, 10, 9, 0, 0)));
    const before = pendingTimers();
    const view = render(<Clock />);
    expect(pendingTimers()).toBe(before + 1);
    view.unmount();
    expect(pendingTimers()).toBe(before);
  });

  it("survives mounting and unmounting ten times with no accumulation", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(Date.UTC(2026, 11, 10, 9, 0, 0)));
    const before = pendingTimers();
    for (let round = 0; round < 10; round++) {
      const view = render(<Clock />);
      view.unmount();
    }
    expect(pendingTimers()).toBe(before);
  });
});

describe("tickIntervalFor", () => {
  it("ticks per second under a minute", () => {
    expect(tickIntervalFor(0)).toBe(TICK_SECOND);
    expect(tickIntervalFor(30_000)).toBe(TICK_SECOND);
    expect(tickIntervalFor(-30_000)).toBe(TICK_SECOND);
  });

  it("ticks per minute under an hour", () => {
    expect(tickIntervalFor(5 * TICK_MINUTE)).toBe(TICK_MINUTE);
    expect(tickIntervalFor(59 * TICK_MINUTE)).toBe(TICK_MINUTE);
    expect(tickIntervalFor(-5 * TICK_MINUTE)).toBe(TICK_MINUTE);
  });

  it("ticks per hour beyond that", () => {
    // "in 3 hours" changing once an hour is plenty; ticking it per second would wake the page
    // 3,600 times to render the same string.
    expect(tickIntervalFor(3 * 60 * TICK_MINUTE)).toBe(60 * TICK_MINUTE);
    expect(tickIntervalFor(5 * 24 * 60 * TICK_MINUTE)).toBe(60 * TICK_MINUTE);
  });

  it("is symmetric: past and future of the same distance tick alike", () => {
    for (const distance of [500, 30_000, 5 * TICK_MINUTE, 10 * 60 * TICK_MINUTE]) {
      expect(tickIntervalFor(distance)).toBe(tickIntervalFor(-distance));
    }
  });
});
