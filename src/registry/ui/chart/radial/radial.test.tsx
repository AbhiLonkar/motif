import { describe, expect, it, vi } from "vitest";
import { act, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MotionConfig } from "motion/react";
import { expectNoAxeViolations } from "@/test/axe";
import { must } from "@/test/must";
import {
  RadialProgress,
  clampRadialValue,
  polarPoint,
  radialDash,
  radialFraction,
  resolveRadialRange,
} from "./radial";
import { RadialBars, ringProgress } from "./radial-bars";
import { PercentRing } from "./percent-ring";
import { CompactRing } from "./compact-ring";
import { StorageMeter, formatBytes } from "./storage-meter";
import { ActivityRings } from "./activity-rings";
import { StepRing } from "./step-ring";

const indicator = (container: HTMLElement) => must(container.querySelector('[data-slot="radial-progress-indicator"]'));

/** No "NaN" / "Infinity" anywhere: attributes, path data, text. */
function expectNoNaN(container: HTMLElement) {
  expect(container.innerHTML).not.toMatch(/NaN|Infinity/);
}

describe("radial helpers", () => {
  it("falls back to 0–100 for an invalid range", () => {
    expect(resolveRadialRange(undefined, undefined)).toEqual([0, 100]);
    expect(resolveRadialRange(10, 5)).toEqual([0, 100]);
    expect(resolveRadialRange(5, 5)).toEqual([0, 100]);
    expect(resolveRadialRange(Number.NaN, 50)).toEqual([0, 100]);
    expect(resolveRadialRange(-10, Number.POSITIVE_INFINITY)).toEqual([0, 100]);
    expect(resolveRadialRange(-10, 10)).toEqual([-10, 10]);
  });

  it("clamps finite values and rejects the rest", () => {
    expect(clampRadialValue(150, [0, 100])).toBe(100);
    expect(clampRadialValue(-5, [0, 100])).toBe(0);
    expect(clampRadialValue(42, [0, 100])).toBe(42);
    expect(clampRadialValue(Number.NaN, [0, 100])).toBeNull();
    expect(clampRadialValue(Number.POSITIVE_INFINITY, [0, 100])).toBeNull();
    expect(clampRadialValue(null, [0, 100])).toBeNull();
    expect(clampRadialValue(undefined, [0, 100])).toBeNull();
  });

  it("never produces NaN in fractions or dashes", () => {
    expect(radialFraction(Number.NaN, [0, 100])).toBe(0);
    expect(radialFraction(50, [0, 0])).toBe(0);
    expect(radialFraction(25, [0, 100])).toBe(0.25);
    expect(radialDash(Number.NaN)).toBe("0 200");
    expect(radialDash(2)).toBe("100 200");
    expect(radialDash(0.5, 180)).toBe("25 200");
    expect(radialDash(1, Number.NaN)).toBe("100 200");
  });

  it("measures angles clockwise from 12 o'clock", () => {
    expect(polarPoint(0, 40)).toEqual({ x: 50, y: 10 });
    expect(polarPoint(90, 40)).toEqual({ x: 90, y: 50 });
    expect(polarPoint(180, 40)).toEqual({ x: 50, y: 90 });
  });
});

