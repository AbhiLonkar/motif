import * as React from "react";
import { describe, expect, it, vi } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expectNoAxeViolations } from "@/test/axe";
import { must } from "@/test/must";
import { LocaleProvider } from "@/lib/locale";
import type { PlainTime } from "@/lib/datetime";
import { Field, FieldLabel } from "@/registry/ui/field";
import { TimeField } from "./time-field";

/** A PlainTime from the parts that matter in a test. */
function t(hour: number, minute = 0, second = 0): PlainTime {
  return { hour, minute, second, millisecond: 0 };
}

/** The spinbuttons, in DOM order. */
function segments() {
  return screen.getAllByRole("spinbutton");
}

function segment(name: RegExp | string) {
  return screen.getByRole("spinbutton", { name });
}

function order() {
  return segments().map((node) => node.getAttribute("data-segment"));
}

function renderField(props: React.ComponentProps<typeof TimeField> = {}) {
  return render(
    <Field>
      <FieldLabel>Arrival</FieldLabel>
      <TimeField aria-label="Arrival" {...props} />
    </Field>,
  );
}

describe("TimeField hour cycle per locale", () => {
  it("shows an AM/PM segment for en-US and none for en-GB", () => {
    const { unmount } = renderField({ locale: "en-US" });
    expect(order()).toContain("dayPeriod");
    unmount();

    renderField({ locale: "en-GB" });
    expect(order()).not.toContain("dayPeriod");
  });

  it("uses a 24-hour clock for de-DE", () => {
    renderField({ locale: "de-DE" });
    expect(order()).toEqual(["hour", "minute"]);
    expect(segment("Hour")).toHaveAttribute("aria-valuemin", "0");
    expect(segment("Hour")).toHaveAttribute("aria-valuemax", "23");
  });

  it("puts the day period first in ko-KR", () => {
    renderField({ locale: "ko-KR" });
    // ko-KR writes "오전 9:00": the period leads.
    expect(order()[0]).toBe("dayPeriod");
  });

  it("uses an h11 clock for ja-JP where the engine reports one", () => {
    renderField({ locale: "ja-JP" });
    const hour = segment("Hour");
    const min = Number(hour.getAttribute("aria-valuemin"));
    const max = Number(hour.getAttribute("aria-valuemax"));
    // ja-JP is h23 or h11 depending on the engine's CLDR data; both start at 0.
    expect(min).toBe(0);
    expect([11, 23]).toContain(max);
  });

  it("lets an explicit hourCycle beat the locale", () => {
    renderField({ locale: "en-US", hourCycle: "h23" });
    expect(order()).toEqual(["hour", "minute"]);
    expect(segment("Hour")).toHaveAttribute("aria-valuemax", "23");
  });

  it("takes the hour cycle from a LocaleProvider", () => {
    render(
      <LocaleProvider locale="en-US" hourCycle="h23">
        <TimeField aria-label="Time" />
      </LocaleProvider>,
    );
    expect(segments().map((n) => n.getAttribute("data-segment"))).toEqual(["hour", "minute"]);
  });
});

