import * as React from "react";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { LocaleProvider } from "@/lib/locale";
import { expectNoAxeViolations } from "@/test/axe";
import { must } from "@/test/must";
import {
  buildSparklineGeometry,
  normalizeSparklineData,
  Sparkline,
  summarizeSparkline,
  type SparklineDatum,
  type SparklineType,
} from "./sparkline";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May"];
const en = { locale: "en-US" } as const;
const EnUS = ({ children }: { children: React.ReactNode }) => <LocaleProvider locale="en-US">{children}</LocaleProvider>;
const renderEn = (ui: React.ReactElement) => render(ui, { wrapper: EnUS });
const norm = (data: SparklineDatum[], labels?: string[]) => normalizeSparklineData(data, labels);
const TYPES: SparklineType[] = ["line", "area", "bar", "win-loss"];

describe("normalizeSparklineData", () => {
  it("reads numbers and point objects; non-finite values become gaps", () => {
    expect(norm([1, null, Number.NaN, Infinity, { value: 4, label: "x" }], ["a", "b"])).toEqual([
      { value: 1, label: "a" },
      { value: null, label: "b" },
      { value: null },
      { value: null },
      { value: 4, label: "x" },
    ]);
    expect(normalizeSparklineData(null)).toEqual([]);
  });
});

describe("summarizeSparkline", () => {
  it("states the change, the low and the high with labels", () => {
    expect(summarizeSparkline(norm([10, 12, 15, 11, 20], MONTHS), en)).toBe(
      "Up 100% from Jan to May, low 10 on Jan, high 20 on May",
    );
    expect(summarizeSparkline(norm([20, 15, 10]), { ...en, period: "3 days" })).toBe(
      "Down 50% over 3 days, low 10, high 20",
    );
  });

  it("from zero there is no percentage", () => {
    expect(summarizeSparkline(norm([0, 5, 10]), en)).toBe("Up from 0 to 10 over 3 points, low 0, high 10");
  });

  it("flat data reads as flat (no divide by zero)", () => {
    expect(summarizeSparkline(norm([5, 5, 5]), en)).toBe("Flat around 5 over 3 points");
    expect(summarizeSparkline(norm([0, 0, 0]), en)).toBe("Flat around 0 over 3 points");
  });

  it("single point, empty and all-missing", () => {
    expect(summarizeSparkline(norm([7], ["Mon"]), en)).toBe("7 on Mon");
    expect(summarizeSparkline(norm([]), en)).toBe("No data");
    expect(summarizeSparkline(norm([null, Number.NaN]), en)).toBe("No data");
  });

  it("win-loss counts outcomes", () => {
    expect(summarizeSparkline(norm([1, -1, 0, 1]), { ...en, type: "win-loss" })).toBe("2 wins, 1 loss, 1 tie");
  });

  it("mentions the target", () => {
    expect(summarizeSparkline(norm([1, 2]), { ...en, reference: 3 })).toMatch(/target 3$/);
  });
});

describe("buildSparklineGeometry", () => {
  const finite = (g: ReturnType<typeof buildSparklineGeometry>) => {
    const text = JSON.stringify(g);
    expect(text).not.toMatch(/NaN|Infinity/);
    for (const d of [...g.lines, ...g.areas]) expect(d).not.toMatch(/NaN|Infinity/);
  };

  it("flat data sits on the middle line", () => {
    const g = buildSparklineGeometry(norm([5, 5, 5]));
    expect(g.anchors.map((a) => a?.y)).toEqual([50, 50, 50]);
    finite(g);
  });

  it("nulls break the line; an isolated point becomes a dot", () => {
    const g = buildSparklineGeometry(norm([1, null, 3, 4]));
    expect(g.lines).toHaveLength(1);
    expect(g.dots.map((d) => d.index)).toEqual([0]);
    expect(g.anchors[1]).toBeNull();
    finite(g);
  });

  it("one point is a centred dot", () => {
    const g = buildSparklineGeometry(norm([7]));
    expect(g.dots).toEqual([{ x: 50, y: 50, index: 0 }]);
    expect(g.lines).toEqual([]);
  });

  it("zero baseline keeps 0 in range for negatives; bars always start at zero", () => {
    const g = buildSparklineGeometry(norm([-3, 2, -1]), { baseline: "zero" });
    const zero = must(g.zeroY);
    expect(zero).toBeGreaterThan(8);
    expect(zero).toBeLessThan(92);
    expect(buildSparklineGeometry(norm([-3, 2, -1])).zeroY).toBeNull();
    const bars = buildSparklineGeometry(norm([-3, 2, 0]), { type: "bar" });
    expect(bars.bars.map((b) => b.sign)).toEqual([-1, 1, 0]);
    // A zero bar still has a hairline, so 0 differs from "no data".
    expect(bars.bars.every((b) => b.height > 0)).toBe(true);
  });

  it("win-loss draws up, down and tie marks", () => {
    const g = buildSparklineGeometry(norm([2, -5, 0, null]), { type: "win-loss" });
    expect(g.bars.map((b) => b.sign)).toEqual([1, -1, 0]);
    finite(g);
  });

  it("is total for every type and nasty input", () => {
    const nasty: SparklineDatum[][] = [[], [null], [0], [Number.MAX_VALUE, -Number.MAX_VALUE], [1e-300, 1e300], [Infinity, Number.NaN, 3]];
    for (const type of TYPES) {
      for (const data of nasty) {
        for (const baseline of ["auto", "zero"] as const) {
          const g = buildSparklineGeometry(norm(data), { type, baseline, reference: 2 });
          expect(JSON.stringify(g)).not.toMatch(/NaN|Infinity/);
        }
      }
    }
  });
});

