/**
 * Axe over the Sparkline and Stat playground demos, rendered as the playground renders them
 * (inside the settings providers). Cross-family: the demos combine Sparkline, the Stat variants
 * and StatGrid.
 */
import { describe, expect, it } from "vitest";
import { render } from "@testing-library/react";
import type { ComponentType } from "react";
import { PlaygroundSettingsProvider } from "@/playground/lib/settings";
import { ChartsSettingsProvider } from "@/playground/sections/charts/chart-settings";
import { SparklineDemos, StatDemos } from "@/playground/sections/charts/SparklineStatDemos";
import { expectNoAxeViolations } from "./axe";

const DEMOS: [string, ComponentType][] = [
  ["sparklines", SparklineDemos],
  ["stats", StatDemos],
];

describe("sparkline and stat demos: axe", () => {
  it.each(DEMOS)("%s render and have no violations", async (name, Demo) => {
    const { container } = render(
      <PlaygroundSettingsProvider>
        <ChartsSettingsProvider>
          <Demo />
        </ChartsSettingsProvider>
      </PlaygroundSettingsProvider>,
    );
    if (name === "sparklines") {
      expect(container.querySelectorAll('[data-slot="sparkline"]').length).toBeGreaterThan(10);
    } else {
      expect(container.querySelectorAll('[data-slot="stat"]').length).toBeGreaterThan(10);
    }
    // Nasty edge-case datasets never leak into what the components render (the demo's own
    // captions mention "NaN" and "Infinity", so only component parts are checked).
    const parts = container.querySelectorAll(
      '[data-slot="sparkline"], [data-slot^="stat-value"], [data-slot^="stat-delta"], [data-slot^="goal-stat"], [data-slot="breakdown-stat-legend"], [data-slot="comparison-stat-periods"]',
    );
    expect(parts.length).toBeGreaterThan(0);
    for (const part of parts) expect(part.outerHTML).not.toMatch(/NaN|Infinity|∞/);
    await expectNoAxeViolations(container);
  }, 30_000);
});
