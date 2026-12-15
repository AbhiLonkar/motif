import * as React from "react";
import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expectNoAxeViolations } from "@/test/axe";
import { must } from "@/test/must";
import type { PlainDateTime } from "@/lib/datetime";
import { DateTimeField } from "./date-time-field";

function dt(
  year: number,
  month: number,
  day: number,
  hour = 0,
  minute = 0,
  second = 0,
): PlainDateTime {
  return { year, month, day, hour, minute, second, millisecond: 0 };
}

function segments() {
  return screen.getAllByRole("spinbutton");
}

function segment(name: RegExp | string) {
  return screen.getByRole("spinbutton", { name });
}

function order() {
  return segments().map((node) => node.getAttribute("data-segment"));
}

describe("DateTimeField segment order", () => {
  it("puts the date half then the time half, in the locale's own order", () => {
    const { unmount } = render(<DateTimeField aria-label="When" locale="en-US" />);
    expect(order()).toEqual(["month", "day", "year", "hour", "minute", "dayPeriod"]);
    unmount();

    render(<DateTimeField aria-label="When" locale="en-GB" />);
    expect(order()).toEqual(["day", "month", "year", "hour", "minute"]);
  });

  it("adds seconds at second granularity", () => {
    render(<DateTimeField aria-label="When" locale="en-GB" granularity="second" />);
    expect(order()).toEqual(["day", "month", "year", "hour", "minute", "second"]);
  });

  it("is one group with one tab stop", async () => {
    const user = userEvent.setup();
    render(
      <>
        <button type="button">before</button>
        <DateTimeField aria-label="When" locale="en-GB" />
        <button type="button">after</button>
      </>,
    );
    await user.click(screen.getByRole("button", { name: "before" }));
    await user.tab();
    expect(segment("Day")).toHaveFocus();
    await user.tab();
    expect(screen.getByRole("button", { name: "after" })).toHaveFocus();
  });

  it("has no axe violations", async () => {
    const { container } = render(
      <DateTimeField
        aria-label="When"
        locale="en-US"
        clearable
        defaultValue={dt(2026, 12, 8, 14, 30)}
      />,
    );
    await expectNoAxeViolations(container);
  });
});

describe("DateTimeField keyboard", () => {
  it("runs â†/â†’ straight from the date half into the time half", async () => {
    const user = userEvent.setup();
    render(<DateTimeField aria-label="When" locale="en-GB" />);
    await user.click(segment("Year"));
    await user.keyboard("{ArrowRight}");
    expect(segment("Hour")).toHaveFocus();
    await user.keyboard("{ArrowLeft}");
    expect(segment("Year")).toHaveFocus();
  });

  it("dispatches arrows to the right engine per segment", async () => {
    const user = userEvent.setup();
    render(<DateTimeField aria-label="When" locale="en-GB" defaultValue={dt(2026, 1, 31, 9, 59)} />);
    // Date engine: the month's length clamps the day.
    await user.click(segment("Month"));
    await user.keyboard("{ArrowUp}");
    expect(segment("Month")).toHaveAttribute("aria-valuenow", "2");
    expect(segment("Day")).toHaveAttribute("aria-valuenow", "28");

    // Time engine: the minute wraps without carrying.
    await user.click(segment("Minute"));
    await user.keyboard("{ArrowUp}");
    expect(segment("Minute")).toHaveAttribute("aria-valuenow", "0");
    expect(segment("Hour")).toHaveAttribute("aria-valuenow", "9");
  });

  it("types a complete date-time through both halves", async () => {
    const user = userEvent.setup();
    const onValueChange = vi.fn();
    render(<DateTimeField aria-label="When" locale="en-GB" onValueChange={onValueChange} />);
    await user.click(segment("Day"));
    await user.keyboard("08");
    await user.keyboard("12");
    await user.keyboard("2026");
    // The date alone is not a value.
    expect(onValueChange).not.toHaveBeenCalled();
    await user.keyboard("14");
    await user.keyboard("30");
    expect(onValueChange).toHaveBeenLastCalledWith(dt(2026, 12, 8, 14, 30));
  });

  it("takes a day-period letter in the time half", async () => {
    const user = userEvent.setup();
    const onValueChange = vi.fn();
    render(
      <DateTimeField
        aria-label="When"
        locale="en-US"
        defaultValue={dt(2026, 12, 8, 9, 0)}
        onValueChange={onValueChange}
      />,
    );
    await user.click(segment("AM/PM"));
    await user.keyboard("p");
    expect(onValueChange).toHaveBeenLastCalledWith(dt(2026, 12, 8, 21, 0));
  });
});

