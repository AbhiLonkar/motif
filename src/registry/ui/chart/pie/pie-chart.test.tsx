import { describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MotionConfig } from "motion/react";
import { expectNoAxeViolations } from "@/test/axe";
import { must } from "@/test/must";
import type { ChartConfig } from "@/lib/chart-core";
import { DonutChart, PieChart } from "./pie-chart";
import { layoutOutsideLabels, largestRemainderPercents, pieArcs, preparePieData } from "./pie-data";
import { ComparisonDonutChart } from "./comparison-donut-chart";
import { FilterDonutChart } from "./filter-donut-chart";
import { HalfDonutChart } from "./half-donut-chart";
import { LabeledPieChart } from "./labeled-pie-chart";
import { LegendTableDonutChart } from "./legend-table-donut-chart";
import { TotalDonutChart } from "./total-donut-chart";

const money = { style: "currency", currency: "USD", maximumFractionDigits: 0 } as const;
const config = { value: { label: "Spend", format: money } } satisfies ChartConfig;
const data = [
  { name: "Marketing", value: 12400 },
  { name: "Sales", value: 9000 },
  { name: "Support", value: 6200 },
  { name: "R&D", value: 4400 },
];
const size = { width: 640, height: 360 };
const common = { initialSize: size, animation: "none" as const };

const slices = (container: HTMLElement) => Array.from(container.querySelectorAll('[data-slot="pie-chart-slice"]'));

describe("largestRemainderPercents", () => {
  it("always sums to exactly 100", () => {
    for (const values of [[1, 1, 1], [12400, 9000, 6200, 4400], [1, 2, 3, 4, 5, 6, 7], [0.1, 0.1, 0.1, 99.7], [33, 33, 34], [5]]) {
      const result = largestRemainderPercents(values);
      expect(result.reduce((s, v) => s + v, 0)).toBe(100);
      expect(result.every(Number.isInteger)).toBe(true);
    }
  });

  it("gives the leftover units to the largest remainders", () => {
    // 33.33 / 33.33 / 33.33 → one of them gets the extra unit; ties go to the earliest.
    expect(largestRemainderPercents([1, 1, 1])).toEqual([34, 33, 33]);
    // Naive rounding of 1/6, 2/6, 3/6 is 17 + 33 + 50 = 100 already; 1:1:1:1:1:1:1 is 14×7 = 98.
    expect(largestRemainderPercents([1, 1, 1, 1, 1, 1, 1]).reduce((s, v) => s + v, 0)).toBe(100);
  });

  it("supports decimals and still sums to 100", () => {
    const result = largestRemainderPercents([1, 1, 1], { decimals: 1 });
    expect(result).toEqual([33.4, 33.3, 33.3]);
    expect(Math.round(result.reduce((s, v) => s + v, 0) * 10) / 10).toBe(100);
  });

  it("never returns NaN: all-zero, negative and non-finite inputs give 0", () => {
    expect(largestRemainderPercents([0, 0])).toEqual([0, 0]);
    expect(largestRemainderPercents([])).toEqual([]);
    expect(largestRemainderPercents([Number.NaN, -5, 10])).toEqual([0, 0, 100]);
  });
});

