import * as React from "react";
import { describe, expect, it, vi } from "vitest";
import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MotionConfig } from "motion/react";
import { LocaleProvider } from "@/lib/locale";
import { expectNoAxeViolations } from "@/test/axe";
import { must } from "@/test/must";
import { setIntersecting } from "@/test/observers";
import {
  computeDelta,
  deltaSentiment,
  formatStatBytes,
  formatStatDuration,
  formatStatValue,
  Stat,
  StatGrid,
  StatValue,
} from "./stat";
import { SimpleStat } from "./simple-stat";
import { SparklineStat } from "./sparkline-stat";
import { GoalStat, goalProgress } from "./goal-stat";
import { CompactStat } from "./compact-stat";
import { ComparisonStat } from "./comparison-stat";
import { BreakdownStat, breakdownPercents } from "./breakdown-stat";
import { LiveStat } from "./live-stat";

const usd = { style: "currency", currency: "USD", maximumFractionDigits: 0 } as const;

// The host locale varies (en-IN groups 12,34,567), so every rendered test pins en-US.
const Reduced = ({ children }: { children: React.ReactNode }) => (
  <LocaleProvider locale="en-US">
    <MotionConfig reducedMotion="always">{children}</MotionConfig>
  </LocaleProvider>
);
const EnUS = ({ children }: { children: React.ReactNode }) => <LocaleProvider locale="en-US">{children}</LocaleProvider>;
const en = { locale: "en-US" } as const;

function renderReduced(ui: React.ReactElement) {
  return render(ui, { wrapper: Reduced });
}

const slot = (container: Element, name: string) => container.querySelector(`[data-slot="${name}"]`);
const srValue = (container: Element) => must(slot(container, "stat-value-sr")).textContent;
const srDelta = (container: Element) => must(slot(container, "stat-delta-sr")).textContent;
const liveRegion = (container: Element) => must(container.querySelector('[role="status"]'));
const visibleValue = (container: Element) =>
  must(container.querySelector('[data-slot="stat-value-visible"] > span:last-child')).textContent;

/* -------------------------------------------------------------------------------------------------
 * Pure maths
 * -----------------------------------------------------------------------------------------------*/

describe("computeDelta", () => {
  it("computes the absolute and relative change", () => {
    const d = must(computeDelta(112, 100));
    expect(d.absolute).toBe(12);
    expect(d.percent).toBeCloseTo(0.12);
    expect(d.direction).toBe("up");
    expect(d.isNew).toBe(false);
    expect(must(computeDelta(80, 100)).direction).toBe("down");
  });

  it("previous = 0 has no percentage and is New, never Infinity", () => {
    const d = must(computeDelta(5, 0));
    expect(d.percent).toBeNull();
    expect(d.isNew).toBe(true);
    expect(d.direction).toBe("up");
    const neg = must(computeDelta(-5, 0));
    expect(neg.direction).toBe("down");
    expect(neg.isNew).toBe(true);
    // Nothing to nothing is flat, not new.
    const zero = must(computeDelta(0, 0));
    expect(zero.direction).toBe("flat");
    expect(zero.isNew).toBe(false);
    expect(zero.percent).toBeNull();
  });

  it("divides by |previous|, so negative baselines keep a meaningful sign", () => {
    expect(must(computeDelta(-5, -10)).percent).toBeCloseTo(0.5);
    expect(must(computeDelta(-5, -10)).direction).toBe("up");
    expect(must(computeDelta(-15, -10)).percent).toBeCloseTo(-0.5);
    expect(must(computeDelta(5, -10)).percent).toBeCloseTo(1.5);
  });

  it("treats float noise as no change", () => {
    const d = must(computeDelta(0.1 + 0.2, 0.3));
    expect(d.direction).toBe("flat");
    expect(d.absolute).toBe(0);
    expect(d.percent).toBe(0);
  });

  it("honours the flat threshold (and ignores an invalid one)", () => {
    expect(must(computeDelta(100.4, 100, { flatThreshold: 0.005 })).direction).toBe("flat");
    expect(must(computeDelta(101, 100, { flatThreshold: 0.005 })).direction).toBe("up");
    expect(must(computeDelta(100.4, 100, { flatThreshold: Number.NaN })).direction).toBe("up");
    expect(must(computeDelta(100.4, 100, { flatThreshold: -1 })).direction).toBe("up");
  });

  it("returns null for missing, non-finite and overflowing inputs", () => {
    expect(computeDelta(null, 1)).toBeNull();
    expect(computeDelta(1, undefined)).toBeNull();
    expect(computeDelta(Number.NaN, 1)).toBeNull();
    expect(computeDelta(1, Infinity)).toBeNull();
    expect(computeDelta(Number.MAX_VALUE, -Number.MAX_VALUE)).toBeNull();
  });

  it("never yields NaN or Infinity in any field", () => {
    const values = [0, -0, 1, -1, 1e-300, 1e300, Number.MAX_VALUE, Number.MIN_VALUE, 0.3, -42.5];
    for (const a of values) {
      for (const b of values) {
        const d = computeDelta(a, b);
        if (!d) continue;
        expect(Number.isFinite(d.absolute)).toBe(true);
        expect(d.percent === null || Number.isFinite(d.percent)).toBe(true);
      }
    }
  });
});

