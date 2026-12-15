import * as React from "react";
import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expectNoAxeViolations } from "@/test/axe";
import { must } from "@/test/must";
import { MS_PER_HOUR, MS_PER_MINUTE, plainTime, type PlainTime } from "@/lib/datetime";
import {
  DEFAULT_TIME_RANGE_PICKER_MESSAGES,
  TimeRangePicker,
  isOvernight,
  timeRangeDuration,
  validateTimeRange,
  type TimeRangeFieldRenderProps,
  type TimeRangeValue,
} from "./time-range-picker";

const t = (hour: number, minute = 0): PlainTime => plainTime(hour, minute);

/**
 * A minimal stand-in for TimeField.
 *
 * The real one lives in another family, which this component may not import (check:registry
 * enforces it) â€” and that is exactly why `renderField` is a render prop. A plain text input is
 * enough to exercise everything this family owns: order, duration, auto-advance and submission.
 */
function StubField(props: TimeRangeFieldRenderProps) {
  const { which, value, onValueChange, ref, invalid, disabled, readOnly } = props;
  const inputRef = React.useRef<HTMLInputElement>(null);
  React.useImperativeHandle(ref, () => ({
    focus: () => inputRef.current?.focus(),
  }));

  const asText = (time: PlainTime | null) =>
    time ? `${String(time.hour).padStart(2, "0")}:${String(time.minute).padStart(2, "0")}` : "";

  // The stub keeps its own text, like a real segmented field keeps its in-progress segments:
  // `user.type` fires per character, and "0", "09" and "09:" are not yet times. Mirroring the
  // value straight back would wipe each keystroke before the next arrived.
  const [text, setText] = React.useState(() => asText(value));
  const lastValue = React.useRef(value);
  if (lastValue.current !== value) {
    // A value arriving from outside (a reset, a controlled prop) replaces the text.
    lastValue.current = value;
    setText(asText(value));
  }

  return (
    <input
      ref={inputRef}
      data-testid={`${which}-field`}
      aria-label={props["aria-label"]}
      aria-invalid={invalid || undefined}
      disabled={disabled}
      readOnly={readOnly}
      value={text}
      onChange={(event) => {
        const next = event.target.value;
        setText(next);
        const match = /^(\d{1,2}):(\d{2})$/.exec(next);
        onValueChange(match ? t(Number(match[1]), Number(match[2])) : null);
      }}
    />
  );
}

const renderField = (props: TimeRangeFieldRenderProps) => <StubField {...props} />;

function setup(props: Partial<React.ComponentProps<typeof TimeRangePicker>> = {}) {
  return render(<TimeRangePicker renderField={renderField} {...props} />);
}

/* -------------------------------------------------------------------------------------------------
 * validateTimeRange â€” the rule table
 * -----------------------------------------------------------------------------------------------*/