describe("preparePieData", () => {
  it("excludes zero, negative and NaN values with one dev warning", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const result = preparePieData(
      [
        { name: "A", value: 10 },
        { name: "B", value: 0 },
        { name: "C", value: -4 },
        { name: "D", value: "abc" },
        { name: "E", value: Number.NaN },
      ],
      { nameKey: "name", valueKeys: ["value"] },
    );
    expect(result.rows.map((r) => r.name)).toEqual(["A"]);
    expect(result.excluded.map((e) => e.reason)).toEqual(["zero", "negative", "invalid", "invalid"]);
    expect(warn).toHaveBeenCalledWith(expect.stringContaining("excluded 3 slice(s)"));
    warn.mockRestore();
  });

  it("all-zero data is empty", () => {
    expect(preparePieData([{ name: "A", value: 0 }], { nameKey: "name", valueKeys: ["value"] }).empty).toBe(true);
    expect(preparePieData([], { nameKey: "name", valueKeys: ["value"] }).empty).toBe(true);
  });

  it("folds slices below the threshold into Other, which lists its items", () => {
    const result = preparePieData(
      [
        { name: "A", value: 80 },
        { name: "B", value: 15 },
        { name: "C", value: 3 },
        { name: "D", value: 2 },
      ],
      { nameKey: "name", valueKeys: ["value"], group: { threshold: 0.05 } },
    );
    expect(result.rows.map((r) => r.name)).toEqual(["A", "B", "Other"]);
    const other = must(result.rows[2]);
    expect(other.value).toBe(5);
    expect(other.__otherItems).toEqual([
      { name: "C", values: { value: 3 } },
      { name: "D", values: { value: 2 } },
    ]);
  });

  it("maxSlices keeps the largest and leaves a single small slice alone", () => {
    const rows = [5, 4, 3, 2, 1].map((value, i) => ({ name: `S${i}`, value }));
    const grouped = preparePieData(rows, { nameKey: "name", valueKeys: ["value"], group: { maxSlices: 3 } });
    expect(grouped.rows.map((r) => r.name)).toEqual(["S0", "S1", "Other"]);
    const single = preparePieData(rows, { nameKey: "name", valueKeys: ["value"], group: { threshold: 0.1 } });
    // Only S4 (1/15 ≈ 6.7%) is below 10%: a group of one is not folded.
    expect(single.rows).toHaveLength(5);
  });

  it("keeps colours on the entity: colour index follows input order, not sort order", () => {
    const result = preparePieData(
      [
        { name: "Small", value: 1 },
        { name: "Big", value: 9 },
      ],
      { nameKey: "name", valueKeys: ["value"] },
    );
    expect(result.rows.map((r) => [r.name, r.__colorIndex])).toEqual([
      ["Big", 1],
      ["Small", 0],
    ]);
  });
});

describe("geometry", () => {
  it("pieArcs splits the sweep proportionally", () => {
    const arcs = pieArcs([1, 1, 2], 0, 360);
    expect(arcs.map((a) => a.angle)).toEqual([90, 90, 180]);
    expect(arcs.map((a) => a.mid)).toEqual([45, 135, 270]);
  });

  it("outside labels never overlap on a side", () => {
    // Five thin slices clustered near 3 o'clock all want the same height.
    const labels = [84, 86, 88, 90, 92].map((mid, index) => ({ index, mid, height: 16 }));
    const placed = layoutOutsideLabels(labels, { cx: 200, cy: 150, radius: 100, top: 0, bottom: 300 });
    const ys = placed.map((p) => p.y).sort((a, b) => a - b);
    for (let i = 1; i < ys.length; i++) expect(must(ys[i]) - must(ys[i - 1])).toBeGreaterThanOrEqual(16);
    expect(placed.every((p) => p.side === "end")).toBe(true);
  });
});

