import * as React from "react";
import { describe, expect, it, vi } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expectNoAxeViolations } from "@/test/axe";
import { must } from "@/test/must";
import { LocaleProvider } from "@/lib/locale";
import type { PlainDate } from "@/lib/date";
import { Field, FieldLabel } from "@/registry/ui/field";
import { DateField } from "./date-field";

/** The spinbuttons, in DOM order. */
function segments() {
  return screen.getAllByRole("spinbutton");
}

function segment(name: RegExp | string) {
  return screen.getByRole("spinbutton", { name });
}

function renderField(props: React.ComponentProps<typeof DateField> = {}) {
  return render(
    <Field>
      <FieldLabel>Departure</FieldLabel>
      <DateField aria-label="Departure" {...props} />
    </Field>,
  );
}

describe("DateField segment order", () => {
  it("follows the locale", async () => {
    const { unmount } = renderField({ locale: "en-US" });
    expect(segments().map((node) => node.getAttribute("data-segment"))).toEqual([
      "month",
      "day",
      "year",
    ]);
    unmount();

    renderField({ locale: "ja-JP" });
    expect(segments().map((node) => node.getAttribute("data-segment"))).toEqual([
      "year",
      "month",
      "day",
    ]);
  });

  it("takes the locale from a LocaleProvider without a prop", () => {
    render(
      <LocaleProvider locale="en-GB">
        <DateField aria-label="Date" />
      </LocaleProvider>,
    );
    expect(segments().map((node) => node.getAttribute("data-segment"))).toEqual([
      "day",
      "month",
      "year",
    ]);
  });

  it("lets an explicit prop beat the provider", () => {
    render(
      <LocaleProvider locale="en-GB">
        <DateField aria-label="Date" locale="ja-JP" />
      </LocaleProvider>,
    );
    expect(segments().map((node) => node.getAttribute("data-segment"))).toEqual([
      "year",
      "month",
      "day",
    ]);
  });
});

describe("DateField ARIA", () => {
  it("is a labelled group of spinbuttons with full attributes", () => {
    renderField({ locale: "en-US" });
    const group = screen.getByRole("group", { name: "Departure" });
    expect(group).toBeInTheDocument();

    const month = segment("Month");
    expect(month).toHaveAttribute("aria-valuemin", "1");
    expect(month).toHaveAttribute("aria-valuemax", "12");
    expect(month).toHaveAttribute("aria-valuetext", "Empty");
    expect(month).not.toHaveAttribute("aria-valuenow");
  });

  it("speaks the month as a name once set", async () => {
    const user = userEvent.setup();
    renderField({ locale: "en-US" });
    await user.click(segment("Month"));
    await user.keyboard("12");
    expect(segment("Month")).toHaveAttribute("aria-valuetext", "December");
    expect(segment("Month")).toHaveAttribute("aria-valuenow", "12");
  });

  it("narrows the day's maximum to the month's length", async () => {
    const user = userEvent.setup();
    renderField({ locale: "en-US" });
    await user.click(segment("Month"));
    await user.keyboard("2");
    await user.keyboard("2026");
    expect(segment("Day")).toHaveAttribute("aria-valuemax", "28");
  });

  it("sets inputMode so touch keyboards open", () => {
    renderField({ locale: "en-US" });
    for (const node of segments()) {
      expect(node).toHaveAttribute("inputmode", "numeric");
      expect(node).toHaveAttribute("contenteditable", "plaintext-only");
    }
  });

  it("has no axe violations", async () => {
    const { container } = renderField({ locale: "en-US", clearable: true, defaultValue: { year: 2026, month: 12, day: 8 } });
    await expectNoAxeViolations(container);
  });
});

describe("DateField typing", () => {
  it("auto-advances when no further digit could be valid", async () => {
    const user = userEvent.setup();
    renderField({ locale: "en-US" });
    await user.click(segment("Month"));
    await user.keyboard("3");
    // March is certain, so focus has moved on to the day.
    expect(segment("Day")).toHaveFocus();
  });

  it("waits for a second digit on an ambiguous one", async () => {
    const user = userEvent.setup();
    renderField({ locale: "en-US" });
    await user.click(segment("Month"));
    await user.keyboard("1");
    expect(segment("Month")).toHaveFocus();
    await user.keyboard("2");
    expect(segment("Day")).toHaveFocus();
    expect(segment("Month")).toHaveAttribute("aria-valuenow", "12");
  });

  it("advances on a separator key", async () => {
    const user = userEvent.setup();
    renderField({ locale: "en-US" });
    await user.click(segment("Month"));
    await user.keyboard("1/");
    expect(segment("Day")).toHaveFocus();
  });

  it("does not clamp 29 February typed before the year", async () => {
    const user = userEvent.setup();
    const onPartialChange = vi.fn();
    renderField({ locale: "en-US", onPartialChange });
    await user.click(segment("Month"));
    await user.keyboard("2");
    await user.keyboard("29");
    expect(segment("Day")).toHaveAttribute("aria-valuenow", "29");
  });

  it("fires onValueChange only on a complete valid date", async () => {
    const user = userEvent.setup();
    const onValueChange = vi.fn();
    renderField({ locale: "en-US", onValueChange });
    await user.click(segment("Month"));
    await user.keyboard("12");
    await user.keyboard("08");
    expect(onValueChange).not.toHaveBeenCalled();
    await user.keyboard("2026");
    expect(onValueChange).toHaveBeenCalledWith({ year: 2026, month: 12, day: 8 });
  });
});

