import { describe, expect, it } from "vitest";
import {
  createBucketScale,
  quantileSorted,
  readHeatmapKey,
  scrollToInlineEnd,
} from "./heatmap";
import { resolveCalendarRange } from "./calendar-heatmap";

const levels = (scale: ReturnType<typeof createBucketScale>, values: (number | null)[]) => values.map((v) => scale.levelOf(v));

describe("createBucketScale", () => {
  it("quantize: equal-width bins over the non-zero values; zero, negatives and missing are separate", () => {
    const scale = createBucketScale([0, 1, 2, 3, 4, 5, 6, 7, 8], { mode: "quantize", count: 4 });
    expect(scale.thresholds).toEqual([2.75, 4.5, 6.25]);
    expect(levels(scale, [1, 2, 3, 4, 5, 6, 7, 8])).toEqual([1, 1, 2, 2, 3, 3, 4, 4]);
    expect(levels(scale, [0, -3, null, Number.NaN])).toEqual([0, 0, null, null]);
    expect(scale.zero.count).toBe(1);
    expect(scale.buckets.map((b) => [b.count, b.min, b.max])).toEqual([
      [2, 1, 2],
      [2, 3, 4],
      [2, 5, 6],
      [2, 7, 8],
    ]);
    // A value equal to a breakpoint goes up (bisect-right).
    expect(scale.levelOf(4.5)).toBe(3);
  });

  it("quantile: levels hold about the same number of values, so an outlier doesn't wash the rest out", () => {
    const values = [1, 2, 3, 4, 5, 6, 7, 8, 100];
    const quantile = createBucketScale(values, { mode: "quantile", count: 4 });
    expect(quantile.thresholds).toEqual([3, 5, 7]);
    expect(levels(quantile, values)).toEqual([1, 1, 2, 2, 3, 3, 4, 4, 4]);
    const quantize = createBucketScale(values, { mode: "quantize", count: 4 });
    expect(levels(quantize, values)).toEqual([1, 1, 1, 1, 1, 1, 1, 1, 4]);
    // The empty middle levels say so (min / max null).
    expect(quantize.buckets[1]).toMatchObject({ count: 0, min: null, max: null });
  });

  it("thresholds: sorted, deduplicated, non-finite dropped; n breakpoints → n + 1 levels", () => {
    const scale = createBucketScale([4, 5, 9, 10, 50], { mode: "thresholds", thresholds: [10, 5, 5, Number.NaN] });
    expect(scale.thresholds).toEqual([5, 10]);
    expect(scale.buckets).toHaveLength(3);
    expect(levels(scale, [4, 5, 9, 10, 50])).toEqual([1, 2, 2, 3, 3]);
    expect(scale.buckets[0]).toMatchObject({ lower: 0, upper: 5 });
    expect(scale.buckets[2]?.upper).toBe(Number.POSITIVE_INFINITY);
    // No breakpoints: one level for every non-zero value.
    expect(createBucketScale([3, 7], { mode: "thresholds" }).buckets).toHaveLength(1);
  });

  it("edge cases: all-equal values take the top level; no non-zero values; count is clamped", () => {
    for (const mode of ["quantize", "quantile"] as const) {
      expect(createBucketScale([5, 5, 5], { mode }).levelOf(5)).toBe(4);
      expect(createBucketScale([7], { mode }).levelOf(7)).toBe(4);
    }
    const none = createBucketScale([0, 0, null]);
    expect(none.zero.count).toBe(2);
    expect(none.buckets.every((b) => b.count === 0 && Number.isNaN(b.lower))).toBe(true);
    expect(createBucketScale([1, 2], { count: 50 }).buckets).toHaveLength(9);
    expect(createBucketScale([1, 2], { count: 0 }).buckets).toHaveLength(1);
    expect(createBucketScale([1, 2], { count: Number.NaN }).buckets).toHaveLength(4);
  });

  it("colours come from the tokens: zero, the scale, nothing for missing", () => {
    const scale = createBucketScale([0, 1, 2, 3, 4]);
    expect(scale.colorOf(0)).toBe("var(--heatmap-zero-color)");
    expect(scale.colorOf(null)).toBeUndefined();
    expect(scale.colorOf(4)).toBe("var(--heatmap-scale-end)");
    expect(scale.colorOf(2)).toBe("color-mix(in oklch, var(--heatmap-scale-end) 50%, var(--heatmap-scale-start))");
    expect(scale.buckets.every((b) => !/#|rgb/.test(b.color))).toBe(true);
  });

  it("quantileSorted interpolates (R-7) and handles tiny inputs", () => {
    expect(quantileSorted([], 0.5)).toBeNaN();
    expect(quantileSorted([4], 0.5)).toBe(4);
    expect(quantileSorted([1, 2, 3, 4], 0.5)).toBe(2.5);
    expect(quantileSorted([1, 2, 3, 4], 0)).toBe(1);
    expect(quantileSorted([1, 2, 3, 4], 1)).toBe(4);
  });
});

describe("grid keys and scrolling", () => {
  it("maps keys to intents, flipping ←/→ in RTL", () => {
    const key = (k: string, extra: Partial<{ ctrlKey: boolean; metaKey: boolean; altKey: boolean }> = {}, rtl = false) =>
      readHeatmapKey({ key: k, ctrlKey: false, metaKey: false, altKey: false, ...extra }, rtl);
    expect(key("ArrowRight")).toEqual({ type: "move", dx: 1, dy: 0 });
    expect(key("ArrowRight", {}, true)).toEqual({ type: "move", dx: -1, dy: 0 });
    expect(key("ArrowLeft", {}, true)).toEqual({ type: "move", dx: 1, dy: 0 });
    expect(key("ArrowDown")).toEqual({ type: "move", dx: 0, dy: 1 });
    expect(key("Home")).toEqual({ type: "lineStart" });
    expect(key("Home", { ctrlKey: true })).toEqual({ type: "first" });
    expect(key("End", { metaKey: true })).toEqual({ type: "last" });
    expect(key("PageUp")).toEqual({ type: "page", delta: -1 });
    expect(key("Enter")).toEqual({ type: "activate" });
    expect(key(" ")).toEqual({ type: "activate" });
    expect(key("Enter", { ctrlKey: true })).toBeNull();
    expect(key("ArrowRight", { altKey: true })).toBeNull();
    expect(key("a")).toBeNull();
  });

  it("scrolls to the inline end: right in LTR, negative scrollLeft in RTL", () => {
    const el = document.createElement("div");
    Object.defineProperty(el, "scrollWidth", { value: 1000 });
    Object.defineProperty(el, "clientWidth", { value: 300 });
    scrollToInlineEnd(el, false);
    expect(el.scrollLeft).toBe(700);
    scrollToInlineEnd(el, true);
    expect(el.scrollLeft).toBe(-700);
    const fits = document.createElement("div");
    scrollToInlineEnd(fits, false);
    expect(fits.scrollLeft).toBe(0);
  });
});

describe("resolveCalendarRange", () => {
  const today = { year: 2026, month: 12, day: 16 };

  it("defaults to the 12 months ending today", () => {
    expect(resolveCalendarRange({ today }).range).toEqual({ start: { year: 2025, month: 12, day: 17 }, end: today });
  });

  it("a year that includes today stops the range at today; a future year has no range", () => {
    const current = resolveCalendarRange({ today, year: 2026 });
    expect(current.display).toEqual({ start: { year: 2026, month: 1, day: 1 }, end: { year: 2026, month: 12, day: 31 } });
    expect(current.range?.end).toEqual(today);
    expect(resolveCalendarRange({ today, year: 2025 }).range?.end).toEqual({ year: 2025, month: 12, day: 31 });
    expect(resolveCalendarRange({ today, year: 2027 }).range).toBeNull();
  });

  it("custom ranges: swapped ends, end only, start only, capped at 10 years", () => {
    const a = { year: 2026, month: 3, day: 1 };
    const b = { year: 2026, month: 1, day: 1 };
    expect(resolveCalendarRange({ today, start: a, end: b }).range).toEqual({ start: b, end: a });
    expect(resolveCalendarRange({ today, end: a }).range?.start).toEqual({ year: 2025, month: 3, day: 2 });
    expect(resolveCalendarRange({ today, start: b }).range?.end).toEqual(today);
    const long = resolveCalendarRange({ today, start: { year: 1990, month: 1, day: 1 }, end: today }).range;
    // 3660 days ending on 2026-12-16 (2020 and 2024 are leap years).
    expect(long?.start).toEqual({ year: 2016, month: 12, day: 9 });
  });
});