describe("RadialProgress", () => {
  it("is a progressbar by default with now / min / max and a percent valuetext", () => {
    render(<RadialProgress aria-label="Upload" value={42} animateOnMount={false} />);
    const bar = screen.getByRole("progressbar", { name: "Upload" });
    expect(bar).toHaveAttribute("aria-valuenow", "42");
    expect(bar).toHaveAttribute("aria-valuemin", "0");
    expect(bar).toHaveAttribute("aria-valuemax", "100");
    expect(bar).toHaveAttribute("aria-valuetext", "42%");
    expect(bar).toHaveAttribute("data-semantics", "progressbar");
    expect(bar).toHaveAttribute("data-state", "loading");
    expect(bar).not.toHaveAttribute("tabindex");
  });

  it('is a meter with semantics="meter", with the formatted value as its text', () => {
    render(
      <RadialProgress
        aria-label="Battery"
        semantics="meter"
        value={0.62}
        min={0}
        max={1}
        format={{ style: "percent" }}
        animateOnMount={false}
      />,
    );
    const meter = screen.getByRole("meter", { name: "Battery" });
    expect(meter).toHaveAttribute("aria-valuenow", "0.62");
    expect(meter).toHaveAttribute("aria-valuemax", "1");
    expect(meter).toHaveAttribute("aria-valuetext", "62%");
  });

  it("clamps out-of-range values (attributes, arc and state)", () => {
    const { container, rerender } = render(<RadialProgress aria-label="P" value={150} animateOnMount={false} />);
    const bar = screen.getByRole("progressbar");
    expect(bar).toHaveAttribute("aria-valuenow", "100");
    expect(bar).toHaveAttribute("data-state", "complete");
    expect(indicator(container)).toHaveAttribute("stroke-dasharray", "100 200");
    rerender(<RadialProgress aria-label="P" value={-20} animateOnMount={false} />);
    expect(bar).toHaveAttribute("aria-valuenow", "0");
    expect(bar).toHaveAttribute("aria-valuetext", "0%");
  });

  it("draws the arc as a dash of the value's fraction", () => {
    const { container } = render(<RadialProgress aria-label="P" value={30} min={20} max={70} animateOnMount={false} />);
    expect(indicator(container)).toHaveAttribute("stroke-dasharray", "20 200");
    expect(screen.getByRole("progressbar")).toHaveAttribute("aria-valuetext", "20%");
  });

  it("a non-finite value never reaches the DOM: progressbar → indeterminate", () => {
    for (const value of [Number.NaN, Number.POSITIVE_INFINITY, null, undefined]) {
      const { container, unmount } = render(<RadialProgress aria-label="P" value={value} showValue />);
      const bar = screen.getByRole("progressbar");
      expect(bar).toHaveAttribute("data-state", "indeterminate");
      expect(bar).not.toHaveAttribute("aria-valuenow");
      expect(bar).not.toHaveAttribute("aria-valuemin");
      expect(bar).not.toHaveAttribute("aria-valuetext");
      expect(container.querySelector('[data-slot="radial-progress-label"]')).toBeNull();
      expectNoNaN(container);
      unmount();
    }
  });

  it('a non-finite value never reaches the DOM: meter → "No data" at the minimum', () => {
    const { container } = render(<RadialProgress aria-label="M" semantics="meter" value={Number.NaN} min={10} max={20} showValue />);
    const meter = screen.getByRole("meter");
    expect(meter).toHaveAttribute("aria-valuenow", "10");
    expect(meter).toHaveAttribute("aria-valuetext", "No data");
    expect(meter).toHaveAttribute("data-state", "empty");
    expect(must(container.querySelector('[data-slot="radial-progress-label"]'))).toHaveTextContent("No data");
    expectNoNaN(container);
  });

  it("an invalid range falls back to 0–100", () => {
    const { container } = render(<RadialProgress aria-label="P" value={50} min={100} max={0} animateOnMount={false} />);
    const bar = screen.getByRole("progressbar");
    expect(bar).toHaveAttribute("aria-valuemin", "0");
    expect(bar).toHaveAttribute("aria-valuemax", "100");
    expectNoNaN(container);
  });

  it("indeterminate spins, and is static (no animation) under reduced motion", () => {
    const { container, unmount } = render(<RadialProgress aria-label="Loading" indeterminate value={40} />);
    const svg = must(container.querySelector('[data-slot="radial-progress-svg"]'));
    expect(svg).toHaveAttribute("data-radial-spin");
    expect(svg).not.toHaveAttribute("data-reduced-motion");
    expect(screen.getByRole("progressbar")).not.toHaveAttribute("aria-valuenow");
    unmount();

    const reduced = render(
      <MotionConfig reducedMotion="always">
        <RadialProgress aria-label="Loading" indeterminate />
      </MotionConfig>,
    );
    const staticSvg = must(reduced.container.querySelector('[data-slot="radial-progress-svg"]'));
    expect(staticSvg).toHaveAttribute("data-reduced-motion");
    // The keyframe CSS turns the spin off for [data-reduced-motion]; the arc is a static 28%.
    const css = Array.from(document.querySelectorAll("style"))
      .map((s) => s.textContent)
      .join("");
    expect(css).toContain("[data-radial-spin][data-reduced-motion]{animation:none}");
    expect(css).toContain("prefers-reduced-motion");
    expect(indicator(reduced.container)).toHaveAttribute("stroke-dasharray", "28 200");
  });

  it("jumps to new values under reduced motion (no spring from the old value)", async () => {
    const { container, rerender } = render(
      <MotionConfig reducedMotion="always">
        <RadialProgress aria-label="P" value={10} />
      </MotionConfig>,
    );
    // Reduced motion: the first render already shows the value (no enter animation from 0).
    expect(indicator(container)).toHaveAttribute("stroke-dasharray", "10 200");
    rerender(
      <MotionConfig reducedMotion="always">
        <RadialProgress aria-label="P" value={75} />
      </MotionConfig>,
    );
    // motion writes to the DOM on its next frame.
    await vi.waitFor(() => expect(indicator(container)).toHaveAttribute("stroke-dasharray", "75 200"));
  });

  it("thickness and size go through CSS variables; startAngle rotates the ring", () => {
    const { container, rerender } = render(<RadialProgress aria-label="P" value={10} thickness={18} size="xl" startAngle={90} />);
    const root = screen.getByRole("progressbar");
    expect(root.style.getPropertyValue("--radial-thickness")).toBe("18");
    expect(root.className).toContain("[--radial-size:8rem]");
    expect(must(container.querySelector("g"))).toHaveAttribute("transform", "rotate(0 50 50)");
    // Out-of-range thickness is clamped; NaN keeps the default class.
    rerender(<RadialProgress aria-label="P" value={10} thickness={200} />);
    expect(root.style.getPropertyValue("--radial-thickness")).toBe("40");
    rerender(<RadialProgress aria-label="P" value={10} thickness={Number.NaN} startAngle={Number.NaN} />);
    expect(root.style.getPropertyValue("--radial-thickness")).toBe("");
    expect(must(container.querySelector("g"))).toHaveAttribute("transform", "rotate(-90 50 50)");
  });

  it("rounded caps by default, butt with rounded={false}", () => {
    const { container, rerender } = render(<RadialProgress aria-label="P" value={10} />);
    expect(indicator(container)).toHaveAttribute("stroke-linecap", "round");
    rerender(<RadialProgress aria-label="P" value={10} rounded={false} />);
    expect(indicator(container)).toHaveAttribute("stroke-linecap", "butt");
  });

  it("centre label: showValue, children and a render function (decorative)", () => {
    const { container, rerender } = render(<RadialProgress aria-label="P" value={25} showValue animateOnMount={false} />);
    const label = () => must(container.querySelector('[data-slot="radial-progress-label"]'));
    expect(label()).toHaveTextContent("25%");
    expect(label()).toHaveAttribute("aria-hidden", "true");
    rerender(<RadialProgress aria-label="P" value={25}>{(info) => `${info.value} pts`}</RadialProgress>);
    expect(label()).toHaveTextContent("25 pts");
    rerender(
      <RadialProgress aria-label="P" value={25} valueText={(info) => `${info.percent} done`}>
        Custom
      </RadialProgress>,
    );
    expect(label()).toHaveTextContent("Custom");
    expect(screen.getByRole("progressbar")).toHaveAttribute("aria-valuetext", "25% done");
  });

  it("formats with the locale (numerals)", () => {
    render(<RadialProgress aria-label="P" value={42} locale="ar-EG" animateOnMount={false} />);
    expect(screen.getByRole("progressbar").getAttribute("aria-valuetext")).toMatch(/٤٢/);
  });

  it("passes className, classNames and style through", () => {
    const { container } = render(
      <RadialProgress
        aria-label="P"
        value={10}
        className="[--radial-color:var(--color-destructive)] custom-root"
        classNames={{ track: "custom-track" }}
        style={{ marginTop: 4 }}
      />,
    );
    const root = screen.getByRole("progressbar");
    expect(root).toHaveClass("custom-root");
    expect(root.className).not.toContain("[--radial-color:var(--color-primary)]");
    expect(root.style.marginTop).toBe("4px");
    expect(must(container.querySelector('[data-slot="radial-progress-track"]'))).toHaveClass("custom-track");
  });
});

