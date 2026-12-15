import * as React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MotionConfig } from "motion/react";
import { expectNoAxeViolations } from "@/test/axe";
import { must } from "@/test/must";
import {
  CHART_ENTER_DURATION,
  ChartContainer,
  useChart,
  type ChartConfig,
  type ChartContainerProps,
  type ChartHandle,
} from "./chart-core";
import { ChartLegend } from "./chart-parts";

const config = {
  revenue: { label: "Revenue", format: { style: "currency", currency: "USD", maximumFractionDigits: 0 } },
  expenses: { label: "Expenses" },
  profit: { label: "Profit" },
} satisfies ChartConfig;

const data = [
  { name: "Jan", revenue: 100, expenses: 80, profit: 20 },
  { name: "Feb", revenue: 120, expenses: null, profit: 30 },
  { name: "Mar", revenue: 150, expenses: 90, profit: 60 },
];

const size = { width: 400, height: 200 };

/** A stand-in plot: exposes what the container gives its marks, and draws a token-coloured SVG. */
function Probe() {
  const chart = useChart();
  return (
    <svg width={400} height={200} data-testid="plot" data-animating={String(chart.animation.isAnimationActive)}>
      <rect width={10} height={10} fill="var(--color-revenue)" />
    </svg>
  );
}

function Chart(props: Partial<ChartContainerProps>) {
  return (
    <ChartContainer title="Revenue" config={config} data={data} initialSize={size} {...props}>
      {props.children ?? <Probe />}
    </ChartContainer>
  );
}

const live = () => screen.getByRole("status");
const surface = () => screen.getByRole("application", { name: "Revenue" });
function focusSurface() {
  act(() => surface().focus());
}

afterEach(() => {
  vi.useRealTimers();
});

