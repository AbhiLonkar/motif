import { describe, expect, it } from "vitest";
import {
  chartSeriesToken,
  createDivergingScale,
  createSequentialScale,
  cssIdent,
  divergingSteps,
  formatOklch,
  mixOklch,
  parseOklch,
  resolveChartColor,
  sequentialSteps,
  seriesColor,
  seriesVarName,
} from "./chart-palette";

describe("series colours", () => {
  it("assigns tokens in order and never cycles past eight", () => {
    expect(chartSeriesToken(0)).toBe("var(--chart-1)");
    expect(chartSeriesToken(7)).toBe("var(--chart-8)");
    expect(chartSeriesToken(8)).toBe("var(--chart-neutral)");
    expect(chartSeriesToken(-1)).toBe("var(--chart-neutral)");
    expect(chartSeriesToken(1.5)).toBe("var(--chart-neutral)");
  });

  it("resolves token names, custom properties and literal colours", () => {
    expect(resolveChartColor(undefined, 2)).toBe("var(--chart-3)");
    expect(resolveChartColor("chart-positive", 0)).toBe("var(--chart-positive)");
    expect(resolveChartColor("primary", 0)).toBe("var(--primary)");
    expect(resolveChartColor("--brand", 0)).toBe("var(--brand)");
    expect(resolveChartColor("oklch(0.5 0.1 200)", 0)).toBe("oklch(0.5 0.1 200)");
  });

  it("makes series keys safe CSS identifiers", () => {
    expect(cssIdent("Net profit")).toBe("Net-profit");
    expect(cssIdent("2024")).toBe("s2024");
    expect(cssIdent("")).toBe("series");
    expect(seriesVarName("a.b")).toBe("--color-a-b");
    expect(seriesColor("rev")).toBe("var(--color-rev)");
  });
});

describe("scales", () => {
  it("interpolates in OKLCH over the tokens, so themes recolour them", () => {
    const steps = sequentialSteps(5);
    expect(steps).toHaveLength(5);
    // The ends are the tokens themselves; every step between is an OKLCH mix of them.
    expect(steps[0]).toBe("var(--chart-sequential-start)");
    expect(steps[4]).toBe("var(--chart-sequential-end)");
    expect(steps.slice(1, -1).every((s) => s.startsWith("color-mix(in oklch,"))).toBe(true);
    expect(steps[2]).toBe("color-mix(in oklch, var(--chart-sequential-end) 50%, var(--chart-sequential-start))");
    expect(sequentialSteps(Number.NaN)).toHaveLength(5);
    expect(sequentialSteps(1000)).toHaveLength(32);
  });

  it("diverging scales have a neutral midpoint and an odd step count", () => {
    const steps = divergingSteps(3);
    expect(steps).toHaveLength(7);
    expect(steps[3]).toContain("var(--chart-diverging-mid)");
    expect(steps[0]).toContain("var(--chart-negative)");
    expect(steps[6]).toContain("var(--chart-positive)");
  });

  it("maps a domain, clamps out-of-range values and colours missing ones", () => {
    const seq = createSequentialScale([0, 100], { missing: "var(--muted)" });
    expect(seq(null)).toBe("var(--muted)");
    expect(seq(Number.NaN)).toBe("var(--muted)");
    expect(seq(-50)).toBe(seq(0));
    expect(seq(500)).toBe(seq(100));
    const div = createDivergingScale([-10, 30], { center: 0 });
    expect(div(0)).toContain("var(--chart-diverging-mid)");
    expect(div(-10)).toContain("var(--chart-negative)");
  });

  it("parses, mixes and formats OKLCH", () => {
    const a = parseOklch("oklch(60% 0.2 30)");
    const b = parseOklch("oklch(0.4 0 0)");
    expect(a).toEqual({ l: 0.6, c: 0.2, h: 30 });
    expect(parseOklch("red")).toBeNull();
    if (!a || !b) throw new Error("parse failed");
    const mid = mixOklch(a, b, 0.5);
    expect(mid.l).toBeCloseTo(0.5);
    // The achromatic end borrows the other's hue instead of swinging through the wheel.
    expect(mid.h).toBeCloseTo(30);
    expect(formatOklch(mid)).toMatch(/^oklch\(0\.5 0\.1 30\)$/);
  });
});