describe("deltaSentiment", () => {
  it("maps direction to meaning", () => {
    expect(deltaSentiment("up")).toBe("positive");
    expect(deltaSentiment("down")).toBe("negative");
    expect(deltaSentiment("down", "down")).toBe("positive");
    expect(deltaSentiment("up", "down")).toBe("negative");
    expect(deltaSentiment("up", "neutral")).toBe("neutral");
    expect(deltaSentiment("flat")).toBe("neutral");
  });
});

describe("formatting", () => {
  it("compacts from the threshold, keeping the full value", () => {
    expect(formatStatValue(1_234_567, "number", en)).toEqual({ text: "1.2M", full: "1,234,567", compact: true });
    expect(formatStatValue(999_999, "number", en)).toEqual({ text: "999,999", full: "999,999", compact: false });
    expect(formatStatValue(1_234_567, "number", { ...en, compactThreshold: false }).text).toBe("1,234,567");
    expect(formatStatValue(2_500_000, usd, en).text).toBe("$2.5M");
    expect(formatStatValue(2_500_000, usd, en).full).toBe("$2,500,000");
  });

  it("formats percents (fractions), functions and missing values", () => {
    expect(formatStatValue(0.425, "percent", en).text).toBe("42.5%");
    expect(formatStatValue(5, (n) => `${n} pts`).text).toBe("5 pts");
    for (const bad of [null, undefined, Number.NaN, Infinity, -Infinity]) {
      expect(formatStatValue(bad)).toEqual({ text: "", full: "", compact: false });
    }
  });

  it("formats durations (seconds) through Intl", () => {
    const fallback = { ...en, native: false };
    expect(formatStatDuration(3725, fallback)).toMatch(/^1 hr.*2 min/);
    expect(formatStatDuration(3725, { ...fallback, unitDisplay: "long", maxUnits: 3 })).toMatch(
      /1 hour.*2 minutes.*5 seconds/,
    );
    expect(formatStatDuration(0.32, fallback)).toBe("320 ms");
    expect(formatStatDuration(0, fallback)).toMatch(/^0 sec/);
    expect(formatStatDuration(-90, fallback)).toMatch(/^-1 min.*30 sec/);
    expect(formatStatDuration(Number.NaN)).toBe("");
    // Whatever the engine offers natively, the numbers are there and nothing is NaN.
    expect(formatStatDuration(7200, en)).toMatch(/2/);
    expect(formatStatValue(3725, "duration", en).full).toMatch(/1 hour/);
  });

  it("formats bytes in SI units", () => {
    expect(formatStatBytes(1500, en)).toBe("1.5 kB");
    expect(formatStatBytes(1_234_567_890, en)).toBe("1.2 GB");
    expect(formatStatBytes(250, en)).toMatch(/^250 /);
    expect(formatStatBytes(Number.NaN)).toBe("");
    expect(formatStatValue(1_234_567_890, "bytes", en).full).toBe("1.2 gigabytes");
  });
});

/* -------------------------------------------------------------------------------------------------
 * Stat
 * -----------------------------------------------------------------------------------------------*/

