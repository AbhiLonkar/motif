import * as React from "react";
import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expectNoAxeViolations } from "@/test/axe";
import { must } from "@/test/must";
import type { ChartConfig } from "@/lib/chart-core";
import { BarChart } from "./bar-chart";
import { DivergingBarChart } from "./diverging-bar-chart";
import { GroupedBarChart } from "./grouped-bar-chart";
import { PercentBarChart } from "./percent-bar-chart";
import { RaceBarChart } from "./race-bar-chart";
import { RankedBarChart } from "./ranked-bar-chart";
import { SeriesSwitcherBarChart } from "./series-switcher-bar-chart";
import { StackedBarChart } from "./stacked-bar-chart";
import { TargetBarChart } from "./target-bar-chart";

const size = { width: 640, height: 320 };
const common = { initialSize: size, animation: "none" as const };

const config = {
  revenue: { label: "Revenue" },
  expenses: { label: "Expenses" },
} satisfies ChartConfig;

const data = [
  { name: "Jan", revenue: 120, expenses: 80, target: 100 },
  { name: "Feb", revenue: 90, expenses: 70, target: 100 },
  { name: "Mar", revenue: 150, expenses: 60, target: 140 },
];

const bars = (container: HTMLElement, series?: string) =>
  Array.from(container.querySelectorAll<SVGGElement>(`[data-slot="chart-bar"]${series ? `[data-series="${series}"]` : ""}`));
/** A rounded bar draws two rects: the rounded one and a square overlay for the inner end. */
const isRounded = (bar: Element) => bar.querySelectorAll("rect").length === 2;

describe("bar variants: structure", () => {
  it("simple: rounds every bar's outer end only", () => {
    const { container } = render(<BarChart title="Revenue" config={{ revenue: config.revenue }} data={data} {...common} />);
    const all = bars(container);
    expect(all).toHaveLength(3);
    expect(all.every(isRounded)).toBe(true);
    const outer = all[0]?.querySelector("rect");
    expect(outer?.getAttribute("style")).toContain("var(--chart-bar-radius)");
  });

  it("stacked: only the outermost segment of each stack is rounded", () => {
    const { container } = render(<StackedBarChart title="Costs" config={config} data={data} {...common} />);
    // Config order stacks bottom first (as the legend reads), so the last series is outermost.
    expect(bars(container, "expenses").every(isRounded)).toBe(true);
    expect(bars(container, "revenue").some(isRounded)).toBe(false);
  });

  it("stacked: an outer series that is missing passes the rounding down", () => {
    const gap = [{ name: "Jan", revenue: 120, expenses: null }];
    const { container } = render(<StackedBarChart title="Costs" config={config} data={gap} {...common} />);
    expect(bars(container, "revenue").every(isRounded)).toBe(true);
  });

  it("horizontal layout swaps the keyboard axes", () => {
    render(<BarChart title="Revenue" config={config} data={data} layout="horizontal" {...common} />);
    const surface = screen.getByRole("application", { name: "Revenue" });
    surface.focus();
    fireEvent.keyDown(surface, { key: "ArrowDown" });
    fireEvent.keyDown(surface, { key: "ArrowDown" });
    expect(surface).toHaveAttribute("data-active-index", "1");
  });

  it("auto layout turns horizontal below the breakpoint", () => {
    render(<BarChart title="Revenue" config={config} data={data} layout="auto" {...common} initialSize={{ width: 360, height: 300 }} />);
    const surface = screen.getByRole("application", { name: "Revenue" });
    surface.focus();
    fireEvent.keyDown(surface, { key: "ArrowDown" });
    expect(surface).toHaveAttribute("data-active-index", "0");
  });

  it("value labels are drawn, and percent stacks label the share", () => {
    const { container, unmount } = render(<BarChart title="Revenue" config={config} data={data} valueLabels="always" {...common} />);
    expect(container.querySelectorAll('[data-slot="chart-value-label"]').length).toBeGreaterThan(0);
    unmount();
    const percent = render(<PercentBarChart title="Mix" config={config} data={data} valueLabels="always" {...common} />);
    const labels = Array.from(percent.container.querySelectorAll('[data-slot="chart-value-label"]')).map((l) => l.textContent);
    expect(labels.length).toBeGreaterThan(0);
    expect(labels.every((t) => t?.endsWith("%"))).toBe(true);
  });

  it("diverging: bars take the positive / negative tokens by sign", () => {
    const changes = [
      { name: "A", change: 12 },
      { name: "B", change: -8 },
    ];
    const { container } = render(<DivergingBarChart title="Change" config={{ change: { label: "Change" } }} data={changes} {...common} />);
    const [a, b] = bars(container);
    expect(a?.querySelector("rect")).toHaveAttribute("fill", "var(--chart-positive)");
    expect(b?.querySelector("rect")).toHaveAttribute("fill", "var(--chart-negative)");
    expect(container.querySelector('[data-slot="diverging-bar-chart-legend"]')).toHaveTextContent(/Increase.*Decrease/);
  });

  it("target: draws a reference-coloured marker per bar", () => {
    const { container } = render(
      <TargetBarChart title="Sales" config={{ revenue: config.revenue, target: { label: "Target" } }} data={data} targetKey="target" {...common} />,
    );
    const markers = container.querySelectorAll('[data-slot="chart-bar"] line[stroke="var(--chart-reference)"]');
    expect(markers).toHaveLength(3);
    expect(container.querySelector('[data-slot="bar-chart-target-key"]')).toHaveTextContent("Target");
  });

  it("ranked: sorts and folds the tail into Other", () => {
    const rows = ["a", "b", "c", "d", "e"].map((name, i) => ({ name, value: (i + 1) * 10 }));
    render(<RankedBarChart title="Top" config={{ value: { label: "Value" } }} data={rows} limit={3} table="visible" {...common} />);
    const headers = screen.getAllByRole("rowheader").map((th) => th.textContent);
    expect(headers).toEqual(["e", "d", "c", "Other (2)"]);
  });

  it("grouped renders one bar per series per category", () => {
    const { container } = render(<GroupedBarChart title="Both" config={config} data={data} {...common} />);
    expect(bars(container)).toHaveLength(6);
  });

  it("series switcher: a radio group that changes the shown series", async () => {
    const user = userEvent.setup();
    const onValueChange = vi.fn();
    const { container } = render(<SeriesSwitcherBarChart title="Pick" config={config} data={data} onValueChange={onValueChange} {...common} />);
    const group = screen.getByRole("radiogroup", { name: "Series" });
    const [first, second] = within(group).getAllByRole("radio");
    expect(first).toHaveAttribute("aria-checked", "true");
    expect(bars(container, "revenue")).toHaveLength(3);
    await user.click(second as HTMLElement);
    expect(onValueChange).toHaveBeenCalledWith("expenses");
    expect(bars(container, "revenue")).toHaveLength(0);
    expect(bars(container, "expenses")).toHaveLength(3);
  });

  it("race: keeps the top N, largest first", () => {
    const rows = Array.from({ length: 15 }, (_, i) => ({ name: `T${i}`, value: i }));
    render(<RaceBarChart title="Race" config={{ value: { label: "Value" } }} data={rows} limit={5} initialSize={size} table="visible" />);
    expect(screen.getAllByRole("rowheader").map((th) => th.textContent)).toEqual(["T14", "T13", "T12", "T11", "T10"]);
  });

  it("drill-down: a click and Enter on the keyboard's point report the same category", () => {
    const onBarClick = vi.fn();
    const { container } = render(<BarChart title="Revenue" config={{ revenue: config.revenue }} data={data} onBarClick={onBarClick} {...common} />);
    fireEvent.click(must(bars(container)[1]));
    expect(onBarClick).toHaveBeenLastCalledWith(expect.objectContaining({ index: 1, category: "Feb", seriesKey: "revenue" }));
    // The clicked bar becomes the keyboard's point, so the keyboard carries on from there.
    const surface = screen.getByRole("application", { name: "Revenue" });
    expect(surface).toHaveAttribute("data-active-index", "1");
    fireEvent.keyDown(surface, { key: "Enter" });
    expect(onBarClick).toHaveBeenCalledTimes(2);
    expect(onBarClick).toHaveBeenLastCalledWith(expect.objectContaining({ index: 1, category: "Feb", seriesKey: "revenue" }));
  });
});

