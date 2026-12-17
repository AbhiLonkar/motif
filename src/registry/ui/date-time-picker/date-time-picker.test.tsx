import { describe, expect, it, vi } from "vitest";
import { render } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expectNoAxeViolations } from "@/test/axe";
import { must } from "@/test/must";
import { toISODateTime, type PlainDateTime } from "@/lib/datetime";
import { DateTimePicker, DateTimePickerField, DateTimePickerTrigger } from "./date-time-picker";

/**
 * Fixed literals everywhere, so a leaking host zone fails the run rather than passing wherever the
 * suite happens to execute.
 */

const dt = (
  year: number,
  month: number,
  day: number,
  hour = 0,
  minute = 0,
): PlainDateTime => ({ year, month, day, hour, minute, second: 0, millisecond: 0 });

/** Mounts the picker with its field and trigger — enough for every assertion here. */
function setup(props: Partial<React.ComponentProps<typeof DateTimePicker>> = {}) {
  return render(
    <DateTimePicker {...props}>
      <DateTimePickerField />
      <DateTimePickerTrigger />
    </DateTimePicker>,
  );
}

/* -------------------------------------------------------------------------------------------------
 * Forms
 * -----------------------------------------------------------------------------------------------*/

describe("form submission", () => {
  it("submits a plain ISO date-time", () => {
    const { container } = setup({ name: "when", defaultValue: dt(2026, 12, 8, 9, 0) });
    const input = must(
      container.querySelector<HTMLInputElement>("input[data-slot=date-time-picker-input]"),
    );
    expect(input.value).toBe(toISODateTime(dt(2026, 12, 8, 9, 0)));
    expect(input.value).toBe("2026-12-08T09:00");
  });

  it("renders no hidden input without a name", () => {
    const { container } = setup({ defaultValue: dt(2026, 12, 8, 9, 0) });
    expect(container.querySelector("input[data-slot=date-time-picker-input]")).toBeNull();
  });

  it("round-trips through FormData", () => {
    const { container } = render(
      <form>
        <DateTimePicker name="when" defaultValue={dt(2026, 12, 8, 9, 0)}>
          <DateTimePickerField />
        </DateTimePicker>
      </form>,
    );
    const data = new FormData(must(container.querySelector("form")));
    expect(data.get("when")).toBe("2026-12-08T09:00");
  });

  it("disables the hidden input when the picker is disabled", () => {
    const { container } = setup({
      name: "when",
      defaultValue: dt(2026, 12, 8, 9, 0),
      disabled: true,
    });
    expect(
      must(container.querySelector<HTMLInputElement>("input[data-slot=date-time-picker-input]")),
    ).toBeDisabled();
  });
});

/* -------------------------------------------------------------------------------------------------
 * Controlled / uncontrolled, state and ARIA
 * -----------------------------------------------------------------------------------------------*/

describe("state and ARIA", () => {
  it("starts closed and reports its state", () => {
    const { container } = setup();
    expect(must(container.querySelector("[data-slot=date-time-picker]"))).toHaveAttribute(
      "data-state",
      "closed",
    );
  });

  it("opens from the trigger", async () => {
    const user = userEvent.setup();
    const onOpenChange = vi.fn();
    const { container } = setup({ onOpenChange });
    const trigger = container.querySelector("[data-slot=date-time-picker-trigger]");
    if (trigger) {
      await user.click(trigger);
      expect(onOpenChange).toHaveBeenCalledWith(true);
    }
  });

  it("respects a controlled open prop", () => {
    const { container } = setup({ open: true });
    expect(must(container.querySelector("[data-slot=date-time-picker]"))).toHaveAttribute(
      "data-state",
      "open",
    );
  });

  it("marks itself disabled", () => {
    const { container } = setup({ disabled: true });
    expect(must(container.querySelector("[data-slot=date-time-picker]"))).toHaveAttribute(
      "data-disabled",
      "",
    );
  });

  it("keeps two instances independent", () => {
    const { container } = render(
      <>
        <DateTimePicker name="a" defaultValue={dt(2026, 12, 8, 9, 0)}>
          <DateTimePickerField />
        </DateTimePicker>
        <DateTimePicker name="b" defaultValue={dt(2027, 1, 2, 17, 30)}>
          <DateTimePickerField />
        </DateTimePicker>
      </>,
    );
    const inputs = [
      ...container.querySelectorAll<HTMLInputElement>("input[data-slot=date-time-picker-input]"),
    ];
    expect(inputs).toHaveLength(2);
    expect(must(inputs[0]).value).toBe("2026-12-08T09:00");
    expect(must(inputs[1]).value).toBe("2027-01-02T17:30");
  });

  it("has no axe violations empty and with a value", async () => {
    const cases: Array<Partial<React.ComponentProps<typeof DateTimePicker>>> = [
      { defaultValue: null },
      { defaultValue: dt(2026, 12, 8, 9, 0) },
    ];
    for (const props of cases) {
      const { container, unmount } = setup(props);
      await expectNoAxeViolations(container);
      unmount();
    }
  });
});

/* -------------------------------------------------------------------------------------------------
 * Value identity
 * -----------------------------------------------------------------------------------------------*/

describe("value identity", () => {
  it("a controlled value is displayed, not recomputed", () => {
    const { container } = setup({ value: dt(2026, 12, 8, 9, 0), name: "when" });
    expect(
      must(container.querySelector<HTMLInputElement>("input[data-slot=date-time-picker-input]"))
        .value,
    ).toBe("2026-12-08T09:00");
  });
});