describe("PieChart", () => {
  it("renders one slice per category in a named figure, drawing aria-hidden", () => {
    const { container } = render(<PieChart title="Spend" config={config} data={data} {...common} />);
    expect(screen.getByRole("figure", { name: "Spend" })).toBeInTheDocument();
    expect(slices(container)).toHaveLength(4);
    expect(container.querySelector("svg.recharts-surface")?.closest("[aria-hidden]")).not.toBeNull();
  });

  it("a single category draws a full ring", () => {
    const { container } = render(<PieChart title="Spend" config={config} data={[{ name: "Only", value: 5 }]} {...common} />);
    expect(slices(container)).toHaveLength(1);
    expect(screen.getByText(/1 category, \$5 in total/)).toBeInTheDocument();
  });

  it("all-zero data shows the empty state", () => {
    render(<PieChart title="Spend" config={config} data={[{ name: "A", value: 0 }]} {...common} />);
    expect(screen.getByRole("figure")).toHaveAttribute("data-state", "empty");
  });

  it("cycles slices clockwise with arrows (wrapping) and announces value + share", async () => {
    const user = userEvent.setup();
    render(<PieChart title="Spend" config={config} data={data} {...common} />);
    const surface = screen.getByRole("application", { name: "Spend" });
    act(() => surface.focus());
    await user.keyboard("{ArrowRight}");
    await vi.waitFor(() => expect(screen.getByRole("status")).toHaveTextContent("Marketing: $12,400, 39% of total"));
    await user.keyboard("{ArrowLeft}");
    await vi.waitFor(() => expect(screen.getByRole("status")).toHaveTextContent("R&D: $4,400, 14% of total"));
    await user.keyboard("{ArrowRight}");
    expect(surface).toHaveAttribute("data-active-index", "0");
    await user.keyboard("{End}");
    expect(surface).toHaveAttribute("data-active-index", "3");
  });

  it("the donut centre shows the total, then follows the active slice", async () => {
    const user = userEvent.setup();
    const { container } = render(<DonutChart title="Spend" config={config} data={data} {...common} />);
    const center = () => must(container.querySelector('[data-slot="pie-chart-center"]'));
    expect(center()).toHaveTextContent("Total$32,000");
    const surface = screen.getByRole("application", { name: "Spend" });
    act(() => surface.focus());
    await user.keyboard("{ArrowRight}{ArrowRight}");
    expect(center()).toHaveTextContent("Sales$9,00028% of total");
    await user.keyboard("{Escape}");
    expect(center()).toHaveTextContent("Total$32,000");
  });

  it("hovering a slice drives the centre too", () => {
    const { container } = render(<DonutChart title="Spend" config={config} data={data} {...common} />);
    const sector = must(container.querySelectorAll(".recharts-pie-sector")[2]);
    fireEvent.mouseEnter(sector);
    expect(must(container.querySelector('[data-slot="pie-chart-center"]'))).toHaveTextContent("Support");
  });

  it("onSliceClick runs on click and on Enter", async () => {
    const user = userEvent.setup();
    const onSliceClick = vi.fn();
    const { container } = render(<PieChart title="Spend" config={config} data={data} onSliceClick={onSliceClick} {...common} />);
    fireEvent.click(must(slices(container)[1]));
    expect(onSliceClick).toHaveBeenLastCalledWith(expect.objectContaining({ name: "Sales", value: 9000, percent: 28 }));
    const surface = screen.getByRole("application", { name: "Spend" });
    act(() => surface.focus());
    await user.keyboard("{Home}{Enter}");
    expect(onSliceClick).toHaveBeenLastCalledWith(expect.objectContaining({ name: "Marketing" }));
  });

  it("the legend shows value and percent, and percentages sum to 100", () => {
    render(<PieChart title="Spend" config={config} data={[1, 1, 1].map((value, i) => ({ name: `S${i}`, value }))} {...common} />);
    const legend = screen.getByRole("list", { name: "Series" });
    const texts = within(legend).getAllByRole("listitem").map((li) => li.textContent ?? "");
    expect(texts).toEqual(["S0$1 · 34%", "S1$1 · 33%", "S2$1 · 33%"]);
  });

  it("Other's tooltip lists what it holds", async () => {
    const user = userEvent.setup();
    const rows = [
      { name: "A", value: 80 },
      { name: "B", value: 15 },
      { name: "C", value: 3 },
      { name: "D", value: 2 },
    ];
    const { container } = render(<PieChart title="Mix" config={config} data={rows} group={{ threshold: 0.05 }} {...common} />);
    const surface = screen.getByRole("application", { name: "Mix" });
    act(() => surface.focus());
    await user.keyboard("{End}");
    const other = must(container.querySelector('[data-slot="pie-chart-tooltip-other"]'));
    expect(other).toHaveTextContent("Includes 2 smaller categories");
    expect(other).toHaveTextContent("C$3");
  });

  it("warns in development past maxCategories", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const many = Array.from({ length: 5 }, (_, i) => ({ name: `Cat ${i}`, value: i + 1 }));
    render(<PieChart title="Many" config={config} data={many} maxCategories={4} {...common} />);
    expect(warn).toHaveBeenCalledWith(expect.stringContaining("prefer a sorted bar chart"));
    warn.mockRestore();
  });

  it("auto labels: inside when they fit, outside when there is room, none when narrow", () => {
    const big = [{ name: "A", value: 50 }, { name: "B", value: 30 }, { name: "C", value: 20 }];
    const { container, unmount } = render(<PieChart title="Fit" config={config} data={big} {...common} />);
    expect(container.querySelector('[data-slot="pie-chart-labels"] text')).toHaveTextContent("50%");
    expect(container.querySelector('[data-slot="pie-chart-label"]')).toBeNull();
    unmount();
    const thin = [{ name: "Alpha", value: 90 }, { name: "Beta", value: 4 }, { name: "Gamma", value: 3 }, { name: "Delta", value: 3 }];
    const wide = render(<PieChart title="Thin" config={config} data={thin} {...common} />);
    expect(wide.container.querySelectorAll('[data-slot="pie-chart-label"]')).toHaveLength(4);
    wide.unmount();
    const narrow = render(<PieChart title="Thin" config={config} data={thin} initialSize={{ width: 260, height: 240 }} animation="none" />);
    expect(narrow.container.querySelector('[data-slot="pie-chart-labels"]')).toBeNull();
  });

  it("reduced motion outlines the active slice instead of moving it", async () => {
    const user = userEvent.setup();
    const { container } = render(
      <MotionConfig reducedMotion="always">
        <PieChart title="Spend" config={config} data={data} {...common} />
      </MotionConfig>,
    );
    const surface = screen.getByRole("application", { name: "Spend" });
    act(() => surface.focus());
    await user.keyboard("{ArrowRight}");
    const active = must(container.querySelector('[data-slot="pie-chart-slice"][data-active]'));
    expect((active as SVGGElement).style.transform).toBe("translate(0.00px, 0.00px)");
    expect(active.querySelectorAll("path")).toHaveLength(2);
  });

  it("the data table lists value and share columns", async () => {
    const user = userEvent.setup();
    render(<PieChart title="Spend" config={config} data={data} {...common} />);
    await user.click(screen.getByRole("button", { name: "View data as table" }));
    const table = screen.getByRole("table");
    expect(within(table).getAllByRole("columnheader").map((th) => th.textContent)).toEqual(["Category", "Spend", "Share"]);
    expect(within(table).getByRole("row", { name: /Marketing/ })).toHaveTextContent("Marketing$12,40039%");
  });

  it("the summary names the largest and smallest slices", () => {
    render(<PieChart title="Spend" config={config} data={data} {...common} />);
    expect(document.querySelector('[data-slot="chart-summary"]')).toHaveTextContent(
      "Pie chart of Spend: 4 categories, $32,000 in total. Largest: Marketing with $12,400 (39%), then Sales with $9,000 (28%). Smallest: R&D with $4,400 (14%).",
    );
  });

  it("two rings: ↑/↓ switch rings and the announcement names the ring", async () => {
    const user = userEvent.setup();
    const ringConfig = { current: { label: "This month", format: money }, previous: { label: "Last month", format: money } } satisfies ChartConfig;
    const rows = data.map((r) => ({ name: r.name, current: r.value, previous: Math.round(r.value * 0.8) }));
    render(<ComparisonDonutChart title="Spend" config={ringConfig} data={rows} {...common} />);
    const surface = screen.getByRole("application", { name: "Spend" });
    act(() => surface.focus());
    await user.keyboard("{ArrowRight}{ArrowDown}");
    await vi.waitFor(() => expect(screen.getByRole("status")).toHaveTextContent("Marketing, Last month: $9,920, 39% of total"));
  });
});