describe("TimeField ARIA", () => {
  it("is a labelled group of spinbuttons with full attributes", () => {
    renderField({ locale: "en-US" });
    expect(screen.getByRole("group", { name: "Arrival" })).toBeInTheDocument();

    const hour = segment("Hour");
    expect(hour).toHaveAttribute("aria-valuemin", "1");
    expect(hour).toHaveAttribute("aria-valuemax", "12");
    expect(hour).toHaveAttribute("aria-valuetext", "Empty");
    expect(hour).not.toHaveAttribute("aria-valuenow");

    expect(segment("Minute")).toHaveAttribute("aria-valuemax", "59");
  });

  it("reports the DISPLAYED hour, not the stored one", () => {
    renderField({ locale: "en-US", defaultValue: t(21, 30) });
    expect(segment("Hour")).toHaveAttribute("aria-valuenow", "9");
    expect(segment("Hour")).toHaveAttribute("aria-valuetext", "9");
    expect(segment("AM/PM")).toHaveAttribute("aria-valuetext", "PM");
  });

  it("shows seconds at second granularity and nothing but the hour at hour granularity", () => {
    const { unmount } = renderField({ locale: "en-GB", granularity: "second" });
    expect(order()).toEqual(["hour", "minute", "second"]);
    unmount();

    renderField({ locale: "en-GB", granularity: "hour" });
    expect(order()).toEqual(["hour"]);
  });

  it("sets inputMode so touch keyboards open", () => {
    renderField({ locale: "en-US" });
    expect(segment("Hour")).toHaveAttribute("inputmode", "numeric");
    // The day period takes letters, so a numeric keypad would strand a touch user.
    expect(segment("AM/PM")).toHaveAttribute("inputmode", "text");
    for (const node of segments()) {
      expect(node).toHaveAttribute("contenteditable", "plaintext-only");
    }
  });

  it("has no axe violations", async () => {
    const { container } = renderField({
      locale: "en-US",
      clearable: true,
      defaultValue: t(9, 30),
    });
    await expectNoAxeViolations(container);
  });
});

describe("TimeField typing", () => {
  it("waits after an ambiguous h12 hour and advances on a certain one", async () => {
    const user = userEvent.setup();
    renderField({ locale: "en-US" });
    await user.click(segment("Hour"));
    // "1" could still become 10, 11 or 12.
    await user.keyboard("1");
    expect(segment("Hour")).toHaveFocus();
    await user.keyboard("2");
    expect(segment("Minute")).toHaveFocus();
    expect(segment("Hour")).toHaveAttribute("aria-valuenow", "12");
  });

  it("advances straight away on a digit that can only be one hour", async () => {
    const user = userEvent.setup();
    renderField({ locale: "en-US" });
    await user.click(segment("Hour"));
    await user.keyboard("3");
    expect(segment("Minute")).toHaveFocus();
    expect(segment("Hour")).toHaveAttribute("aria-valuenow", "3");
  });

  it("waits on 0-5 in a minute and advances on 6-9", async () => {
    const user = userEvent.setup();
    renderField({ locale: "en-GB" });
    await user.click(segment("Minute"));
    await user.keyboard("3");
    expect(segment("Minute")).toHaveFocus();
    await user.keyboard("0");
    expect(segment("Minute")).toHaveAttribute("aria-valuenow", "30");

    await user.click(segment("Minute"));
    await user.keyboard("7");
    // 7x would be past 59, so the minute is settled.
    expect(segment("Minute")).toHaveAttribute("aria-valuenow", "7");
  });

  it("advances on a separator key", async () => {
    const user = userEvent.setup();
    renderField({ locale: "en-GB" });
    await user.click(segment("Hour"));
    await user.keyboard("1:");
    expect(segment("Minute")).toHaveFocus();
  });

  it("fires onValueChange only on a complete time", async () => {
    const user = userEvent.setup();
    const onValueChange = vi.fn();
    renderField({ locale: "en-GB", onValueChange });
    await user.click(segment("Hour"));
    await user.keyboard("09");
    expect(onValueChange).not.toHaveBeenCalled();
    await user.keyboard("30");
    expect(onValueChange).toHaveBeenCalledWith(t(9, 30));
  });

  it("keeps a partial time as a null value", async () => {
    const user = userEvent.setup();
    const onValueChange = vi.fn();
    const onPartialChange = vi.fn();
    renderField({ locale: "en-GB", onValueChange, onPartialChange });
    await user.click(segment("Hour"));
    await user.keyboard("09");
    expect(onValueChange).not.toHaveBeenCalled();
    expect(onPartialChange).toHaveBeenCalled();
    // The segment still shows what was typed.
    expect(segment("Hour")).toHaveAttribute("aria-valuenow", "9");
  });
});