describe("bar variants: axe", () => {
  const cases: [string, React.ReactElement][] = [
    ["simple", <BarChart key="s" title="Revenue" config={config} data={data} {...common} />],
    ["horizontal ranked", <RankedBarChart key="r" title="Ranked" config={{ revenue: config.revenue }} data={data} {...common} />],
    ["grouped", <GroupedBarChart key="g" title="Grouped" config={config} data={data} {...common} />],
    ["stacked", <StackedBarChart key="st" title="Stacked" config={config} data={data} {...common} />],
    ["percent", <PercentBarChart key="p" title="Percent" config={config} data={data} {...common} />],
    [
      "diverging",
      <DivergingBarChart key="d" title="Diverging" config={{ change: { label: "Change" } }} data={[{ name: "A", change: 3 }, { name: "B", change: -2 }]} {...common} />,
    ],
    [
      "target",
      <TargetBarChart key="t" title="Target" config={{ revenue: config.revenue, target: { label: "Target" } }} data={data} targetKey="target" {...common} />,
    ],
    ["series switcher", <SeriesSwitcherBarChart key="ss" title="Switcher" config={config} data={data} {...common} />],
    ["race", <RaceBarChart key="race" title="Race" config={{ revenue: config.revenue }} data={data} initialSize={size} />],
    ["scrolling", <BarChart key="scroll" title="Many" config={{ revenue: config.revenue }} data={Array.from({ length: 40 }, (_, i) => ({ name: `C${i}`, revenue: i }))} overflow="scroll" {...common} />],
  ];

  it.each(cases)("%s has no axe violations", async (_name, element) => {
    const { container } = render(element);
    await expectNoAxeViolations(container);
  });
});