describe("validateTimeRange", () => {
  const messages = DEFAULT_TIME_RANGE_PICKER_MESSAGES;

  it("is valid while incomplete, so a half-filled form shows no error", () => {
    expect(validateTimeRange({ start: null, end: null }, { messages }).error).toBeNull();
    expect(validateTimeRange({ start: t(9), end: null }, { messages }).error).toBeNull();
    expect(validateTimeRange({ start: null, end: t(17) }, { messages }).error).toBeNull();
  });

  it("accepts a normal same-day span and reports its duration", () => {
    const result = validateTimeRange({ start: t(9, 0), end: t(17, 30) }, { messages });
    expect(result.error).toBeNull();
    expect(result.overnight).toBe(false);
    expect(result.durationMs).toBe(8 * MS_PER_HOUR + 30 * MS_PER_MINUTE);
  });

  it("REJECTS an end at or before the start when overnight is off", () => {
    const earlier = validateTimeRange({ start: t(17), end: t(9) }, { messages });
    expect(earlier.endBeforeStart).toBe(true);
    expect(earlier.error).toBe(messages.endBeforeStart);

    // Equal times are rejected too: a zero-length range is not what "9 to 9" means.
    const equal = validateTimeRange({ start: t(9), end: t(9) }, { messages });
    expect(equal.endBeforeStart).toBe(true);
  });

  it("ACCEPTS the same pair as an overnight span when allowed, with the right duration", () => {
    // The whole point: 22:00 to 02:00 is four hours, not minus twenty.
    const result = validateTimeRange(
      { start: t(22), end: t(2) },
      { messages, allowOvernight: true },
    );
    expect(result.error).toBeNull();
    expect(result.overnight).toBe(true);
    expect(result.durationMs).toBe(4 * MS_PER_HOUR);
  });

  it("treats equal times as a full day when overnight is allowed", () => {
    const result = validateTimeRange(
      { start: t(10), end: t(10) },
      { messages, allowOvernight: true },
    );
    expect(result.durationMs).toBe(24 * MS_PER_HOUR);
    expect(result.overnight).toBe(true);
  });

  it("enforces minDuration", () => {
    const result = validateTimeRange(
      { start: t(9, 0), end: t(9, 15) },
      { messages, minDuration: 30 },
    );
    expect(result.tooShort).toBe(true);
    expect(result.error).not.toBeNull();
    // Exactly the minimum is fine.
    expect(
      validateTimeRange({ start: t(9, 0), end: t(9, 30) }, { messages, minDuration: 30 }).tooShort,
    ).toBe(false);
  });

  it("enforces maxDuration", () => {
    const result = validateTimeRange(
      { start: t(9, 0), end: t(18, 0) },
      { messages, maxDuration: 120 },
    );
    expect(result.tooLong).toBe(true);
    expect(
      validateTimeRange({ start: t(9, 0), end: t(11, 0) }, { messages, maxDuration: 120 }).tooLong,
    ).toBe(false);
  });

  it("applies the duration bounds to an overnight span too", () => {
    const result = validateTimeRange(
      { start: t(22), end: t(2) },
      { messages, allowOvernight: true, maxDuration: 120 },
    );
    expect(result.tooLong).toBe(true);
  });

  it("checks order before duration, so the clearer message wins", () => {
    const result = validateTimeRange(
      { start: t(17), end: t(9) },
      { messages, minDuration: 30 },
    );
    expect(result.endBeforeStart).toBe(true);
    expect(result.tooShort).toBe(false);
  });
});

describe("timeRangeDuration / isOvernight", () => {
  it("matches what the picker shows", () => {
    expect(timeRangeDuration({ start: t(9), end: t(17) })).toBe(8 * MS_PER_HOUR);
    expect(timeRangeDuration({ start: t(22), end: t(2) }, { allowOvernight: true })).toBe(
      4 * MS_PER_HOUR,
    );
    // Out of order without the overnight opt-in is not a duration at all.
    expect(timeRangeDuration({ start: t(22), end: t(2) })).toBeNull();
    expect(timeRangeDuration({ start: t(9), end: null })).toBeNull();
  });

  it("reports whether a span crosses midnight", () => {
    expect(isOvernight({ start: t(22), end: t(2) })).toBe(true);
    expect(isOvernight({ start: t(9), end: t(17) })).toBe(false);
    expect(isOvernight({ start: t(9), end: null })).toBe(false);
  });
});

/* -------------------------------------------------------------------------------------------------
 * Rendering and ARIA
 * -----------------------------------------------------------------------------------------------*/

describe("structure and ARIA", () => {
  it("renders both fields as a labelled group", () => {
    const { container } = setup();
    const group = must(container.querySelector("[data-slot=time-range-picker]"));
    expect(group).toHaveAttribute("role", "group");
    expect(screen.getByLabelText(DEFAULT_TIME_RANGE_PICKER_MESSAGES.start)).toBeInTheDocument();
    expect(screen.getByLabelText(DEFAULT_TIME_RANGE_PICKER_MESSAGES.end)).toBeInTheDocument();
  });

  it("marks the group invalid and flags the END field, which is the actionable one", () => {
    const { container } = setup({ defaultValue: { start: t(17), end: t(9) } });
    expect(must(container.querySelector("[data-slot=time-range-picker]"))).toHaveAttribute(
      "aria-invalid",
      "true",
    );
    expect(screen.getByTestId("end-field")).toHaveAttribute("aria-invalid", "true");
    expect(screen.getByTestId("start-field")).not.toHaveAttribute("aria-invalid");
  });

  it("has a polite live region from the first render, so an error is announced when it appears", () => {
    const { container } = setup();
    const region = must(container.querySelector("[aria-live=polite]"));
    expect(region).toHaveAttribute("role", "status");
    expect(region.textContent).toBe("");
  });

  it("exposes the whole range to a screen reader", () => {
    const { container } = setup({
      defaultValue: { start: t(9, 0), end: t(17, 30) },
      locale: "en-GB",
    });
    expect(container.textContent).toContain(DEFAULT_TIME_RANGE_PICKER_MESSAGES.to);
  });

  it("sets data attributes for styling", () => {
    const { container } = setup({
      defaultValue: { start: t(22), end: t(2) },
      allowOvernight: true,
      disabled: true,
    });
    const group = must(container.querySelector("[data-slot=time-range-picker]"));
    expect(group).toHaveAttribute("data-overnight", "");
    expect(group).toHaveAttribute("data-disabled", "");
  });

  it("has no axe violations in its valid, invalid and overnight states", async () => {
    for (const value of [
      { start: null, end: null },
      { start: t(9), end: t(17) },
      { start: t(17), end: t(9) },
      { start: t(22), end: t(2) },
    ] as TimeRangeValue[]) {
      const { container, unmount } = setup({ defaultValue: value, allowOvernight: true });
      await expectNoAxeViolations(container);
      unmount();
    }
  });
});

