import { describe, expect, it } from "vitest";
import {
  chooseTimeInterval,
  createAxisFormatter,
  createTimeAxis,
  createValueFormatter,
  estimateTextWidth,
  formatCompact,
  formatCurrency,
  formatPercent,
  formatTimeTick,
  formatUnit,
  niceDomain,
  niceTicks,
  normalizeTime,
  planCategoryLabels,
  tickCountForSize,
  timeLabelUnit,
  timeTicks,
  truncateLabel,
} from "./chart-format";

const iso = (ms: number) => new Date(ms).toISOString();

describe("number formats", () => {
  it("formats compact, currency, percent and units by locale", () => {
    expect(formatCompact(12400, "en-US")).toBe("12.4K");
    expect(formatCurrency(12400, "USD", "en-US")).toBe("$12,400.00");
    expect(formatCurrency(1_240_000, "EUR", "de-DE", { compact: true })).toMatch(/1,2\sMio\.\s€/);
    expect(formatPercent(0.4235, "en-US")).toBe("42.4%");
    expect(formatUnit(21.5, "celsius", "en-US")).toBe("21.5°C");
  });

  it("uses locale digits", () => {
    expect(createValueFormatter(undefined, "ar-EG")(12)).toBe("١٢");
  });

  it("accepts a function format and returns '' for non-finite values", () => {
    const f = createValueFormatter((v) => `${v} pts`);
    expect(f(3)).toBe("3 pts");
    expect(createValueFormatter({ style: "currency", currency: "USD" }, "en-US")(Number.NaN)).toBe("");
  });

  it("axis formatter is compact for large numbers", () => {
    expect(createAxisFormatter({ style: "currency", currency: "USD" }, "en-US")(1_500_000)).toBe("$1.5M");
  });
});

describe("ticks", () => {
  it("niceTicks covers the range with round steps", () => {
    expect(niceTicks(0, 97, 5)).toEqual([0, 20, 40, 60, 80, 100]);
    const mixed = niceTicks(-3.2, 7.9, 5);
    expect(mixed[0]).toBeLessThanOrEqual(-3.2);
    expect(mixed[mixed.length - 1]).toBeGreaterThanOrEqual(7.9);
    expect(mixed).toContain(0);
    const steps = new Set(mixed.slice(1).map((v, i) => v - (mixed[i] as number)));
    expect(steps.size).toBe(1);
    expect(niceTicks(0, 0.3, 3)).toEqual([0, 0.1, 0.2, 0.3]);
  });

  it("widens a zero-width or all-zero range", () => {
    expect(niceTicks(0, 0, 5)).toEqual([0, 0.2, 0.4, 0.6, 0.8, 1]);
    // A single positive value is widened down to zero (bars must start at zero).
    expect(niceDomain(5, 5)).toEqual([0, 5]);
    expect(niceDomain(-5, -5)).toEqual([-5, 0]);
    expect(niceTicks(Number.NaN, Number.POSITIVE_INFINITY).length).toBeGreaterThan(1);
  });

  it("tick count follows size and is clamped", () => {
    expect(tickCountForSize(480, 48)).toBe(10);
    expect(tickCountForSize(200, 48)).toBe(5);
    expect(tickCountForSize(0)).toBe(2);
    expect(tickCountForSize(Number.NaN)).toBe(2);
    expect(tickCountForSize(100_000)).toBe(10);
  });
});

describe("labels", () => {
  it("truncates grapheme-safely with an ellipsis", () => {
    const text = truncateLabel("North America and the Caribbean", 80);
    expect(text.endsWith("…")).toBe(true);
    expect(estimateTextWidth(text)).toBeLessThanOrEqual(80);
    expect(truncateLabel("👩‍👩‍👧 family", 20)).not.toMatch(/�/);
    expect(truncateLabel("Short", 200)).toBe("Short");
  });

  it("plans horizontal, angled or thinned labels without overlap", () => {
    const short = planCategoryLabels(["Jan", "Feb", "Mar"], 80);
    expect(short.layout).toBe("horizontal");
    expect(short.interval).toBe(0);
    const long = planCategoryLabels(Array.from({ length: 12 }, () => "A fairly long label"), 30, { mode: "angled" });
    expect(long.layout).toBe("angled");
    const many = planCategoryLabels(Array.from({ length: 200 }, (_, i) => `SKU-${i}`), 4);
    expect(many.interval).toBeGreaterThan(0);
  });
});

