/**
 * Axe over every Day 17 chart demo, rendered as the playground renders it (inside the settings
 * providers), with every plot resized so the charts actually draw. Cross-family: the demos
 * combine the chart families with Table and ToggleGroup.
 */
import { describe, expect, it } from "vitest";
import { act, render } from "@testing-library/react";
import type { ComponentType } from "react";
import { PlaygroundSettingsProvider } from "@/playground/lib/settings";
import { ChartsSettingsProvider } from "@/playground/sections/charts/chart-settings";
import {
  DivergingBarDemo,
  DrillDownDemo,
  ManyCategoriesDemo,
  MonthlyBarDemo,
  RaceBarDemo,
  RankedBarDemo,
  SeriesSwitcherDemo,
  TargetBarDemo,
} from "@/playground/sections/charts/BarChartsDemo";
import {
  AreaDemo,
  BrushLineDemo,
  ComparisonLineDemo,
  ForecastLineDemo,
  RealtimeLineDemo,
  SyncedLinesDemo,
  ThresholdLineDemo,
  TrendLineDemo,
} from "@/playground/sections/charts/LineChartsDemo";
import { ChartA11yLab, ChartColorLab, ChartStatesDemo } from "@/playground/sections/charts/ChartLabs";
import { triggerResize } from "./observers";
import { expectNoAxeViolations } from "./axe";

const DEMOS: [string, ComponentType][] = [
  ["monthly bars", MonthlyBarDemo],
  ["ranked", RankedBarDemo],
  ["diverging", DivergingBarDemo],
  ["target", TargetBarDemo],
  ["series switcher", SeriesSwitcherDemo],
  ["race", RaceBarDemo],
  ["many categories", ManyCategoriesDemo],
  ["drill-down", DrillDownDemo],
  ["trend line", TrendLineDemo],
  ["comparison", ComparisonLineDemo],
  ["forecast", ForecastLineDemo],
  ["threshold", ThresholdLineDemo],
  ["brush", BrushLineDemo],
  ["realtime", RealtimeLineDemo],
  ["synced", SyncedLinesDemo],
  ["areas", AreaDemo],
  ["states", ChartStatesDemo],
  ["a11y lab", ChartA11yLab],
  ["colour lab", ChartColorLab],
];

async function resizePlots(container: HTMLElement) {
  await act(async () => {
    for (const plot of container.querySelectorAll('[data-slot="chart-plot"]')) triggerResize(plot, 640, 320);
    await new Promise((resolve) => requestAnimationFrame(() => resolve(null)));
  });
}

describe("chart demos: axe", () => {
  it.each(DEMOS)("%s draws and has no violations", async (_name, Demo) => {
    const { container } = render(
      <PlaygroundSettingsProvider>
        <ChartsSettingsProvider>
          <Demo />
        </ChartsSettingsProvider>
      </PlaygroundSettingsProvider>,
    );
    await resizePlots(container);
    const figures = container.querySelectorAll('[data-slot="chart"]');
    if (_name !== "colour lab") {
      expect(figures.length).toBeGreaterThan(0);
      // The states demo starts on a mock request (skeleton); everything else draws at once.
      if (_name !== "states") expect(container.querySelector("svg.recharts-surface")).not.toBeNull();
    }
    await expectNoAxeViolations(container);
  }, 30_000);
});