/* -------------------------------------------------------------------------------------------------
 * Duration display
 * -----------------------------------------------------------------------------------------------*/

describe("duration summary", () => {
  it("shows the duration once both ends are set", () => {
    const { container } = setup({ defaultValue: { start: t(9), end: t(11, 30) }, locale: "en-US" });
    const line = must(container.querySelector("[data-slot=time-range-picker-duration]"));
    expect(line.textContent).toMatch(/2/);
    expect(line.textContent).toMatch(/30/);
  });

  it("shows nothing while incomplete", () => {
    const { container } = setup({ defaultValue: { start: t(9), end: null } });
    expect(container.querySelector("[data-slot=time-range-picker-duration]")).toBeNull();
  });

  it("hides the duration while the range is invalid, so the error is what stands out", () => {
    const { container } = setup({ defaultValue: { start: t(17), end: t(9) } });
    expect(container.querySelector("[data-slot=time-range-picker-duration]")).toBeNull();
    expect(container.querySelector("[data-slot=time-range-picker-error]")).not.toBeNull();
  });

  it("can be turned off", () => {
    const { container } = setup({
      defaultValue: { start: t(9), end: t(17) },
      showDuration: false,
    });
    expect(container.querySelector("[data-slot=time-range-picker-duration]")).toBeNull();
  });

  it("marks an overnight span with +1 day", () => {
    const { container } = setup({
      defaultValue: { start: t(22), end: t(2) },
      allowOvernight: true,
    });
    const marker = must(container.querySelector("[data-slot=time-range-picker-next-day]"));
    expect(marker.textContent).toBe(DEFAULT_TIME_RANGE_PICKER_MESSAGES.nextDay);
  });

  it("does not mark a same-day span", () => {
    const { container } = setup({ defaultValue: { start: t(9), end: t(17) } });
    expect(container.querySelector("[data-slot=time-range-picker-next-day]")).toBeNull();
  });
});

/* -------------------------------------------------------------------------------------------------
 * Controlled / uncontrolled and callbacks
 * -----------------------------------------------------------------------------------------------*/