describe("StorageMeter", () => {
  it("formats bytes with SI (1000) or Windows-style (1024) steps", () => {
    expect(formatBytes(12_400_000_000)).toBe("12 GB");
    expect(formatBytes(1_500_000)).toBe("1.5 MB");
    expect(formatBytes(1536, { base: 1024 })).toBe("1.5 kB");
    expect(formatBytes(64 * 1024 ** 3, { base: 1024 })).toBe("64 GB");
    expect(formatBytes(999)).toBe("999 byte");
    expect(formatBytes(-2_000_000)).toBe("-2 MB");
    expect(formatBytes(Number.NaN)).toBe("");
    expect(formatBytes(1e30)).toMatch(/PB$/);
    expect(formatBytes(2_500_000_000, { locale: "de-DE" })).toBe("2,5 GB");
  });

  it("is a meter saying used of total, the percentage and the state", () => {
    const { container, rerender } = render(<StorageMeter aria-label="Disk" used={12_400_000_000} total={64_000_000_000} />);
    const meter = screen.getByRole("meter", { name: "Disk" });
    expect(meter).toHaveAttribute("aria-valuetext", "12 GB of 64 GB used (19%)");
    expect(must(container.querySelector('[data-slot="storage-meter"]'))).toHaveAttribute("data-state", "ok");
    expect(must(container.querySelector('[data-slot="storage-meter-free"]'))).toHaveTextContent("52 GB free");

    rerender(<StorageMeter aria-label="Disk" used={56_000_000_000} total={64_000_000_000} />);
    expect(meter).toHaveAttribute("aria-valuetext", "56 GB of 64 GB used (88%), Almost full");
    expect(must(container.querySelector('[data-slot="storage-meter"]'))).toHaveAttribute("data-state", "warning");
    expect(must(container.querySelector('[data-slot="storage-meter-status"]'))).toHaveTextContent("Almost full");
    expect(meter.className).toContain("--storage-meter-warning-color");

    rerender(<StorageMeter aria-label="Disk" used={80_000_000_000} total={64_000_000_000} />);
    expect(meter).toHaveAttribute("aria-valuetext", "64 GB of 64 GB used (100%), Full");
    expect(must(container.querySelector('[data-slot="storage-meter"]'))).toHaveAttribute("data-state", "critical");
  });

  it("invalid totals read No data, with no NaN", () => {
    for (const total of [0, -5, Number.NaN, null]) {
      const { container, unmount } = render(<StorageMeter aria-label="Disk" used={10} total={total} />);
      expect(screen.getByRole("meter")).toHaveAttribute("aria-valuetext", "No data");
      expect(must(container.querySelector('[data-slot="storage-meter"]'))).toHaveAttribute("data-state", "empty");
      expectNoNaN(container);
      unmount();
    }
  });

  it("aria-labelledby works instead of aria-label", () => {
    render(
      <>
        <span id="disk-label">Macintosh HD</span>
        <StorageMeter aria-labelledby="disk-label" used={1} total={2} />
      </>,
    );
    expect(screen.getByRole("meter", { name: "Macintosh HD" })).toBeInTheDocument();
  });
});