describe("Stat", () => {
  it("is a definition list: label term, value and delta definitions", () => {
    const { container } = renderReduced(<Stat label="Revenue" value={12400} previous={11000} period="vs last month" format={usd} />);
    expect(screen.getByRole("term")).toHaveTextContent("Revenue");
    expect(screen.getAllByRole("definition")).toHaveLength(2);
    expect(srValue(container)).toBe("$12,400");
    expect(srDelta(container)).toBe("Up 12.7% vs last month, favourable");
    const root = must(slot(container, "stat"));
    expect(root).toHaveAttribute("data-state", "ready");
    expect(root).toHaveAttribute("data-direction", "up");
    expect(root).toHaveAttribute("data-sentiment", "positive");
  });

  it("speaks direction AND meaning when down is good", () => {
    const { container } = renderReduced(
      <Stat label="Churn" value={0.041} previous={0.032} format="percent" positiveDirection="down" period="vs last month" />,
    );
    // Percent values compare in percentage points.
    expect(srDelta(container)).toBe("Up 0.9 percentage points vs last month, unfavourable");
    expect(must(slot(container, "stat-delta-text")).textContent).toBe("0.9 pts");
    expect(must(slot(container, "stat"))).toHaveAttribute("data-sentiment", "negative");
  });

  it("shows New (not Infinity) when the previous value was 0", () => {
    const { container } = renderReduced(<Stat label="Signups" value={42} previous={0} period="vs last week" />);
    expect(must(slot(container, "stat-delta-text")).textContent).toBe("New");
    expect(srDelta(container)).toBe("New vs last week, no previous value to compare");
    expect(container.innerHTML).not.toMatch(/Infinity|NaN|∞/);
  });

  it("previous = null shows no comparison; omitted previous shows no delta", () => {
    const { container, rerender } = renderReduced(<Stat label="A" value={1} previous={null} />);
    expect(srDelta(container)).toBe("No comparison available");
    rerender(<Stat label="A" value={1} />);
    expect(slot(container, "stat-delta")).toBeNull();
  });

  it("flat changes say No change", () => {
    const { container } = renderReduced(<Stat label="A" value={100.2} previous={100} flatThreshold={0.01} />);
    expect(srDelta(container)).toBe("No change");
    expect(must(slot(container, "stat-delta"))).toHaveAttribute("data-direction", "flat");
  });

  it("compact values keep the full value in the title and for screen readers", () => {
    const { container } = renderReduced(<Stat label="Visits" value={1_234_567} />);
    const value = must(slot(container, "stat-value"));
    expect(value).toHaveAttribute("title", "1,234,567");
    expect(value).toHaveAttribute("data-compact");
    expect(srValue(container)).toBe("1,234,567");
    expect(visibleValue(container)).toBe("1.2M");
  });

  it("formats durations and bytes", () => {
    const { container, rerender } = renderReduced(<Stat label="Session" value={3725} format="duration" />);
    expect(srValue(container)).toMatch(/1 hour/);
    rerender(<Stat label="Storage" value={1_234_567_890} format="bytes" />);
    expect(srValue(container)).toBe("1.2 gigabytes");
    expect(visibleValue(container)).toBe("1.2 GB");
  });

  it("loading: skeleton, aria-busy and a spoken Loading", () => {
    const { container } = render(<Stat label="Revenue" value={undefined} previous={1} status="loading" />);
    const root = must(slot(container, "stat"));
    expect(root).toHaveAttribute("aria-busy", "true");
    expect(root).toHaveAttribute("data-state", "loading");
    expect(slot(container, "stat-skeleton")).not.toBeNull();
    expect(root).toHaveTextContent("Loading");
    expect(slot(container, "stat-delta")).toBeNull();
  });

  it("refetching keeps the value and sets aria-busy", () => {
    const { container } = renderReduced(<Stat label="Revenue" value={10} status="refetching" />);
    const root = must(slot(container, "stat"));
    expect(root).toHaveAttribute("aria-busy", "true");
    expect(root).toHaveAttribute("data-refetching");
    expect(srValue(container)).toBe("10");
  });

  it("error: message, Retry callback, and a polite announcement", async () => {
    const user = userEvent.setup();
    const onRetry = vi.fn();
    const { container } = render(<Stat label="Revenue" value={undefined} status="error" onRetry={onRetry} />);
    expect(must(slot(container, "stat"))).toHaveAttribute("data-state", "error");
    expect(liveRegion(container)).toHaveTextContent("Couldn't load this metric");
    await user.click(screen.getByRole("button", { name: "Retry" }));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  it("error with a stale value keeps the value and shows a banner", () => {
    const { container } = renderReduced(<Stat label="Revenue" value={10} status="error" error="Sync failed" />);
    expect(srValue(container)).toBe("10");
    expect(must(slot(container, "stat-error"))).toHaveTextContent("Sync failed");
  });

  it("empty: a dash, spoken No data, and the explanation", () => {
    const { container } = renderReduced(<Stat label="Refunds" value={null} emptyDescription="No refunds this month" />);
    expect(must(slot(container, "stat"))).toHaveAttribute("data-state", "empty");
    expect(srValue(container)).toBe("No data");
    expect(must(slot(container, "stat-value-visible")).textContent).toBe("—");
    expect(must(slot(container, "stat-note"))).toHaveTextContent("No refunds this month");
  });

  it("partial data shows a note", () => {
    const { container } = renderReduced(<Stat label="Revenue" value={10} partial />);
    expect(must(slot(container, "stat"))).toHaveAttribute("data-state", "partial");
    expect(must(slot(container, "stat-note"))).toHaveTextContent("Partial data");
  });

  it("stretched link and info tooltip: opens on focus, Escape closes", async () => {
    const user = userEvent.setup();
    renderReduced(<Stat label="Revenue" value={10} href="/revenue" description="Gross revenue before refunds" />);
    const link = screen.getByRole("link", { name: "Revenue" });
    expect(link).toHaveAttribute("href", "/revenue");
    await user.tab();
    expect(link).toHaveFocus();
    await user.tab();
    const info = screen.getByRole("button", { name: "About Revenue" });
    expect(info).toHaveFocus();
    expect(info).toHaveAccessibleDescription("Gross revenue before refunds");
    await waitFor(() =>
      expect(screen.getAllByRole("tooltip", { hidden: true })[0]).toHaveTextContent("Gross revenue before refunds"),
    );
    await user.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryAllByRole("tooltip", { hidden: true })).toHaveLength(0));
    expect(info).toHaveFocus();
  });

  it("reduced motion shows the target at once; otherwise it counts up once in view", async () => {
    const reduced = renderReduced(<StatValue value={500} />);
    expect(visibleValue(reduced.container)).toBe("500");
    reduced.unmount();

    const { container } = render(<StatValue value={500} />, { wrapper: EnUS });
    expect(visibleValue(container)).toBe("0");
    act(() => setIntersecting(must(slot(container, "stat-value")), true));
    await waitFor(() => expect(visibleValue(container)).toBe("500"));
    // The screen-reader copy was the target all along.
    expect(srValue(container)).toBe("500");
  });

  it("never renders NaN or Infinity for nasty inputs", () => {
    const { container } = renderReduced(
      <>
        <Stat label="a" value={Number.NaN} previous={Infinity} />
        <Stat label="b" value={Infinity} previous={1} />
        <Stat label="c" value={Number.MAX_VALUE} previous={-Number.MAX_VALUE} />
        <Stat label="d" value={5} previous={0} format="percent" />
        <Stat label="e" value={-0} previous={0} deltaDisplay="both" />
        <Stat label="f" value={1e21} previous={1e-21} format="duration" />
        <Stat label="g" value={-1} previous={Number.NaN} format="bytes" />
        <GoalStat label="h" value={5} target={0} />
        <GoalStat label="i" value={Number.NaN} target={10} />
        <GoalStat label="j" value={5} target={Infinity} />
        <ComparisonStat label="k" value={3} previous={0} />
        <ComparisonStat label="l" value={Number.NaN} previous={Number.NaN} />
        <BreakdownStat label="m" parts={[{ label: "x", value: Number.NaN }, { label: "y", value: -4 }, { label: "z", value: Infinity }]} />
        <BreakdownStat label="n" parts={[{ label: "x", value: 0 }, { label: "y", value: 0 }]} />
      </>,
    );
    expect(container.innerHTML).not.toMatch(/NaN|Infinity|∞/);
  });
});

