import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, render, screen } from "@testing-library/react";
import { expectNoAxeViolations } from "@/test/axe";
import { must } from "@/test/must";
import { resetTickers } from "@/lib/use-ticker";
import { fromInstant, instantFromISO } from "@/lib/timezone";
import { TimeDisplay } from "./time-display";
import { Countdown, RelativeTime, formatCountdown, formatRelative } from "./relative-time";

/**
 * Every assertion is a fixed literal, so a leaking host zone fails the run rather than quietly
 * passing wherever the suite happens to be executed.
 */

/** 2026-12-08T09:00 India = 2026-12-08T03:30Z. */
const KOLKATA_9AM = must(instantFromISO("2026-12-08T09:00:00+05:30"), "instant");

beforeEach(() => {
  // The ticker registry is module-level by design (one timer per page, not one per clock).
  // Swapping the timer implementation between tests strands the previous one's timer id, so each
  // test starts from a clean registry. See the note on `resetTickers`.
  resetTickers();
});

afterEach(() => {
  resetTickers();
  vi.useRealTimers();
});

describe("TimeDisplay machine-readable value", () => {
  it("writes an ISO date for a PlainDate", () => {
    const { container } = render(
      <TimeDisplay value={{ year: 2026, month: 12, day: 8 }} locale="en-GB" />,
    );
    expect(must(container.querySelector("time"))).toHaveAttribute("datetime", "2026-12-08");
  });

  it("writes an ISO time for a PlainTime", () => {
    const { container } = render(
      <TimeDisplay value={{ hour: 9, minute: 0, second: 0, millisecond: 0 }} locale="en-GB" />,
    );
    expect(must(container.querySelector("time"))).toHaveAttribute("datetime", "09:00");
  });

  it("writes an ISO date-time for a PlainDateTime", () => {
    const { container } = render(
      <TimeDisplay
        value={{ year: 2026, month: 12, day: 8, hour: 9, minute: 0, second: 0, millisecond: 0 }}
        locale="en-GB"
      />,
    );
    expect(must(container.querySelector("time"))).toHaveAttribute(
      "datetime",
      "2026-12-08T09:00",
    );
  });

  it("writes RFC 9557 — offset AND zone — for an instant", () => {
    const { container } = render(
      <TimeDisplay value={KOLKATA_9AM} timeZone="Asia/Kolkata" locale="en-GB" />,
    );
    // The zone annotation is what makes an overlap round-trip; the offset alone cannot.
    expect(must(container.querySelector("time"))).toHaveAttribute(
      "datetime",
      "2026-12-08T09:00:00+05:30[Asia/Kolkata]",
    );
  });

  it("writes the strict HTML form with machineFormat=\"utc\"", () => {
    const { container } = render(
      <TimeDisplay
        value={KOLKATA_9AM}
        timeZone="Asia/Kolkata"
        machineFormat="utc"
        locale="en-GB"
      />,
    );
    expect(must(container.querySelector("time"))).toHaveAttribute(
      "datetime",
      "2026-12-08T03:30:00.000Z",
    );
  });
});

describe("TimeDisplay rendering", () => {
  it("formats a wall-clock date-time in UTC, so no zone can shift the day", () => {
    render(
      <TimeDisplay
        value={{ year: 2026, month: 12, day: 8, hour: 0, minute: 30, second: 0, millisecond: 0 }}
        locale="en-GB"
        format="date"
      />,
    );
    // 00:30 on the 8th stays the 8th in every host zone.
    expect(screen.getByText("8 Dec 2026")).toBeInTheDocument();
  });

  it("formats an instant in the value's zone", () => {
    render(<TimeDisplay value={KOLKATA_9AM} timeZone="Asia/Kolkata" locale="en-GB" format="time" />);
    expect(screen.getByText("09:00")).toBeInTheDocument();
  });

  it("converts a ZonedDateTime to the display zone, keeping the instant", () => {
    const zoned = fromInstant(KOLKATA_9AM, "Asia/Kolkata");
    render(<TimeDisplay value={zoned} timeZone="UTC" locale="en-GB" format="time" />);
    expect(screen.getByText("03:30")).toBeInTheDocument();
  });

  it("renders a placeholder for a null value", () => {
    render(<TimeDisplay value={null} placeholder="Not set" />);
    expect(screen.getByText("Not set")).toBeInTheDocument();
  });

  it("appends the zone abbreviation with showZone", () => {
    const { container } = render(
      <TimeDisplay
        value={KOLKATA_9AM}
        timeZone="Asia/Kolkata"
        showZone
        locale="en-GB"
        format="time"
      />,
    );
    expect(must(container.querySelector("time")).textContent).toMatch(/GMT\+5:30/);
  });

  it("has no axe violations", async () => {
    const { container } = render(
      <TimeDisplay value={KOLKATA_9AM} timeZone="Asia/Kolkata" locale="en-GB" />,
    );
    await expectNoAxeViolations(container);
  });

  it("is keyboard reachable only when it has a tooltip", () => {
    const { container, rerender } = render(<TimeDisplay value={KOLKATA_9AM} timeZone="UTC" />);
    expect(must(container.querySelector("time"))).not.toHaveAttribute("tabindex");
    rerender(<TimeDisplay value={KOLKATA_9AM} timeZone="UTC" tooltip />);
    expect(must(container.querySelector("time"))).toHaveAttribute("tabindex", "0");
  });
});

