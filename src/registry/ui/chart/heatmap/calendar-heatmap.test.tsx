/**
 * CalendarHeatmap. Every assertion is a fixed literal and every render passes `today` (or a
 * fixed system time with an explicit zone) and a locale, so the suite gives the same answers
 * in any host zone. Run it per zone from the shell (see CLAUDE.md, "Testing under multiple time
 * zones"): `TZ=Pacific/Apia npx vitest run src/registry/ui/chart/heatmap/calendar-heatmap.test.tsx`.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { act, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expectNoAxeViolations } from "@/test/axe";
import { must } from "@/test/must";
import type { PlainDate } from "@/lib/date";
import { CalendarHeatmap, type CalendarHeatmapDatum, type CalendarHeatmapProps } from "./calendar-heatmap";
import { ContributionsHeatmap } from "./contributions-heatmap";
import { YearlyActivityHeatmap } from "./yearly-activity-heatmap";

const TODAY = "2026-12-16";
/** Without any value the heatmap is in its empty state, so every render gets one data point. */
const ONE: CalendarHeatmapDatum[] = [{ date: "2026-12-08", value: 3 }];
const YEAR = { start: "2026-01-01", end: "2026-12-31", today: TODAY, locale: "en-US", data: ONE } as const;

const cell = (container: HTMLElement, iso: string) => container.querySelector<HTMLElement>(`[data-slot="calendar-heatmap-cell"][data-date="${iso}"]`);
const mustCell = (container: HTMLElement, iso: string) => must(cell(container, iso), `cell ${iso}`);
/** Every day cell, in DOM order (row by row: weekday first, then week). */
const cells = (container: HTMLElement) => Array.from(container.querySelectorAll<HTMLElement>('[data-slot="calendar-heatmap-cell"]'));
/** The days drawn, in date order. */
const dates = (container: HTMLElement) => cells(container).map((c) => c.dataset.date ?? "").sort();
const tabStops = (container: HTMLElement) => cells(container).filter((c) => c.tabIndex === 0);
const focused = () => (document.activeElement as HTMLElement | null)?.dataset.date;

