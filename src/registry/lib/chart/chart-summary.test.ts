import { describe, expect, it } from "vitest";
import { describeSeries, summarizeChart, summarizeSeries } from "./chart-summary";

const fmt = (v: number) => `$${v.toLocaleString("en-US")}`;
const pts = (values: (number | null)[], labels = ["Jan", "Feb", "Mar", "Apr", "May", "Jun"]) =>
  values.map((value, i) => ({ label: labels[i] ?? String(i), value }));

describe("summaries", () => {
  it("describes a rise with its peak", () => {
    expect(summarizeSeries({ label: "Revenue", points: pts([10, 30, 20, 25]), format: fmt })).toBe(
      "Revenue rose from $10 in Jan to $25 in Apr, peaking at $30 in Feb.",
    );
  });

  it("describes a fall with its low", () => {
    expect(summarizeSeries({ label: "Cost", points: pts([50, 10, 30, 20]), format: fmt })).toBe(
      "Cost fell from $50 in Jan to $20 in Apr, with a low of $10 in Feb.",
    );
  });

  it("calls a wobble level", () => {
    expect(describeSeries({ label: "x", points: pts([100, 101, 100, 100.5]) }).trend).toBe("flat");
    expect(summarizeSeries({ label: "Load", points: pts([100, 100, 100]), format: fmt })).toBe("Load stayed level around $100.");
  });

  it("handles single points, all zero, gaps and no values", () => {
    expect(summarizeSeries({ label: "R", points: pts([null, 12]), format: fmt })).toBe("R was $12 in Feb.");
    expect(summarizeSeries({ label: "R", points: pts([0, 0, 0]), format: fmt })).toBe("R was 0 throughout.");
    expect(summarizeSeries({ label: "R", points: pts([null, null]), format: fmt })).toBe("R has no values.");
    expect(summarizeSeries({ label: "R", points: pts([1, null, 3]), format: fmt })).toBe("R rose from $1 in Jan to $3 in Mar.");
  });

  it("opens with an overview and caps the series described", () => {
    const series = ["A", "B", "C"].map((label) => ({ label, points: pts([1, 2]), format: fmt }));
    expect(summarizeChart({ chartType: "Line chart", series, maxSeries: 2 })).toBe(
      "Line chart of A, B, and C, Jan to Feb. A rose from $1 in Jan to $2 in Feb. B rose from $1 in Jan to $2 in Feb. 1 more series is in the data table.",
    );
    expect(summarizeChart({ chartType: "Bar chart", series: [] })).toBe("No data.");
  });

  it("takes translated messages (functions own word order)", () => {
    const text = summarizeChart({
      chartType: "Balkendiagramm",
      series: [{ label: "Umsatz", points: pts([1, 2]), format: fmt }],
      messages: {
        overview: ({ chartType, series }) => `${chartType}: ${series}.`,
        rose: ({ series, from, to }) => `${series} stieg von ${from} auf ${to}`,
      },
    });
    expect(text).toBe("Balkendiagramm: Umsatz. Umsatz stieg von $1 auf $2.");
  });
});