describe("StatGrid", () => {
  it("is a labelled list with one item per stat", () => {
    const { container } = renderReduced(
      <StatGrid label="Key metrics" columns={3}>
        <Stat label="A" value={1} />
        <Stat label="B" value={2} />
        <Stat label="C" value={3} />
      </StatGrid>,
    );
    const list = screen.getByRole("list", { name: "Key metrics" });
    expect(within(list).getAllByRole("listitem")).toHaveLength(3);
    expect(must(slot(container, "stat-grid")).style.getPropertyValue("--stat-grid-columns")).toBe(
      "repeat(3, minmax(0, 1fr))",
    );
  });

  it("clamps invalid column counts", () => {
    const { container } = render(
      <StatGrid columns={Number.NaN}>
        <span />
      </StatGrid>,
    );
    expect(must(slot(container, "stat-grid")).style.getPropertyValue("--stat-grid-columns")).toBe("");
  });
});

/* -------------------------------------------------------------------------------------------------
 * Live announcements
 * -----------------------------------------------------------------------------------------------*/

describe("live announcements", () => {
  it("are throttled and speak the latest value, never on first render", () => {
    vi.useFakeTimers();
    const view = (value: number) => <Stat label="Users" value={value} live liveDebounce={1000} />;
    const { container, rerender } = renderReduced(view(10));
    expect(liveRegion(container).textContent).toBe("");
    rerender(view(11));
    act(() => vi.advanceTimersByTime(500));
    rerender(view(12));
    act(() => vi.advanceTimersByTime(499));
    expect(liveRegion(container).textContent).toBe("");
    act(() => vi.advanceTimersByTime(1));
    expect(liveRegion(container).textContent).toBe("Users: 12");
  });

  it("a fast stream is announced at most once per interval", () => {
    vi.useFakeTimers();
    const view = (value: number) => <Stat label="Users" value={value} live liveDebounce={1000} />;
    const { container, rerender } = renderReduced(view(0));
    const heard = new Set<string>();
    for (let i = 1; i <= 20; i++) {
      rerender(view(i));
      act(() => vi.advanceTimersByTime(200));
      const text = liveRegion(container).textContent;
      if (text) heard.add(text);
    }
    // 4 s of updates every 200 ms → about one announcement per second, not twenty.
    expect(heard.size).toBeGreaterThan(0);
    expect(heard.size).toBeLessThanOrEqual(4);
    act(() => vi.advanceTimersByTime(1000));
    expect(liveRegion(container).textContent).toBe("Users: 20");
  });

  it("LiveStat announces with its own interval and can be silenced", () => {
    vi.useFakeTimers();
    const { container, rerender } = renderReduced(<LiveStat label="Users" value={1} liveDebounce={300} />);
    rerender(<LiveStat label="Users" value={2} liveDebounce={300} />);
    act(() => vi.advanceTimersByTime(300));
    expect(liveRegion(container).textContent).toBe("Users: 2");
    rerender(<LiveStat label="Users" value={3} liveDebounce={300} announce={false} />);
    act(() => vi.advanceTimersByTime(1000));
    expect(liveRegion(container).textContent).toBe("Users: 2");
  });

  it("LiveStat shows Live / Paused in words", () => {
    const { container, rerender } = renderReduced(<LiveStat label="Users" value={1} />);
    expect(must(slot(container, "live-stat-indicator"))).toHaveTextContent("Live");
    rerender(<LiveStat label="Users" value={1} streaming={false} />);
    expect(must(slot(container, "live-stat-indicator"))).toHaveTextContent("Paused");
    expect(must(slot(container, "live-stat-indicator"))).toHaveAttribute("data-state", "paused");
  });
});