describe("StepRing", () => {
  it("is a progressbar of completed steps with a spoken count and step name", () => {
    const { container } = render(<StepRing aria-label="Checkout" steps={5} current={3} stepLabel="Payment" />);
    const bar = screen.getByRole("progressbar", { name: "Checkout" });
    expect(bar).toHaveAttribute("aria-valuenow", "3");
    expect(bar).toHaveAttribute("aria-valuemax", "5");
    expect(bar).toHaveAttribute("aria-valuetext", "Step 3 of 5: Payment");
    const segments = container.querySelectorAll('[data-slot="step-ring-segment"]');
    expect(segments).toHaveLength(5);
    expect(container.querySelectorAll('[data-slot="step-ring-segment"][data-complete]')).toHaveLength(3);
    expect(must(container.querySelector('[data-slot="step-ring-label"]'))).toHaveTextContent("3/5");
  });

  it("validates steps and current", () => {
    const { container, rerender } = render(<StepRing aria-label="S" steps={Number.NaN} current={Number.NaN} />);
    const bar = screen.getByRole("progressbar");
    expect(bar).toHaveAttribute("aria-valuemax", "1");
    expect(bar).toHaveAttribute("aria-valuenow", "0");
    expect(bar).toHaveAttribute("aria-valuetext", "0 of 1 steps");
    rerender(<StepRing aria-label="S" steps={500} current={900} />);
    expect(bar).toHaveAttribute("aria-valuemax", "50");
    expect(bar).toHaveAttribute("aria-valuenow", "50");
    expect(bar).toHaveAttribute("data-state", "complete");
    expectNoNaN(container);
  });
});

