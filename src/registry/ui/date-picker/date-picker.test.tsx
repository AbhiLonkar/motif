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
  DatePicker,
  DatePickerCalendar,
  DatePickerContent,
  DatePickerField,
  DatePickerFooter,
  DatePickerPresets,
  DatePickerTrigger,
  type DatePickerProps,
} from "./date-picker";

/**
 * The composition every consumer writes: the picker supplies state through render props, and the
 * real Calendar / DateField families are rendered here. This is also what proves the render-prop
 * wiring works end to end.
 */
function Picker({
  triggerProps,
  footerProps,
  presets,
  ...props
}: DatePickerProps & {
  triggerProps?: React.ComponentProps<typeof DatePickerTrigger>;
  footerProps?: React.ComponentProps<typeof DatePickerFooter>;
  presets?: boolean;
}) {
  return (
    <DatePicker locale="en-US" {...props}>
      <DatePickerField>
        {(fieldProps) => <DateField {...fieldProps} aria-label="Date" />}
      </DatePickerField>
      <DatePickerTrigger {...triggerProps} />
      <DatePickerContent>
        {presets && <DatePickerPresets />}
        <DatePickerCalendar>{(calendarProps) => <Calendar {...calendarProps} />}</DatePickerCalendar>
        <DatePickerFooter {...footerProps} />
      </DatePickerContent>
    </DatePicker>
  );
}

const DEC_8: PlainDate = { year: 2026, month: 12, day: 8 };

function trigger() {
  return screen.getByRole("button", { name: /choose date/i });
}

describe("DatePicker trigger", () => {
  it("names the current value", () => {
    render(<Picker defaultValue={DEC_8} />);
    expect(trigger()).toHaveAccessibleName(
      "Choose date, selected date is Tuesday, December 8, 2026",
    );
  });

  it("says only 'Choose date' while empty", () => {
    render(<Picker />);
    expect(trigger()).toHaveAccessibleName("Choose date");
  });

  it("reports its dialog relationship", async () => {
    const user = userEvent.setup();
    render(<Picker />);
    expect(trigger()).toHaveAttribute("aria-haspopup", "dialog");
    expect(trigger()).toHaveAttribute("aria-expanded", "false");
    await user.click(trigger());
    expect(trigger()).toHaveAttribute("aria-expanded", "true");
    expect(trigger()).toHaveAttribute("aria-controls", must(screen.getByRole("dialog").id));
  });

  it("shows the formatted date with showLabel", () => {
    render(<Picker defaultValue={DEC_8} triggerProps={{ showLabel: true }} />);
    // The visible text is abbreviated and aria-hidden; the name stays the long form.
    expect(screen.getByText("Tue, Dec 8")).toBeInTheDocument();
    expect(trigger()).toHaveAccessibleName(/Tuesday, December 8, 2026/);
  });
});

describe("DatePicker dialog", () => {
  it("opens a labelled dialog and focuses the selected day", async () => {
    const user = userEvent.setup();
    render(<Picker defaultValue={DEC_8} />);
    await user.click(trigger());

    const dialog = screen.getByRole("dialog", { name: "Choose a date" });
    expect(dialog).toBeInTheDocument();
    // Scoped to the grid: the trigger's accessible name contains the same date string.
    await waitFor(() => {
      const focused = document.activeElement;
      expect(focused).toHaveAttribute("data-slot", "calendar-day");
      expect(focused).toHaveAttribute("data-selected", "");
      expect(focused).toHaveAccessibleName(/Tuesday, December 8, 2026/);
    });
  });

  it("focuses today when nothing is selected", async () => {
    const user = userEvent.setup();
    render(<Picker />);
    await user.click(trigger());
    await waitFor(() => {
      const focused = document.activeElement;
      expect(focused).toHaveAttribute("data-slot", "calendar-day");
      expect(focused).toHaveAttribute("data-today", "");
    });
  });

  it("returns focus to the trigger on Escape", async () => {
    const user = userEvent.setup();
    render(<Picker defaultValue={DEC_8} />);
    await user.click(trigger());
    await waitFor(() => expect(screen.getByRole("dialog")).toBeInTheDocument());
    await user.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(trigger()).toHaveFocus();
  });

  it("has no axe violations while open", async () => {
    const user = userEvent.setup();
    const { container } = render(<Picker defaultValue={DEC_8} presets />);
    await user.click(trigger());
    await waitFor(() => expect(screen.getByRole("dialog")).toBeInTheDocument());
    await expectNoAxeViolations(container);
  });
});

describe("DatePicker selection", () => {
  it("closes on select by default", async () => {
    const user = userEvent.setup();
    const onValueChange = vi.fn();
    render(<Picker defaultValue={DEC_8} onValueChange={onValueChange} />);
    await user.click(trigger());
    await user.click(screen.getByRole("button", { name: /Thursday, December 10, 2026/ }));

    expect(onValueChange).toHaveBeenCalledWith({ year: 2026, month: 12, day: 10 });
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  });

  it("stays open with closeOnSelect={false}", async () => {
    const user = userEvent.setup();
    render(<Picker defaultValue={DEC_8} closeOnSelect={false} />);
    await user.click(trigger());
    await user.click(screen.getByRole("button", { name: /Thursday, December 10, 2026/ }));
    expect(screen.getByRole("dialog")).toBeInTheDocument();
  });

  it("syncs the field into the calendar", async () => {
    const user = userEvent.setup();
    render(<Picker />);
    // Type March 2027 into the field, then open: the calendar shows that month.
    await user.click(screen.getByRole("spinbutton", { name: "Month" }));
    await user.keyboard("03");
    await user.keyboard("15");
    await user.keyboard("2027");
    await user.click(trigger());
    expect(screen.getByText("March 2027")).toBeInTheDocument();
  });

  it("syncs the calendar into the field", async () => {
    const user = userEvent.setup();
    render(<Picker defaultValue={DEC_8} />);
    await user.click(trigger());
    await user.click(screen.getByRole("button", { name: /Thursday, December 10, 2026/ }));
    expect(screen.getByRole("spinbutton", { name: "Day" })).toHaveAttribute("aria-valuenow", "10");
  });
});

