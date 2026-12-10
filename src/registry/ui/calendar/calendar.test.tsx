import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { expectNoAxeViolations } from "@/test/axe";
import { must } from "@/test/must";
import { toISODate, type PlainDate } from "@/lib/date";
import { Calendar, type CalendarRange } from "./calendar";
import { RangeCalendar } from "./range-calendar";
import { MultipleCalendar } from "./multiple-calendar";
import { MiniCalendar } from "./mini-calendar";
import { BookingCalendar } from "./booking-calendar";
import { EventCalendar } from "./event-calendar";

/**
 * A calendar renders 42 focusable buttons, so each `user.tab()` / `user.click()` is far
 * heavier in jsdom than for a typical component. The default 5s is not enough on a loaded
 * machine; this is a harness cost, not a component one.
 */
const SLOW = 20_000;

const d = (year: number, month: number, day: number): PlainDate => ({ year, month, day });

/** December 2026 starts on a Tuesday, which makes the week-boundary cases interesting. */
const DEC = d(2026, 12, 8);

/**
 * Every test pins `locale="en-US"`, because the accessible names these assertions match are
 * produced by Intl: the host's locale would otherwise decide whether a label reads
 * "December 8, 2026" or "8 December 2026" and the suite would pass or fail by machine.
 */
const base = { locale: "en-US", defaultMonth: DEC } as const;

const day = (name: string | RegExp) => screen.getByRole("button", { name });

/**
 * A day's accessible name puts "today" directly after the date and before every other suffix
 * ("December 10, 2026, today, in range"). Tests that pin `defaultMonth` to December 2026 but
 * not the clock would therefore pass or fail by calendar date: `dayLabel("December 10, 2026", "in range")`
 * stops matching on 10 December 2026 — and in a far-eastern zone, already on the 9th.
 *
 * This builds the matcher with "today" optional, so a suffix assertion is about the suffix and
 * nothing else. Tests that are *about* today pin the system clock instead (see above).
 */
const dayLabel = (date: string, suffix: string) =>
  new RegExp(`${date}, (?:today, )?${suffix}`);

/** The one element with this data-slot, typed as an HTMLElement for `within` and jest-dom. */
const slot = (name: string) => must(document.querySelector<HTMLElement>(`[data-slot="${name}"]`));
const active = () => document.activeElement as HTMLElement;
const activeLabel = () => active().getAttribute("aria-label") ?? "";

/**
 * Tab into the grid. The header has up to three controls, but a disabled prev/next button is
 * skipped, so this tabs until the grid's single tab stop has focus rather than a fixed count.
 */
async function tabToGrid(user: ReturnType<typeof userEvent.setup>) {
  for (let index = 0; index < 5; index++) {
    await user.tab();
    if (active().getAttribute("data-slot") === "calendar-day") return;
  }
  throw new Error("tabToGrid: never reached a day button");
}

describe("Calendar rendering", () => {
  it("renders a grid labelled by the heading", () => {
    render(<Calendar {...base} />);
    const grid = screen.getByRole("grid");
    expect(grid).toBeInTheDocument();
    expect(screen.getByText("December 2026")).toBeInTheDocument();
    const labelledBy = grid.getAttribute("aria-labelledby");
    expect(labelledBy).not.toBeNull();
    expect(must(document.getElementById(must(labelledBy)))).toHaveTextContent("December 2026");
  });

  it("renders six rows by default so the height never changes between months", () => {
    render(<Calendar {...base} />);
    expect(screen.getAllByRole("gridcell")).toHaveLength(42);
  });

  it("renders only the needed rows when fixedWeeks is off", () => {
    render(<Calendar {...base} fixedWeeks={false} />);
    // December 2026 needs five Sunday-start rows.
    expect(screen.getAllByRole("gridcell")).toHaveLength(35);
  });

  it("names the weekday headers in full while showing the abbreviation", () => {
    render(<Calendar {...base} />);
    const headers = screen.getAllByRole("columnheader");
    expect(headers).toHaveLength(7);
    expect(must(headers[0])).toHaveTextContent("Sun");
    expect(within(must(headers[0])).getByTitle("Sunday")).toBeInTheDocument();
  });

  it("starts the week on Monday for en-GB and Saturday for ar-EG", () => {
    const { unmount } = render(<Calendar locale="en-GB" defaultMonth={DEC} />);
    expect(must(screen.getAllByRole("columnheader")[0])).toHaveTextContent("Mon");
    unmount();
    render(<Calendar locale="ar-EG" defaultMonth={DEC} />);
    // ar-EG renders the weekday names in Arabic; the title is the localized full name too,
    // so assert the first column is Saturday via the grid's own data rather than English.
    expect(must(screen.getAllByRole("columnheader")[0])).toHaveTextContent("السبت");
  });

  it("weekStartsOn overrides the locale", () => {
    render(<Calendar {...base} weekStartsOn={1} />);
    expect(must(screen.getAllByRole("columnheader")[0])).toHaveTextContent("Mon");
  });

  it("gives each day a full localized accessible name", () => {
    render(<Calendar {...base} />);
    expect(day(/^Tuesday, December 8, 2026$/)).toBeInTheDocument();
  });

  it("marks today with aria-current and a data attribute", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-08T12:00:00Z"));
    try {
      render(<Calendar {...base} timeZone="UTC" />);
      const today = day(/December 8, 2026, today/);
      expect(today).toHaveAttribute("aria-current", "date");
      expect(today).toHaveAttribute("data-today", "");
    } finally {
      vi.useRealTimers();
    }
  });

  it("uses the configured time zone to decide which day is today", () => {
    vi.useFakeTimers();
    // 23:30 UTC on the 8th is already the 9th in Kiritimati.
    vi.setSystemTime(new Date("2026-12-08T23:30:00Z"));
    try {
      const { unmount } = render(<Calendar {...base} timeZone="Pacific/Kiritimati" />);
      expect(day(/December 9, 2026, today/)).toBeInTheDocument();
      unmount();
      render(<Calendar {...base} timeZone="Pacific/Pago_Pago" />);
      expect(day(/December 8, 2026, today/)).toBeInTheDocument();
    } finally {
      vi.useRealTimers();
    }
  });

  it("hides outside days when asked", () => {
    render(<Calendar {...base} showOutsideDays={false} />);
    expect(screen.queryByRole("button", { name: /November 29, 2026/ })).not.toBeInTheDocument();
  });

  it("shows week numbers as row headers that are not focusable", () => {
    render(<Calendar {...base} showWeekNumbers />);
    const rowHeaders = screen.getAllByRole("rowheader");
    expect(rowHeaders.length).toBeGreaterThan(0);
    for (const header of rowHeaders) {
      expect(header).not.toHaveAttribute("tabindex");
      expect(header.querySelector("button")).toBeNull();
    }
    expect(must(rowHeaders[0])).toHaveTextContent("49");
  });

  it("renders locale numerals", () => {
    render(<Calendar locale="ar-EG" defaultMonth={DEC} />);
    // ٢٨ is Arabic-Indic 28: the first cell of the Saturday-start grid for December 2026.
    const days = document.querySelectorAll('[data-slot="calendar-day"]');
    expect(must(days[0])).toHaveTextContent("٢٨");
    // And every day renders Arabic-Indic rather than Latin digits.
    expect(must(days[3])).toHaveTextContent("١");
  });
});