describe("DateField keyboard map", () => {
  it("moves between segments with arrows and leaves with Tab", async () => {
    const user = userEvent.setup();
    render(
      <>
        <DateField aria-label="Date" locale="en-US" />
        <button type="button">after</button>
      </>,
    );
    await user.click(segment("Month"));
    await user.keyboard("{ArrowRight}");
    expect(segment("Day")).toHaveFocus();
    await user.keyboard("{ArrowRight}");
    expect(segment("Year")).toHaveFocus();
    await user.keyboard("{ArrowLeft}");
    expect(segment("Day")).toHaveFocus();

    // Tab leaves the whole field rather than stopping on the next segment.
    await user.tab();
    expect(screen.getByRole("button", { name: "after" })).toHaveFocus();
  });

  it("takes one tab stop into the field", async () => {
    const user = userEvent.setup();
    render(
      <>
        <button type="button">before</button>
        <DateField aria-label="Date" locale="en-US" />
        <button type="button">after</button>
      </>,
    );
    await user.click(screen.getByRole("button", { name: "before" }));
    await user.tab();
    expect(segment("Month")).toHaveFocus();
    await user.tab();
    expect(screen.getByRole("button", { name: "after" })).toHaveFocus();
  });

  it("increments and wraps with Up / Down", async () => {
    const user = userEvent.setup();
    renderField({ locale: "en-US" });
    await user.click(segment("Month"));
    await user.keyboard("{ArrowUp}");
    expect(segment("Month")).toHaveAttribute("aria-valuenow", "1");
    await user.keyboard("{ArrowDown}");
    expect(segment("Month")).toHaveAttribute("aria-valuenow", "12");
  });

  it("steps further with PageUp / PageDown and jumps with Home / End", async () => {
    const user = userEvent.setup();
    renderField({ locale: "en-US" });
    await user.click(segment("Month"));
    await user.keyboard("{PageUp}");
    // An empty month starts at 1, then a page step of 3.
    expect(segment("Month")).toHaveAttribute("aria-valuenow", "1");
    await user.keyboard("{PageUp}");
    expect(segment("Month")).toHaveAttribute("aria-valuenow", "4");
    await user.keyboard("{Home}");
    expect(segment("Month")).toHaveAttribute("aria-valuenow", "1");
    await user.keyboard("{End}");
    expect(segment("Month")).toHaveAttribute("aria-valuenow", "12");
  });

  it("clears with Delete and walks back with Backspace", async () => {
    const user = userEvent.setup();
    renderField({ locale: "en-US" });
    await user.click(segment("Month"));
    await user.keyboard("12");
    expect(segment("Day")).toHaveFocus();
    await user.keyboard("{Delete}");
    expect(segment("Day")).toHaveAttribute("aria-valuetext", "Empty");
    // Backspace on an already-empty segment steps back to the month.
    await user.keyboard("{Backspace}");
    expect(segment("Month")).toHaveFocus();
  });

  it("flips left / right in RTL", async () => {
    const user = userEvent.setup();
    const { container } = render(
      <div dir="rtl">
        <DateField aria-label="Date" locale="en-US" />
      </div>,
    );
    // jsdom computes `direction` from the inline dir on the ancestor.
    must(container.querySelector("div[dir=rtl]"));
    await user.click(segment("Month"));
    await user.keyboard("{ArrowLeft}");
    expect(segment("Day")).toHaveFocus();
    await user.keyboard("{ArrowRight}");
    expect(segment("Month")).toHaveFocus();
  });
});

