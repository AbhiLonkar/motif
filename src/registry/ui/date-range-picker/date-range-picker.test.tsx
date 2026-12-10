import * as React from "react";
import { describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expectNoAxeViolations } from "@/test/axe";
import { must } from "@/test/must";
import type { PlainDate } from "@/lib/date";
import { Calendar } from "@/registry/ui/calendar";
import { DateField } from "@/registry/ui/date-field";
import {
  DateRangePicker,
  DateRangePickerCalendar,
  DateRangePickerContent,
  DateRangePickerField,
  DateRangePickerFooter,
  DateRangePickerPresets,
  DateRangePickerTrigger,
  formatRange,
  type DateRangePickerProps,
} from "./date-range-picker";
import { previousPeriod } from "./analytics-range-picker";
import { bookingConstraints, nightsToRangeLength } from "./booking-range-picker";

function RangePicker({
  triggerProps,
  presets,
  footerProps,
  ...props
}: DateRangePickerProps & {
  triggerProps?: React.ComponentProps<typeof DateRangePickerTrigger>;
  footerProps?: React.ComponentProps<typeof DateRangePickerFooter>;
  presets?: boolean;
}) {
  return (
    <DateRangePicker locale="en-US" numberOfMonths={1} {...props}>
      <DateRangePickerField>{(fieldProps) => <DateField {...fieldProps} />}</DateRangePickerField>
      <DateRangePickerTrigger {...triggerProps} />
      <DateRangePickerContent>
        {presets && <DateRangePickerPresets />}
        <DateRangePickerCalendar>
          {(calendarProps) => <Calendar {...calendarProps} />}
        </DateRangePickerCalendar>
        <DateRangePickerFooter {...footerProps} />
      </DateRangePickerContent>
    </DateRangePicker>
  );
}

const DEC_1: PlainDate = { year: 2026, month: 12, day: 1 };
const DEC_8: PlainDate = { year: 2026, month: 12, day: 8 };

function startField() {
  return screen.getAllByRole("spinbutton").filter((n) => n.getAttribute("data-segment") === "month");
}

function trigger() {
  return screen.getByRole("button", { name: /choose date range/i });
}

describe("DateRangePicker fields", () => {
  it("labels both ends inside one group", () => {
    render(<RangePicker />);
    expect(screen.getByRole("group", { name: "Choose a date range" })).toBeInTheDocument();
    expect(screen.getByRole("group", { name: "Start date" })).toBeInTheDocument();
    expect(screen.getByRole("group", { name: "End date" })).toBeInTheDocument();
  });

  it("moves focus to the end field once the start date is complete", async () => {
    const user = userEvent.setup();
    render(<RangePicker />);
    const months = startField();
    await user.click(must(months[0]));
    await user.keyboard("12");
    await user.keyboard("01");
    await user.keyboard("2026");

    // The end field's first segment now has focus.
    await waitFor(() => {
      const active = document.activeElement;
      expect(active).toHaveAttribute("data-slot", "date-field-segment");
      const endGroup = screen.getByRole("group", { name: "End date" });
      expect(endGroup.contains(active)).toBe(true);
    });
  });

  it("does not auto-advance when turned off", async () => {
    const user = userEvent.setup();
    render(<RangePicker autoAdvance={false} />);
    const months = startField();
    await user.click(must(months[0]));
    await user.keyboard("12");
    await user.keyboard("01");
    await user.keyboard("2026");
    const startGroup = screen.getByRole("group", { name: "Start date" });
    expect(startGroup.contains(document.activeElement)).toBe(true);
  });
});