/* -------------------------------------------------------------------------------------------------
 * Variants
 * -----------------------------------------------------------------------------------------------*/

describe("GoalStat", () => {
  it("is a named progressbar with clamped valuenow and a full valuetext", () => {
    renderReduced(<GoalStat label="Sales" value={36000} target={50000} format={usd} />);
    const bar = screen.getByRole("progressbar", { name: "Sales, progress to target" });
    expect(bar).toHaveAttribute("aria-valuemin", "0");
    expect(bar).toHaveAttribute("aria-valuemax", "100");
    expect(bar).toHaveAttribute("aria-valuenow", "72");
    expect(bar).toHaveAttribute("aria-valuetext", "72% of target, $36,000 of $50,000, $14,000 to go");
  });

  it("over-achievement clamps valuenow to 100 but says 120%", () => {
    const { container } = renderReduced(<GoalStat label="Sales" value={60000} target={50000} format={usd} />);
    const bar = screen.getByRole("progressbar");
    expect(bar).toHaveAttribute("aria-valuenow", "100");
    expect(bar).toHaveAttribute("aria-valuetext", "120% of target, $60,000 of $50,000, $10,000 over target");
    expect(must(slot(container, "goal-stat-progress"))).toHaveAttribute("data-state", "reached");
  });

  it("negative values clamp to 0; meter role is opt-in", () => {
    renderReduced(<GoalStat label="Score" value={-5} target={10} progressRole="meter" />);
    const meter = screen.getByRole("meter", { name: "Score, progress to target" });
    expect(meter).toHaveAttribute("aria-valuenow", "0");
  });

  it("no valid target: no bar, a message instead", () => {
    const { rerender } = renderReduced(<GoalStat label="Sales" value={10} target={0} />);
    expect(screen.queryByRole("progressbar")).toBeNull();
    expect(screen.getByText("No target set")).toBeInTheDocument();
    rerender(<GoalStat label="Sales" value={10} target={Number.NaN} />);
    expect(screen.getByText("No target set")).toBeInTheDocument();
    rerender(<GoalStat label="Sales" value={-10} target={-50} />);
    expect(screen.queryByRole("progressbar")).toBeNull();
  });

  it("goalProgress is total", () => {
    expect(goalProgress(5, 10)).toBe(0.5);
    expect(goalProgress(5, 0)).toBeNull();
    expect(goalProgress(Number.NaN, 10)).toBeNull();
    expect(goalProgress(Number.MAX_VALUE, Number.MIN_VALUE)).toBeNull();
  });

  it("a custom progress node replaces the bar", () => {
    renderReduced(<GoalStat label="Sales" value={1} target={2} progress={<span>custom</span>} />);
    expect(screen.queryByRole("progressbar")).toBeNull();
    expect(screen.getByText("custom")).toBeInTheDocument();
  });
});

