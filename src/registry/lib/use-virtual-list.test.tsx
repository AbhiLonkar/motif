import { act, render } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { computeVirtualRange, getScrollOffsetForIndex, useVirtualList } from "./use-virtual-list";

describe("computeVirtualRange", () => {
  const base = { count: 1000, rowHeight: 10, scrollTop: 0, viewportHeight: 100, overscan: 2 };
  it("windows the top, middle and bottom", () => {
    expect(computeVirtualRange(base)).toEqual({ start: 0, end: 12, totalHeight: 10000 });
    expect(computeVirtualRange({ ...base, scrollTop: 500 })).toEqual({
      start: 48,
      end: 62,
      totalHeight: 10000,
    });
    expect(computeVirtualRange({ ...base, scrollTop: 9900 })).toEqual({
      start: 988,
      end: 1000,
      totalHeight: 10000,
    });
  });
  it("handles empty, one, short lists and invalid numbers", () => {
    expect(computeVirtualRange({ ...base, count: 0 })).toEqual({
      start: 0,
      end: 0,
      totalHeight: 0,
    });
    expect(computeVirtualRange({ ...base, count: 1 })).toEqual({
      start: 0,
      end: 1,
      totalHeight: 10,
    });
    expect(computeVirtualRange({ ...base, count: 5 }).end).toBe(5);
    const bad = computeVirtualRange({
      count: Number.NaN,
      rowHeight: -5,
      scrollTop: Number.NaN,
      viewportHeight: Number.NaN,
      overscan: -1,
    });
    expect(bad).toEqual({ start: 0, end: 0, totalHeight: 0 });
    const huge = computeVirtualRange({ ...base, scrollTop: 1e12 });
    expect(huge.end).toBe(1000);
    expect(huge.start).toBeLessThan(huge.end);
  });
  it("keeps start < end and never exceeds count", () => {
    for (const scrollTop of [0, 3, 57, 9999, 123456]) {
      const r = computeVirtualRange({ ...base, scrollTop });
      expect(r.start).toBeGreaterThanOrEqual(0);
      expect(r.end).toBeLessThanOrEqual(1000);
      expect(r.start).toBeLessThan(r.end);
    }
  });
});

describe("getScrollOffsetForIndex", () => {
  const base = { count: 100, rowHeight: 10, scrollTop: 200, viewportHeight: 100 };
  it("nearest only scrolls when needed", () => {
    expect(getScrollOffsetForIndex({ ...base, index: 22 })).toBe(200);
    expect(getScrollOffsetForIndex({ ...base, index: 5 })).toBe(50);
    expect(getScrollOffsetForIndex({ ...base, index: 40 })).toBe(310);
  });
  it("aligns start / center / end and clamps", () => {
    expect(getScrollOffsetForIndex({ ...base, index: 50, align: "start" })).toBe(500);
    expect(getScrollOffsetForIndex({ ...base, index: 50, align: "center" })).toBe(455);
    expect(getScrollOffsetForIndex({ ...base, index: 50, align: "end" })).toBe(410);
    expect(getScrollOffsetForIndex({ ...base, index: 99, align: "start" })).toBe(900);
    expect(getScrollOffsetForIndex({ ...base, index: 0, align: "center" })).toBe(0);
    expect(getScrollOffsetForIndex({ ...base, index: -4 })).toBe(0);
    expect(getScrollOffsetForIndex({ ...base, count: 0, index: 3 })).toBe(0);
  });
});

type Api = ReturnType<typeof useVirtualList>;

describe("useVirtualList", () => {
  it("starts with the fallback viewport and follows scrollToIndex", () => {
    let api: Api | undefined;
    function Probe() {
      api = useVirtualList({ count: 1000, rowHeight: 10, overscan: 1, fallbackViewportHeight: 50 });
      return <div ref={api.ref} onScroll={api.onScroll} />;
    }
    render(<Probe />);
    expect(api?.range).toMatchObject({ start: 0, end: 6, totalHeight: 10000 });
    act(() => api?.scrollToIndex(500, "start"));
    expect(api?.range.start).toBe(499);
    expect(api?.range.end).toBeGreaterThan(500);
  });
  it("can be disabled: renders everything", () => {
    let api: Api | undefined;
    function Off() {
      api = useVirtualList({ count: 30, rowHeight: 10, enabled: false });
      return null;
    }
    render(<Off />);
    expect(api?.range).toEqual({ start: 0, end: 30, totalHeight: 300 });
  });
});