describe("TimeField 12 AM / 12 PM", () => {
  it("stores 12 AM as hour 0 and 12 PM as hour 12", async () => {
    const user = userEvent.setup();
    const onValueChange = vi.fn();
    renderField({ locale: "en-US", onValueChange });
    await user.click(segment("Hour"));
    await user.keyboard("12");
    await user.keyboard("00");
    // No period typed yet: AM is assumed, so 12 means midnight.
    expect(onValueChange).toHaveBeenLastCalledWith(t(0, 0));

    await user.click(segment("AM/PM"));
    await user.keyboard("p");
    expect(onValueChange).toHaveBeenLastCalledWith(t(12, 0));

    await user.click(segment("AM/PM"));
    await user.keyboard("a");
    expect(onValueChange).toHaveBeenLastCalledWith(t(0, 0));
  });

  it("displays hour 0 as 12 AM and hour 12 as 12 PM", () => {
    const { unmount } = renderField({ locale: "en-US", defaultValue: t(0, 15) });
    expect(segment("Hour")).toHaveAttribute("aria-valuenow", "12");
    expect(segment("AM/PM")).toHaveAttribute("aria-valuetext", "AM");
    unmount();

    renderField({ locale: "en-US", defaultValue: t(12, 15) });
    expect(segment("Hour")).toHaveAttribute("aria-valuenow", "12");
    expect(segment("AM/PM")).toHaveAttribute("aria-valuetext", "PM");
  });

  it("moves the stored hour when the period changes", async () => {
    const user = userEvent.setup();
    const onValueChange = vi.fn();
    renderField({ locale: "en-US", defaultValue: t(9, 0), onValueChange });
    await user.click(segment("AM/PM"));
    await user.keyboard("p");
    // 9 AM -> 9 PM is hour 21, not "9 with a PM label".
    expect(onValueChange).toHaveBeenLastCalledWith(t(21, 0));
  });

  it("steps the hour across noon so the period follows", async () => {
    const user = userEvent.setup();
    renderField({ locale: "en-US", defaultValue: t(11, 0) });
    await user.click(segment("Hour"));
    await user.keyboard("{ArrowUp}");
    expect(segment("Hour")).toHaveAttribute("aria-valuenow", "12");
    expect(segment("AM/PM")).toHaveAttribute("aria-valuetext", "PM");
  });
});

describe("TimeField day period", () => {
  it("toggles with Up and Down", async () => {
    const user = userEvent.setup();
    renderField({ locale: "en-US", defaultValue: t(9, 0) });
    await user.click(segment("AM/PM"));
    expect(segment("AM/PM")).toHaveAttribute("aria-valuetext", "AM");
    await user.keyboard("{ArrowUp}");
    expect(segment("AM/PM")).toHaveAttribute("aria-valuetext", "PM");
    // Up and Down both toggle: with two values a direction would be meaningless.
    await user.keyboard("{ArrowDown}");
    expect(segment("AM/PM")).toHaveAttribute("aria-valuetext", "AM");
  });

  it("accepts the ASCII a/p fallback in a non-English locale", async () => {
    const user = userEvent.setup();
    const onValueChange = vi.fn();
    render(<TimeField aria-label="Time" locale="ko-KR" hourCycle="h12" defaultValue={t(9, 0)} onValueChange={onValueChange} />);
    await user.click(segment("AM/PM"));
    await user.keyboard("p");
    expect(onValueChange).toHaveBeenLastCalledWith(t(21, 0));
  });

  it("ignores a letter that names no period", async () => {
    const user = userEvent.setup();
    const onValueChange = vi.fn();
    renderField({ locale: "en-US", defaultValue: t(9, 0), onValueChange });
    await user.click(segment("AM/PM"));
    await user.keyboard("z");
    expect(onValueChange).not.toHaveBeenCalled();
  });
});