describe("DateRangePicker validation", () => {
  it("reports an end before the start", async () => {
    const onValidationChange = vi.fn();
    render(
      <RangePicker
        value={{ start: DEC_8, end: DEC_1 }}
        onValidationChange={onValidationChange}
      />,
    );
    await waitFor(() =>
      expect(onValidationChange).toHaveBeenLastCalledWith(
        expect.objectContaining({ endBeforeStart: true }),
      ),
    );
  });

  it("swaps the ends instead when asked to", async () => {
    const user = userEvent.setup();
    const onPartialChange = vi.fn();
    render(
      <RangePicker
        onEndBeforeStart="swap"
        draft={false}
        onPartialChange={onPartialChange}
        defaultValue={{ start: DEC_8, end: null }}
      />,
    );
    // Click an earlier day in the calendar: the pair is normalized rather than flagged.
    await user.click(trigger());
    await user.click(await screen.findByRole("button", { name: /December 1, 2026/ }));
    await user.click(await screen.findByRole("button", { name: /December 4, 2026/ }));

    const last = must(onPartialChange.mock.calls.at(-1)?.[0]) as {
      start: PlainDate | null;
      end: PlainDate | null;
    };
    // Whatever order they were clicked in, start is never after end.
    expect(last.start).toEqual(DEC_1);
    expect(last.end).toEqual({ year: 2026, month: 12, day: 4 });
  });

  it("enforces a minimum length", async () => {
    const onValidationChange = vi.fn();
    render(
      <RangePicker
        value={{ start: DEC_1, end: { year: 2026, month: 12, day: 2 } }}
        minRangeLength={5}
        onValidationChange={onValidationChange}
      />,
    );
    await waitFor(() =>
      expect(onValidationChange).toHaveBeenLastCalledWith(
        expect.objectContaining({ tooShort: true }),
      ),
    );
  });

  it("enforces a maximum length", async () => {
    const onValidationChange = vi.fn();
    render(
      <RangePicker
        value={{ start: DEC_1, end: { year: 2026, month: 12, day: 20 } }}
        maxRangeLength={7}
        onValidationChange={onValidationChange}
      />,
    );
    await waitFor(() =>
      expect(onValidationChange).toHaveBeenLastCalledWith(
        expect.objectContaining({ tooLong: true }),
      ),
    );
  });

  it("rejects a range crossing an unavailable day", async () => {
    const onValidationChange = vi.fn();
    render(
      <RangePicker
        value={{ start: DEC_1, end: DEC_8 }}
        isDateUnavailable={(date) => date.day === 4}
        onValidationChange={onValidationChange}
      />,
    );
    await waitFor(() =>
      expect(onValidationChange).toHaveBeenLastCalledWith(
        expect.objectContaining({ crossesUnavailable: true }),
      ),
    );
  });

  it("never flags a half-finished range", async () => {
    const onValidationChange = vi.fn();
    // An invalid complete range first, so there is an error to clear.
    const { rerender } = render(
      <RangePicker
        value={{ start: DEC_8, end: DEC_1 }}
        onValidationChange={onValidationChange}
      />,
    );
    await waitFor(() =>
      expect(onValidationChange).toHaveBeenLastCalledWith(
        expect.objectContaining({ endBeforeStart: true }),
      ),
    );

    // Clearing the end date must drop the error: a half-finished range says nothing wrong yet.
    rerender(
      <RangePicker
        value={{ start: DEC_8, end: null }}
        onValidationChange={onValidationChange}
      />,
    );
    await waitFor(() =>
      expect(onValidationChange).toHaveBeenLastCalledWith(
        expect.objectContaining({ error: null, endBeforeStart: false }),
      ),
    );
  });
});

describe("DateRangePicker draft mode", () => {
  it("is on by default and commits only on Apply", async () => {
    const user = userEvent.setup();
    const onValueChange = vi.fn();
    render(<RangePicker onValueChange={onValueChange} />);
    await user.click(trigger());
    await user.click(await screen.findByRole("button", { name: /December 1, 2026/ }));
    await user.click(screen.getByRole("button", { name: /December 8, 2026/ }));

    expect(onValueChange).not.toHaveBeenCalled();
    await user.click(screen.getByRole("button", { name: "Apply" }));
    expect(onValueChange).toHaveBeenCalledWith({ start: DEC_1, end: DEC_8 });
  });

  it("blocks Apply while the range is invalid", async () => {
    const user = userEvent.setup();
    render(<RangePicker minRangeLength={10} />);
    await user.click(trigger());
    await user.click(await screen.findByRole("button", { name: /December 1, 2026/ }));
    await user.click(screen.getByRole("button", { name: /December 2, 2026/ }));
    expect(screen.getByRole("button", { name: "Apply" })).toBeDisabled();
  });

  it("blocks Apply while the range is incomplete", async () => {
    const user = userEvent.setup();
    render(<RangePicker />);
    await user.click(trigger());
    await user.click(await screen.findByRole("button", { name: /December 1, 2026/ }));
    expect(screen.getByRole("button", { name: "Apply" })).toBeDisabled();
  });
});