describe("time values", () => {
  it("reads PlainDate, ISO dates, ISO date-times, RFC 9557, epoch and instants", () => {
    expect(normalizeTime({ year: 2026, month: 3, day: 8 })).toMatchObject({ plain: true, dateOnly: true, timeZone: "UTC" });
    expect(iso(normalizeTime("2026-03-08")?.ms ?? 0)).toBe("2026-03-08T00:00:00.000Z");
    expect(normalizeTime("2026-03-08T09:30")).toMatchObject({ plain: true, dateOnly: false });
    const zoned = normalizeTime("2026-03-08T09:30:00+05:30[Asia/Kolkata]");
    expect(zoned).toMatchObject({ timeZone: "Asia/Kolkata", plain: false });
    expect(iso(zoned?.ms ?? 0)).toBe("2026-03-08T04:00:00.000Z");
    expect(normalizeTime(0, "Asia/Tokyo")).toMatchObject({ ms: 0, timeZone: "Asia/Tokyo" });
    expect(iso(normalizeTime("2026-03-08T09:30:00Z")?.ms ?? 0)).toBe("2026-03-08T09:30:00.000Z");
  });

  it("never guesses: unparseable values are null", () => {
    for (const v of ["Mar", "03/08/2026", "2026-02-30", "", null, undefined, Number.NaN, {}]) expect(normalizeTime(v)).toBeNull();
  });

  it("label precision follows the data, not the axis width", () => {
    const daily = ["2026-03-01", "2026-03-02", "2026-03-03"].map((d) => normalizeTime(d)).filter((t) => t !== null);
    const monthly = ["2026-01-01", "2026-02-01", "2026-03-01"].map((d) => normalizeTime(d)).filter((t) => t !== null);
    const yearly = ["2024-01-01", "2025-01-01", "2026-01-01"].map((d) => normalizeTime(d)).filter((t) => t !== null);
    expect(timeLabelUnit(daily)).toBe("day");
    expect(timeLabelUnit(monthly)).toBe("month");
    expect(timeLabelUnit(yearly)).toBe("year");
    // A narrow axis over two years of daily data ticks by month but still labels days.
    const days = Array.from({ length: 730 }, (_, i) => Date.UTC(2025, 0, 1 + i));
    const axis = createTimeAxis(
      days.map((ms) => new Date(ms).toISOString().slice(0, 10)),
      { widthPx: 320, locale: "en-US" },
    );
    expect(["month", "year"]).toContain(axis.unit);
    expect(axis.labelUnit).toBe("day");
    expect(axis.formatLabel(Date.UTC(2026, 2, 8))).toBe("Sun, Mar 8, 2026");
  });
});

describe("time ticks", () => {
  it("chooses a coarser unit for a narrower axis", () => {
    const span = 730 * 86_400_000;
    expect(chooseTimeInterval(span, 24).unit).toBe("month");
    expect(chooseTimeInterval(span, 3).unit).toBe("year");
  });

  it("puts month ticks on the 1st in the given zone, across DST", () => {
    const min = Date.UTC(2026, 0, 15);
    const max = Date.UTC(2026, 5, 15);
    const ticks = timeTicks(min, max, { unit: "month", step: 1 }, { timeZone: "America/New_York" });
    const local = ticks.map((t) => new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", day: "numeric", hour: "numeric", hourCycle: "h23" }).format(t));
    expect(local).toHaveLength(5);
    for (const label of local) expect(label).toMatch(/^1,? 00$/);
  });

  it("day ticks on a 23-hour DST day are still one calendar day apart", () => {
    const ticks = timeTicks(Date.UTC(2026, 2, 7, 5), Date.UTC(2026, 2, 10, 5), { unit: "day", step: 1 }, { timeZone: "America/New_York" });
    const gaps = ticks.slice(1).map((t, i) => (t - (ticks[i] as number)) / 3_600_000);
    expect(gaps).toContain(23);
  });

  it("adds the year where it changes", () => {
    const dec = Date.UTC(2025, 11, 1);
    const jan = Date.UTC(2026, 0, 1);
    expect(formatTimeTick(jan, "month", { locale: "en-US", previous: dec })).toBe("Jan 2026");
    expect(formatTimeTick(Date.UTC(2026, 1, 1), "month", { locale: "en-US", previous: jan })).toBe("Feb");
  });

  it("plain dates are never shifted by the axis zone", () => {
    const axis = createTimeAxis(["2026-03-08"], { widthPx: 400, locale: "en-US", timeZone: "Pacific/Apia" });
    expect(axis.timeZone).toBe("UTC");
    expect(axis.formatLabel(Date.UTC(2026, 2, 8))).toBe("Sun, Mar 8, 2026");
  });
});
