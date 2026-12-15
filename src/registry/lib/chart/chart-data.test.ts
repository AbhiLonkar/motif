import { describe, expect, it, vi } from "vitest";
import {
  appendPoints,
  cleanChartData,
  countPoints,
  downsampleRows,
  isAllZero,
  lttbIndices,
  rowTotal,
  safeShare,
  seriesExtent,
  toChartNumber,
  topN,
} from "./chart-data";

describe("toChartNumber", () => {
  it("accepts finite numbers and numeric strings, rejects the rest", () => {
    expect(toChartNumber(3)).toBe(3);
    expect(toChartNumber("4.5")).toBe(4.5);
    expect(toChartNumber(-0)).toBe(-0);
    for (const v of [null, undefined, "", "n/a", Number.NaN, Number.POSITIVE_INFINITY, {}, [1]]) expect(toChartNumber(v)).toBeNull();
  });
});

describe("cleanChartData", () => {
  const rows = [
    { name: "a", v: 1 },
    { name: "b", v: null },
    { name: "c", v: "oops" },
    { name: "d", v: "7" },
  ];

  it("keeps gaps as null by default and counts invalid values", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const result = cleanChartData(rows, ["v"]);
    expect(result.rows.map((r) => r.v)).toEqual([1, null, null, 7]);
    expect(result.invalid).toBe(1);
    expect(result.missing).toBe(1);
    expect(warn).toHaveBeenCalledTimes(1);
    warn.mockRestore();
  });

  it("zero mode fills missing values, connect keeps nulls for the line to bridge", () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    expect(cleanChartData(rows, ["v"], { nullMode: "zero" }).rows.map((r) => r.v)).toEqual([1, 0, 0, 7]);
    expect(cleanChartData(rows, ["v"], { nullMode: "connect" }).rows.map((r) => r.v)).toEqual([1, null, null, 7]);
    vi.restoreAllMocks();
  });

  it("never mutates the input and handles empty / missing data", () => {
    const input = [{ v: "2" }];
    cleanChartData(input, ["v"]);
    expect(input[0]?.v).toBe("2");
    expect(cleanChartData(undefined, ["v"]).rows).toEqual([]);
    expect(cleanChartData(null, ["v"]).rows).toEqual([]);
  });
});

describe("aggregates", () => {
  const rows = [
    { a: 1, b: -2 },
    { a: 3, b: 4 },
    { a: null, b: 0 },
  ];
  it("counts, extents, totals and shares", () => {
    // rows × series: drives the animation threshold, so gaps still count as slots.
    expect(countPoints(rows, ["a", "b"])).toBe(6);
    expect(countPoints(rows, [])).toBe(3);
    expect(seriesExtent(rows, ["a", "b"])).toEqual([-2, 4]);
    expect(seriesExtent(rows, ["a", "b"], { stacked: true })[1]).toBe(7);
    expect(rowTotal({ a: 1, b: "x", c: 2 }, ["a", "b", "c"])).toBe(3);
    expect(safeShare(1, 0)).toBe(0);
    expect(safeShare(1, 4)).toBe(0.25);
    expect(isAllZero([{ a: 0 }, { a: 0 }], ["a"])).toBe(true);
    expect(isAllZero([{ a: 0 }, { a: null }], ["a"])).toBe(true);
    expect(isAllZero([{ a: 0 }, { a: -1 }], ["a"])).toBe(false);
  });
});

describe("LTTB", () => {
  const n = 10_000;
  const xs = Array.from({ length: n }, (_, i) => i);
  const ys = xs.map((i) => Math.sin(i / 200) * 10 + (i === 5000 ? 80 : 0));

  it("keeps the first and last points and returns the threshold count", () => {
    const idx = lttbIndices(xs, ys, 1000);
    expect(idx[0]).toBe(0);
    expect(idx[idx.length - 1]).toBe(n - 1);
    expect(idx.length).toBeLessThanOrEqual(1000);
    expect(idx.length).toBeGreaterThan(900);
    expect(new Set(idx).size).toBe(idx.length);
    expect([...idx].sort((a, b) => a - b)).toEqual(idx);
  });

  it("keeps a spike", () => {
    expect(lttbIndices(xs, ys, 1000)).toContain(5000);
  });

  it("keeps null runs as gaps", () => {
    const withGap = ys.map((y, i) => (i >= 3000 && i < 3200 ? null : y));
    const idx = lttbIndices(xs, withGap, 1000);
    // Both gap edges survive, so the line breaks at the same place.
    expect(idx).toContain(2999);
    expect(idx).toContain(3200);
    expect(idx.some((i) => withGap[i] === null)).toBe(true);
  });

  it("returns everything below the threshold and handles tiny inputs", () => {
    expect(lttbIndices([0, 1, 2], [1, 2, 3], 1000)).toEqual([0, 1, 2]);
    expect(lttbIndices([], [], 10)).toEqual([]);
  });

  it("thins 10,000 rows quickly (reported in the playground)", () => {
    const rows = xs.map((x) => ({ t: x, v: ys[x] ?? 0 }));
    const start = performance.now();
    const out = downsampleRows(rows, { keys: ["v"], threshold: 1000, xKey: "t" });
    const elapsed = performance.now() - start;
    expect(out.length).toBeLessThanOrEqual(1000);
    // Generous ceiling: parallel workers share the CPU. Typical: a few ms.
    expect(elapsed).toBeLessThan(250);
  });
});

describe("topN", () => {
  const rows = [
    { name: "a", v: 5 },
    { name: "b", v: 9 },
    { name: "c", v: 1 },
    { name: "d", v: 3 },
  ];
  it("keeps the largest and folds the rest into Other", () => {
    const out = topN(rows, { n: 2, keys: ["v"], categoryKey: "name" });
    expect(out.map((r) => r.name)).toEqual(["b", "a", "Other"]);
    expect(out[2]).toMatchObject({ v: 4, __other: true, __otherCount: 2 });
  });
  it("does not fold when n covers everything; invalid n keeps all", () => {
    expect(topN(rows, { n: 10, keys: ["v"], categoryKey: "name" })).toHaveLength(4);
    expect(topN(rows, { n: Number.NaN, keys: ["v"], categoryKey: "name" })).toHaveLength(4);
  });
});

describe("appendPoints", () => {
  it("slides the window and returns the same array when nothing is added", () => {
    const prev = [1, 2, 3];
    expect(appendPoints(prev, [4, 5], 4)).toEqual([2, 3, 4, 5]);
    expect(appendPoints(prev, 4, 10)).toEqual([1, 2, 3, 4]);
    expect(appendPoints(prev, [], 2)).toBe(prev);
    expect(appendPoints(prev, [4], Number.NaN)).toEqual([1, 2, 3, 4]);
  });
});