describe("CompactStat", () => {
  it("one row, period hidden visually but still spoken", () => {
    const { container } = renderReduced(<CompactStat label="MRR" value={120} previous={100} period="vs last month" />);
    expect(must(slot(container, "stat"))).toHaveClass("inline-flex");
    expect(must(slot(container, "stat-body"))).toHaveClass("flex-row");
    expect(must(slot(container, "stat-delta"))).toHaveClass("[&_[data-slot=stat-delta-period]]:hidden");
    expect(srDelta(container)).toBe("Up 20% vs last month, favourable");
  });
});

describe("ComparisonStat", () => {
  it("pairs each period with its value and states the change", () => {
    const { container } = renderReduced(
      <ComparisonStat label="Revenue" value={12400} previous={11000} currentLabel="December" previousLabel="November" format={usd} />,
    );
    const terms = screen.getAllByRole("term").map((t) => t.textContent);
    expect(terms).toEqual(["December", "November"]);
    const srs = Array.from(container.querySelectorAll('[data-slot="stat-value-sr"]')).map((n) => n.textContent);
    expect(srs).toEqual(["$12,400", "$11,000"]);
    expect(srDelta(container)).toBe("Up 12.7% ($1,400), favourable");
  });

  it("previous = 0 is New; loading and error states", async () => {
    const user = userEvent.setup();
    const onRetry = vi.fn();
    const { container, rerender } = renderReduced(<ComparisonStat label="Revenue" value={5} previous={0} />);
    expect(must(slot(container, "stat-delta-text")).textContent).toBe("New");
    rerender(<ComparisonStat label="Revenue" value={undefined} previous={undefined} status="loading" />);
    expect(must(slot(container, "stat"))).toHaveAttribute("aria-busy", "true");
    expect(container.querySelectorAll('[data-slot="stat-skeleton"]')).toHaveLength(2);
    rerender(<ComparisonStat label="Revenue" value={undefined} previous={undefined} status="error" onRetry={onRetry} />);
    await user.click(screen.getByRole("button", { name: "Retry" }));
    expect(onRetry).toHaveBeenCalled();
  });
});