describe("DateRangePicker callbacks", () => {
  it("fires onPartialChange for a half-finished range but not onValueChange", async () => {
    const user = userEvent.setup();
    const onValueChange = vi.fn();
    const onPartialChange = vi.fn();
    render(
      <RangePicker
        draft={false}
        onValueChange={onValueChange}
        onPartialChange={onPartialChange}
      />,
    );
    await user.click(trigger());
    await user.click(await screen.findByRole("button", { name: /December 1, 2026/ }));

    expect(onPartialChange).toHaveBeenCalledWith({ start: DEC_1, end: null });
    expect(onValueChange).toHaveBeenLastCalledWith({ start: DEC_1, end: null });
  });
});

describe("DateRangePicker trigger and formatting", () => {
  it("formats the range on the button with formatRange", () => {
    render(
      <RangePicker
        value={{ start: DEC_1, end: DEC_8 }}
        triggerProps={{ showLabel: true }}
      />,
    );
    // Intl collapses the shared month and year: "Dec 1 – 8, 2026". Intl uses non-breaking
    // spaces and an en dash, which Testing Library normalizes differently, so both sides are
    // compared with whitespace flattened.
    const expected = flattenSpace(formatRange(DEC_1, DEC_8, "en-US"));
    expect(
      screen.getByText((_, element) => flattenSpace(element?.textContent ?? "") === expected, {
        selector: "span",
      }),
    ).toBeInTheDocument();
  });

  it("names the trigger with the full spoken range", () => {
    render(<RangePicker value={{ start: DEC_1, end: DEC_8 }} />);
    expect(trigger()).toHaveAccessibleName(
      /December 1, 2026 – .*December 8, 2026/,
    );
  });
});

describe("DateRangePicker forms", () => {
  it("submits both ends under name.start / name.end", async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn((event: React.FormEvent<HTMLFormElement>) => event.preventDefault());
    render(
      <form onSubmit={onSubmit}>
        <RangePicker value={{ start: DEC_1, end: DEC_8 }} name="stay" />
        <button type="submit">go</button>
      </form>,
    );
    await user.click(screen.getByRole("button", { name: "go" }));
    const form = must(onSubmit.mock.calls[0]?.[0].target as HTMLFormElement);
    const data = new FormData(form);
    expect(data.get("stay.start")).toBe("2026-12-01");
    expect(data.get("stay.end")).toBe("2026-12-08");
  });

  it("honours custom input names", async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn((event: React.FormEvent<HTMLFormElement>) => event.preventDefault());
    render(
      <form onSubmit={onSubmit}>
        <RangePicker value={{ start: DEC_1, end: DEC_8 }} startName="from" endName="to" />
        <button type="submit">go</button>
      </form>,
    );
    await user.click(screen.getByRole("button", { name: "go" }));
    const form = must(onSubmit.mock.calls[0]?.[0].target as HTMLFormElement);
    expect(new FormData(form).get("from")).toBe("2026-12-01");
    expect(new FormData(form).get("to")).toBe("2026-12-08");
  });
});

describe("DateRangePicker accessibility", () => {
  it("has no axe violations while open", async () => {
    const user = userEvent.setup();
    const { container } = render(
      <RangePicker value={{ start: DEC_1, end: DEC_8 }} presets />,
    );
    await user.click(trigger());
    await waitFor(() => expect(screen.getByRole("dialog")).toBeInTheDocument());
    await expectNoAxeViolations(container);
  });

  it("returns focus to the trigger on Escape", async () => {
    const user = userEvent.setup();
    render(<RangePicker />);
    await user.click(trigger());
    await waitFor(() => expect(screen.getByRole("dialog")).toBeInTheDocument());
    await user.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(trigger()).toHaveFocus();
  });
});

describe("range helpers", () => {
  it("derives the previous period as the same length immediately before", () => {
    expect(previousPeriod({ start: DEC_1, end: { year: 2026, month: 12, day: 7 } })).toEqual({
      start: { year: 2026, month: 11, day: 24 },
      end: { year: 2026, month: 11, day: 30 },
    });
  });

  it("returns null for an incomplete range", () => {
    expect(previousPeriod({ start: DEC_1, end: null })).toBeNull();
  });

  it("converts nights to the day-counted range length", () => {
    // 3rd to 5th is 2 nights but a 3-day span.
    expect(nightsToRangeLength(2)).toBe(3);
    expect(bookingConstraints(2, 14)).toEqual({ minRangeLength: 3, maxRangeLength: 15 });
    expect(bookingConstraints()).toEqual({
      minRangeLength: undefined,
      maxRangeLength: undefined,
    });
  });
});

/** Collapses every kind of whitespace, so Intl's non-breaking spaces compare equal to plain ones. */
function flattenSpace(value: string): string {
  return value.replace(/\s+/gu, " ").trim();
}