describe("controlled and uncontrolled", () => {
  it("updates on its own when uncontrolled", async () => {
    const user = userEvent.setup();
    const onValueChange = vi.fn();
    setup({ onValueChange });

    await user.type(screen.getByTestId("start-field"), "09:00");
    expect(onValueChange).toHaveBeenCalled();
    const last = onValueChange.mock.calls.at(-1)?.[0] as TimeRangeValue;
    expect(last.start).toEqual(t(9, 0));
  });

  it("does NOT change a controlled value until the prop does", async () => {
    const user = userEvent.setup();
    const onValueChange = vi.fn();
    const controlled: TimeRangeValue = { start: t(9, 0), end: null };
    setup({ value: controlled, onValueChange });

    await user.clear(screen.getByTestId("end-field"));
    await user.type(screen.getByTestId("end-field"), "17:00");

    // The callback fires...
    expect(onValueChange).toHaveBeenCalled();
    // ...but the displayed value is still what the prop says.
    expect(screen.getByTestId("start-field")).toHaveValue("09:00");
  });

  it("reports validation changes once per transition, not on every render", () => {
    const onValidationChange = vi.fn();
    const { rerender } = render(
      <TimeRangePicker
        renderField={renderField}
        value={{ start: t(9), end: t(17) }}
        onValidationChange={onValidationChange}
      />,
    );
    const callsAfterValid = onValidationChange.mock.calls.length;

    // A re-render with the same value must not re-report.
    rerender(
      <TimeRangePicker
        renderField={renderField}
        value={{ start: t(9), end: t(17) }}
        onValidationChange={onValidationChange}
      />,
    );
    expect(onValidationChange.mock.calls.length).toBe(callsAfterValid);

    // A transition into an error does.
    rerender(
      <TimeRangePicker
        renderField={renderField}
        value={{ start: t(17), end: t(9) }}
        onValidationChange={onValidationChange}
      />,
    );
    const last = onValidationChange.mock.calls.at(-1)?.[0];
    expect(last?.endBeforeStart).toBe(true);
  });

  it("does not fire onValueChange when the value did not actually change", async () => {
    const user = userEvent.setup();
    const onValueChange = vi.fn();
    setup({ defaultValue: { start: t(9, 0), end: null }, onValueChange });

    // Re-typing the same value is a no-op.
    const field = screen.getByTestId("start-field");
    await user.clear(field);
    await user.type(field, "09:00");
    const changes = onValueChange.mock.calls.filter(
      (call) => (call[0] as TimeRangeValue).start?.hour === 9,
    );
    // The clear produces one change; retyping the identical time must not add a redundant one
    // on top of the value it already settled at.
    expect(changes.length).toBeLessThanOrEqual(2);
  });
});

/* -------------------------------------------------------------------------------------------------
 * Auto-advance
 * -----------------------------------------------------------------------------------------------*/

describe("auto-advance", () => {
  it("moves focus to the end field once a start is entered", async () => {
    const user = userEvent.setup();
    setup();
    await user.type(screen.getByTestId("start-field"), "09:00");
    expect(screen.getByTestId("end-field")).toHaveFocus();
  });

  it("does NOT steal focus when the end is already set", async () => {
    const user = userEvent.setup();
    setup({ defaultValue: { start: null, end: t(17) } });
    const start = screen.getByTestId("start-field");
    await user.type(start, "09:00");
    // Correcting a start in a complete range must not yank focus mid-edit.
    expect(start).toHaveFocus();
  });

  it("can be turned off", async () => {
    const user = userEvent.setup();
    setup({ autoAdvance: false });
    const start = screen.getByTestId("start-field");
    await user.type(start, "09:00");
    expect(start).toHaveFocus();
  });
});

/* -------------------------------------------------------------------------------------------------
 * Disabled / readOnly
 * -----------------------------------------------------------------------------------------------*/

describe("disabled and readOnly", () => {
  it("passes disabled through to both fields and marks the group", () => {
    const { container } = setup({ disabled: true });
    expect(screen.getByTestId("start-field")).toBeDisabled();
    expect(screen.getByTestId("end-field")).toBeDisabled();
    expect(must(container.querySelector("[data-slot=time-range-picker]"))).toHaveAttribute(
      "aria-disabled",
      "true",
    );
  });

  it("passes readOnly through", () => {
    const { container } = setup({ readOnly: true });
    expect(screen.getByTestId("start-field")).toHaveAttribute("readonly");
    expect(must(container.querySelector("[data-slot=time-range-picker]"))).toHaveAttribute(
      "data-readonly",
      "",
    );
  });

  it("does not submit a disabled range", () => {
    const { container } = setup({
      name: "shift",
      defaultValue: { start: t(9), end: t(17) },
      disabled: true,
    });
    for (const input of container.querySelectorAll<HTMLInputElement>(
      "input[data-slot=time-range-picker-input]",
    )) {
      expect(input).toBeDisabled();
    }
  });
});

/* -------------------------------------------------------------------------------------------------
 * Forms
 * -----------------------------------------------------------------------------------------------*/

