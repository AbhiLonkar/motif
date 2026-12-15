import { afterEach, describe, expect, it, vi } from "vitest";
import { chartToCSV, serializeChartSvg } from "./chart-export";

const SVG_NS = "http://www.w3.org/2000/svg";

function buildSvg() {
  const host = document.createElement("div");
  const svg = document.createElementNS(SVG_NS, "svg");
  svg.setAttribute("width", "200");
  svg.setAttribute("height", "100");
  svg.setAttribute("class", "recharts-surface");
  svg.setAttribute("aria-hidden", "true");
  const rect = document.createElementNS(SVG_NS, "rect");
  rect.setAttribute("fill", "var(--color-revenue)");
  rect.setAttribute("style", "rx: var(--chart-bar-radius)");
  const text = document.createElementNS(SVG_NS, "text");
  text.setAttribute("fill", "var(--chart-axis)");
  text.textContent = "Jan";
  svg.append(rect, text);
  host.append(svg);
  document.body.append(host);
  return { host, svg };
}

/** A stand-in for a browser's computed style: variables resolved, as a real engine does. */
function fakeComputed(values: Record<string, string>) {
  return { getPropertyValue: (name: string) => values[name] ?? "", backgroundColor: values["background-color"] ?? "" };
}

afterEach(() => {
  vi.restoreAllMocks();
  document.body.innerHTML = "";
});

describe("serializeChartSvg", () => {
  it("never leaves a CSS variable in the file (unresolvable values are dropped)", () => {
    const { svg } = buildSvg();
    const out = serializeChartSvg(svg);
    expect(out).not.toContain("var(--");
    expect(out).toContain('xmlns="http://www.w3.org/2000/svg"');
    expect(out).not.toContain("aria-hidden");
    expect(out).not.toContain("class=");
  });

  it("writes the computed colours, radius, background and title", () => {
    const { svg } = buildSvg();
    vi.spyOn(window, "getComputedStyle").mockImplementation((element) => {
      if (element.localName === "rect")
        return fakeComputed({ fill: "oklch(0.55 0.2 286)", rx: "4px" }) as unknown as CSSStyleDeclaration;
      if (element.localName === "text")
        return fakeComputed({ fill: "oklch(0.5 0.02 286)", "font-size": "12px" }) as unknown as CSSStyleDeclaration;
      if (element.localName === "div")
        return fakeComputed({ "background-color": "rgb(255, 255, 255)" }) as unknown as CSSStyleDeclaration;
      return fakeComputed({}) as unknown as CSSStyleDeclaration;
    });
    const out = serializeChartSvg(svg, { title: "Revenue by month" });
    expect(out).not.toContain("var(--");
    expect(out).toContain('fill="oklch(0.55 0.2 286)"');
    expect(out).toContain('rx="4"');
    expect(out).toContain("font-size:12px");
    expect(out).toContain('fill="rgb(255, 255, 255)"');
    expect(out).toContain("<title>Revenue by month</title>");
    expect(out).toContain('role="img"');
    // The live chart is untouched.
    expect(svg.querySelector("rect")?.getAttribute("fill")).toBe("var(--color-revenue)");
  });
});

describe("chartToCSV", () => {
  const rows = [
    { month: "2026-01-01", revenue: 1200, expenses: null },
    { month: "2026-02-01", revenue: 1500.5, expenses: 900 },
    { month: "=HYPERLINK(\"x\")", revenue: 1, expenses: 2 },
  ];

  it("writes the category as shown and raw numbers, with gaps as empty cells", () => {
    const csv = chartToCSV(rows, {
      categoryKey: "month",
      categoryLabel: "Month",
      formatCategory: (v) => (String(v).startsWith("2026-01") ? "Jan 2026" : String(v)),
      series: [
        { key: "revenue", label: "Revenue, USD" },
        { key: "expenses", label: "Expenses" },
      ],
    });
    const lines = csv.split("\r\n");
    expect(lines[0]).toBe('Month,"Revenue, USD",Expenses');
    expect(lines[1]).toBe("Jan 2026,1200,");
    expect(lines[2]).toBe("2026-02-01,1500.5,900");
    // Spreadsheet formula injection is neutralised.
    expect(lines[3]).toBe(`"'=HYPERLINK(""x"")",1,2`);
    expect(csv.endsWith("\r\n")).toBe(true);
  });
});