describe("DateTimeField value", () => {
  it("expands a two-digit year on blur, like DateField", async () => {
    const user = userEvent.setup();
    const onValueChange = vi.fn();
    render(
      <>
        <DateTimeField aria-label="When" locale="en-GB" onValueChange={onValueChange} />
        <button type="button">out</button>
      </>,
    );
    await user.click(segment("Day"));
    await user.keyboard("08");
    await user.keyboard("12");
    // The year never auto-advances before four digits: 2, 20 and 202 are all legitimate
    // prefixes, so a 2-digit year is finished by moving on, and expanded on blur.
    await user.keyboard("95");
    await user.keyboard("{ArrowRight}");
    await user.keyboard("14");
    await user.keyboard("30");
    await user.click(screen.getByRole("button", { name: "out" }));
    expect(onValueChange).toHaveBeenLastCalledWith(dt(1995, 12, 8, 14, 30));
  });

  it("flags an impossible date", async () => {
    const user = userEvent.setup();
    const onValidationChange = vi.fn();
    render(
      <DateTimeField
        aria-label="When"
        locale="en-GB"
        onValidationChange={onValidationChange}
      />,
    );
    await user.click(segment("Day"));
    await user.keyboard("30");
    await user.keyboard("02");
    await user.keyboard("2026");
    await user.keyboard("14");
    await user.keyboard("30");
    expect(onValidationChange).toHaveBeenLastCalledWith(
      expect.objectContaining({ invalidDate: true }),
    );
  });

  it("reports a value outside min / max", async () => {
    const user = userEvent.setup();
    const onValidationChange = vi.fn();
    render(
      <DateTimeField
        aria-label="When"
        locale="en-GB"
        minDateTime={dt(2026, 12, 8, 9, 0)}
        onValidationChange={onValidationChange}
      />,
    );
    await user.click(segment("Day"));
    await user.keyboard("08");
    await user.keyboard("12");
    await user.keyboard("2026");
    await user.keyboard("08");
    await user.keyboard("00");
    expect(onValidationChange).toHaveBeenLastCalledWith(
      expect.objectContaining({ outOfRange: true }),
    );
  });

  it("reports a time off the step grid", async () => {
    const user = userEvent.setup();
    const onValidationChange = vi.fn();
    render(
      <DateTimeField
        aria-label="When"
        locale="en-GB"
        step={30}
        onValidationChange={onValidationChange}
      />,
    );
    await user.click(segment("Day"));
    await user.keyboard("08");
    await user.keyboard("12");
    await user.keyboard("2026");
    await user.keyboard("14");
    await user.keyboard("20");
    expect(onValidationChange).toHaveBeenLastCalledWith(
      expect.objectContaining({ offStep: true }),
    );
  });
});

