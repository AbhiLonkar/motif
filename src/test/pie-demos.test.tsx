/**
 * Axe over the pie demos, rendered as the playground renders them (inside the settings
 * providers), with every plot resized so the charts actually draw.
 */
import { describe, expect, it } from "vitest";
import { act, render } from "@testing-library/react";
import type { ComponentType } from "react";
import { PlaygroundSettingsProvider } from "@/playground/lib/settings";
import { ChartsSettingsProvider } from "@/playground/sections/charts/chart-settings";
import { FilterDonutDemo, PieDemo } from "@/playground/sections/charts/PieDemos";
import { triggerResize } from "./observers";
import { expectNoAxeViolations } from "./axe";

const DEMOS: [string, ComponentType][] = [
  ["pie", PieDemo],
  ["filter donut", FilterDonutDemo],
];

async function resizePlots(container: HTMLElement) {
  await act(async () => {
    for (const plot of container.querySelectorAll('[data-slot="chart-plot"]')) triggerResize(plot, 640, 320);
    await new Promise((resolve) => requestAnimationFrame(() => resolve(null)));
  });
}

describe("pie demos: axe", () => {
  it.each(DEMOS)("%s draws and has no violations", async (_name, Demo) => {
    const { container } = render(
      <PlaygroundSettingsProvider>
        <ChartsSettingsProvider>
          <Demo />
        </ChartsSettingsProvider>
      </PlaygroundSettingsProvider>,
    );
    await resizePlots(container);
    expect(container.querySelector("svg.recharts-surface")).not.toBeNull();
    await expectNoAxeViolations(container);
  }, 30_000);
});