describe("PercentRing and CompactRing", () => {
  it("PercentRing shows the percentage in the centre", () => {
    const { container } = render(<PercentRing aria-label="Done" value={42} animateOnMount={false} />);
    expect(screen.getByRole("progressbar", { name: "Done" })).toHaveAttribute("aria-valuetext", "42%");
    expect(must(container.querySelector('[data-slot="radial-progress-label"]'))).toHaveTextContent("42%");
  });

  it("CompactRing puts the value beside a small ring and doesn't animate on mount", () => {
    const { container } = render(<CompactRing aria-label="Coverage" value={87} />);
    const bar = screen.getByRole("progressbar", { name: "Coverage" });
    expect(bar.className).toContain("[--radial-size:1.25rem]");
    // The label is outside the ring box.
    const ring = must(container.querySelector('[data-slot="radial-progress-ring"]'));
    const label = must(container.querySelector('[data-slot="radial-progress-label"]'));
    expect(ring.contains(label)).toBe(false);
    expect(label).toHaveTextContent("87%");
    expect(indicator(container)).toHaveAttribute("stroke-dasharray", "87 200");
  });
});

const size = { width: 320, height: 220 };
// Minutes and hours are Intl units in the host locale (no locale prop); wording comes from CLDR.
const min = (n: number) => new Intl.NumberFormat(undefined, { style: "unit", unit: "minute", unitDisplay: "short", maximumFractionDigits: 0 }).format(n);
const hr = (n: number) => new Intl.NumberFormat(undefined, { style: "unit", unit: "hour", unitDisplay: "short", maximumFractionDigits: 0 }).format(n);