describe("TimeField keyboard map", () => {
  it("moves between segments with arrows and leaves with Tab", async () => {
    const user = userEvent.setup();
    render(
      <>
        <TimeField aria-label="Time" locale="en-US" />
        <button type="button">after</button>
      </>,
    );
    await user.click(segment("Hour"));
    await user.keyboard("{ArrowRight}");
    expect(segment("Minute")).toHaveFocus();
    await user.keyboard("{ArrowRight}");
    expect(segment("AM/PM")).toHaveFocus();
    await user.keyboard("{ArrowLeft}");
    expect(segment("Minute")).toHaveFocus();

    await user.tab();
    expect(screen.getByRole("button", { name: "after" })).toHaveFocus();
  });

  it("takes one tab stop into the field", async () => {
    const user = userEvent.setup();
    render(
      <>
        <button type="button">before</button>
        <TimeField aria-label="Time" locale="en-GB" />
        <button type="button">after</button>
      </>,
    );
    await user.click(screen.getByRole("button", { name: "before" }));
    await user.tab();
    expect(segment("Hour")).toHaveFocus();
    await user.tab();
    expect(screen.getByRole("button", { name: "after" })).toHaveFocus();
  });

  it("wraps the minute WITHOUT carrying into the hour by default", async () => {
    const user = userEvent.setup();
    renderField({ locale: "en-GB", defaultValue: t(9, 59) });
    await user.click(segment("Minute"));
    await user.keyboard("{ArrowUp}");
    expect(segment("Minute")).toHaveAttribute("aria-valuenow", "0");
    // The hour is untouched: a spinbutton's arrows change that spinbutton.
    expect(segment("Hour")).toHaveAttribute("aria-valuenow", "9");
  });

  it("carries into the hour when asked to", async () => {
    const user = userEvent.setup();
    renderField({ locale: "en-GB", defaultValue: t(9, 59), carry: true });
    await user.click(segment("Minute"));
    await user.keyboard("{ArrowUp}");
    expect(segment("Minute")).toHaveAttribute("aria-valuenow", "0");
    expect(segment("Hour")).toHaveAttribute("aria-valuenow", "10");
  });

  it("steps the minute by `step`", async () => {
    const user = userEvent.setup();
    renderField({ locale: "en-GB", defaultValue: t(9, 0), step: 15 });
    await user.click(segment("Minute"));
    await user.keyboard("{ArrowUp}");
    expect(segment("Minute")).toHaveAttribute("aria-valuenow", "15");
    await user.keyboard("{ArrowUp}");
    expect(segment("Minute")).toHaveAttribute("aria-valuenow", "30");
  });

  it("jumps with Home / End", async () => {
    const user = userEvent.setup();
    renderField({ locale: "en-GB", defaultValue: t(9, 30) });
    await user.click(segment("Minute"));
    await user.keyboard("{Home}");
    expect(segment("Minute")).toHaveAttribute("aria-valuenow", "0");
    await user.keyboard("{End}");
    expect(segment("Minute")).toHaveAttribute("aria-valuenow", "59");
  });

  it("steps further with PageUp / PageDown", async () => {
    const user = userEvent.setup();
    renderField({ locale: "en-GB", defaultValue: t(9, 0) });
    await user.click(segment("Hour"));
    await user.keyboard("{PageUp}");
    expect(segment("Hour")).toHaveAttribute("aria-valuenow", "15");
  });

  it("clears with Delete and walks back with Backspace", async () => {
    const user = userEvent.setup();
    renderField({ locale: "en-GB", defaultValue: t(9, 30) });
    await user.click(segment("Minute"));
    await user.keyboard("{Delete}");
    expect(segment("Minute")).toHaveAttribute("aria-valuetext", "Empty");
    await user.keyboard("{Backspace}");
    expect(segment("Hour")).toHaveFocus();
  });

  it("flips left / right in RTL", async () => {
    const user = userEvent.setup();
    const { container } = render(
      <div dir="rtl">
        <TimeField aria-label="Time" locale="en-GB" />
      </div>,
    );
    must(container.querySelector("div[dir=rtl]"));
    await user.click(segment("Hour"));
    await user.keyboard("{ArrowLeft}");
    expect(segment("Minute")).toHaveFocus();
    await user.keyboard("{ArrowRight}");
    expect(segment("Hour")).toHaveFocus();
  });
});

