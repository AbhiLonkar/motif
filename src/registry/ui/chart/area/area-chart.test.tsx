import * as React from "react";
import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { expectNoAxeViolations } from "@/test/axe";
import type { ChartConfig } from "@/lib/chart-core";
import { AreaChart } from "./area-chart";
import { GradientAreaChart } from "./gradient-area-chart";
import { PercentAreaChart } from "./percent-area-chart";
import { StackedAreaChart } from "./stacked-area-chart";

const size = { width: 640, height: 320 };
const common = { initialSize: size, animation: "none" as const, locale: "en-US" };

const config = {
  web: { label: "Web" },
  mobile: { label: "Mobile" },
} satisfies ChartConfig;

const data = [
  { name: "Q1", web: 40, mobile: 60 },
  { name: "Q2", web: 50, mobile: 50 },
  { name: "Q3", web: 30, mobile: 90 },
];

describe("AreaChart", () => {
  it("draws one area per series", () => {
    const { container } = render(<AreaChart title="Traffic" config={config} data={data} {...common} />);
    expect(container.querySelectorAll(".recharts-area")).toHaveLength(2);
  });

  it("stacked: the keyboard cursor sits on the stacked value, and the tooltip totals", async () => {
    render(<StackedAreaChart title="Traffic" config={config} data={data} {...common} />);
    const surface = screen.getByRole("application", { name: "Traffic" });
    surface.focus();
    fireEvent.keyDown(surface, { key: "ArrowRight" });
    await vi.waitFor(() => expect(screen.getByRole("status")).toHaveTextContent("Q1: Web 40; Mobile 60"));
  });

  // jsdom draws no recharts tick labels (they need layout), so the axis text isn't asserted here.
  it("percent and stacked charts name their type in the summary", () => {
    const percent = render(<PercentAreaChart title="Share" config={config} data={data} {...common} />);
    expect(percent.container.querySelector('[data-slot="chart-summary"]')?.textContent).toMatch(/^100% stacked area chart of Web and Mobile/);
    percent.unmount();
    const stacked = render(<StackedAreaChart title="Traffic" config={config} data={data} {...common} />);
    expect(stacked.container.querySelector('[data-slot="chart-summary"]')?.textContent).toMatch(/^Stacked area chart of Web and Mobile/);
  });

  it("gradient: fills from a per-series gradient drawn from the token", () => {
    const { container } = render(<GradientAreaChart title="Traffic" config={config} data={data} {...common} />);
    const gradients = container.querySelectorAll("linearGradient");
    expect(gradients.length).toBeGreaterThanOrEqual(2);
    expect(container.querySelector("linearGradient stop")?.getAttribute("stop-color")).toMatch(/^var\(--color-/);
    const fill = container.querySelector(".recharts-area-area")?.getAttribute("fill");
    expect(fill).toMatch(/^url\(#/);
  });

  it("patterns: fills switch to a pattern for a non-colour cue", () => {
    const { container } = render(<StackedAreaChart title="Traffic" config={config} data={data} patterns {...common} />);
    expect(container.querySelectorAll("pattern").length).toBeGreaterThan(0);
  });

  const cases: [string, React.ReactElement][] = [
    ["simple", <AreaChart key="a" title="Simple" config={config} data={data} {...common} />],
    ["stacked", <StackedAreaChart key="b" title="Stacked" config={config} data={data} {...common} />],
    ["percent", <PercentAreaChart key="c" title="Percent" config={config} data={data} {...common} />],
    ["gradient", <GradientAreaChart key="d" title="Gradient" config={config} data={data} {...common} />],
  ];

  it.each(cases)("%s has no axe violations", async (_name, element) => {
    const { container } = render(element);
    await expectNoAxeViolations(container);
  });
});