describe("DateField year handling", () => {
  it("expands a two-digit year on blur", async () => {
    const user = userEvent.setup();
    const onValueChange = vi.fn();
    render(
      <>
        <DateField aria-label="Date" locale="en-US" onValueChange={onValueChange} />
        <button type="button">out</button>
      </>,
    );
    await user.click(segment("Month"));
    await user.keyboard("12");
    await user.keyboard("08");
    await user.keyboard("95");
    await user.click(screen.getByRole("button", { name: "out" }));
    expect(onValueChange).toHaveBeenLastCalledWith({ year: 1995, month: 12, day: 8 });
  });

  it("honours a custom century window", async () => {
    const user = userEvent.setup();
    const onValueChange = vi.fn();
    render(
      <>
        <DateField
          aria-label="Date"
          locale="en-US"
          centuryWindow={{ back: 0, forward: 99 }}
          onValueChange={onValueChange}
        />
        <button type="button">out</button>
      </>,
    );
    await user.click(segment("Month"));
    await user.keyboard("1208");
    await user.keyboard("95");
    await user.click(screen.getByRole("button", { name: "out" }));
    expect(onValueChange).toHaveBeenLastCalledWith({ year: 2095, month: 12, day: 8 });
  });
});

describe("DateField invalid dates", () => {
  it("flags an impossible date by default", async () => {
    const user = userEvent.setup();
    const onValidationChange = vi.fn();
    renderField({ locale: "en-US", onValidationChange });
    await user.click(segment("Month"));
    await user.keyboard("02");
    await user.keyboard("30");
    await user.keyboard("2026");
    expect(onValidationChange).toHaveBeenLastCalledWith(
      expect.objectContaining({ invalidDate: true, error: "That date does not exist." }),
    );
    expect(screen.getByRole("group")).toHaveAttribute("aria-invalid", "true");
  });

  it("constrains instead when asked to", async () => {
    const user = userEvent.setup();
    const onValueChange = vi.fn();
    render(
      <>
        <DateField
          aria-label="Date"
          locale="en-US"
          invalidDatePolicy="constrain"
          onValueChange={onValueChange}
        />
        <button type="button">out</button>
      </>,
    );
    await user.click(segment("Month"));
    await user.keyboard("02");
    await user.keyboard("30");
    await user.keyboard("2026");
    await user.click(screen.getByRole("button", { name: "out" }));
    expect(onValueChange).toHaveBeenLastCalledWith({ year: 2026, month: 2, day: 28 });
  });

  it("reports a date outside min / max", async () => {
    const user = userEvent.setup();
    const onValidationChange = vi.fn();
    renderField({
      locale: "en-US",
      minDate: { year: 2026, month: 1, day: 1 },
      onValidationChange,
    });
    await user.click(segment("Month"));
    await user.keyboard("12");
    await user.keyboard("08");
    await user.keyboard("2020");
    expect(onValidationChange).toHaveBeenLastCalledWith(
      expect.objectContaining({ outOfRange: true }),
    );
  });
});

describe("DateField paste", () => {
  it("fills every segment from a pasted date", async () => {
    const user = userEvent.setup();
    const onValueChange = vi.fn();
    renderField({ locale: "en-GB", onValueChange });
    await user.click(segment("Day"));
    await user.paste("08/12/2026");
    expect(onValueChange).toHaveBeenCalledWith({ year: 2026, month: 12, day: 8 });
  });

  it("accepts ISO and text formats", async () => {
    const user = userEvent.setup();
    const onValueChange = vi.fn();
    const { unmount } = renderField({ locale: "en-US", onValueChange });
    await user.click(segment("Month"));
    await user.paste("2026-12-08");
    expect(onValueChange).toHaveBeenLastCalledWith({ year: 2026, month: 12, day: 8 });
    unmount();

    const second = vi.fn();
    renderField({ locale: "en-US", onValueChange: second });
    await user.click(segment("Month"));
    await user.paste("Dec 8, 2026");
    expect(second).toHaveBeenLastCalledWith({ year: 2026, month: 12, day: 8 });
  });

  it("announces a paste it cannot read and changes nothing", async () => {
    const user = userEvent.setup();
    const onValueChange = vi.fn();
    renderField({ locale: "en-US", onValueChange });
    await user.click(segment("Month"));
    await user.paste("not a date");
    expect(onValueChange).not.toHaveBeenCalled();
    expect(screen.getByRole("status")).toHaveTextContent("Could not read that date.");
  });
});

