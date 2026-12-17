/**
 * The analytics dashboard: each widget loads and fails on its own, a range change refetches
 * every widget and never shows an answer for an older range, and the page passes axe.
 */
import { describe, expect, it, vi } from "vitest";
import { act, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { PlaygroundSettingsProvider } from "@/playground/lib/settings";
import { AnalyticsDashboard, type AnalyticsDashboardProps } from "@/playground/sections/dashboard/AnalyticsDashboard";
import {
  clampRange,
  computeChannels,
  computeKpis,
  computeTraffic,
  dayMetrics,
  previousRange,
  type DashboardRange,
} from "@/playground/sections/dashboard/dashboard-api";
import { formatStatValue } from "@/registry/ui/stat";
import { addDays, type PlainDate } from "@/lib/date";
import { triggerResize } from "./observers";
import { expectNoAxeViolations } from "./axe";
import { must } from "./must";

const TODAY: PlainDate = { year: 2026, month: 12, day: 15 };
const LAST_30: DashboardRange = { start: addDays(TODAY, -29), end: TODAY };
const LAST_7: DashboardRange = { start: addDays(TODAY, -6), end: TODAY };

function renderDashboard(props: AnalyticsDashboardProps = {}) {
  const utils = render(
    <PlaygroundSettingsProvider>
      <AnalyticsDashboard today={TODAY} latency={() => 5} {...props} />
    </PlaygroundSettingsProvider>,
  );
  const rerender = (next: AnalyticsDashboardProps) =>
    utils.rerender(
      <PlaygroundSettingsProvider>
        <AnalyticsDashboard today={TODAY} latency={() => 5} {...next} />
      </PlaygroundSettingsProvider>,
    );
  return { ...utils, rerender };
}

async function resizePlots(container: HTMLElement) {
  await act(async () => {
    for (const plot of container.querySelectorAll('[data-slot="chart-plot"]')) triggerResize(plot, 560, 280);
    await new Promise((resolve) => requestAnimationFrame(() => resolve(null)));
  });
}

/** The spoken value of the Stat labelled `label`. */
function statValue(label: string) {
  const stat = must(screen.getByText(label, { selector: '[data-slot="stat-label"] *' }).closest('[data-slot="stat"]'));
  return must(stat.querySelector('[data-slot="stat-value-sr"]')).textContent;
}

function visitorsText(range: DashboardRange) {
  return formatStatValue(computeKpis(range, false).current.visits, "number", { locale: "en-US" }).full;
}

describe("dashboard API", () => {
  it("is deterministic per day and the previous period is the same length, just before", () => {
    expect(dayMetrics(TODAY)).toEqual(dayMetrics({ ...TODAY }));
    expect(previousRange(LAST_7)).toEqual({ start: addDays(TODAY, -13), end: addDays(TODAY, -7) });
    const traffic = computeTraffic(LAST_7, true);
    expect(traffic).toHaveLength(7);
    expect(traffic[0]?.previousVisits).toBe(dayMetrics(addDays(TODAY, -13)).visits);
  });

  it("clamps reversed and over-long ranges, and never yields NaN", () => {
    expect(clampRange({ start: TODAY, end: addDays(TODAY, -3) })).toEqual({ start: addDays(TODAY, -3), end: TODAY });
    const long = clampRange({ start: addDays(TODAY, -1000), end: TODAY });
    expect(long.start).toEqual(addDays(TODAY, -365));
    const kpis = computeKpis({ start: TODAY, end: TODAY }, true);
    for (const value of [...Object.values(kpis.current), ...Object.values(kpis.previous ?? {})]) expect(Number.isFinite(value)).toBe(true);
    const channels = computeChannels(LAST_7);
    expect(Object.keys(channels.campaigns)).toEqual(channels.channels.map((c) => c.name));
  });
});

// Whole-page integration tests (every widget, recharts, the data table, a 365-cell heatmap): the
// first cold render takes several seconds when the full suite runs in parallel.
describe("AnalyticsDashboard", { timeout: 20000 }, () => {
  it("loads every widget", async () => {
    const { container } = renderDashboard();
    await vi.waitFor(() => expect(statValue("Visitors")).toBe(visitorsText(LAST_30)));
    await resizePlots(container);
    expect(screen.getByRole("figure", { name: "Traffic" })).toBeInTheDocument();
    expect(screen.getByRole("figure", { name: "Revenue by channel" })).toBeInTheDocument();
    expect(screen.getByRole("figure", { name: "Sessions by device" })).toBeInTheDocument();
    expect(screen.getByRole("list", { name: "Key metrics" })).toBeInTheDocument();
    await vi.waitFor(() => expect(screen.getByRole("table", { name: /Top pages/ })).toBeInTheDocument());
    // No NaN / Infinity anywhere on the page.
    expect(container.textContent).not.toMatch(/NaN|Infinity/);
  });

  it("one failing widget doesn't break the others, and recovers when its requests succeed", async () => {
    const { rerender } = renderDashboard({ failWidgets: ["channels"] });
    await vi.waitFor(() => expect(statValue("Visitors")).toBe(visitorsText(LAST_30)));
    const channels = screen.getByRole("figure", { name: "Revenue by channel" });
    await vi.waitFor(() => expect(within(channels).getByRole("button", { name: "Retry" })).toBeInTheDocument());
    // Everything else rendered its data.
    expect(screen.getByRole("figure", { name: "Traffic" })).not.toHaveAttribute("aria-busy", "true");
    expect(within(screen.getByRole("figure", { name: "Sessions by device" })).queryByRole("button", { name: "Retry" })).toBeNull();
    // The failure clears once the widget's request succeeds again.
    rerender({ failWidgets: [] });
    await vi.waitFor(() => expect(within(screen.getByRole("figure", { name: "Revenue by channel" })).queryByRole("button", { name: "Retry" })).toBeNull());
  });

  it("a range change refetches every widget, and a slow answer for the old range is dropped", async () => {
    // The first (30-day) request is slow, the second (7-day) one fast: without aborting, the old
    // answer would land last and overwrite the new one.
    const latency = (_widget: string, range: DashboardRange) => (range.start.day === LAST_30.start.day && range.start.month === LAST_30.start.month ? 120 : 5);
    const { rerender } = renderDashboard({ range: LAST_30, latency });
    rerender({ range: LAST_7, latency });
    await vi.waitFor(() => expect(statValue("Visitors")).toBe(visitorsText(LAST_7)));
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 200));
    });
    expect(statValue("Visitors")).toBe(visitorsText(LAST_7));
    // The traffic chart refetched too: its table has 7 rows.
    const user = userEvent.setup();
    const traffic = screen.getByRole("figure", { name: "Traffic" });
    await user.click(within(traffic).getByRole("button", { name: "View data as table" }));
    expect(within(within(traffic).getByRole("table")).getAllByRole("row")).toHaveLength(8);
  });

  it("compare adds deltas and the previous-period line", async () => {
    renderDashboard({ defaultCompare: true });
    await vi.waitFor(() => expect(statValue("Visitors")).toBe(visitorsText(LAST_30)));
    const stat = must(screen.getByText("Bounce rate", { selector: '[data-slot="stat-label"] *' }).closest('[data-slot="stat"]'));
    expect(must(stat.querySelector('[data-slot="stat-delta-sr"]')).textContent).toMatch(/vs previous period/);
    const traffic = screen.getByRole("figure", { name: "Traffic" });
    expect(within(traffic).getByRole("button", { name: "Previous period" })).toBeInTheDocument();
  });

  it("selecting a device in the donut filters the table", async () => {
    const user = userEvent.setup();
    const { container } = renderDashboard();
    await vi.waitFor(() => expect(screen.getByRole("table", { name: "Top pages" })).toBeInTheDocument());
    await resizePlots(container);
    const donut = screen.getByRole("figure", { name: "Sessions by device" });
    await user.click(await within(donut).findByRole("button", { name: /Tablet/ }));
    const table = await vi.waitFor(() => screen.getByRole("table", { name: "Top pages on Tablet" }));
    const rows = within(table).getAllByRole("row").slice(1);
    expect(rows.length).toBeGreaterThan(0);
    for (const row of rows) expect(row).toHaveTextContent("Tablet");
  });

  it("has no axe violations", async () => {
    const { container } = renderDashboard({ defaultCompare: true });
    await vi.waitFor(() => expect(statValue("Visitors")).toBe(visitorsText(LAST_30)));
    await resizePlots(container);
    await expectNoAxeViolations(container);
  }, 30_000);
});