describe("BreakdownStat", () => {
  it("breakdownPercents sums to 100 and never returns NaN", () => {
    expect(breakdownPercents([1, 1, 1])).toEqual([34, 33, 33]);
    expect(breakdownPercents([58200, 34900, 6900]).reduce((s, v) => s + v, 0)).toBe(100);
    expect(breakdownPercents([0, 0])).toEqual([0, 0]);
    expect(breakdownPercents([])).toEqual([]);
    expect(breakdownPercents([Number.NaN, -5, 10])).toEqual([0, 0, 100]);
  });

  it("lists every part with its value and share; the value defaults to the sum", () => {
    const { container } = renderReduced(
      <BreakdownStat
        label="Sessions"
        parts={[
          { label: "Mobile", value: 582 },
          { label: "Desktop", value: 349 },
          { label: "Tablet", value: 69 },
        ]}
      />,
    );
    expect(srValue(container)).toBe("1,000");
    const list = screen.getByRole("list", { name: "Sessions breakdown" });
    const items = within(list).getAllByRole("listitem");
    expect(items.map((i) => i.textContent)).toEqual(["Mobile58258%", "Desktop34935%", "Tablet697%"]);
    expect(must(slot(container, "breakdown-stat-bar"))).toHaveAttribute("aria-hidden", "true");
    expect(container.querySelectorAll('[data-slot="breakdown-stat-segment"]')).toHaveLength(3);
  });

  it("folds the smallest parts into Other and skips invalid ones", () => {
    renderReduced(
      <BreakdownStat
        label="Spend"
        maxParts={3}
        parts={[
          { label: "A", value: 50 },
          { label: "B", value: 5 },
          { label: "C", value: 30 },
          { label: "D", value: 10 },
          { label: "E", value: 5 },
          { label: "Bad", value: Number.NaN },
          { label: "Neg", value: -3 },
        ]}
      />,
    );
    const items = within(screen.getByRole("list", { name: "Spend breakdown" })).getAllByRole("listitem");
    expect(items.map((i) => i.firstChild?.nextSibling?.textContent)).toEqual(["A", "C", "Other (3)"]);
  });
});

describe("SparklineStat", () => {
  it("renders the sparkline slot", () => {
    const { container } = renderReduced(
      <SparklineStat label="Revenue" value={1} sparkline={<span role="img" aria-label="Revenue trend" />} tint />,
    );
    expect(must(slot(container, "stat-sparkline"))).toContainElement(screen.getByRole("img", { name: "Revenue trend" }));
  });
});

/* -------------------------------------------------------------------------------------------------
 * Axe
 * -----------------------------------------------------------------------------------------------*/

const VARIANTS: [string, React.ReactElement][] = [
  [
    "stat",
    <Stat
      key="s"
      label="Revenue"
      value={12400}
      previous={11000}
      period="vs last month"
      format={usd}
      href="/revenue"
      description="Gross revenue"
      icon={<svg />}
      footer="Updated today"
    />,
  ],
  ["stat loading", <Stat key="s" label="Revenue" value={undefined} previous={1} status="loading" />],
  ["stat error", <Stat key="s" label="Revenue" value={undefined} status="error" onRetry={() => {}} />],
  ["stat empty", <Stat key="s" label="Revenue" value={null} emptyDescription="Nothing yet" />],
  ["simple", <SimpleStat key="s" label="Orders" value={320} previous={300} />],
  ["sparkline", <SparklineStat key="s" label="Revenue" value={1} previous={2} sparkline={<span role="img" aria-label="Trend" />} layout="side" />],
  ["goal", <GoalStat key="s" label="Sales" value={36000} target={50000} />],
  ["goal meter", <GoalStat key="s" label="Quota" value={3} target={10} progressRole="meter" />],
  ["goal no target", <GoalStat key="s" label="Sales" value={3} target={null} />],
  ["compact", <CompactStat key="s" label="MRR" value={120} previous={100} />],
  ["comparison", <ComparisonStat key="s" label="Revenue" value={12} previous={10} description="Gross" href="/r" />],
  ["comparison error", <ComparisonStat key="s" label="Revenue" value={undefined} previous={undefined} status="error" onRetry={() => {}} />],
  ["breakdown", <BreakdownStat key="s" label="Sessions" parts={[{ label: "Mobile", value: 3 }, { label: "Desktop", value: 2 }]} />],
  ["live", <LiveStat key="s" label="Users" value={5} />],
  [
    "grid",
    <StatGrid key="s" label="Key metrics">
      <Stat label="A" value={1} />
      <Stat label="B" value={2} />
    </StatGrid>,
  ],
];

describe("axe", () => {
  it.each(VARIANTS)("%s has no violations", async (_name, ui) => {
    const { container } = renderReduced(ui);
    await expectNoAxeViolations(container);
  });
});