function renderHeatmap(props: Partial<CalendarHeatmapProps> = {}) {
  return render(<CalendarHeatmap title="Activity" {...YEAR} {...props} />);
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe("CalendarHeatmap: range and layout", () => {
  it("defaults to the 12 months ending today", () => {
    const { container } = render(<CalendarHeatmap title="Activity" today={TODAY} locale="en-US" data={ONE} />);
    const all = dates(container);
    expect(all[0]).toBe("2025-12-17");
    expect(all.at(-1)).toBe("2026-12-16");
    expect(all).toHaveLength(365);
  });

  it("'today' is read in the given time zone, never the host's", () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    // 23:30 UTC on 16 December: already the 17th in Kiritimati (+14), still the 16th in Pago Pago (−11).
    vi.setSystemTime(Date.UTC(2026, 11, 16, 23, 30));
    const ahead = render(<CalendarHeatmap title="A" timeZone="Pacific/Kiritimati" locale="en-US" data={ONE} />);
    expect(dates(ahead.container).at(-1)).toBe("2026-12-17");
    ahead.unmount();
    const behind = render(<CalendarHeatmap title="B" timeZone="Pacific/Pago_Pago" locale="en-US" data={ONE} />);
    expect(dates(behind.container).at(-1)).toBe("2026-12-16");
  });

  it("columns are weeks and rows are weekdays, from the locale's week start", () => {
    const names = (locale: string, extra: Partial<CalendarHeatmapProps> = {}) => {
      const { unmount } = render(<CalendarHeatmap title="A" {...YEAR} locale={locale} {...extra} />);
      const grid = screen.getByRole("grid");
      const result = within(grid)
        .getAllByRole("rowheader")
        .map((h) => h.lastElementChild?.textContent);
      unmount();
      return result;
    };
    expect(names("en-US")).toEqual(["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"]);
    expect(names("en-GB")[0]).toBe("Monday");
    expect(names("de-DE")[0]).toBe("Montag");
    expect(names("en-US", { weekStartsOn: 6 })[0]).toBe("Saturday");
  });

  it("a cell sits in its weekday's row and its week's column", () => {
    const { container } = renderHeatmap();
    // 1 January 2026 is a Thursday: row 5 (Sunday first), first week column.
    const rows = within(screen.getByRole("grid")).getAllByRole("row");
    const thursday = must(rows[5]);
    expect(thursday.querySelector('[data-slot="calendar-heatmap-cell"]')?.getAttribute("data-date")).toBe("2026-01-01");
    // Days before the range in the first week are padding: hidden and never focusable.
    const pad = must(must(rows[1]).querySelector("td"));
    expect(pad).toHaveAttribute("data-slot", "calendar-heatmap-pad");
    expect(pad).toHaveAttribute("aria-hidden", "true");
    expect(pad).not.toHaveAttribute("tabindex");
    expect(cells(container)).toHaveLength(365);
  });

  it("month labels sit above the week each month starts in (from Intl)", () => {
    const labels = (props: Partial<CalendarHeatmapProps>) => {
      const { container, unmount } = renderHeatmap(props);
      const result = Array.from(container.querySelectorAll('[data-slot="calendar-heatmap-month"] span[aria-hidden]')).map((s) => s.textContent);
      unmount();
      return result;
    };
    expect(labels({})).toEqual(["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]);
    expect(labels({ locale: "de-DE" })[2]).toMatch(/^Mär/);
    // A range starting late in March: no cramped "Mar" before April's label.
    expect(labels({ start: "2026-03-20", end: "2026-06-30", data: [{ date: "2026-04-01", value: 1 }] })).toEqual(["Apr", "May", "Jun"]);
    expect(labels({ monthLabels: false })).toEqual([]);
  });

  it("weekday labels: alternate (default), all, none or chosen days", () => {
    const visible = (weekdayLabels: CalendarHeatmapProps["weekdayLabels"]) => {
      const { container, unmount } = renderHeatmap({ weekdayLabels });
      const result = Array.from(container.querySelectorAll('[data-slot="calendar-heatmap-weekday"] span[aria-hidden]')).map((s) => s.textContent);
      unmount();
      return result;
    };
    expect(visible(undefined)).toEqual(["Mon", "Wed", "Fri"]);
    expect(visible("all")).toHaveLength(7);
    expect(visible("none")).toEqual([]);
    expect(visible([0, 6])).toEqual(["Sun", "Sat"]);
  });

  it("a calendar year stops at today; a future year is empty", () => {
    const { container, unmount } = render(<CalendarHeatmap title="2026" year={2026} today={TODAY} locale="en-US" data={[{ date: "2026-05-01", value: 3 }]} />);
    expect(cell(container, "2026-01-01")).not.toBeNull();
    expect(cell(container, "2026-12-16")).not.toBeNull();
    expect(cell(container, "2026-12-17")).toBeNull();
    // The rest of December is still drawn (as padding), so the year keeps its shape.
    expect(container.querySelectorAll('[data-slot="calendar-heatmap-month"] span[aria-hidden]')).toHaveLength(12);
    unmount();
    const future = render(<CalendarHeatmap title="2027" year={2027} today={TODAY} locale="en-US" data={[{ date: "2027-05-01", value: 3 }]} />);
    expect(must(future.container.querySelector('[data-slot="chart"]'))).toHaveAttribute("data-state", "empty");
    expect(screen.queryByRole("grid")).toBeNull();
  });
});

describe("CalendarHeatmap: values, buckets and labels", () => {
  const data: CalendarHeatmapDatum[] = [
    { date: "2026-12-01", value: 1 },
    { date: "2026-12-02", value: 2 },
    { date: "2026-12-03", value: 3 },
    { date: "2026-12-04", value: 4 },
    { date: "2026-12-05", value: 5 },
    { date: "2026-12-06", value: 6 },
    { date: "2026-12-07", value: 7 },
    { date: "2026-12-08", value: 100 },
  ];

  it("bucket modes: quantize (equal widths) vs quantile (equal counts) vs thresholds", () => {
    const level = (props: Partial<CalendarHeatmapProps>, iso: string) => {
      const { container, unmount } = renderHeatmap({ data, ...props });
      const result = mustCell(container, iso).dataset.level;
      unmount();
      return result;
    };
    expect(level({ bucket: "quantize" }, "2026-12-07")).toBe("1");
    expect(level({ bucket: "quantize" }, "2026-12-08")).toBe("4");
    expect(level({ bucket: "quantile" }, "2026-12-07")).toBe("4");
    expect(level({ bucket: "quantile" }, "2026-12-03")).toBe("2");
    expect(level({ bucket: "thresholds", thresholds: [3, 50] }, "2026-12-02")).toBe("1");
    expect(level({ bucket: "thresholds", thresholds: [3, 50] }, "2026-12-03")).toBe("2");
    expect(level({ bucket: "thresholds", thresholds: [3, 50] }, "2026-12-08")).toBe("3");
  });

  it("legend: Less, zero, one swatch per level with its range, More", () => {
    const { container } = renderHeatmap({ data, bucket: "quantile" });
    const legend = must(container.querySelector('[data-slot="heatmap-legend"]'));
    const levels = within(legend as HTMLElement).getAllByRole("listitem");
    expect(levels.map((l) => l.textContent)).toEqual(["0", "Level 1 of 4: 1–2", "Level 2 of 4: 3–4", "Level 3 of 4: 5–6", "Level 4 of 4: 7–100"]);
    expect(legend).toHaveTextContent(/^Less.*More$/);
  });

  it('missing days are zero by default, or "no data" — a distinct state, style and label', () => {
    const zero = renderHeatmap({ data });
    const day = mustCell(zero.container, "2026-12-09");
    expect(day).toHaveAttribute("data-state", "value");
    expect(day).toHaveAttribute("data-level", "0");
    expect(day).toHaveAttribute("aria-label", "0 on Wednesday, December 9, 2026");
    zero.unmount();

    const none = renderHeatmap({ data, missing: "no-data" });
    const missing = mustCell(none.container, "2026-12-09");
    expect(missing).toHaveAttribute("data-state", "no-data");
    expect(missing).not.toHaveAttribute("data-level");
    expect(missing).toHaveAttribute("aria-label", "No data on Wednesday, December 9, 2026");
    expect(missing.style.background).toBe("");
    expect(missing.className).toContain("outline-dashed");
    expect(must(none.container.querySelector('[data-slot="heatmap-legend-special"]'))).toHaveTextContent("No data");
  });

  it("explicit null is no data even when missing days are zero; duplicates are summed; bad dates dropped", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const { container } = renderHeatmap({
      data: [
        { date: "2026-06-01", value: null },
        { date: "2026-06-02", value: 3 },
        { date: { year: 2026, month: 6, day: 2 }, value: 4 },
        { date: "2026-02-30", value: 9 },
        { date: "2026-06-03", value: Number.NaN },
      ],
    });
    expect(mustCell(container, "2026-06-01")).toHaveAttribute("data-state", "no-data");
    expect(mustCell(container, "2026-06-02")).toHaveAttribute("aria-label", "7 on Tuesday, June 2, 2026");
    expect(mustCell(container, "2026-06-03")).toHaveAttribute("data-state", "no-data");
    expect(warn).toHaveBeenCalledWith(expect.stringContaining("ignored 1 entry without a valid date"));
    expect(container.innerHTML).not.toMatch(/NaN/);
  });

  it('ContributionsHeatmap labels: "12 contributions on Tuesday, 8 December 2026"', () => {
    const { container } = render(
      <ContributionsHeatmap
        title="Contributions"
        today={TODAY}
        locale="en-GB"
        data={[
          { date: "2026-12-08", value: 12 },
          { date: "2026-12-09", value: 1 },
        ]}
      />,
    );
    expect(mustCell(container, "2026-12-08")).toHaveAttribute("aria-label", "12 contributions on Tuesday, 8 December 2026");
    expect(mustCell(container, "2026-12-09")).toHaveAttribute("aria-label", expect.stringMatching(/^1 contribution on /));
    expect(mustCell(container, "2026-12-10")).toHaveAttribute("aria-label", expect.stringMatching(/^0 contributions on /));
  });

  it("the summary gives the total, active days, busiest day and longest streak", () => {
    renderHeatmap({ data });
    const grid = screen.getByRole("grid", { name: "Activity" });
    const summaryId = must(grid.getAttribute("aria-describedby")).split(" ")[0] ?? "";
    expect(must(document.getElementById(summaryId))).toHaveTextContent(
      "Thursday, January 1, 2026 to Thursday, December 31, 2026. Total 128 over 8 active days. Busiest day: Tuesday, December 8, 2026, 100. Longest streak: 8 days.",
    );
  });

  it("no data at all is the empty state", () => {
    const { container } = renderHeatmap({ data: [] });
    expect(must(container.querySelector('[data-slot="chart"]'))).toHaveAttribute("data-state", "empty");
  });

  it("the data table lists every day, with 'no data' for missing ones", () => {
    renderHeatmap({ data, missing: "no-data", table: "visible", start: "2026-12-01", end: "2026-12-10" });
    const table = screen.getByRole("table");
    const rows = within(table).getAllByRole("row");
    expect(rows).toHaveLength(11);
    expect(rows[8]).toHaveTextContent("Tuesday, December 8, 2026100");
    expect(rows[9]).toHaveTextContent("Wednesday, December 9, 2026no data");
  });
});

describe("CalendarHeatmap: grid keyboard", () => {
  it("is a grid with one tab stop (the latest day) and labelled cells", () => {
    const { container } = renderHeatmap();
    const grid = screen.getByRole("grid", { name: "Activity" });
    expect(grid).toHaveAttribute("aria-readonly", "true");
    expect(tabStops(container).map((c) => c.dataset.date)).toEqual(["2026-12-31"]);
  });

  it("←/→ move by week, ↑/↓ by day, Home/End to the week's ends, PageUp/PageDown by month, Ctrl+Home/End to the range's ends", async () => {
    const user = userEvent.setup();
    const { container } = renderHeatmap();
    act(() => mustCell(container, "2026-12-31").focus());
    const press = async (key: string, expected: string) => {
      await user.keyboard(key);
      expect(focused()).toBe(expected);
    };
    await press("{ArrowLeft}", "2026-12-24");
    await press("{ArrowUp}", "2026-12-23");
    await press("{ArrowRight}", "2026-12-30");
    await press("{ArrowDown}", "2026-12-31");
    await press("{ArrowDown}", "2026-12-31"); // clamped to the range
    await press("{ArrowLeft}", "2026-12-24");
    await press("{Home}", "2026-12-20"); // Sunday
    await press("{End}", "2026-12-26"); // Saturday
    await press("{PageUp}", "2026-11-26");
    await press("{PageDown}", "2026-12-26");
    await press("{Control>}{Home}{/Control}", "2026-01-01");
    await press("{ArrowLeft}", "2026-01-01"); // nothing before the range
    await press("{Control>}{End}{/Control}", "2026-12-31");
    // Still exactly one tab stop, on the focused day.
    expect(tabStops(container).map((c) => c.dataset.date)).toEqual(["2026-12-31"]);
  });

  it("PageUp clamps the day to the shorter month", async () => {
    const user = userEvent.setup();
    const { container } = renderHeatmap();
    act(() => mustCell(container, "2026-03-31").focus());
    await user.keyboard("{PageUp}");
    expect(focused()).toBe("2026-02-28");
  });

  it("←/→ are flipped in RTL", async () => {
    const user = userEvent.setup();
    const { container } = renderHeatmap({ dir: "rtl" });
    act(() => mustCell(container, "2026-12-24").focus());
    await user.keyboard("{ArrowRight}");
    expect(focused()).toBe("2026-12-17");
    await user.keyboard("{ArrowLeft}{ArrowLeft}");
    expect(focused()).toBe("2026-12-31");
  });

  it("Enter, Space and click call onCellClick with the day", async () => {
    const user = userEvent.setup();
    const onCellClick = vi.fn();
    const { container } = renderHeatmap({ onCellClick, data: [{ date: "2026-12-30", value: 4 }] });
    act(() => mustCell(container, "2026-12-31").focus());
    await user.keyboard("{Enter}");
    expect(onCellClick).toHaveBeenLastCalledWith(expect.objectContaining({ iso: "2026-12-31", value: 0, level: 0, state: "value" }));
    await user.keyboard("{ArrowUp} ");
    expect(onCellClick).toHaveBeenLastCalledWith(
      expect.objectContaining({ iso: "2026-12-30", value: 4, date: { year: 2026, month: 12, day: 30 }, label: "4 on Wednesday, December 30, 2026" }),
    );
    await user.click(mustCell(container, "2026-06-15"));
    expect(onCellClick).toHaveBeenLastCalledWith(expect.objectContaining({ iso: "2026-06-15" }));
    expect(onCellClick).toHaveBeenCalledTimes(3);
  });

  it("selection: uncontrolled and controlled, with aria-selected", async () => {
    const user = userEvent.setup();
    const onSelectedChange = vi.fn();
    const { container, unmount } = renderHeatmap({ defaultSelected: { year: 2026, month: 12, day: 1 }, onSelectedChange });
    expect(mustCell(container, "2026-12-01")).toHaveAttribute("aria-selected", "true");
    expect(mustCell(container, "2026-12-02")).toHaveAttribute("aria-selected", "false");
    // The selected day owns the tab stop.
    expect(tabStops(container).map((c) => c.dataset.date)).toEqual(["2026-12-01"]);
    await user.click(mustCell(container, "2026-12-05"));
    expect(onSelectedChange).toHaveBeenLastCalledWith({ year: 2026, month: 12, day: 5 });
    expect(mustCell(container, "2026-12-05")).toHaveAttribute("aria-selected", "true");
    expect(mustCell(container, "2026-12-05")).toHaveAttribute("data-selected");
    unmount();

    const controlled = vi.fn();
    const selected: PlainDate = { year: 2026, month: 12, day: 1 };
    const c = renderHeatmap({ selected, onSelectedChange: controlled });
    await user.click(mustCell(c.container, "2026-12-05"));
    expect(controlled).toHaveBeenLastCalledWith({ year: 2026, month: 12, day: 5 });
    expect(mustCell(c.container, "2026-12-05")).toHaveAttribute("aria-selected", "false");
    expect(mustCell(c.container, "2026-12-01")).toHaveAttribute("aria-selected", "true");
  });

  it("no aria-selected without selection", () => {
    const { container } = renderHeatmap();
    expect(mustCell(container, "2026-12-01")).not.toHaveAttribute("aria-selected");
  });

  it("shows a tooltip on focus and hover, hides it on blur", async () => {
    const user = userEvent.setup();
    const { container } = renderHeatmap({ data: [{ date: "2026-12-31", value: 5 }, { date: "2026-12-01", value: 1 }] });
    const tooltip = () => container.querySelector('[data-slot="heatmap-tooltip"]');
    expect(tooltip()).toBeNull();
    act(() => mustCell(container, "2026-12-31").focus());
    expect(must(tooltip())).toHaveTextContent("Thursday, December 31, 20265");
    expect(must(tooltip())).toHaveAttribute("aria-hidden", "true");
    await user.hover(mustCell(container, "2026-12-01"));
    expect(must(tooltip())).toHaveTextContent("Tuesday, December 1, 20261");
    act(() => mustCell(container, "2026-12-31").blur());
    expect(tooltip()).toBeNull();
  });
});

describe("CalendarHeatmap: scrolling", () => {
  function stubOverflow() {
    vi.spyOn(Element.prototype, "scrollWidth", "get").mockReturnValue(1000);
    vi.spyOn(Element.prototype, "clientWidth", "get").mockReturnValue(300);
  }
  const scroller = (container: HTMLElement) => must(container.querySelector<HTMLElement>('[data-slot="calendar-heatmap-scroller"]'));

  it("starts scrolled to the latest week, and becomes a labelled region only while it overflows", () => {
    stubOverflow();
    const { container } = renderHeatmap();
    expect(scroller(container).scrollLeft).toBe(700);
    expect(scroller(container)).toHaveAttribute("role", "region");
    expect(scroller(container)).toHaveAttribute("aria-label", "Heatmap, scroll horizontally");
  });

  it("in RTL the latest week is at the inline end: a negative scrollLeft", () => {
    stubOverflow();
    const { container } = renderHeatmap({ dir: "rtl" });
    expect(scroller(container).scrollLeft).toBe(-700);
  });

  it("no overflow: no region, no scrolling", () => {
    const { container } = renderHeatmap();
    expect(scroller(container)).not.toHaveAttribute("role");
    expect(scroller(container).scrollLeft).toBe(0);
  });

  it("re-scrolls to the end when the range changes", () => {
    stubOverflow();
    const { container, rerender } = renderHeatmap();
    act(() => {
      scroller(container).scrollLeft = 10;
    });
    rerender(<CalendarHeatmap title="Activity" {...YEAR} start="2025-01-01" end="2025-12-31" data={[{ date: "2025-06-01", value: 1 }]} />);
    expect(scroller(container).scrollLeft).toBe(700);
  });
});

describe("CalendarHeatmap: customization", () => {
  it("cell size through a CSS variable; className and classNames merge", () => {
    const { container } = renderHeatmap({ className: "[--heatmap-cell-size:1rem] custom-root", classNames: { cell: "custom-cell" } });
    const figure = must(container.querySelector('[data-slot="chart"]'));
    expect(figure).toHaveClass("custom-root");
    expect(figure.className).toContain("[--heatmap-cell-size:1rem]");
    expect(figure.className).not.toContain("[--heatmap-cell-size:0.75rem]");
    expect(mustCell(container, "2026-12-01")).toHaveClass("custom-cell");
  });

  it("YearlyActivityHeatmap renders its toolbar slot above the chart and passes panel props", () => {
    const { container } = render(
      <YearlyActivityHeatmap
        title="Activity in 2026"
        year={2026}
        today={TODAY}
        locale="en-US"
        data={[{ date: "2026-03-03", value: 2 }]}
        toolbar={<button type="button">2025</button>}
        panelProps={{ id: "year-panel", "aria-label": "2026" }}
      />,
    );
    const toolbar = must(container.querySelector('[data-slot="yearly-activity-heatmap-toolbar"]'));
    expect(within(toolbar as HTMLElement).getByRole("button", { name: "2025" })).toBeInTheDocument();
    expect(must(container.querySelector("#year-panel"))).toContainElement(screen.getByRole("grid"));
  });
});

describe("calendar heatmaps: axe", () => {
  it("CalendarHeatmap (zero and no-data) has no violations", async () => {
    const { container } = render(
      <div>
        <CalendarHeatmap title="Zero" {...YEAR} data={[{ date: "2026-12-08", value: 3 }]} defaultSelected={{ year: 2026, month: 12, day: 8 }} />
        <CalendarHeatmap title="No data" {...YEAR} missing="no-data" data={[{ date: "2026-12-08", value: 3 }]} weekdayLabels="all" />
      </div>,
    );
    await expectNoAxeViolations(container);
  }, 30_000);

  it("ContributionsHeatmap and YearlyActivityHeatmap have no violations", async () => {
    const { container } = render(
      <div>
        <ContributionsHeatmap title="Contributions" today={TODAY} locale="en-US" data={[{ date: "2026-11-02", value: 7 }]} table="visible" />
        <YearlyActivityHeatmap title="2026" year={2026} today={TODAY} locale="en-US" data={[{ date: "2026-11-02", value: 7 }]} toolbar={<button type="button">2025</button>} />
      </div>,
    );
    await expectNoAxeViolations(container);
  }, 30_000);
});