describe("TimeField validation", () => {
  it("reports a time before min / after max", async () => {
    const user = userEvent.setup();
    const onValidationChange = vi.fn();
    renderField({ locale: "en-GB", minTime: t(9, 0), onValidationChange });
    await user.click(segment("Hour"));
    await user.keyboard("08");
    await user.keyboard("00");
    expect(onValidationChange).toHaveBeenLastCalledWith(
      expect.objectContaining({ outOfRange: true }),
    );
    expect(screen.getByRole("group")).toHaveAttribute("aria-invalid", "true");
  });

  it("reports a time off the step grid", async () => {
    const user = userEvent.setup();
    const onValidationChange = vi.fn();
    renderField({ locale: "en-GB", step: 15, onValidationChange });
    await user.click(segment("Hour"));
    await user.keyboard("09");
    await user.keyboard("07");
    expect(onValidationChange).toHaveBeenLastCalledWith(
      expect.objectContaining({ offStep: true, error: "Choose a time in 15-minute steps." }),
    );
  });

  it("reports an unavailable time and a custom validate message", async () => {
    const user = userEvent.setup();
    const onValidationChange = vi.fn();
    renderField({
      locale: "en-GB",
      validate: (time) => (time.hour < 12 ? "Afternoons only." : null),
      onValidationChange,
    });
    await user.click(segment("Hour"));
    await user.keyboard("09");
    await user.keyboard("00");
    expect(onValidationChange).toHaveBeenLastCalledWith(
      expect.objectContaining({ error: "Afternoons only." }),
    );
  });
});

describe("TimeField paste", () => {
  it("reads an ISO time", async () => {
    const user = userEvent.setup();
    const onValueChange = vi.fn();
    renderField({ locale: "en-GB", onValueChange });
    await user.click(segment("Hour"));
    await user.paste("14:30");
    expect(onValueChange).toHaveBeenLastCalledWith(t(14, 30));
  });

  it("reads a locale-ish time with a day period", async () => {
    const user = userEvent.setup();
    const onValueChange = vi.fn();
    renderField({ locale: "en-US", onValueChange });
    await user.click(segment("Hour"));
    await user.paste("2:30 pm");
    expect(onValueChange).toHaveBeenLastCalledWith(t(14, 30));
  });

  it("announces a paste it cannot read and changes nothing", async () => {
    const user = userEvent.setup();
    const onValueChange = vi.fn();
    renderField({ locale: "en-GB", onValueChange });
    await user.click(segment("Hour"));
    await user.paste("not a time");
    expect(onValueChange).not.toHaveBeenCalled();
    expect(screen.getByRole("status")).toHaveTextContent("Could not read that time.");
  });
});

describe("TimeField controlled / uncontrolled", () => {
  it("shows a controlled value and does not change until the prop does", async () => {
    const user = userEvent.setup();
    const onValueChange = vi.fn();
    render(
      <TimeField aria-label="Time" locale="en-GB" value={t(9, 30)} onValueChange={onValueChange} />,
    );
    expect(segment("Minute")).toHaveAttribute("aria-valuenow", "30");

    await user.click(segment("Minute"));
    await user.keyboard("{ArrowUp}");
    expect(onValueChange).toHaveBeenCalledWith(t(9, 31));
    expect(segment("Minute")).toHaveAttribute("aria-valuenow", "30");
  });

  it("updates on its own when uncontrolled", async () => {
    const user = userEvent.setup();
    render(<TimeField aria-label="Time" locale="en-GB" defaultValue={t(9, 30)} />);
    await user.click(segment("Minute"));
    await user.keyboard("{ArrowUp}");
    expect(segment("Minute")).toHaveAttribute("aria-valuenow", "31");
  });

  it("reflects a value changed from outside", async () => {
    function Harness() {
      const [value, setValue] = React.useState<PlainTime | null>(null);
      return (
        <>
          <TimeField aria-label="Time" locale="en-GB" value={value} onValueChange={setValue} />
          <button type="button" onClick={() => setValue(t(17, 45))}>
            set
          </button>
        </>
      );
    }
    const user = userEvent.setup();
    render(<Harness />);
    await user.click(screen.getByRole("button", { name: "set" }));
    expect(segment("Hour")).toHaveAttribute("aria-valuenow", "17");
    expect(segment("Minute")).toHaveAttribute("aria-valuenow", "45");
  });
});