describe("formatRelative", () => {
  it("uses the largest unit the distance reaches, rounded", () => {
    // Under an hour stays in minutes; 70 minutes rounds to "in 1 hour", not "in 70 minutes".
    expect(formatRelative(50 * 60_000, "en-US")).toBe("in 50 minutes");
    expect(formatRelative(70 * 60_000, "en-US")).toBe("in 1 hour");
    expect(formatRelative(-110 * 60_000, "en-US")).toBe("2 hours ago");
  });

  it("uses the locale's words for a single day", () => {
    expect(formatRelative(24 * 3600_000, "en-US")).toBe("tomorrow");
    expect(formatRelative(-24 * 3600_000, "en-US")).toBe("yesterday");
  });

  it("forces numbers with numeric=\"always\"", () => {
    expect(formatRelative(24 * 3600_000, "en-US", "always")).toBe("in 1 day");
  });

  it("says now under a second", () => {
    expect(formatRelative(400, "en-US")).toBe("now");
  });
});

describe("RelativeTime", () => {
  it("renders the relative phrase once mounted", () => {
    const now = KOLKATA_9AM;
    render(
      <RelativeTime
        value={now - 2 * 24 * 3600_000}
        timeZone="Asia/Kolkata"
        locale="en-US"
        now={now}
      />,
    );
    expect(screen.getByText("2 days ago")).toBeInTheDocument();
  });

  it("keeps the exact value in dateTime whatever the phrase says", () => {
    const { container } = render(
      <RelativeTime
        value={KOLKATA_9AM}
        timeZone="Asia/Kolkata"
        locale="en-US"
        now={KOLKATA_9AM + 3600_000}
      />,
    );
    expect(must(container.querySelector("time"))).toHaveAttribute(
      "datetime",
      "2026-12-08T09:00:00+05:30[Asia/Kolkata]",
    );
  });

  it("switches to an absolute date past the threshold", () => {
    const now = KOLKATA_9AM;
    const { container } = render(
      <RelativeTime
        value={now - 365 * 24 * 3600_000}
        timeZone="Asia/Kolkata"
        locale="en-GB"
        threshold={30 * 24 * 3600_000}
        absoluteFormat="date"
        now={now}
      />,
    );
    const time = must(container.querySelector("time"));
    expect(time).toHaveAttribute("data-absolute", "");
    expect(time.textContent).toBe("8 Dec 2025");
  });

  it("does NOT create a live region by default", () => {
    const { container } = render(
      <RelativeTime value={KOLKATA_9AM - 3600_000} timeZone="UTC" now={KOLKATA_9AM} />,
    );
    // A timestamp that re-announces itself every minute is unusable noise.
    expect(container.querySelector("[aria-live]")).toBeNull();
  });

  it("opts into a polite live region with announce", () => {
    const { container } = render(
      <RelativeTime value={KOLKATA_9AM - 3600_000} timeZone="UTC" announce now={KOLKATA_9AM} />,
    );
    const region = must(container.querySelector("[aria-live]"));
    expect(region).toHaveAttribute("aria-live", "polite");
    expect(region).toHaveTextContent("1 hour ago");
  });

  it("has no axe violations", async () => {
    const { container } = render(
      <RelativeTime value={KOLKATA_9AM - 3600_000} timeZone="UTC" now={KOLKATA_9AM} announce />,
    );
    await expectNoAxeViolations(container);
  });
});