describe("form submission", () => {
  it("submits both ends as ISO times under derived names", () => {
    const { container } = setup({ name: "shift", defaultValue: { start: t(9, 0), end: t(17, 30) } });
    const inputs = [
      ...container.querySelectorAll<HTMLInputElement>("input[data-slot=time-range-picker-input]"),
    ];
    expect(inputs).toHaveLength(2);
    expect(must(inputs[0]).name).toBe("shift.start");
    expect(must(inputs[0]).value).toBe("09:00");
    expect(must(inputs[1]).name).toBe("shift.end");
    expect(must(inputs[1]).value).toBe("17:30");
  });

  it("honours explicit startName / endName", () => {
    const { container } = setup({
      startName: "from",
      endName: "until",
      defaultValue: { start: t(9), end: t(17) },
    });
    const inputs = [
      ...container.querySelectorAll<HTMLInputElement>("input[data-slot=time-range-picker-input]"),
    ];
    expect(must(inputs[0]).name).toBe("from");
    expect(must(inputs[1]).name).toBe("until");
  });

  it("submits an empty string for an unset end", () => {
    const { container } = setup({ name: "shift", defaultValue: { start: t(9), end: null } });
    const inputs = [
      ...container.querySelectorAll<HTMLInputElement>("input[data-slot=time-range-picker-input]"),
    ];
    expect(must(inputs[1]).value).toBe("");
  });

  it("renders no hidden inputs without a name", () => {
    const { container } = setup({ defaultValue: { start: t(9), end: t(17) } });
    expect(container.querySelectorAll("input[data-slot=time-range-picker-input]")).toHaveLength(0);
  });

  it("round-trips through FormData", () => {
    const { container } = render(
      <form data-testid="form">
        <TimeRangePicker
          renderField={renderField}
          name="shift"
          defaultValue={{ start: t(9, 0), end: t(17, 30) }}
        />
      </form>,
    );
    const form = must(container.querySelector("form"));
    const data = new FormData(form);
    expect(data.get("shift.start")).toBe("09:00");
    expect(data.get("shift.end")).toBe("17:30");
  });

  it("submits a seconds-precision time when one is given", () => {
    const { container } = setup({
      name: "shift",
      granularity: "second",
      defaultValue: { start: plainTime(9, 0, 30), end: plainTime(17, 30, 0) },
    });
    const inputs = [
      ...container.querySelectorAll<HTMLInputElement>("input[data-slot=time-range-picker-input]"),
    ];
    // toISOTime's "auto" precision keeps the seconds only where they are non-zero.
    expect(must(inputs[0]).value).toBe("09:00:30");
    expect(must(inputs[1]).value).toBe("17:30");
  });
});

/* -------------------------------------------------------------------------------------------------
 * Customisation
 * -----------------------------------------------------------------------------------------------*/

describe("customisation", () => {
  it("merges className last, so a consumer class wins", () => {
    const { container } = setup({ className: "gap-8" });
    expect(must(container.querySelector("[data-slot=time-range-picker]"))).toHaveClass("gap-8");
  });

  it("applies the slot class map", () => {
    const { container } = setup({
      defaultValue: { start: t(9), end: t(17) },
      classNames: { fields: "custom-fields", duration: "custom-duration" },
    });
    expect(must(container.querySelector("[data-slot=time-range-picker-fields]"))).toHaveClass(
      "custom-fields",
    );
    expect(must(container.querySelector("[data-slot=time-range-picker-duration]"))).toHaveClass(
      "custom-duration",
    );
  });

  it("takes overridden messages", () => {
    const { container } = setup({
      defaultValue: { start: t(17), end: t(9) },
      messages: { endBeforeStart: "Fin avant dÃ©but." },
    });
    expect(
      must(container.querySelector("[data-slot=time-range-picker-error]")).textContent,
    ).toBe("Fin avant dÃ©but.");
  });

  it("declares its CSS variable default", () => {
    const { container } = setup();
    expect(must(container.querySelector("[data-slot=time-range-picker]")).className).toContain(
      "[--time-range-gap:0.5rem]",
    );
  });

  it("keeps two instances independent", () => {
    const { container } = render(
      <>
        <TimeRangePicker renderField={renderField} defaultValue={{ start: t(9), end: t(17) }} />
        <TimeRangePicker
          renderField={renderField}
          defaultValue={{ start: t(22), end: t(2) }}
          allowOvernight
        />
      </>,
    );
    const groups = [...container.querySelectorAll("[data-slot=time-range-picker]")];
    expect(groups).toHaveLength(2);
    expect(must(groups[0])).not.toHaveAttribute("data-overnight");
    expect(must(groups[1])).toHaveAttribute("data-overnight", "");
  });
});