describe("pie variants", () => {
  it("filter donut toggles the selection and announces it", async () => {
    const user = userEvent.setup();
    const onValueChange = vi.fn();
    render(<FilterDonutChart title="Devices" config={config} data={data} onValueChange={onValueChange} {...common} />);
    const marketing = screen.getByRole("button", { name: /Marketing/ });
    await user.click(marketing);
    expect(onValueChange).toHaveBeenLastCalledWith("Marketing");
    expect(screen.getByText("Filtered to Marketing")).toBeInTheDocument();
    expect(marketing).toHaveAttribute("aria-pressed", "true");
    await user.click(screen.getByRole("button", { name: "Clear filter" }));
    expect(onValueChange).toHaveBeenLastCalledWith(null);
  });

  it("filter donut is controllable", async () => {
    const user = userEvent.setup();
    const onValueChange = vi.fn();
    render(<FilterDonutChart title="Devices" config={config} data={data} value="Sales" onValueChange={onValueChange} {...common} />);
    await user.click(screen.getByRole("button", { name: /Marketing/ }));
    expect(onValueChange).toHaveBeenCalledWith("Marketing");
    // Controlled: still Sales until the prop changes.
    expect(screen.getByText("Filtered to Sales")).toBeInTheDocument();
  });

  it.each([
    ["total donut", TotalDonutChart],
    ["labeled pie", LabeledPieChart],
    ["half donut", HalfDonutChart],
    ["legend table donut", LegendTableDonutChart],
    ["filter donut", FilterDonutChart],
  ] as const)("%s has no axe violations", async (_name, Component) => {
    const { container } = render(<Component title="Spend" config={config} data={data} {...common} />);
    await expectNoAxeViolations(container);
  });

  it("comparison donut has no axe violations", async () => {
    const ringConfig = { current: { label: "This month" }, previous: { label: "Last month" } } satisfies ChartConfig;
    const rows = data.map((r) => ({ name: r.name, current: r.value, previous: r.value / 2 }));
    const { container } = render(<ComparisonDonutChart title="Spend" config={ringConfig} data={rows} {...common} />);
    await expectNoAxeViolations(container);
  });
});