describe("RelativeTime ticking", () => {
  it("picks a seconds interval when seconds away, and minutes when minutes away", () => {
    vi.useFakeTimers();
    const base = KOLKATA_9AM;
    vi.setSystemTime(base);
    const spy = vi.spyOn(globalThis, "setTimeout");

    // 30 seconds away: the phrase changes every second, so the ticker must be a seconds one.
    const { unmount } = render(<RelativeTime value={base + 30_000} timeZone="UTC" locale="en-US" />);
    const seconds = spy.mock.calls.map((call) => Number(call[1]));
    // The shared ticker aligns to the next boundary, so a 1s ticker schedules at most ~1001ms.
    expect(seconds.some((delay) => delay > 0 && delay <= 1001)).toBe(true);
    unmount();

    spy.mockClear();
    // 3 hours away: an hourly tick is plenty; a per-second one would wake the page 3,600 times.
    render(<RelativeTime value={base + 3 * 3600_000} timeZone="UTC" locale="en-US" />);
    const hours = spy.mock.calls.map((call) => Number(call[1]));
    expect(hours.every((delay) => delay > 1001)).toBe(true);
    spy.mockRestore();
  });

  it("does not subscribe at all past the threshold", () => {
    vi.useFakeTimers();
    const base = KOLKATA_9AM;
    vi.setSystemTime(base);
    const spy = vi.spyOn(globalThis, "setTimeout");
    render(
      <RelativeTime
        value={base - 400 * 24 * 3600_000}
        timeZone="UTC"
        threshold={30 * 24 * 3600_000}
      />,
    );
    // No work at all, not "tick and ignore the result".
    expect(spy).not.toHaveBeenCalled();
    spy.mockRestore();
  });

  it("stops the timer while the tab is hidden and catches up on return", () => {
    vi.useFakeTimers();
    const base = KOLKATA_9AM;
    vi.setSystemTime(base);
    render(<RelativeTime value={base + 30_000} timeZone="UTC" locale="en-US" />);
    expect(screen.getByText("in 30 seconds")).toBeInTheDocument();

    const clearSpy = vi.spyOn(globalThis, "clearTimeout");
    Object.defineProperty(document, "hidden", { value: true, configurable: true });
    act(() => {
      document.dispatchEvent(new Event("visibilitychange"));
    });
    expect(clearSpy).toHaveBeenCalled();

    // Twenty seconds pass while hidden; the text must be right the instant we come back, not at
    // the next boundary.
    vi.setSystemTime(base + 20_000);
    Object.defineProperty(document, "hidden", { value: false, configurable: true });
    act(() => {
      document.dispatchEvent(new Event("visibilitychange"));
    });
    expect(screen.getByText("in 10 seconds")).toBeInTheDocument();
    clearSpy.mockRestore();
  });

  it("shares ONE timer across many instances", () => {
    vi.useFakeTimers();
    const base = KOLKATA_9AM;
    vi.setSystemTime(base);
    const spy = vi.spyOn(globalThis, "setTimeout");
    render(
      <>
        {Array.from({ length: 20 }, (_, index) => (
          <RelativeTime key={index} value={base + 3 * 3600_000 + index} timeZone="UTC" />
        ))}
      </>,
    );
    // Twenty rows, one interval: the whole point of the shared ticker registry.
    expect(spy).toHaveBeenCalledTimes(1);
    spy.mockRestore();
  });
});

describe("Countdown", () => {
  it("formats remaining time", () => {
    expect(formatCountdown(59 * 1000 + 31_000)).toBe("01:30");
    expect(formatCountdown(2 * 3600_000 + 59 * 60_000 + 31_000)).toBe("2:59:31");
    expect(formatCountdown(-1)).toBe("00:00");
  });

  it("renders a running then an expired state", () => {
    vi.useFakeTimers();
    const base = KOLKATA_9AM;
    vi.setSystemTime(base);
    const { container } = render(<Countdown deadline={base + 2000} />);
    expect(must(container.querySelector("[data-slot=countdown]"))).toHaveAttribute(
      "data-state",
      "running",
    );

    act(() => {
      vi.setSystemTime(base + 3000);
      vi.advanceTimersByTime(3000);
    });
    expect(must(container.querySelector("[data-slot=countdown]"))).toHaveAttribute(
      "data-state",
      "expired",
    );
  });

  it("has no live region: a per-second announcement is unusable", () => {
    vi.useFakeTimers();
    vi.setSystemTime(KOLKATA_9AM);
    const { container } = render(<Countdown deadline={KOLKATA_9AM + 60_000} />);
    expect(container.querySelector("[aria-live]")).toBeNull();
  });
});