describe("DatePicker draft mode", () => {
  it("commits only on Apply", async () => {
    const user = userEvent.setup();
    const onValueChange = vi.fn();
    render(<Picker defaultValue={DEC_8} draft onValueChange={onValueChange} />);
    await user.click(trigger());
    await user.click(screen.getByRole("button", { name: /Thursday, December 10, 2026/ }));

    // Nothing committed yet, and the dialog is still open.
    expect(onValueChange).not.toHaveBeenCalled();
    expect(screen.getByRole("dialog")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Apply" }));
    expect(onValueChange).toHaveBeenCalledWith({ year: 2026, month: 12, day: 10 });
  });

  it("reverts on Cancel", async () => {
    const user = userEvent.setup();
    const onValueChange = vi.fn();
    render(<Picker defaultValue={DEC_8} draft onValueChange={onValueChange} />);
    await user.click(trigger());
    await user.click(screen.getByRole("button", { name: /Thursday, December 10, 2026/ }));
    await user.click(screen.getByRole("button", { name: "Cancel" }));

    expect(onValueChange).not.toHaveBeenCalled();
    expect(screen.getByRole("spinbutton", { name: "Day" })).toHaveAttribute("aria-valuenow", "8");
  });

  it("treats Escape as a cancel, not a commit", async () => {
    const user = userEvent.setup();
    const onValueChange = vi.fn();
    render(<Picker defaultValue={DEC_8} draft onValueChange={onValueChange} />);
    await user.click(trigger());
    await user.click(screen.getByRole("button", { name: /Thursday, December 10, 2026/ }));
    await user.keyboard("{Escape}");

    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(onValueChange).not.toHaveBeenCalled();
    expect(screen.getByRole("spinbutton", { name: "Day" })).toHaveAttribute("aria-valuenow", "8");
  });
});

describe("DatePicker footer", () => {
  it("Today selects today", async () => {
    const user = userEvent.setup();
    const onValueChange = vi.fn();
    render(<Picker onValueChange={onValueChange} closeOnSelect={false} />);
    await user.click(trigger());
    await user.click(screen.getByRole("button", { name: "Today" }));
    expect(onValueChange).toHaveBeenCalled();
  });

  it("disables Today when today is out of range", async () => {
    const user = userEvent.setup();
    render(<Picker minDate={{ year: 2099, month: 1, day: 1 }} />);
    await user.click(trigger());
    expect(screen.getByRole("button", { name: "Today" })).toBeDisabled();
  });

  it("Clear empties the value", async () => {
    const user = userEvent.setup();
    const onValueChange = vi.fn();
    render(<Picker defaultValue={DEC_8} onValueChange={onValueChange} closeOnSelect={false} />);
    await user.click(trigger());
    await user.click(screen.getByRole("button", { name: "Clear" }));
    expect(onValueChange).toHaveBeenLastCalledWith(null);
  });
});

describe("DatePicker presets", () => {
  it("selects a preset date", async () => {
    const user = userEvent.setup();
    const onValueChange = vi.fn();
    render(<Picker onValueChange={onValueChange} presets closeOnSelect={false} />);
    await user.click(trigger());
    await user.click(screen.getByRole("button", { name: "Tomorrow" }));
    expect(onValueChange).toHaveBeenCalled();
  });

  it("disables a preset that falls outside the allowed range", async () => {
    const user = userEvent.setup();
    render(<Picker presets maxDate={{ year: 2020, month: 1, day: 1 }} />);
    await user.click(trigger());
    expect(screen.getByRole("button", { name: "Tomorrow" })).toBeDisabled();
  });
});

describe("DatePicker forms and state", () => {
  it("submits an ISO date under its name", async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn((event: React.FormEvent<HTMLFormElement>) => event.preventDefault());
    render(
      <form onSubmit={onSubmit}>
        <Picker defaultValue={DEC_8} name="due" />
        <button type="submit">go</button>
      </form>,
    );
    await user.click(screen.getByRole("button", { name: "go" }));
    const form = must(onSubmit.mock.calls[0]?.[0].target as HTMLFormElement);
    expect(new FormData(form).get("due")).toBe("2026-12-08");
  });

  it("does not open when disabled", async () => {
    const user = userEvent.setup();
    render(<Picker disabled />);
    await user.click(trigger());
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("works controlled", async () => {
    const user = userEvent.setup();
    const onValueChange = vi.fn();
    render(<Picker value={DEC_8} onValueChange={onValueChange} />);
    await user.click(trigger());
    await user.click(screen.getByRole("button", { name: /Thursday, December 10, 2026/ }));
    expect(onValueChange).toHaveBeenCalledWith({ year: 2026, month: 12, day: 10 });
    // The prop never changed, so the field still shows the 8th.
    expect(screen.getByRole("spinbutton", { name: "Day" })).toHaveAttribute("aria-valuenow", "8");
  });
});