describe("DateTimeField paste", () => {
  it("fills both halves from one ISO string", async () => {
    const user = userEvent.setup();
    const onValueChange = vi.fn();
    render(<DateTimeField aria-label="When" locale="en-GB" onValueChange={onValueChange} />);
    await user.click(segment("Day"));
    await user.paste("2026-12-08T14:30");
    expect(onValueChange).toHaveBeenLastCalledWith(dt(2026, 12, 8, 14, 30));
  });

  it("fills both halves from locale text", async () => {
    const user = userEvent.setup();
    const onValueChange = vi.fn();
    render(<DateTimeField aria-label="When" locale="en-US" onValueChange={onValueChange} />);
    await user.click(segment("Month"));
    await user.paste("Dec 8, 2026 2:30 PM");
    expect(onValueChange).toHaveBeenLastCalledWith(dt(2026, 12, 8, 14, 30));
  });

  it("announces a paste it cannot read", async () => {
    const user = userEvent.setup();
    const onValueChange = vi.fn();
    render(<DateTimeField aria-label="When" locale="en-GB" onValueChange={onValueChange} />);
    await user.click(segment("Day"));
    await user.paste("nonsense");
    expect(onValueChange).not.toHaveBeenCalled();
    expect(screen.getByRole("status")).toHaveTextContent("Could not read that date and time.");
  });
});

describe("DateTimeField controlled / uncontrolled / states", () => {
  it("shows a controlled value and does not change until the prop does", async () => {
    const user = userEvent.setup();
    const onValueChange = vi.fn();
    render(
      <DateTimeField
        aria-label="When"
        locale="en-GB"
        value={dt(2026, 12, 8, 14, 30)}
        onValueChange={onValueChange}
      />,
    );
    expect(segment("Minute")).toHaveAttribute("aria-valuenow", "30");
    await user.click(segment("Minute"));
    await user.keyboard("{ArrowUp}");
    expect(onValueChange).toHaveBeenCalledWith(dt(2026, 12, 8, 14, 31));
    expect(segment("Minute")).toHaveAttribute("aria-valuenow", "30");
  });

  it("updates on its own when uncontrolled", async () => {
    const user = userEvent.setup();
    render(
      <DateTimeField aria-label="When" locale="en-GB" defaultValue={dt(2026, 12, 8, 14, 30)} />,
    );
    await user.click(segment("Minute"));
    await user.keyboard("{ArrowUp}");
    expect(segment("Minute")).toHaveAttribute("aria-valuenow", "31");
  });

  it("does not change while readOnly and is unreachable when disabled", async () => {
    const user = userEvent.setup();
    const onValueChange = vi.fn();
    const { unmount } = render(
      <DateTimeField
        aria-label="When"
        locale="en-GB"
        readOnly
        defaultValue={dt(2026, 12, 8, 14, 30)}
        onValueChange={onValueChange}
      />,
    );
    await user.click(segment("Minute"));
    await user.keyboard("{ArrowUp}");
    expect(onValueChange).not.toHaveBeenCalled();
    unmount();

    render(
      <>
        <DateTimeField aria-label="When" locale="en-GB" disabled />
        <button type="button">after</button>
      </>,
    );
    await user.tab();
    expect(screen.getByRole("button", { name: "after" })).toHaveFocus();
  });

  it("clears with the clear button", async () => {
    const user = userEvent.setup();
    const onValueChange = vi.fn();
    render(
      <DateTimeField
        aria-label="When"
        locale="en-GB"
        clearable
        defaultValue={dt(2026, 12, 8, 14, 30)}
        onValueChange={onValueChange}
      />,
    );
    await user.click(screen.getByRole("button", { name: "Clear date and time" }));
    expect(onValueChange).toHaveBeenLastCalledWith(null);
    expect(segment("Day")).toHaveAttribute("aria-valuetext", "Empty");
  });
});

describe("DateTimeField forms", () => {
  it("submits an ISO date-time under its name", async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn((event: React.FormEvent<HTMLFormElement>) => {
      event.preventDefault();
    });
    render(
      <form onSubmit={onSubmit}>
        <DateTimeField
          aria-label="When"
          locale="en-GB"
          name="when"
          defaultValue={dt(2026, 12, 8, 14, 30)}
        />
        <button type="submit">go</button>
      </form>,
    );
    await user.click(screen.getByRole("button", { name: "go" }));
    const form = must(onSubmit.mock.calls[0]?.[0].target as HTMLFormElement);
    expect(new FormData(form).get("when")).toBe("2026-12-08T14:30");
  });
});