describe("Calendar keyboard (APG grid)", () => {
  it("gives the grid exactly one tab stop", async () => {
    render(<Calendar {...base} defaultValue={DEC} />);
    const tabbable = document
      .querySelectorAll('[data-slot="calendar-day"][tabindex="0"]');
    expect(tabbable).toHaveLength(1);
    expect(must(tabbable[0])).toHaveAttribute("aria-label", expect.stringContaining("December 8"));
  }, SLOW);

  it("puts the tab stop on the selection, else today, else the first day", async () => {
    const { unmount } = render(<Calendar {...base} defaultValue={d(2026, 12, 20)} />);
    expect(must(document.querySelector('[data-slot="calendar-day"][tabindex="0"]'))).toHaveAttribute(
      "aria-label",
      expect.stringContaining("December 20"),
    );
    unmount();
    // No selection and today is elsewhere: the first of the visible month.
    render(<Calendar {...base} />);
    expect(must(document.querySelector('[data-slot="calendar-day"][tabindex="0"]'))).toHaveAttribute(
      "aria-label",
      expect.stringContaining("December"),
    );
  }, SLOW);

  it("follows the header-controls-then-grid tab order", async () => {
    const user = userEvent.setup();
    render(<Calendar {...base} defaultValue={DEC} />);
    const order: string[] = [];
    for (let index = 0; index < 4; index++) {
      await user.tab();
      order.push(active().getAttribute("data-slot") ?? "");
    }
    expect(order).toEqual([
      "calendar-prev",
      "calendar-heading-trigger",
      "calendar-next",
      "calendar-day",
    ]);
  }, SLOW);

  it("moves one day with Left and Right", async () => {
    const user = userEvent.setup();
    render(<Calendar {...base} defaultValue={DEC} />);
    await tabToGrid(user);
    await user.keyboard("{ArrowRight}");
    expect(activeLabel()).toContain("December 9, 2026");
    await user.keyboard("{ArrowLeft}{ArrowLeft}");
    expect(activeLabel()).toContain("December 7, 2026");
  }, SLOW);

  it("flips Left and Right in an RTL calendar", async () => {
    const user = userEvent.setup();
    render(
      <div dir="rtl">
        <Calendar {...base} defaultValue={DEC} />
      </div>,
    );
    await tabToGrid(user);
    // In RTL the visually-left arrow moves forward in time.
    await user.keyboard("{ArrowLeft}");
    expect(activeLabel()).toContain("December 9, 2026");
    await user.keyboard("{ArrowRight}");
    expect(activeLabel()).toContain("December 8, 2026");
  }, SLOW);

  it("moves a week with Up and Down", async () => {
    const user = userEvent.setup();
    render(<Calendar {...base} defaultValue={DEC} />);
    await tabToGrid(user);
    await user.keyboard("{ArrowDown}");
    expect(activeLabel()).toContain("December 15, 2026");
    await user.keyboard("{ArrowUp}{ArrowUp}");
    expect(activeLabel()).toContain("December 1, 2026");
  }, SLOW);

  it("Home and End go to the ends of the week, honouring the week start", async () => {
    const user = userEvent.setup();
    const { unmount } = render(<Calendar {...base} defaultValue={DEC} />);
    await tabToGrid(user);
    // Sunday-start (en-US): the week around Tue 8 Dec runs Sun 6 - Sat 12.
    await user.keyboard("{Home}");
    expect(activeLabel()).toContain("December 6, 2026");
    await user.keyboard("{End}");
    expect(activeLabel()).toContain("December 12, 2026");
    unmount();

    const user2 = userEvent.setup();
    render(<Calendar {...base} weekStartsOn={1} defaultValue={DEC} />);
    await tabToGrid(user2);
    // Monday-start: Mon 7 - Sun 13.
    await user2.keyboard("{Home}");
    expect(activeLabel()).toContain("December 7, 2026");
    await user2.keyboard("{End}");
    expect(activeLabel()).toContain("December 13, 2026");
  }, SLOW);

  it("PageUp and PageDown move a month, and Shift moves a year", async () => {
    const user = userEvent.setup();
    render(<Calendar {...base} defaultValue={DEC} />);
    await tabToGrid(user);
    await user.keyboard("{PageDown}");
    expect(activeLabel()).toContain("January 8, 2027");
    await user.keyboard("{PageUp}");
    expect(activeLabel()).toContain("December 8, 2026");
    await user.keyboard("{Shift>}{PageDown}{/Shift}");
    expect(activeLabel()).toContain("December 8, 2027");
    await user.keyboard("{Shift>}{PageUp}{/Shift}");
    expect(activeLabel()).toContain("December 8, 2026");
  }, SLOW);

  it("clamps the day when the target month is shorter", async () => {
    const user = userEvent.setup();
    // 31 January + 1 month must land on 28 February, not 3 March.
    render(<Calendar {...base} defaultMonth={d(2026, 1, 1)} defaultValue={d(2026, 1, 31)} />);
    await tabToGrid(user);
    await user.keyboard("{PageDown}");
    expect(activeLabel()).toContain("February 28, 2026");
  }, SLOW);

  it("clamps 29 February when moving by a year", async () => {
    const user = userEvent.setup();
    render(<Calendar {...base} defaultMonth={d(2024, 2, 1)} defaultValue={d(2024, 2, 29)} />);
    await tabToGrid(user);
    await user.keyboard("{Shift>}{PageDown}{/Shift}");
    expect(activeLabel()).toContain("February 28, 2025");
  }, SLOW);

  it("pulls the visible month along when navigation leaves it", async () => {
    const user = userEvent.setup();
    render(<Calendar {...base} defaultValue={d(2026, 12, 31)} />);
    await tabToGrid(user);
    await user.keyboard("{ArrowRight}");
    expect(activeLabel()).toContain("January 1, 2027");
    await waitFor(() => {
      expect(screen.getByText("January 2027")).toBeInTheDocument();
    });
  }, SLOW);

  it("selects with Enter and with Space", async () => {
    const onValueChange = vi.fn();
    const user = userEvent.setup();
    render(<Calendar {...base} defaultValue={DEC} onValueChange={onValueChange} />);
    await tabToGrid(user);
    await user.keyboard("{ArrowRight}{Enter}");
    expect(onValueChange).toHaveBeenLastCalledWith(d(2026, 12, 9));
    await user.keyboard("{ArrowRight} ");
    expect(onValueChange).toHaveBeenLastCalledWith(d(2026, 12, 10));
  }, SLOW);

  it("cannot move before minDate or after maxDate", async () => {
    const user = userEvent.setup();
    render(
      <Calendar
        {...base}
        defaultValue={d(2026, 12, 10)}
        minDate={d(2026, 12, 9)}
        maxDate={d(2026, 12, 11)}
      />,
    );
    await tabToGrid(user);
    await user.keyboard("{ArrowLeft}");
    expect(activeLabel()).toContain("December 9, 2026");
    // Already at the minimum: another press must not move past it.
    await user.keyboard("{ArrowLeft}");
    expect(activeLabel()).toContain("December 9, 2026");
    await user.keyboard("{ArrowRight}{ArrowRight}{ArrowRight}");
    expect(activeLabel()).toContain("December 11, 2026");
  }, SLOW);
});