describe("Sparkline", () => {
  it("is an image named by its summary (and label)", () => {
    renderEn(<Sparkline data={[10, 12, 15, 11, 20]} labels={MONTHS} label="Revenue" />);
    const img = screen.getByRole("img", { name: "Revenue: Up 100% from Jan to May, low 10 on Jan, high 20 on May" });
    expect(img).not.toHaveAttribute("tabindex");
    expect(img.querySelector("svg")).toHaveAttribute("aria-hidden", "true");
  });

  it("summary can be replaced or adjusted", () => {
    const { rerender } = renderEn(<Sparkline data={[1, 2]} summary="Custom" />);
    expect(screen.getByRole("img", { name: "Custom" })).toBeInTheDocument();
    rerender(<Sparkline data={[1, 2]} summary={(s) => `${s}!`} />);
    expect(screen.getByRole("img", { name: /!$/ })).toBeInTheDocument();
  });

  it("empty data is a labelled placeholder", () => {
    const { container } = renderEn(<Sparkline data={[]} label="Revenue" interactive />);
    const img = screen.getByRole("img", { name: "Revenue: No data" });
    expect(img).toHaveAttribute("data-state", "empty");
    // Nothing to explore: no tab stop even when interactive.
    expect(img).not.toHaveAttribute("tabindex");
    expect(container.querySelector('[data-slot="sparkline-line"]')).toBeNull();
  });

  it("draws each type", () => {
    for (const type of TYPES) {
      const { container, unmount } = renderEn(<Sparkline type={type} data={[3, -1, 4, 0, 5]} baseline="zero" />);
      const root = must(container.querySelector('[data-slot="sparkline"]'));
      expect(root).toHaveAttribute("data-type", type);
      if (type === "line" || type === "area") expect(container.querySelector('[data-slot="sparkline-line"]')).not.toBeNull();
      if (type === "area") expect(container.querySelector('[data-slot="sparkline-area"]')).not.toBeNull();
      if (type === "bar" || type === "win-loss") expect(container.querySelectorAll('[data-slot="sparkline-bar"]')).toHaveLength(5);
      expect(container.querySelector('[data-slot="sparkline-zero"]')).not.toBeNull();
      unmount();
    }
  });

  it("each area gradient gets its own id", () => {
    const { container } = renderEn(
      <>
        <Sparkline type="area" data={[1, 2, 3]} />
        <Sparkline type="area" data={[3, 2, 1]} />
      </>,
    );
    const ids = Array.from(container.querySelectorAll("linearGradient")).map((g) => g.id);
    expect(ids).toHaveLength(2);
    expect(new Set(ids).size).toBe(2);
  });

  it("a reference line is drawn and kept in range", () => {
    const { container } = renderEn(<Sparkline data={[1, 2, 3]} reference={10} />);
    const ref = must(container.querySelector('[data-slot="sparkline-reference"]'));
    expect(Number(ref.getAttribute("y1"))).toBeGreaterThanOrEqual(8);
  });

  it("downsamples long series to maxPoints", () => {
    const data = Array.from({ length: 2000 }, (_, i) => Math.sin(i / 20) * 10 + i / 100);
    const { container } = renderEn(<Sparkline data={data} maxPoints={100} />);
    const d = must(container.querySelector('[data-slot="sparkline-line"]')).getAttribute("d") ?? "";
    expect(d.split("L").length).toBeLessThanOrEqual(100);
  });

  it("never writes NaN or Infinity into the DOM", () => {
    const nasty: SparklineDatum[][] = [
      [],
      [null],
      [5],
      [5, 5, 5],
      [0, 0],
      [-3, null, 2, Number.NaN, Infinity, -Infinity, 4],
      [Number.MAX_VALUE, -Number.MAX_VALUE],
    ];
    const { container } = renderEn(
      <>
        {TYPES.flatMap((type) =>
          nasty.map((data, i) => (
            <Sparkline key={`${type}-${i}`} type={type} data={data} baseline={i % 2 ? "zero" : "auto"} reference={i === 3 ? 5 : undefined} showMinMax interactive />
          )),
        )}
      </>,
    );
    expect(container.innerHTML).not.toMatch(/NaN|Infinity/);
  });

  describe("interactive", () => {
    it("is one focusable application with help, a tooltip and announcements", async () => {
      const user = userEvent.setup();
      const { container } = renderEn(<Sparkline data={[10, 12, 15]} labels={["Jan", "Feb", "Mar"]} interactive label="Revenue" />);
      const app = screen.getByRole("application");
      expect(app).toHaveAttribute("aria-roledescription", "sparkline");
      expect(app).toHaveAttribute("tabindex", "0");
      expect(app).toHaveAccessibleDescription(/Left and Right arrows/);
      const tip = must(container.querySelector<HTMLElement>('[data-slot="sparkline-tooltip"]'));
      expect(tip).toHaveAttribute("aria-hidden", "true");
      expect(tip.style.display).toBe("none");

      await user.tab();
      expect(app).toHaveFocus();
      await user.keyboard("{ArrowRight}");
      expect(tip.textContent).toBe("Jan: 10");
      expect(tip.style.display).toBe("");
      await user.keyboard("{End}");
      expect(tip.textContent).toBe("Mar: 15");
      await user.keyboard("{ArrowLeft}");
      expect(tip.textContent).toBe("Feb: 12");
      await user.keyboard("{Home}");
      expect(tip.textContent).toBe("Jan: 10");
      await waitFor(() => expect(screen.getByRole("status")).toHaveTextContent("Jan: 10"));
      await user.keyboard("{Escape}");
      expect(tip.style.display).toBe("none");
    });

    it("Escape is not consumed when no point is shown", async () => {
      const user = userEvent.setup();
      const seen: boolean[] = [];
      renderEn(
        <div onKeyDown={(e) => seen.push(e.defaultPrevented)}>
          <Sparkline data={[1, 2]} interactive />
        </div>,
      );
      await user.tab();
      await user.keyboard("{Escape}");
      expect(seen).toEqual([false]);
    });

    it("gaps are read as no data", async () => {
      const user = userEvent.setup();
      const { container } = renderEn(<Sparkline data={[1, null, 3]} labels={["a", "b", "c"]} interactive />);
      await user.tab();
      await user.keyboard("{ArrowRight}{ArrowRight}");
      expect(must(container.querySelector('[data-slot="sparkline-tooltip"]')).textContent).toBe("b: no data");
    });
  });

  describe("axe", () => {
    const cases: [string, React.ReactElement][] = [
      ...TYPES.map((type): [string, React.ReactElement] => [type, <Sparkline key={type} type={type} data={[1, -2, 3, null, 5]} label="Trend" />]),
      ["interactive", <Sparkline key="i" data={[1, 2, 3]} interactive label="Trend" />],
      ["empty", <Sparkline key="e" data={[]} />],
      ["flat with target", <Sparkline key="f" data={[4, 4, 4]} reference={5} showMinMax />],
    ];
    it.each(cases)("%s has no violations", async (_name, ui) => {
      const { container } = renderEn(ui);
      await expectNoAxeViolations(container);
    });
  });
});

describe("dependencies", () => {
  it("does not use a chart engine", () => {
    const source = readFileSync(join(process.cwd(), "src", "registry", "ui", "chart", "sparkline", "sparkline.tsx"), "utf8");
    expect(source).not.toMatch(/from\s+["']recharts/);
    expect(source).not.toMatch(/ResizeObserver\(/);
  });
});
