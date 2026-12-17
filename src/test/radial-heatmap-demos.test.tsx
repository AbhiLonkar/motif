/**
 * Axe over the radial and heatmap demos, rendered as the playground renders them (inside the
 * settings providers), with every chart plot resized so the rings draw. Cross-family: the demos
 * combine the radial / heatmap families with Table and Tabs.
 */
import { describe, expect, it } from "vitest";
import { act, render, screen } from "@testing-library/react";
import type { ComponentType } from "react";
import { PlaygroundSettingsProvider } from "@/playground/lib/settings";
import { ChartsSettingsProvider } from "@/playground/sections/charts/chart-settings";
import {
  ActivityRingsDemo,
  CompactRingTableDemo,
  RadialProgressDemo,
  StepRingDemo,
  StorageMeterDemo,
} from "@/playground/sections/charts/RadialDemos";
import {
  ContributionsDemo,
  YearlyActivityDemo,
} from "@/playground/sections/charts/HeatmapDemos";
import { triggerResize } from "./observers";
import { expectNoAxeViolations } from "./axe";

const DEMOS: [string, ComponentType, "chart" | "radial" | "grid"][] = [
  ["radial progress", RadialProgressDemo, "radial"],
  ["compact ring table", CompactRingTableDemo, "radial"],
  ["storage", StorageMeterDemo, "radial"],
  ["step ring", StepRingDemo, "radial"],
  ["activity rings", ActivityRingsDemo, "chart"],
  // The contributions demo starts on a mock request (skeleton); the rest draw at once.
  ["contributions", ContributionsDemo, "chart"],
  ["yearly with tabs", YearlyActivityDemo, "grid"],
];

async function resizePlots(container: HTMLElement) {
  await act(async () => {
    for (const plot of container.querySelectorAll('[data-slot="chart-plot"]')) triggerResize(plot, 640, 320);
    await new Promise((resolve) => requestAnimationFrame(() => resolve(null)));
  });
}

describe("radial and heatmap demos: axe", () => {
  it.each(DEMOS)("%s draws and has no violations", async (_name, Demo, kind) => {
    const { container } = render(
      <PlaygroundSettingsProvider>
        <ChartsSettingsProvider>
          <Demo />
        </ChartsSettingsProvider>
      </PlaygroundSettingsProvider>,
    );
    await resizePlots(container);
    if (kind === "chart") expect(container.querySelectorAll('[data-slot="chart"]').length).toBeGreaterThan(0);
    if (kind === "grid") expect(screen.getAllByRole("grid").length).toBeGreaterThan(0);
    if (kind === "radial") expect(container.querySelectorAll('[role="progressbar"], [role="meter"]').length).toBeGreaterThan(0);
    await expectNoAxeViolations(container);
  }, 60_000);
});