describe("Calendar disabled and unavailable days", () => {
  it("keeps disabled days focusable but not selectable", async () => {
    const onValueChange = vi.fn();
    const user = userEvent.setup();
    render(
      <Calendar
        {...base}
        defaultValue={DEC}
        onValueChange={onValueChange}
        isDateDisabled={(date) => date.day === 9}
      />,
    );
    const ninth = day(/December 9, 2026/);
    // aria-disabled, not the native attribute: a keyboard user must be able to land on it
    // and hear why it can't be chosen.
    expect(ninth).toHaveAttribute("aria-disabled", "true");
    expect(ninth).not.toBeDisabled();

    await tabToGrid(user);
    await user.keyboard("{ArrowRight}");
    expect(activeLabel()).toContain("December 9, 2026");
    await user.keyboard("{Enter}");
    expect(onValueChange).not.toHaveBeenCalled();
  }, SLOW);

  it("announces unavailable days and refuses to select them", async () => {
    const onValueChange = vi.fn();
    const user = userEvent.setup();
    render(
      <Calendar
        {...base}
        onValueChange={onValueChange}
        isDateUnavailable={(date) => date.day === 12}
      />,
    );
    const twelfth = day(dayLabel("December 12, 2026", "unavailable"));
    expect(twelfth).toHaveAttribute("data-unavailable", "");
    await user.click(twelfth);
    expect(onValueChange).not.toHaveBeenCalled();
  }, SLOW);

  it("disables whole weekdays", () => {
    render(<Calendar {...base} disabledDaysOfWeek={[0, 6]} />);
    expect(day(/Sunday, December 6, 2026/)).toHaveAttribute("aria-disabled", "true");
    expect(day(/Saturday, December 12, 2026/)).toHaveAttribute("aria-disabled", "true");
    expect(day(/^Tuesday, December 8, 2026$/)).not.toHaveAttribute("aria-disabled");
  });

  it("disables days outside min/max", () => {
    render(<Calendar {...base} minDate={d(2026, 12, 5)} maxDate={d(2026, 12, 20)} />);
    expect(day(/December 4, 2026/)).toHaveAttribute("aria-disabled", "true");
    expect(day(/December 21, 2026/)).toHaveAttribute("aria-disabled", "true");
    expect(day(/^Tuesday, December 8, 2026$/)).not.toHaveAttribute("aria-disabled");
  });

  it("does not select outside-month days unless allowed", async () => {
    const onValueChange = vi.fn();
    const user = userEvent.setup();
    const { unmount } = render(<Calendar {...base} onValueChange={onValueChange} />);
    await user.click(day(/November 30, 2026/));
    expect(onValueChange).not.toHaveBeenCalled();
    unmount();

    const user2 = userEvent.setup();
    render(<Calendar {...base} outsideDaysSelectable onValueChange={onValueChange} />);
    await user2.click(day(/November 30, 2026/));
    expect(onValueChange).toHaveBeenCalledWith(d(2026, 11, 30));
  }, SLOW);

  it("readOnly and disabled block selection", async () => {
    const onValueChange = vi.fn();
    const user = userEvent.setup();
    const { unmount } = render(<Calendar {...base} readOnly onValueChange={onValueChange} />);
    await user.click(day(/^Tuesday, December 8, 2026$/));
    expect(onValueChange).not.toHaveBeenCalled();
    unmount();

    const user2 = userEvent.setup();
    render(<Calendar {...base} disabled onValueChange={onValueChange} />);
    await user2.click(day(/December 8, 2026/));
    expect(onValueChange).not.toHaveBeenCalled();
  }, SLOW);
});