describe("TimeField states", () => {
  it("does not change while readOnly", async () => {
    const user = userEvent.setup();
    const onValueChange = vi.fn();
    render(
      <TimeField
        aria-label="Time"
        locale="en-GB"
        readOnly
        defaultValue={t(9, 30)}
        onValueChange={onValueChange}
      />,
    );
    await user.click(segment("Minute"));
    await user.keyboard("{ArrowUp}");
    await user.keyboard("5");
    expect(onValueChange).not.toHaveBeenCalled();
    expect(segment("Minute")).toHaveAttribute("aria-valuenow", "30");
  });

  it("is not focusable when disabled", async () => {
    const user = userEvent.setup();
    render(
      <>
        <TimeField aria-label="Time" locale="en-GB" disabled />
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
      <TimeField
        aria-label="Time"
        locale="en-GB"
        clearable
        defaultValue={t(9, 30)}
        onValueChange={onValueChange}
      />,
    );
    await user.click(screen.getByRole("button", { name: "Clear time" }));
    expect(onValueChange).toHaveBeenLastCalledWith(null);
    expect(segment("Minute")).toHaveAttribute("aria-valuetext", "Empty");
  });
});

describe("TimeField forms", () => {
  it("submits HH:mm under its name", async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn((event: React.FormEvent<HTMLFormElement>) => {
      event.preventDefault();
    });
    render(
      <form onSubmit={onSubmit}>
        <TimeField aria-label="Time" locale="en-GB" name="arrival" />
        <button type="submit">go</button>
      </form>,
    );
    await user.click(segment("Hour"));
    await user.keyboard("09");
    await user.keyboard("30");
    await user.click(screen.getByRole("button", { name: "go" }));

    const form = must(onSubmit.mock.calls[0]?.[0].target as HTMLFormElement);
    expect(new FormData(form).get("arrival")).toBe("09:30");
  });

  it("submits HH:mm:ss at second granularity", async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn((event: React.FormEvent<HTMLFormElement>) => {
      event.preventDefault();
    });
    render(
      <form onSubmit={onSubmit}>
        <TimeField
          aria-label="Time"
          locale="en-GB"
          granularity="second"
          name="arrival"
          defaultValue={t(9, 30, 5)}
        />
        <button type="submit">go</button>
      </form>,
    );
    await user.click(screen.getByRole("button", { name: "go" }));
    const form = must(onSubmit.mock.calls[0]?.[0].target as HTMLFormElement);
    expect(new FormData(form).get("arrival")).toBe("09:30:05");
  });

  it("renders a native input in native mode", () => {
    const { container } = render(
      <TimeField aria-label="Time" native name="arrival" step={15} defaultValue={t(9, 30)} />,
    );
    const input = must(container.querySelector<HTMLInputElement>("input[type=time]"));
    expect(input).toHaveValue("09:30");
    expect(input).toHaveAttribute("name", "arrival");
    // The native step is in seconds, unlike this component's minutes.
    expect(input).toHaveAttribute("step", "900");
  });
});

describe("TimeField messages", () => {
  it("accepts localized overrides", () => {
    render(
      <TimeField
        aria-label="Time"
        locale="fr-FR"
        messages={{ hour: "Heure", minute: "Minute", hourPlaceholder: "hh" }}
      />,
    );
    expect(screen.getByRole("spinbutton", { name: "Heure" })).toBeInTheDocument();
    const group = screen.getByRole("group");
    expect(within(group).getAllByText("hh").length).toBeGreaterThan(0);
  });

  it("keeps the defaults for keys that are not overridden", () => {
    render(<TimeField aria-label="Time" locale="en-GB" messages={{ hour: "Heure" }} />);
    expect(screen.getByRole("spinbutton", { name: "Minute" })).toBeInTheDocument();
  });
});
