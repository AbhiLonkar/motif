import * as React from "react";
import { describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { expectNoAxeViolations } from "@/test/axe";
import { setIntersecting } from "@/test/observers";
import type { ChartConfig } from "@/lib/chart-core";
import { BrushLineChart } from "./brush-line-chart";
import { ComparisonLineChart } from "./comparison-line-chart";
import { ForecastLineChart } from "./forecast-line-chart";
import { LineChart } from "./line-chart";
import { RealtimeLineChart } from "./realtime-line-chart";
import { SyncedLineCharts } from "./synced-line-charts";
import { ThresholdLineChart } from "./threshold-line-chart";

const size = { width: 640, height: 320 };
const common = { initialSize: size, animation: "none" as const, locale: "en-US" };

const months = ["2026-01-01", "2026-02-01", "2026-03-01", "2026-04-01", "2026-05-01", "2026-06-01"];
const data = months.map((month, i) => ({
  month,
  revenue: i < 4 ? 100 + i * 10 : null,
  forecast: i >= 3 ? 130 + (i - 3) * 12 : null,
  lower: i >= 3 ? 120 + (i - 3) * 8 : null,
  upper: i >= 3 ? 140 + (i - 3) * 16 : null,
  lastYear: 90 + i * 8,
  latency: [180, 220, 260, 190, 310, 240][i] ?? 0,
  errors: [1, 3, 2, 5, 4, 2][i] ?? 0,
}));

const curves = (container: HTMLElement) => Array.from(container.querySelectorAll<SVGPathElement>(".recharts-line-curve"));

describe("line variants: structure", () => {
  it("comparison: the comparison series is dashed, the current one is solid", () => {
    const { container } = render(
      <ComparisonLineChart
        title="Revenue vs last year"
        config={{ revenue: { label: "Revenue" }, lastYear: { label: "Last year" } }}
        data={data}
        categoryKey="month"
        comparisonKey="lastYear"
        {...common}
      />,
    );
    const paths = curves(container);
    expect(paths).toHaveLength(2);
    const dashed = paths.filter((p) => p.getAttribute("stroke-dasharray"));
    expect(dashed).toHaveLength(1);
  });

  it("forecast: one solid and one dotted segment, plus the confidence band", () => {
    const { container } = render(
      <ForecastLineChart
        title="Forecast"
        config={{ forecast: { label: "Revenue" } }}
        seriesKeys={["forecast"]}
        data={data.map((r) => ({ ...r, forecast: r.revenue ?? r.forecast }))}
        categoryKey="month"
        forecastFrom="2026-04-01"
        lower="lower"
        upper="upper"
        {...common}
      />,
    );
    const paths = curves(container);
    expect(paths).toHaveLength(2);
    expect(paths.map((p) => p.getAttribute("stroke-dasharray"))).toContain("2 5");
    expect(container.querySelector(".recharts-area")).not.toBeNull();
  });

  it("threshold: strokes the line with a gradient split at the threshold, with a labelled reference", () => {
    const { container } = render(
      <ThresholdLineChart
        title="Latency"
        config={{ latency: { label: "p95 latency" } }}
        data={data}
        categoryKey="month"
        threshold={{ value: 250, label: "SLO 250 ms" }}
        {...common}
      />,
    );
    const gradient = container.querySelector('linearGradient[gradientUnits="userSpaceOnUse"]');
    expect(gradient).not.toBeNull();
    const id = must(gradient?.getAttribute("id"));
    expect(curves(container)[0]?.getAttribute("stroke")).toBe(`url(#${id})`);
    expect(container.querySelector(".recharts-reference-line")).not.toBeNull();
    expect(container.textContent).toContain("SLO 250 ms");
  });

  it("dual axis: a second value axis, with the series named on it", () => {
    const { container } = render(
      <LineChart
        title="Latency and errors"
        config={{ latency: { label: "Latency" }, errors: { label: "Errors" } }}
        data={data}
        categoryKey="month"
        rightAxisKeys={["errors"]}
        {...common}
      />,
    );
    expect(container.querySelectorAll(".recharts-yAxis")).toHaveLength(2);
    expect(container.textContent).toContain("Errors");
  });

  it("gaps by default; nullMode='connect' bridges them", () => {
    const gappy = [
      { name: "a", v: 1 },
      { name: "b", v: null },
      { name: "c", v: 3 },
    ];
    const gap = render(<LineChart title="Gap" config={{ v: { label: "V" } }} data={gappy} {...common} />);
    const gapPath = curves(gap.container)[0]?.getAttribute("d") ?? "";
    gap.unmount();
    const joined = render(<LineChart title="Gap" config={{ v: { label: "V" } }} data={gappy} nullMode="connect" {...common} />);
    const joinedPath = curves(joined.container)[0]?.getAttribute("d") ?? "";
    // A gap starts a new subpath (a second "M"); a connected line is one stroke.
    expect(gapPath.match(/M/g)?.length).toBe(2);
    expect(joinedPath.match(/M/g)?.length).toBe(1);
  });

  it("downsamples long series with LTTB and says so in the table", () => {
    const long = Array.from({ length: 5000 }, (_, i) => ({ t: Date.UTC(2026, 0, 1) + i * 60_000, v: Math.sin(i / 50) }));
    render(<LineChart title="Sensor" config={{ v: { label: "V" } }} data={long} categoryKey="t" downsample={500} table="visible" {...common} />);
    // Header row + at most the threshold.
    expect(screen.getAllByRole("row").length).toBeLessThanOrEqual(501);
  });

  it("brush: two sliders that narrow the plotted window", () => {
    const onRangeChange = vi.fn();
    render(
      <BrushLineChart title="Revenue" config={{ lastYear: { label: "Revenue" } }} data={data} categoryKey="month" onRangeChange={onRangeChange} table="visible" {...common} />,
    );
    const [start] = screen.getAllByRole("slider");
    expect(start).toHaveAttribute("aria-valuetext", "January 2026");
    fireEvent.keyDown(must(start), { key: "ArrowRight" });
    expect(onRangeChange).toHaveBeenCalledWith([1, 5]);
    expect(screen.getAllByRole("rowheader")).toHaveLength(5);
  });

  it("real-time: appended rows are committed on the next frame", async () => {
    let push: ((rows: Record<string, unknown>) => void) | undefined;
    const subscribe = (p: (rows: Record<string, unknown>) => void) => {
      push = p;
      return () => {
        push = undefined;
      };
    };
    render(
      <RealtimeLineChart
        title="Live"
        config={{ v: { label: "V" } }}
        categoryKey="t"
        subscribe={subscribe}
        maxPoints={3}
        initialData={[{ t: 0, v: 1 }]}
        table="visible"
        initialSize={size}
      />,
    );
    expect(screen.getAllByRole("rowheader")).toHaveLength(1);
    const nextFrame = () => new Promise((resolve) => requestAnimationFrame(() => resolve(undefined)));
    // Offscreen: rows are buffered, nothing renders.
    await act(async () => {
      for (let i = 1; i <= 5; i++) push?.({ t: i * 1000, v: i });
      await nextFrame();
    });
    expect(screen.getAllByRole("rowheader")).toHaveLength(1);
    // On screen: the buffer is committed on the next frame, as a sliding window of maxPoints.
    await act(async () => {
      setIntersecting(screen.getByRole("figure", { name: "Live" }), true);
      await nextFrame();
    });
    await vi.waitFor(() => expect(screen.getAllByRole("rowheader")).toHaveLength(3));
    expect(screen.getAllByRole("rowheader").map((th) => th.textContent)).toHaveLength(3);
  });

  it("synced: each chart is its own figure", () => {
    render(
      <SyncedLineCharts
        charts={[
          { title: "Latency", config: { latency: { label: "Latency" } }, data, categoryKey: "month", ...common },
          { title: "Errors", config: { errors: { label: "Errors" } }, data, categoryKey: "month", ...common },
        ]}
      />,
    );
    expect(screen.getByRole("figure", { name: "Latency" })).toBeInTheDocument();
    expect(screen.getByRole("figure", { name: "Errors" })).toBeInTheDocument();
  });
});

function must<T>(value: T | null | undefined): T {
  if (value === null || value === undefined) throw new Error("expected a value");
  return value;
}

describe("line variants: axe", () => {
  const cases: [string, React.ReactElement][] = [
    ["simple trend", <LineChart key="a" title="Trend" config={{ lastYear: { label: "Revenue" } }} data={data} categoryKey="month" {...common} />],
    [
      "multi with legend",
      <LineChart key="b" title="Multi" config={{ revenue: { label: "Revenue" }, lastYear: { label: "Last year" } }} data={data} categoryKey="month" {...common} />,
    ],
    [
      "comparison",
      <ComparisonLineChart key="c" title="Comparison" config={{ revenue: { label: "Revenue" }, lastYear: { label: "Last year" } }} data={data} categoryKey="month" comparisonKey="lastYear" {...common} />,
    ],
    [
      "forecast",
      <ForecastLineChart key="d" title="Forecast" config={{ forecast: { label: "Forecast" } }} data={data} categoryKey="month" forecastFrom="2026-04-01" lower="lower" upper="upper" {...common} />,
    ],
    [
      "threshold",
      <ThresholdLineChart key="e" title="Threshold" config={{ latency: { label: "Latency" } }} data={data} categoryKey="month" threshold={{ value: 250 }} {...common} />,
    ],
    ["brush", <BrushLineChart key="f" title="Brush" config={{ lastYear: { label: "Revenue" } }} data={data} categoryKey="month" {...common} />],
    [
      "synced",
      <SyncedLineCharts
        key="g"
        charts={[
          { title: "One", config: { latency: { label: "Latency" } }, data, categoryKey: "month", ...common },
          { title: "Two", config: { errors: { label: "Errors" } }, data, categoryKey: "month", ...common },
        ]}
      />,
    ],
  ];

  it.each(cases)("%s has no axe violations", async (_name, element) => {
    const { container } = render(element);
    await expectNoAxeViolations(container);
  });
});