describe("DateField controlled / uncontrolled", () => {
  it("shows a controlled value and does not change until the prop does", async () => {
    const user = userEvent.setup();
    const onValueChange = vi.fn();
    const value: PlainDate = { year: 2026, month: 12, day: 8 };
    render(<DateField aria-label="Date" locale="en-US" value={value} onValueChange={onValueChange} />);
    expect(segment("Day")).toHaveAttribute("aria-valuenow", "8");

    await user.click(segment("Day"));
    await user.keyboard("{ArrowUp}");
    expect(onValueChange).toHaveBeenCalledWith({ year: 2026, month: 12, day: 9 });
    // The prop never changed, so the display did not either.
    expect(segment("Day")).toHaveAttribute("aria-valuenow", "8");
  });

  it("updates on its own when uncontrolled", async () => {
    const user = userEvent.setup();
    render(<DateField aria-label="Date" locale="en-US" defaultValue={{ year: 2026, month: 12, day: 8 }} />);
    await user.click(segment("Day"));
    await user.keyboard("{ArrowUp}");
    expect(segment("Day")).toHaveAttribute("aria-valuenow", "9");
  });

  it("reflects a value changed from outside", async () => {
    function Harness() {
      const [value, setValue] = React.useState<PlainDate | null>(null);
      return (
        <>
          <DateField aria-label="Date" locale="en-US" value={value} onValueChange={setValue} />
          <button type="button" onClick={() => setValue({ year: 2027, month: 3, day: 1 })}>
            set
          </button>
        </>
      );
    }
    const user = userEvent.setup();
    render(<Harness />);
    await user.click(screen.getByRole("button", { name: "set" }));
    expect(segment("Month")).toHaveAttribute("aria-valuenow", "3");
    expect(segment("Year")).toHaveAttribute("aria-valuenow", "2027");
  });
});

describe("DateField states", () => {
  it("does not change while readOnly", async () => {
    const user = userEvent.setup();
    const onValueChange = vi.fn();
    render(
      <DateField
        aria-label="Date"
        locale="en-US"
        readOnly
        defaultValue={{ year: 2026, month: 12, day: 8 }}
        onValueChange={onValueChange}
      />,
    );
    await user.click(segment("Day"));
    await user.keyboard("{ArrowUp}");
    await user.keyboard("5");
    expect(onValueChange).not.toHaveBeenCalled();
    expect(segment("Day")).toHaveAttribute("aria-valuenow", "8");
  });

  it("is not focusable when disabled", async () => {
    const user = userEvent.setup();
    render(
      <>
        <DateField aria-label="Date" locale="en-US" disabled />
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
      <DateField
        aria-label="Date"
        locale="en-US"
        clearable
        defaultValue={{ year: 2026, month: 12, day: 8 }}
        onValueChange={onValueChange}
      />,
    );
    await user.click(screen.getByRole("button", { name: "Clear date" }));
    expect(onValueChange).toHaveBeenLastCalledWith(null);
    expect(segment("Day")).toHaveAttribute("aria-valuetext", "Empty");
  });
});

describe("DateField forms", () => {
  it("submits an ISO date under its name", async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn((event: React.FormEvent<HTMLFormElement>) => {
      event.preventDefault();
    });
    render(
      <form onSubmit={onSubmit}>
        <DateField aria-label="Date" locale="en-US" name="departure" />
        <button type="submit">go</button>
      </form>,
    );
    await user.click(segment("Month"));
    await user.keyboard("12");
    await user.keyboard("08");
    await user.keyboard("2026");
    await user.click(screen.getByRole("button", { name: "go" }));

    const form = must(onSubmit.mock.calls[0]?.[0].target as HTMLFormElement);
    expect(new FormData(form).get("departure")).toBe("2026-12-08");
  });

  it("renders a native input in native mode", () => {
    const { container } = render(
      <DateField aria-label="Date" native name="departure" defaultValue={{ year: 2026, month: 12, day: 8 }} />,
    );
    const input = must(container.querySelector<HTMLInputElement>("input[type=date]"));
    expect(input).toHaveValue("2026-12-08");
    expect(input).toHaveAttribute("name", "departure");
  });
});

describe("DateField messages", () => {
  it("accepts localized overrides", () => {
    render(
      <DateField
        aria-label="Date"
        locale="fr-FR"
        messages={{
          day: "Jour",
          month: "Mois",
          year: "Année",
          dayPlaceholder: "jj",
          monthPlaceholder: "mm",
          yearPlaceholder: "aaaa",
        }}
      />,
    );
    expect(screen.getByRole("spinbutton", { name: "Jour" })).toBeInTheDocument();
    const group = screen.getByRole("group");
    expect(within(group).getByText("aaaa")).toBeInTheDocument();
  });

  it("keeps the defaults for keys that are not overridden", () => {
    render(<DateField aria-label="Date" locale="en-US" messages={{ day: "Jour" }} />);
    expect(screen.getByRole("spinbutton", { name: "Month" })).toBeInTheDocument();
  });
});