describe("ChartContainer: structure and states", () => {
  it("is a figure named by its caption, with a described application surface", () => {
    render(<Chart description="Monthly, USD" />);
    const figure = screen.getByRole("figure", { name: "Revenue" });
    expect(figure).toHaveAttribute("data-state", "ready");
    expect(figure.querySelector("figcaption")).toHaveTextContent("Revenue");
    const app = surface();
    expect(app).toHaveAttribute("aria-roledescription", "chart");
    const [summaryId, helpId] = must(app.getAttribute("aria-describedby")).split(" ");
    expect(document.getElementById(must(summaryId))).toHaveTextContent("Revenue rose from $100 in Jan to $150 in Mar.");
    expect(document.getElementById(must(helpId))?.textContent).toMatch(/arrow/i);
    // The drawing itself is hidden from assistive tech.
    expect(screen.getByTestId("plot").closest("[aria-hidden]")).not.toBeNull();
  });

  it("loading: skeleton, aria-busy, announced, no surface", () => {
    render(<Chart status="loading" />);
    const figure = screen.getByRole("figure");
    expect(figure).toHaveAttribute("data-state", "loading");
    expect(figure).toHaveAttribute("aria-busy", "true");
    expect(live()).toHaveTextContent("Loading chart");
    expect(screen.queryByRole("application")).toBeNull();
  });

  it("error without data replaces the chart and offers Retry", async () => {
    const onRetry = vi.fn();
    render(<Chart data={[]} status="error" onRetry={onRetry} />);
    expect(screen.getByRole("figure")).toHaveAttribute("data-state", "error");
    expect(screen.getByText("The chart couldn't be loaded.")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Retry" }));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  it("error with data keeps the chart and shows a banner", () => {
    const { container } = render(<Chart status="error" error="Sync failed" />);
    expect(container.querySelector('[data-slot="chart-error-banner"]')).toHaveTextContent("Sync failed");
    expect(surface()).toBeInTheDocument();
  });

  it("empty shows a message and an action; the table toggle is disabled", () => {
    render(<Chart data={[]} emptyAction={<button type="button">Add data</button>} />);
    expect(screen.getByRole("figure")).toHaveAttribute("data-state", "empty");
    expect(screen.getByText("No data for this period")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Add data" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /view data as table/i })).toBeDisabled();
  });

  it("refetching keeps the data on screen with a progress bar", () => {
    const { container } = render(<Chart status="refetching" />);
    expect(screen.getByRole("figure")).toHaveAttribute("aria-busy", "true");
    expect(container.querySelector('[data-slot="chart-refetching"]')).not.toBeNull();
    expect(screen.getByTestId("plot")).toBeInTheDocument();
    expect(live()).toHaveTextContent("Updating chart");
  });

  it("never claims to be empty without data (raw recharts child)", () => {
    render(<Chart data={undefined} />);
    expect(screen.getByRole("figure")).toHaveAttribute("data-state", "ready");
  });
});

describe("ChartContainer: null handling", () => {
  it("gap (default) keeps a missing value missing", () => {
    render(<Chart table="visible" />);
    const row = screen.getByRole("rowheader", { name: "Feb" }).closest("tr");
    expect(within(must(row)).getByText("no data")).toBeInTheDocument();
  });

  it("zero fills it", () => {
    render(<Chart table="visible" nullMode="zero" />);
    const row = screen.getByRole("rowheader", { name: "Feb" }).closest("tr");
    expect(within(must(row)).queryByText("no data")).toBeNull();
  });
});

describe("ChartContainer: animation", () => {
  it("animates only the first render after measuring", () => {
    vi.useFakeTimers();
    const { rerender } = render(<Chart />);
    expect(screen.getByTestId("plot")).toHaveAttribute("data-animating", "true");
    act(() => {
      vi.advanceTimersByTime(CHART_ENTER_DURATION * 1000 + 100);
    });
    expect(screen.getByTestId("plot")).toHaveAttribute("data-animating", "false");
    rerender(<Chart data={[...data, { name: "Apr", revenue: 1, expenses: 1, profit: 1 }]} />);
    expect(screen.getByTestId("plot")).toHaveAttribute("data-animating", "false");
  });

  it('"always" keeps animating; "none" never does', () => {
    vi.useFakeTimers();
    const { rerender } = render(<Chart animation="always" />);
    act(() => {
      vi.advanceTimersByTime(5000);
    });
    expect(screen.getByTestId("plot")).toHaveAttribute("data-animating", "true");
    rerender(<Chart animation="none" />);
    expect(screen.getByTestId("plot")).toHaveAttribute("data-animating", "false");
  });

  it("is off above the point threshold", () => {
    render(<Chart animationThreshold={5} />);
    expect(screen.getByTestId("plot")).toHaveAttribute("data-animating", "false");
  });

  it("is off under reduced motion", () => {
    render(
      <MotionConfig reducedMotion="always">
        <Chart />
      </MotionConfig>,
    );
    expect(screen.getByTestId("plot")).toHaveAttribute("data-animating", "false");
  });
});

describe("ChartContainer: legend", () => {
  it("toggles series with aria-pressed and keeps one visible", async () => {
    const user = userEvent.setup();
    const onHidden = vi.fn();
    render(<Chart legend={<ChartLegend />} onHiddenSeriesChange={onHidden} />);
    const legend = screen.getByRole("group", { name: "Series" });
    const revenue = within(legend).getByRole("button", { name: "Revenue" });
    const expenses = within(legend).getByRole("button", { name: "Expenses" });
    const profit = within(legend).getByRole("button", { name: "Profit" });
    expect(revenue).toHaveAttribute("aria-pressed", "true");

    await user.click(revenue);
    expect(revenue).toHaveAttribute("aria-pressed", "false");
    expect(onHidden).toHaveBeenLastCalledWith(["revenue"]);
    await vi.waitFor(() => expect(live()).toHaveTextContent("Revenue hidden"));

    await user.click(expenses);
    expect(profit).toHaveAttribute("aria-disabled", "true");
    await user.click(profit);
    expect(profit).toHaveAttribute("aria-pressed", "true");
    expect(onHidden).toHaveBeenCalledTimes(2);
    await vi.waitFor(() => expect(live()).toHaveTextContent("At least one series must stay visible."));

    await user.click(revenue);
    expect(revenue).toHaveAttribute("aria-pressed", "true");
    expect(profit).not.toHaveAttribute("aria-disabled");
  });

  it("controlled: the prop decides", async () => {
    const user = userEvent.setup();
    const onHidden = vi.fn();
    const { rerender } = render(<Chart legend={<ChartLegend />} hiddenSeries={[]} onHiddenSeriesChange={onHidden} />);
    const expenses = screen.getByRole("button", { name: "Expenses" });
    await user.click(expenses);
    expect(onHidden).toHaveBeenCalledWith(["expenses"]);
    expect(expenses).toHaveAttribute("aria-pressed", "true");
    rerender(<Chart legend={<ChartLegend />} hiddenSeries={["expenses"]} onHiddenSeriesChange={onHidden} />);
    expect(expenses).toHaveAttribute("aria-pressed", "false");
  });

  it("hidden series leave the summary and the keyboard announcements", async () => {
    render(<Chart defaultHiddenSeries={["revenue"]} />);
    expect(screen.getByText(/Expenses rose/)).toBeInTheDocument();
    expect(screen.queryByText(/Revenue rose/)).toBeNull();
    focusSurface();
    fireEvent.keyDown(surface(), { key: "ArrowRight" });
    await vi.waitFor(() => expect(live()).toHaveTextContent("Jan: Expenses 80; Profit 20"));
  });
});

describe("ChartContainer: keyboard", () => {
  it("arrows move between categories and series, Home / End jump", async () => {
    render(<Chart />);
    focusSurface();
    fireEvent.keyDown(surface(), { key: "ArrowRight" });
    await vi.waitFor(() => expect(live()).toHaveTextContent("Jan: Revenue $100; Expenses 80; Profit 20"));
    fireEvent.keyDown(surface(), { key: "ArrowRight" });
    await vi.waitFor(() => expect(live()).toHaveTextContent("Feb: Revenue $120; Expenses no data; Profit 30"));
    fireEvent.keyDown(surface(), { key: "ArrowDown" });
    await vi.waitFor(() => expect(live()).toHaveTextContent(/^Feb: Expenses no data/));
    fireEvent.keyDown(surface(), { key: "End" });
    await vi.waitFor(() => expect(live()).toHaveTextContent(/^Mar: Expenses 90/));
    expect(surface()).toHaveAttribute("data-active-index", "2");
    fireEvent.keyDown(surface(), { key: "ArrowRight" });
    expect(surface()).toHaveAttribute("data-active-index", "2");
    fireEvent.keyDown(surface(), { key: "Home" });
    expect(surface()).toHaveAttribute("data-active-index", "0");
  });

  it("Escape clears the point, and is left alone when nothing is active", () => {
    render(<Chart />);
    focusSurface();
    // Not consumed: a dialog around the chart still gets it.
    expect(fireEvent.keyDown(surface(), { key: "Escape" })).toBe(true);
    fireEvent.keyDown(surface(), { key: "ArrowRight" });
    expect(surface()).toHaveAttribute("data-active-index", "0");
    expect(fireEvent.keyDown(surface(), { key: "Escape" })).toBe(false);
    expect(surface()).not.toHaveAttribute("data-active-index");
  });

  it("Enter activates the point (drill-down)", () => {
    const onPointClick = vi.fn();
    render(<Chart onPointClick={onPointClick} />);
    focusSurface();
    fireEvent.keyDown(surface(), { key: "Enter" });
    expect(onPointClick).not.toHaveBeenCalled();
    fireEvent.keyDown(surface(), { key: "ArrowRight" });
    fireEvent.keyDown(surface(), { key: "ArrowRight" });
    fireEvent.keyDown(surface(), { key: "Enter" });
    expect(onPointClick).toHaveBeenCalledWith(
      expect.objectContaining({ index: 1, category: "Feb", seriesKey: "revenue", value: 120 }),
    );
  });

  it("RTL mirrors a category axis: → goes towards the start of the data", () => {
    render(<Chart dir="rtl" />);
    focusSurface();
    fireEvent.keyDown(surface(), { key: "ArrowRight" });
    expect(surface()).toHaveAttribute("data-active-index", "2");
    fireEvent.keyDown(surface(), { key: "ArrowRight" });
    expect(surface()).toHaveAttribute("data-active-index", "1");
    fireEvent.keyDown(surface(), { key: "ArrowLeft" });
    expect(surface()).toHaveAttribute("data-active-index", "2");
  });

  it("RTL with reverseInRTL={false} (time axes) keeps → moving forward", () => {
    render(<Chart dir="rtl" reverseInRTL={false} />);
    focusSurface();
    fireEvent.keyDown(surface(), { key: "ArrowRight" });
    expect(surface()).toHaveAttribute("data-active-index", "0");
  });

  it("horizontal charts move categories with ↑↓ and series with ←→", async () => {
    render(<Chart orientation="horizontal" />);
    focusSurface();
    fireEvent.keyDown(surface(), { key: "ArrowDown" });
    fireEvent.keyDown(surface(), { key: "ArrowDown" });
    expect(surface()).toHaveAttribute("data-active-index", "1");
    fireEvent.keyDown(surface(), { key: "ArrowRight" });
    await vi.waitFor(() => expect(live()).toHaveTextContent(/^Feb: Expenses/));
  });

  it("blur clears the active point", () => {
    render(
      <>
        <Chart />
        <button type="button">After</button>
      </>,
    );
    focusSurface();
    fireEvent.keyDown(surface(), { key: "ArrowRight" });
    act(() => screen.getByRole("button", { name: "After" }).focus());
    expect(surface()).not.toHaveAttribute("data-active-index");
  });
});

describe("ChartContainer: table fallback", () => {
  it("toggle reveals a captioned table with aria-expanded / aria-controls", async () => {
    const user = userEvent.setup();
    render(<Chart />);
    const toggle = screen.getByRole("button", { name: "View data as table" });
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    expect(toggle).not.toHaveAttribute("aria-controls");
    expect(screen.queryByRole("table")).toBeNull();
    await user.click(toggle);
    expect(toggle).toHaveAttribute("aria-expanded", "true");
    const table = screen.getByRole("table", { name: "Revenue" });
    expect(must(table.closest("[id]"))).toHaveAttribute("id", toggle.getAttribute("aria-controls"));
    expect(within(table).getAllByRole("columnheader").map((th) => th.textContent)).toEqual(["Category", "Revenue", "Expenses", "Profit"]);
    expect(within(table).getAllByRole("row")).toHaveLength(4);
    expect(within(table).getByText("$150")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Hide data table" }));
    expect(screen.queryByRole("table")).toBeNull();
  });

  it('"hidden" keeps a visually-hidden table for screen readers, without a toggle', () => {
    const { container } = render(<Chart table="hidden" />);
    expect(screen.getByRole("table")).toBeInTheDocument();
    expect(container.querySelector('[data-slot="chart-table"]')?.className).toContain("[clip-path:inset(50%)]");
    expect(screen.queryByRole("button", { name: /table/i })).toBeNull();
  });

  it('"none" renders no table and no toggle', () => {
    render(<Chart table="none" />);
    expect(screen.queryByRole("table")).toBeNull();
    expect(screen.queryByRole("button", { name: /table/i })).toBeNull();
  });

  it("takes translated messages", () => {
    render(<Chart messages={{ viewTable: "Als Tabelle anzeigen" }} />);
    expect(screen.getByRole("button", { name: "Als Tabelle anzeigen" })).toBeInTheDocument();
  });
});

describe("ChartContainer: exports and customisation", () => {
  it("exposes an export handle through chartRef", () => {
    const ref = React.createRef<ChartHandle>();
    render(<Chart chartRef={ref} actions={false} />);
    const handle = must(ref.current);
    expect(handle.getSvg()).toBe(screen.getByTestId("plot"));
    const svg = must(handle.toSvgString());
    expect(svg).toContain("<title>Revenue</title>");
    expect(svg).not.toContain("var(--");
  });

  it("declares one colour variable per series, from the config's order", () => {
    const { container } = render(<Chart config={{ ...config, profit: { label: "Profit", color: "chart-positive" } }} />);
    const css = must(container.querySelector("style")).textContent ?? "";
    expect(css).toContain("--color-revenue:var(--chart-1)");
    expect(css).toContain("--color-expenses:var(--chart-2)");
    expect(css).toContain("--color-profit:var(--chart-positive)");
  });

  it("merges className last and passes style through", () => {
    render(<Chart className="[--chart-min-height:20rem]" style={{ maxWidth: 500 }} />);
    const figure = screen.getByRole("figure");
    expect(figure.className).toContain("[--chart-min-height:20rem]");
    expect(figure.className).not.toContain("[--chart-min-height:12rem]");
    expect(figure).toHaveStyle({ maxWidth: "500px" });
  });

  it("has no axe violations, with the legend and the table open", async () => {
    const user = userEvent.setup();
    const { container } = render(<Chart legend={<ChartLegend />} />);
    await user.click(screen.getByRole("button", { name: "View data as table" }));
    await expectNoAxeViolations(container);
  });
});