describe("Calendar navigation buttons", () => {
  it("changes month without stealing focus from the button", async () => {
    const user = userEvent.setup();
    render(<Calendar {...base} />);
    const next = screen.getByRole("button", { name: "Next month" });
    await user.click(next);
    expect(screen.getByText("January 2027")).toBeInTheDocument();
    // Focus must stay put so repeated clicks work and the live region does the announcing.
    expect(active()).toBe(next);
    await user.click(next);
    expect(screen.getByText("February 2027")).toBeInTheDocument();
    expect(active()).toBe(next);
  }, SLOW);

  it("disables prev and next at the limits", () => {
    render(<Calendar {...base} minDate={d(2026, 12, 1)} maxDate={d(2026, 12, 31)} />);
    expect(screen.getByRole("button", { name: "Previous month" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Next month" })).toBeDisabled();
  });

  it("announces the month change once, through the heading's live region", async () => {
    const user = userEvent.setup();
    render(<Calendar {...base} />);
    const heading = slot("calendar-heading");
    expect(heading).toHaveAttribute("aria-live", "polite");
    // The grid itself must NOT be a live region: announcing 42 buttons would be unusable.
    expect(screen.getByRole("grid")).not.toHaveAttribute("aria-live");
    await user.click(screen.getByRole("button", { name: "Next month" }));
    expect(heading).toHaveTextContent("January 2027");
  }, SLOW);

  it("pagedNavigation moves by the number of visible months", async () => {
    const user = userEvent.setup();
    render(<Calendar {...base} numberOfMonths={2} pagedNavigation />);
    // Dec+Jan, so one page forward lands on Feb+Mar rather than Jan+Feb.
    expect(screen.getByText("December 2026 – January 2027")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Next month" }));
    expect(screen.getByText("February 2027 – March 2027")).toBeInTheDocument();
  }, SLOW);
});

describe("Calendar selection modes", () => {
  it("single: selects, and reports through onValueChange in both modes", async () => {
    const onValueChange = vi.fn();
    const user = userEvent.setup();
    const { unmount } = render(<Calendar {...base} onValueChange={onValueChange} />);
    await user.click(day(/December 10, 2026/));
    expect(onValueChange).toHaveBeenCalledWith(d(2026, 12, 10));
    // aria-selected lives on the owning gridcell: it is not valid on role="button".
    expect(must(day(dayLabel("December 10, 2026", "selected")).closest("td"))).toHaveAttribute(
      "aria-selected",
      "true",
    );
    unmount();

    // Controlled: the display must not change until the prop does.
    onValueChange.mockClear();
    const user2 = userEvent.setup();
    render(<Calendar {...base} value={d(2026, 12, 3)} onValueChange={onValueChange} />);
    await user2.click(day(/December 10, 2026/));
    expect(onValueChange).toHaveBeenCalledWith(d(2026, 12, 10));
    expect(day(dayLabel("December 3, 2026", "selected"))).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: dayLabel("December 10, 2026", "selected") })).toBeNull();
  }, SLOW);

  it("single: deselectable clears on a second click, and is off by default", async () => {
    const onValueChange = vi.fn();
    const user = userEvent.setup();
    const { unmount } = render(
      <Calendar {...base} defaultValue={DEC} onValueChange={onValueChange} />,
    );
    await user.click(day(dayLabel("December 8, 2026", "selected")));
    expect(onValueChange).toHaveBeenLastCalledWith(DEC);
    unmount();

    const user2 = userEvent.setup();
    render(<Calendar {...base} defaultValue={DEC} deselectable onValueChange={onValueChange} />);
    await user2.click(day(dayLabel("December 8, 2026", "selected")));
    expect(onValueChange).toHaveBeenLastCalledWith(null);
  }, SLOW);

  it("multiple: toggles days and respects max", async () => {
    const onValueChange = vi.fn();
    const user = userEvent.setup();
    render(<Calendar {...base} mode="multiple" max={2} onValueChange={onValueChange} />);

    await user.click(day(/December 8, 2026/));
    expect(onValueChange).toHaveBeenLastCalledWith([d(2026, 12, 8)]);
    await user.click(day(/December 10, 2026/));
    expect(onValueChange).toHaveBeenLastCalledWith([d(2026, 12, 8), d(2026, 12, 10)]);

    // At the maximum: a third day is ignored.
    onValueChange.mockClear();
    await user.click(day(/December 12, 2026/));
    expect(onValueChange).not.toHaveBeenCalled();

    // Toggling an existing one off still works.
    await user.click(day(dayLabel("December 8, 2026", "selected")));
    expect(onValueChange).toHaveBeenLastCalledWith([d(2026, 12, 10)]);
  }, SLOW);

  it("multiple: marks the grid as multi-selectable", () => {
    render(<Calendar {...base} mode="multiple" />);
    expect(screen.getByRole("grid")).toHaveAttribute("aria-multiselectable", "true");
  });

  describe("range", () => {
    it("takes two clicks and reports start-then-end", async () => {
      const onValueChange = vi.fn();
      const user = userEvent.setup();
      render(<Calendar {...base} mode="range" onValueChange={onValueChange} />);

      await user.click(day(/December 8, 2026/));
      expect(onValueChange).toHaveBeenLastCalledWith({ start: d(2026, 12, 8), end: null });
      await user.click(day(/December 12, 2026/));
      expect(onValueChange).toHaveBeenLastCalledWith({
        start: d(2026, 12, 8),
        end: d(2026, 12, 12),
      });
    }, SLOW);

    it("marks the ends and the days between", async () => {
      render(
        <Calendar
          {...base}
          mode="range"
          defaultValue={{ start: d(2026, 12, 8), end: d(2026, 12, 12) }}
        />,
      );
      expect(day(dayLabel("December 8, 2026", "range start"))).toHaveAttribute("data-range-start", "");
      expect(day(dayLabel("December 12, 2026", "range end"))).toHaveAttribute("data-range-end", "");
      expect(day(dayLabel("December 10, 2026", "in range"))).toHaveAttribute("data-in-range", "");
      expect(day(/December 7, 2026/)).not.toHaveAttribute("data-in-range");
    }, SLOW);

    it("previews the span on hover before the second click", async () => {
      const user = userEvent.setup();
      render(<Calendar {...base} mode="range" />);
      await user.click(day(/December 8, 2026/));
      await user.hover(day(/December 11, 2026/));
      expect(day(/December 10, 2026/)).toHaveAttribute("data-range-preview", "");
      expect(day(/December 12, 2026/)).not.toHaveAttribute("data-range-preview");
    }, SLOW);

    it("previews the span as the keyboard moves", async () => {
      const user = userEvent.setup();
      render(<Calendar {...base} mode="range" defaultValue={{ start: d(2026, 12, 8), end: null }} />);
      await tabToGrid(user);
      await user.keyboard("{ArrowRight}{ArrowRight}");
      expect(day(/December 9, 2026/)).toHaveAttribute("data-range-preview", "");
    }, SLOW);

    it("starts a NEW range when the second click is before the start", async () => {
      const onValueChange = vi.fn();
      const user = userEvent.setup();
      render(<Calendar {...base} mode="range" onValueChange={onValueChange} />);
      await user.click(day(/December 10, 2026/));
      await user.click(day(/December 5, 2026/));
      // Documented behaviour: restart from the earlier day rather than silently swapping ends.
      expect(onValueChange).toHaveBeenLastCalledWith({ start: d(2026, 12, 5), end: null });
    }, SLOW);

    it("a third click starts a new range", async () => {
      const onValueChange = vi.fn();
      const user = userEvent.setup();
      render(<Calendar {...base} mode="range" />);
      await user.click(day(/December 8, 2026/));
      await user.click(day(/December 12, 2026/));
      render(<Calendar {...base} mode="range" defaultValue={{ start: d(2026, 12, 8), end: d(2026, 12, 12) }} onValueChange={onValueChange} />);
      const grids = screen.getAllByRole("grid");
      const second = must(grids[1]);
      await user.click(within(second).getByRole("button", { name: /December 20, 2026/ }));
      expect(onValueChange).toHaveBeenLastCalledWith({ start: d(2026, 12, 20), end: null });
    }, SLOW);

    it("makes a one-day range on a repeat click, unless turned off", async () => {
      const onValueChange = vi.fn();
      const user = userEvent.setup();
      const { unmount } = render(<Calendar {...base} mode="range" onValueChange={onValueChange} />);
      await user.click(day(/December 8, 2026/));
      await user.click(day(/December 8, 2026/));
      expect(onValueChange).toHaveBeenLastCalledWith({ start: DEC, end: DEC });
      unmount();

      onValueChange.mockClear();
      const user2 = userEvent.setup();
      render(
        <Calendar {...base} mode="range" allowSingleDayRange={false} onValueChange={onValueChange} />,
      );
      await user2.click(day(/December 8, 2026/));
      onValueChange.mockClear();
      await user2.click(day(/December 8, 2026/));
      expect(onValueChange).not.toHaveBeenCalled();
    }, SLOW);

    it("rejects a span shorter than minRangeLength or longer than maxRangeLength", async () => {
      const onValueChange = vi.fn();
      const user = userEvent.setup();
      render(
        <Calendar
          {...base}
          mode="range"
          minRangeLength={3}
          maxRangeLength={5}
          onValueChange={onValueChange}
        />,
      );
      await user.click(day(/December 8, 2026/));
      onValueChange.mockClear();

      await user.click(day(/December 9, 2026/)); // 2 days: too short
      expect(onValueChange).not.toHaveBeenCalled();
      await user.click(day(/December 20, 2026/)); // 13 days: too long
      expect(onValueChange).not.toHaveBeenCalled();
      await user.click(day(/December 11, 2026/)); // 4 days: allowed
      expect(onValueChange).toHaveBeenLastCalledWith({
        start: d(2026, 12, 8),
        end: d(2026, 12, 11),
      });
    }, SLOW);

    it("refuses a range that would span an unavailable day", async () => {
      const onValueChange = vi.fn();
      const user = userEvent.setup();
      render(
        <Calendar
          {...base}
          mode="range"
          isDateUnavailable={(date) => date.day === 10}
          onValueChange={onValueChange}
        />,
      );
      await user.click(day(/December 8, 2026/));
      onValueChange.mockClear();
      await user.click(day(/December 12, 2026/)); // would contain the 10th
      expect(onValueChange).not.toHaveBeenCalled();
      await user.click(day(/December 9, 2026/)); // stops before it
      expect(onValueChange).toHaveBeenLastCalledWith({
        start: d(2026, 12, 8),
        end: d(2026, 12, 9),
      });
    }, SLOW);
  });
});

describe("Calendar visible month", () => {
  it("is controllable separately from the value", async () => {
    const onMonthChange = vi.fn();
    const user = userEvent.setup();
    render(
      <Calendar
        locale="en-US"
        month={d(2026, 12, 1)}
        onMonthChange={onMonthChange}
        defaultValue={d(2026, 3, 5)}
      />,
    );
    expect(screen.getByText("December 2026")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Next month" }));
    expect(onMonthChange).toHaveBeenCalledWith(d(2027, 1, 1));
    // Controlled: the display does not move on its own.
    expect(screen.getByText("December 2026")).toBeInTheDocument();
  }, SLOW);

  it("opens on the selected value's month, else today", () => {
    const { unmount } = render(<Calendar locale="en-US" defaultValue={d(2025, 4, 9)} />);
    expect(screen.getByText("April 2025")).toBeInTheDocument();
    unmount();
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-08T12:00:00Z"));
    try {
      render(<Calendar locale="en-US" timeZone="UTC" />);
      expect(screen.getByText("December 2026")).toBeInTheDocument();
    } finally {
      vi.useRealTimers();
    }
  });

  it("clamps the initial month into min/max", () => {
    render(<Calendar locale="en-US" defaultValue={d(2020, 1, 1)} minDate={d(2026, 6, 1)} />);
    expect(screen.getByText("June 2026")).toBeInTheDocument();
  });

  it("renders several months side by side", () => {
    render(<Calendar {...base} numberOfMonths={2} />);
    expect(screen.getAllByRole("grid")).toHaveLength(2);
    expect(screen.getByText(/December 2026 – January 2027/)).toBeInTheDocument();
  });
});

describe("Calendar month and year pickers", () => {
  it("opens the month picker from the heading and selects a month", async () => {
    const user = userEvent.setup();
    render(<Calendar {...base} />);
    await user.click(screen.getByRole("button", { name: /December 2026, change month/ }));
    const picker = slot("calendar-month-picker");
    expect(within(picker).getAllByRole("button")).toHaveLength(12);
    await user.click(within(picker).getByRole("button", { name: "March" }));
    expect(screen.getByText("March 2026")).toBeInTheDocument();
  }, SLOW);

  it("goes month picker → year picker → back down", async () => {
    const user = userEvent.setup();
    render(<Calendar {...base} />);
    await user.click(screen.getByRole("button", { name: /change month/ }));
    await user.click(screen.getByRole("button", { name: /change year/ }));
    const picker = slot("calendar-year-picker");
    // A page is 12 years aligned to a multiple of 12: 2026 sits on the 2016-2027 page.
    expect(within(picker).getAllByRole("button")).toHaveLength(12);
    expect(within(picker).getByRole("button", { name: "2016" })).toBeInTheDocument();
    await user.click(within(picker).getByRole("button", { name: "2024" }));
    // Selecting a year drops back to the month picker.
    expect(slot("calendar-month-picker")).toBeInTheDocument();
  }, SLOW);

  it("Escape goes up a level and does NOT reach a parent overlay", async () => {
    const onParentEscape = vi.fn();
    const user = userEvent.setup();
    render(
      <div
        onKeyDown={(event) => {
          if (event.key === "Escape") onParentEscape();
        }}
      >
        <Calendar {...base} />
      </div>,
    );
    await user.click(screen.getByRole("button", { name: /change month/ }));
    expect(slot("calendar-month-picker")).toBeInTheDocument();

    await user.keyboard("{Escape}");
    // Back to the day grid, and the parent never saw the key.
    expect(document.querySelector('[data-slot="calendar-month-picker"]')).toBeNull();
    expect(screen.getByRole("grid")).toBeInTheDocument();
    expect(onParentEscape).not.toHaveBeenCalled();
  }, SLOW);

  it("Escape on the day grid DOES bubble, so a parent popover can close", async () => {
    const onParentEscape = vi.fn();
    const user = userEvent.setup();
    render(
      <div
        onKeyDown={(event) => {
          if (event.key === "Escape") onParentEscape();
        }}
      >
        <Calendar {...base} defaultValue={DEC} />
      </div>,
    );
    await tabToGrid(user);
    await user.keyboard("{Escape}");
    expect(onParentEscape).toHaveBeenCalled();
  }, SLOW);

  it("disables months and years outside min/max", async () => {
    const user = userEvent.setup();
    render(<Calendar {...base} minDate={d(2026, 6, 1)} maxDate={d(2026, 12, 31)} />);
    await user.click(screen.getByRole("button", { name: /change month/ }));
    expect(screen.getByRole("button", { name: "January" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "July" })).not.toBeDisabled();
  }, SLOW);
});

describe("Calendar forms", () => {
  function formData(form: HTMLFormElement) {
    return [...new FormData(form).entries()];
  }

  it("submits a single ISO date", async () => {
    const user = userEvent.setup();
    render(
      <form data-testid="form">
        <Calendar {...base} name="due" />
      </form>,
    );
    const form = screen.getByTestId("form") as HTMLFormElement;
    expect(formData(form)).toEqual([["due", ""]]);
    await user.click(day(/December 10, 2026/));
    expect(formData(form)).toEqual([["due", "2026-12-10"]]);
  }, SLOW);

  it("submits one input per value in multiple mode", async () => {
    const user = userEvent.setup();
    render(
      <form data-testid="form">
        <Calendar {...base} mode="multiple" name="days" />
      </form>,
    );
    const form = screen.getByTestId("form") as HTMLFormElement;
    await user.click(day(/December 8, 2026/));
    await user.click(day(/December 10, 2026/));
    expect(formData(form)).toEqual([
      ["days", "2026-12-08"],
      ["days", "2026-12-10"],
    ]);
  }, SLOW);

  it("submits start and end in range mode", async () => {
    const user = userEvent.setup();
    render(
      <form data-testid="form">
        <Calendar {...base} mode="range" name="stay" />
      </form>,
    );
    const form = screen.getByTestId("form") as HTMLFormElement;
    await user.click(day(/December 8, 2026/));
    await user.click(day(/December 12, 2026/));
    expect(formData(form)).toEqual([
      ["stay[start]", "2026-12-08"],
      ["stay[end]", "2026-12-12"],
    ]);
  }, SLOW);

  it("honours custom range input names", async () => {
    const user = userEvent.setup();
    render(
      <form data-testid="form">
        <Calendar {...base} mode="range" name="stay" startName="checkIn" endName="checkOut" />
      </form>,
    );
    const form = screen.getByTestId("form") as HTMLFormElement;
    await user.click(day(/December 8, 2026/));
    expect(formData(form)).toEqual([
      ["checkIn", "2026-12-08"],
      ["checkOut", ""],
    ]);
  }, SLOW);

  it("renders no hidden inputs without a name", () => {
    render(<Calendar {...base} />);
    expect(document.querySelector('[data-slot="calendar-input"]')).toBeNull();
  });
});

describe("Calendar custom rendering", () => {
  it("renderDay replaces the contents without breaking the label or hit area", () => {
    render(
      <Calendar
        {...base}
        // Keyed by the full ISO date: a fixed-weeks grid also contains a January 8.
        renderDay={(state) => <span data-testid={`cell-${toISODate(state.date)}`}>·</span>}
        dayDescription={(state) =>
          toISODate(state.date) === "2026-12-08" ? "3 events" : undefined
        }
      />,
    );
    expect(screen.getByTestId("cell-2026-12-08")).toBeInTheDocument();
    // The accessible name still carries the full date plus the custom description.
    const button = day(dayLabel("^Tuesday, December 8, 2026", "3 events$"));
    expect(button).toHaveAttribute("data-slot", "calendar-day");
  });

  it("passes the full state to renderDay", () => {
    const seen: string[] = [];
    render(
      <Calendar
        {...base}
        defaultValue={DEC}
        renderDay={(state) => {
          if (state.selected) seen.push(`selected:${toISODate(state.date)}`);
          if (state.outsideMonth) seen.push(`outside:${toISODate(state.date)}`);
          return <span>{state.date.day}</span>;
        }}
      />,
    );
    expect(seen).toContain("selected:2026-12-08");
    expect(seen).toContain("outside:2026-11-29");
  });
});

describe("Calendar data attributes", () => {
  it("exposes every documented state attribute", () => {
    render(
      <Calendar
        {...base}
        mode="range"
        defaultValue={{ start: d(2026, 12, 8), end: d(2026, 12, 12) }}
        isDateDisabled={(date) => date.day === 20}
        isDateUnavailable={(date) => date.day === 21}
      />,
    );
    expect(day(dayLabel("December 8, 2026", "range start"))).toHaveAttribute("data-range-start", "");
    expect(day(dayLabel("December 12, 2026", "range end"))).toHaveAttribute("data-range-end", "");
    expect(day(dayLabel("December 10, 2026", "in range"))).toHaveAttribute("data-in-range", "");
    expect(day(/November 29, 2026/)).toHaveAttribute("data-outside-month", "");
    expect(day(/December 20, 2026/)).toHaveAttribute("data-disabled", "");
    expect(day(/December 21, 2026/)).toHaveAttribute("data-unavailable", "");
    expect(day(/Sunday, December 6, 2026/)).toHaveAttribute("data-weekend", "");
  });

  it("applies classNames to the documented slots", () => {
    render(
      <Calendar
        {...base}
        showWeekNumbers
        classNames={{ grid: "slot-grid", day: "slot-day", header: "slot-header" }}
      />,
    );
    expect(screen.getByRole("grid")).toHaveClass("slot-grid");
    expect(slot("calendar-header")).toHaveClass("slot-header");
    expect(day(/^Tuesday, December 8, 2026$/)).toHaveClass("slot-day");
  });

  it("className is merged last on the root", () => {
    render(<Calendar {...base} className="[--calendar-day-size:3rem]" />);
    expect(slot("calendar")).toHaveClass(
      "[--calendar-day-size:3rem]",
    );
  });

  it("keeps two instances independent", async () => {
    const user = userEvent.setup();
    render(
      <>
        <div data-testid="one">
          <Calendar {...base} />
        </div>
        <div data-testid="two">
          <Calendar {...base} />
        </div>
      </>,
    );
    const first = within(screen.getByTestId("one"));
    await user.click(first.getByRole("button", { name: /December 10, 2026/ }));
    expect(first.getByRole("button", { name: dayLabel("December 10, 2026", "selected") })).toBeInTheDocument();
    // The second calendar must not have changed.
    expect(
      within(screen.getByTestId("two")).queryByRole("button", { name: /selected/ }),
    ).toBeNull();
  }, SLOW);
});

describe("RangeCalendar presets", () => {
  const fixedToday = new Date("2026-12-08T12:00:00Z");

  /**
   * These click with `fireEvent`, not `userEvent`. The presets depend on the system clock, so
   * the clock has to be faked — and `userEvent` schedules its own work on timers, which
   * deadlocks against fake timers unless every one is advanced by hand. A preset button is a
   * plain button, so a synthetic click tests exactly the same path.
   */
  it("applies a preset, computed from the faked today", () => {
    vi.useFakeTimers();
    vi.setSystemTime(fixedToday);
    try {
      const onValueChange = vi.fn();
      render(<RangeCalendar locale="en-US" timeZone="UTC" onValueChange={onValueChange} />);
      fireEvent.click(screen.getByRole("button", { name: "Last 7 days" }));
      // Inclusive of today, so seven days ending on the 8th.
      expect(onValueChange).toHaveBeenCalledWith({
        start: d(2026, 12, 2),
        end: d(2026, 12, 8),
      });
    } finally {
      vi.useRealTimers();
    }
  });

  it("computes presets in the configured time zone", () => {
    vi.useFakeTimers();
    // 23:30 UTC is already the 9th in Kiritimati but still the 8th in UTC.
    vi.setSystemTime(new Date("2026-12-08T23:30:00Z"));
    try {
      const onValueChange = vi.fn();
      const { unmount } = render(
        <RangeCalendar locale="en-US" timeZone="Pacific/Kiritimati" onValueChange={onValueChange} />,
      );
      fireEvent.click(screen.getByRole("button", { name: "Today" }));
      expect(onValueChange).toHaveBeenCalledWith({ start: d(2026, 12, 9), end: d(2026, 12, 9) });
      unmount();

      // The same instant, a different zone, a different "today".
      const utcChange = vi.fn();
      render(<RangeCalendar locale="en-US" timeZone="UTC" onValueChange={utcChange} />);
      fireEvent.click(screen.getByRole("button", { name: "Today" }));
      expect(utcChange).toHaveBeenCalledWith({ start: d(2026, 12, 8), end: d(2026, 12, 8) });
    } finally {
      vi.useRealTimers();
    }
  });

  it("computes every preset relative to the same today", () => {
    vi.useFakeTimers();
    vi.setSystemTime(fixedToday);
    try {
      const onValueChange = vi.fn();
      render(<RangeCalendar locale="en-US" timeZone="UTC" onValueChange={onValueChange} />);

      fireEvent.click(screen.getByRole("button", { name: "Yesterday" }));
      expect(onValueChange).toHaveBeenLastCalledWith({ start: d(2026, 12, 7), end: d(2026, 12, 7) });

      fireEvent.click(screen.getByRole("button", { name: "This month" }));
      expect(onValueChange).toHaveBeenLastCalledWith({ start: d(2026, 12, 1), end: d(2026, 12, 31) });

      fireEvent.click(screen.getByRole("button", { name: "Last month" }));
      expect(onValueChange).toHaveBeenLastCalledWith({ start: d(2026, 11, 1), end: d(2026, 11, 30) });

      fireEvent.click(screen.getByRole("button", { name: "This year" }));
      expect(onValueChange).toHaveBeenLastCalledWith({ start: d(2026, 1, 1), end: d(2026, 12, 31) });
    } finally {
      vi.useRealTimers();
    }
  });

  it("disables a preset whose range falls outside min/max", () => {
    vi.useFakeTimers();
    vi.setSystemTime(fixedToday);
    try {
      render(
        <RangeCalendar locale="en-US" timeZone="UTC" minDate={d(2026, 12, 5)} />,
      );
      // Last 30 days reaches back past the minimum.
      expect(screen.getByRole("button", { name: "Last 30 days" })).toBeDisabled();
      expect(screen.getByRole("button", { name: "Today" })).not.toBeDisabled();
    } finally {
      vi.useRealTimers();
    }
  });
});

describe("MultipleCalendar", () => {
  it("counts selections and announces the maximum politely", async () => {
    const user = userEvent.setup();
    render(<MultipleCalendar locale="en-US" defaultMonth={DEC} max={2} />);
    const count = slot("calendar-count");
    expect(count).toHaveAttribute("aria-live", "polite");
    expect(count).toHaveTextContent("No dates selected");

    await user.click(day(/December 8, 2026/));
    expect(count).toHaveTextContent("1 of 2 selected");
    await user.click(day(/December 9, 2026/));
    expect(count).toHaveTextContent("2 of 2 selected (maximum reached)");
  }, SLOW);

  it("clears every selection", async () => {
    const user = userEvent.setup();
    render(<MultipleCalendar locale="en-US" defaultMonth={DEC} defaultValue={[DEC]} />);
    await user.click(screen.getByRole("button", { name: "Clear all" }));
    expect(slot("calendar-count")).toHaveTextContent(
      "No dates selected",
    );
  }, SLOW);
});

describe("Async month data", () => {
  const price = (iso: string, value: string) => ({ [iso]: { price: value } });

  it("loads a month, shows prices and marks unavailable days", async () => {
    const loadMonth = vi.fn(async () => ({
      "2026-12-10": { price: "£120" },
      "2026-12-11": { unavailable: true },
    }));
    render(<BookingCalendar locale="en-US" defaultMonth={DEC} loadMonth={loadMonth} numberOfMonths={1} />);

    await waitFor(() => {
      expect(screen.getByText("£120")).toBeInTheDocument();
    });
    expect(day(dayLabel("December 11, 2026", "unavailable"))).toBeInTheDocument();
    // The price reaches assistive tech through the accessible name, not the visual text.
    expect(day(dayLabel("December 10, 2026", "£120 per night"))).toBeInTheDocument();
  }, SLOW);

  it("prefetches the neighbouring months", async () => {
    const seen: string[] = [];
    const loadMonth = vi.fn(async (month: PlainDate) => {
      seen.push(`${month.year}-${month.month}`);
      return {};
    });
    render(<BookingCalendar locale="en-US" defaultMonth={DEC} loadMonth={loadMonth} numberOfMonths={1} />);
    await waitFor(() => {
      expect(seen).toContain("2026-12");
    });
    await waitFor(() => {
      expect(seen).toContain("2026-11");
      expect(seen).toContain("2027-1");
    });
  }, SLOW);

  it("caches a month instead of refetching it", async () => {
    const seen: PlainDate[] = [];
    const loadMonth = vi.fn(async (month: PlainDate) => {
      seen.push(month);
      return {};
    });
    const user = userEvent.setup();
    render(<BookingCalendar locale="en-US" defaultMonth={DEC} loadMonth={loadMonth} numberOfMonths={1} />);
    await waitFor(() => {
      expect(loadMonth).toHaveBeenCalled();
    });
    const callsAfterFirstLoad = loadMonth.mock.calls.length;

    await user.click(screen.getByRole("button", { name: "Next month" }));
    await user.click(screen.getByRole("button", { name: "Previous month" }));
    await waitFor(() => {
      expect(screen.getByText("December 2026")).toBeInTheDocument();
    });
    // January and February may be fetched, but December must not be fetched twice.
    const decemberCalls = seen.filter((month) => month.year === 2026 && month.month === 12);
    expect(decemberCalls).toHaveLength(1);
    expect(seen.length).toBeGreaterThanOrEqual(callsAfterFirstLoad);
  }, SLOW);

  it("ignores a slow response for a month the user has navigated away from", async () => {
    const resolvers: ((value: Record<string, unknown>) => void)[] = [];
    const loadMonth = vi.fn(
      (month: PlainDate) =>
        new Promise<Record<string, unknown>>((resolve) => {
          if (month.year === 2026 && month.month === 12) resolvers.push(resolve);
          else resolve({});
        }),
    );
    const user = userEvent.setup();
    render(<BookingCalendar locale="en-US" defaultMonth={DEC} loadMonth={loadMonth} numberOfMonths={1} />);

    await user.click(screen.getByRole("button", { name: "Next month" }));
    await waitFor(() => {
      expect(screen.getByText("January 2027")).toBeInTheDocument();
    });

    // December's response lands late, for a month that is no longer shown.
    const resolve = resolvers[0];
    if (resolve) resolve(price("2026-12-10", "£999"));

    await waitFor(() => {
      expect(screen.getByText("January 2027")).toBeInTheDocument();
    });
    // It must not have painted onto January's grid.
    expect(screen.queryByText("£999")).toBeNull();
  }, SLOW);

  it("shows an error with retry, and retrying refetches", async () => {
    let shouldFail = true;
    const loadMonth = vi.fn(async () => {
      if (shouldFail) throw new Error("Service unavailable");
      return { "2026-12-10": { price: "£80" } };
    });
    const user = userEvent.setup();
    render(<BookingCalendar locale="en-US" defaultMonth={DEC} loadMonth={loadMonth} numberOfMonths={1} />);

    await waitFor(() => {
      expect(screen.getByRole("alert")).toHaveTextContent("Service unavailable");
    });
    // The grid is still usable while the data failed.
    expect(screen.getByRole("grid")).toBeInTheDocument();

    shouldFail = false;
    await user.click(screen.getByRole("button", { name: "Retry" }));
    await waitFor(() => {
      expect(screen.getByText("£80")).toBeInTheDocument();
    });
  }, SLOW);

  it("event calendar lists the selected day's events and shows an empty state", async () => {
    const loadMonth = vi.fn(async () => ({
      "2026-12-10": [{ id: "a", title: "Standup", time: "09:00" }],
    }));
    const user = userEvent.setup();
    render(
      <EventCalendar locale="en-US" defaultMonth={DEC} defaultValue={DEC} loadMonth={loadMonth} />,
    );

    await waitFor(() => {
      expect(slot("calendar-event-empty")).toBeInTheDocument();
    });

    await user.click(day(/December 10, 2026/));
    await waitFor(() => {
      expect(screen.getByText("Standup")).toBeInTheDocument();
    });
    // The count is in the accessible name; the dots themselves are decorative.
    expect(screen.getByRole("button", { name: /December 10, 2026.*1 event/ })).toBeInTheDocument();
  }, SLOW);

  it("aborts in-flight requests on unmount", async () => {
    const signals: AbortSignal[] = [];
    const loadMonth = vi.fn(
      (_month: PlainDate, context: { signal: AbortSignal }) =>
        new Promise<Record<string, unknown>>(() => {
          signals.push(context.signal);
        }),
    );
    const { unmount } = render(
      <BookingCalendar locale="en-US" defaultMonth={DEC} loadMonth={loadMonth} numberOfMonths={1} />,
    );
    await waitFor(() => {
      expect(signals.length).toBeGreaterThan(0);
    });
    unmount();
    for (const signal of signals) expect(signal.aborted).toBe(true);
  }, SLOW);
});

describe("Calendar accessibility (axe)", () => {
  it("has no violations in single mode", async () => {
    const { container } = render(<Calendar {...base} defaultValue={DEC} />);
    await expectNoAxeViolations(container);
  }, SLOW);

  it("has no violations with week numbers and two months", async () => {
    const { container } = render(<Calendar {...base} numberOfMonths={2} showWeekNumbers />);
    await expectNoAxeViolations(container);
  }, SLOW);

  it("has no violations in range mode", async () => {
    const { container } = render(
      <Calendar {...base} mode="range" defaultValue={{ start: d(2026, 12, 8), end: d(2026, 12, 12) }} />,
    );
    await expectNoAxeViolations(container);
  }, SLOW);

  it("has no violations in multiple mode", async () => {
    const { container } = render(<MultipleCalendar locale="en-US" defaultMonth={DEC} max={3} />);
    await expectNoAxeViolations(container);
  }, SLOW);

  it("has no violations for the range calendar with presets", async () => {
    const { container } = render(<RangeCalendar locale="en-US" defaultMonth={DEC} />);
    await expectNoAxeViolations(container);
  }, SLOW);

  it("has no violations for the mini calendar", async () => {
    const { container } = render(<MiniCalendar locale="en-US" defaultMonth={DEC} />);
    await expectNoAxeViolations(container);
  }, SLOW);

  it("has no violations for the booking calendar", async () => {
    const { container } = render(
      <BookingCalendar locale="en-US" defaultMonth={DEC} numberOfMonths={1} />,
    );
    await expectNoAxeViolations(container);
  }, SLOW);

  it("has no violations for the event calendar", async () => {
    const { container } = render(<EventCalendar locale="en-US" defaultMonth={DEC} />);
    await expectNoAxeViolations(container);
  }, SLOW);

  it("has no violations in the month picker", async () => {
    const user = userEvent.setup();
    const { container } = render(<Calendar {...base} />);
    await user.click(screen.getByRole("button", { name: /change month/ }));
    await expectNoAxeViolations(container);
  }, SLOW);

  it("has no violations with disabled and unavailable days", async () => {
    const { container } = render(
      <Calendar
        {...base}
        isDateDisabled={(date) => date.day === 9}
        isDateUnavailable={(date) => date.day === 12}
        disabledDaysOfWeek={[0]}
      />,
    );
    await expectNoAxeViolations(container);
  }, SLOW);
});

describe("Calendar edge cases", () => {
  it("falls back for a non-finite numberOfMonths instead of rendering NaN months", () => {
    render(<Calendar {...base} numberOfMonths={Number.NaN} />);
    expect(screen.getAllByRole("grid")).toHaveLength(1);
  });

  it("clamps an absurd numberOfMonths", () => {
    render(<Calendar {...base} numberOfMonths={9999} />);
    expect(screen.getAllByRole("grid").length).toBeLessThanOrEqual(12);
  });

  it("handles a February with no outside days needed", () => {
    // February 2026 starts on a Sunday: with a Sunday week start and fixedWeeks off the
    // grid is exactly four rows of real days.
    render(<Calendar locale="en-US" defaultMonth={d(2026, 2, 1)} fixedWeeks={false} />);
    expect(screen.getAllByRole("gridcell")).toHaveLength(28);
  });

  it("renders a leap day", () => {
    render(<Calendar locale="en-US" defaultMonth={d(2024, 2, 1)} />);
    expect(day(/February 29, 2024/)).toBeInTheDocument();
  });

  it("survives a range whose ends arrive reversed", () => {
    render(
      <Calendar
        {...base}
        mode="range"
        value={{ start: d(2026, 12, 12), end: d(2026, 12, 8) }}
      />,
    );
    // Normalized rather than rendered as an empty or inverted band.
    expect(day(dayLabel("December 8, 2026", "range start"))).toBeInTheDocument();
    expect(day(dayLabel("December 12, 2026", "range end"))).toBeInTheDocument();
  });

  it("accepts a controlled range of null", () => {
    const value: CalendarRange | null = null;
    render(<Calendar {...base} mode="range" value={value} />);
    expect(screen.getByRole("grid")).toBeInTheDocument();
  });
});