describe("RadialBars and ActivityRings", () => {
  it("ring progress never NaN or negative", () => {
    expect(ringProgress(5, 10)).toBe(0.5);
    expect(ringProgress(15, 10)).toBe(1.5);
    expect(ringProgress(null, 10)).toBe(0);
    expect(ringProgress(5, 0)).toBe(0);
    expect(ringProgress(-5, 10)).toBe(0);
    expect(ringProgress(5, null)).toBe(0);
  });

  it("draws one ring per goal with a text legend and a summary", () => {
    const { container } = render(
      <ActivityRings
        title="Today"
        move={{ value: 420, goal: 600 }}
        exercise={{ value: 36, goal: 30 }}
        stand={{ value: 8, goal: 12 }}
        initialSize={size}
      />,
    );
    expect(container.querySelectorAll('[data-slot="radial-bars-ring"]')).toHaveLength(3);
    const legend = must(container.querySelector('[data-slot="radial-bars-legend"]'));
    const items = within(legend as HTMLElement).getAllByRole("listitem");
    expect(items[0]).toHaveTextContent("Move420 kcal of 600 kcal70%");
    expect(items[1]).toHaveTextContent(`Exercise${min(36)} of ${min(30)}120% · Goal met`);
    expect(items[2]).toHaveTextContent(`Stand${hr(8)} of ${hr(12)}67%`);
    const surface = screen.getByRole("application", { name: "Today" });
    const summary = must(document.getElementById(must(surface.getAttribute("aria-describedby")).split(" ")[0] ?? ""));
    expect(summary).toHaveTextContent(
      `Activity rings. Move 420 kcal of 600 kcal (70%), Exercise ${min(36)} of ${min(30)} (120%, goal met), and Stand ${hr(8)} of ${hr(12)} (67%).`,
    );
    // Over 100%: the second lap is drawn.
    const exerciseLaps = must(container.querySelectorAll('[data-slot="radial-bars-ring"]')[1]).querySelectorAll('[data-slot="radial-bars-lap"]');
    expect(exerciseLaps).toHaveLength(2);
    expect(must(container.querySelectorAll('[data-slot="radial-bars-ring"]')[1])).toHaveAttribute("data-complete");
  });

  it("↑ / ↓ move between rings, announce them and highlight the legend; Esc clears; Enter clicks", async () => {
    const user = userEvent.setup();
    const onPointClick = vi.fn();
    const { container } = render(
      <ActivityRings
        title="Today"
        move={{ value: 420, goal: 600 }}
        exercise={{ value: 36, goal: 30 }}
        stand={{ value: 8, goal: 12 }}
        initialSize={size}
        onPointClick={onPointClick}
      />,
    );
    const surface = screen.getByRole("application", { name: "Today" });
    act(() => surface.focus());
    await user.keyboard("{ArrowDown}");
    expect(surface).toHaveAttribute("data-active-index", "0");
    await vi.waitFor(() => expect(screen.getByRole("status")).toHaveTextContent("Move: 420 kcal of 600 kcal, 70%"));
    await user.keyboard("{ArrowDown}");
    await vi.waitFor(() => expect(screen.getByRole("status")).toHaveTextContent(`Exercise: ${min(36)} of ${min(30)}, 120%, goal met`));
    const legendItems = container.querySelectorAll('[data-slot="radial-bars-legend"] li');
    expect(legendItems[1]).toHaveAttribute("data-active");
    expect(must(container.querySelectorAll('[data-slot="radial-bars-ring"]')[0])).toHaveAttribute("opacity", "0.35");
    await user.keyboard("{End}");
    expect(surface).toHaveAttribute("data-active-index", "2");
    await user.keyboard("{Home}");
    expect(surface).toHaveAttribute("data-active-index", "0");
    await user.keyboard("{Enter}");
    expect(onPointClick).toHaveBeenCalledWith(expect.objectContaining({ index: 0, category: "Move" }));
    await user.keyboard("{Escape}");
    expect(surface).not.toHaveAttribute("data-active-index");
  });

  it("missing values and goals: no NaN, 'No data' in the legend", () => {
    const { container } = render(
      <RadialBars
        title="Goals"
        initialSize={size}
        data={[
          { label: "A", value: Number.NaN, goal: 10 },
          { label: "B", value: 5, goal: 0 },
          { label: "C", value: 5, goal: Number.NaN },
        ]}
      />,
    );
    expectNoNaN(container);
    const legend = must(container.querySelector('[data-slot="radial-bars-legend"]'));
    expect(legend).toHaveTextContent("No data of 10");
    expect(legend).toHaveTextContent("5 of No data");
  });

  it("kilocalories keep their unit in any locale (Intl has no kilocalorie unit) and can be translated", () => {
    const { container, rerender } = render(
      <ActivityRings title="Heute" locale="de-DE" move={{ value: 1200, goal: 1500 }} exercise={{ value: 30, goal: 30 }} stand={{ value: 1, goal: 12 }} initialSize={size} />,
    );
    const legend = () => must(container.querySelector('[data-slot="radial-bars-legend"]'));
    expect(legend()).toHaveTextContent("1.200 kcal of 1.500 kcal");
    rerender(
      <ActivityRings
        title="Heute"
        locale="de-DE"
        messages={{ kilocalories: ({ formattedValue }) => `${formattedValue} Kilokalorien` }}
        move={{ value: 1200, goal: 1500 }}
        exercise={{ value: 30, goal: 30 }}
        stand={{ value: 1, goal: 12 }}
        initialSize={size}
      />,
    );
    expect(legend()).toHaveTextContent("1.200 Kilokalorien");
  });

  it("data table lists ring, value, goal and progress", async () => {
    const user = userEvent.setup();
    render(<ActivityRings title="Today" move={{ value: 650, goal: 600 }} exercise={{ value: 10, goal: 30 }} stand={{ value: 2, goal: 12 }} initialSize={size} />);
    await user.click(screen.getByRole("button", { name: /view data as table/i }));
    const table = screen.getByRole("table");
    expect(within(table).getAllByRole("columnheader").map((h) => h.textContent)).toEqual(["Ring", "Value", "Goal", "Progress"]);
    expect(within(table).getAllByRole("row")[1]).toHaveTextContent("Move650 kcal600 kcal108% (Goal met)");
  });
});

describe("radial: axe", () => {
  it("every variant has no violations", async () => {
    const { container } = render(
      <div>
        <RadialProgress aria-label="Upload" value={42} showValue />
        <RadialProgress aria-label="Loading" indeterminate />
        <RadialProgress aria-label="Battery" semantics="meter" value={Number.NaN} showValue />
        <PercentRing aria-label="Profile complete" value={64} />
        <CompactRing aria-label="Coverage" value={87} />
        <StorageMeter aria-label="Disk" used={56_000_000_000} total={64_000_000_000} />
        <StepRing aria-label="Checkout" steps={5} current={2} stepLabel="Shipping" />
        <ActivityRings title="Today" move={{ value: 420, goal: 600 }} exercise={{ value: 36, goal: 30 }} stand={{ value: 8, goal: 12 }} initialSize={size} />
        <RadialBars
          title="Quarterly goals"
          initialSize={size}
          data={[
            { label: "Revenue", value: 0.8, goal: 1 },
            { label: "Signups", value: 1200, goal: 1000 },
          ]}
        />
      </div>,
    );
    await expectNoAxeViolations(container);
  });
});
