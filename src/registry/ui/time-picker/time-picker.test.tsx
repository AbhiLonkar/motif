import * as React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expectNoAxeViolations } from "@/test/axe";
import { must } from "@/test/must";
import { MS_PER_MINUTE, plainTime, toISOTime, type PlainTime } from "@/lib/datetime";
import {
  TimePicker,
  TimePickerContent,
  TimePickerField,
  TimePickerFooter,
  TimePickerList,
  TimePickerTrigger,
  addMinutesToTime,
  generateTimeSlots,
  type LoadTimeSlots,
  type TimePickerFieldRenderProps,
  type TimePickerProps,
  type TimeSlot,
} from "./time-picker";

const t = (hour: number, minute = 0): PlainTime => plainTime(hour, minute);

/**
 * A stand-in for TimeField.
 *
 * The real one is another family, which this component may not import (check:registry enforces
 * it) — which is why `TimePickerField` takes a render prop. A text input exercises everything
 * this family owns: the list, the panel, the footer and submission.
 */
function StubField(props: TimePickerFieldRenderProps) {
  const { value, onValueChange, ref, disabled, readOnly } = props;
  const inputRef = React.useRef<HTMLInputElement>(null);
  React.useImperativeHandle(ref, () => ({ focus: () => inputRef.current?.focus() }));
  return (
    <input
      ref={inputRef}
      aria-label="Time"
      disabled={disabled}
      readOnly={readOnly}
      value={value ? toISOTime(value, "minute") : ""}
      onChange={(event) => {
        const match = /^(\d{2}):(\d{2})$/.exec(event.target.value);
        onValueChange?.(match ? t(Number(match[1]), Number(match[2])) : null);
      }}
    />
  );
}

function Picker(props: Partial<TimePickerProps> = {}) {
  const { children, ...rest } = props;
  return (
    <TimePicker locale="en-US" {...rest}>
      <TimePickerField>{(fieldProps) => <StubField {...fieldProps} />}</TimePickerField>
      <TimePickerTrigger />
      {children ?? (
        <TimePickerContent>
          <TimePickerList />
          <TimePickerFooter />
        </TimePickerContent>
      )}
    </TimePicker>
  );
}

/** The panel is portalled to the body, so queries run against the whole screen. */
async function open(user: ReturnType<typeof userEvent.setup>) {
  await user.click(screen.getByRole("button", { name: /choose a time|time/i }));
  return screen.findByRole("listbox");
}

function optionTexts(): string[] {
  return screen.getAllByRole("option").map((option) => option.textContent?.trim() ?? "");
}

function activeOptionText(listbox: HTMLElement): string {
  const id = listbox.getAttribute("aria-activedescendant");
  if (!id) return "";
  return must(document.getElementById(id)).textContent?.trim() ?? "";
}

describe("generateTimeSlots", () => {
  it("measures the grid from midnight, not from the window start", () => {
    // A 15-minute step lands on :00/:15/:30/:45 even though the window opens at 09:05.
    const slots = generateTimeSlots(15 * MS_PER_MINUTE, t(9, 5), t(10));
    expect(slots.map((slot) => toISOTime(slot.time, "minute"))).toEqual([
      "09:15",
      "09:30",
      "09:45",
      "10:00",
    ]);
  });

  it("covers a whole day when unbounded", () => {
    expect(generateTimeSlots(30 * MS_PER_MINUTE)).toHaveLength(48);
  });

  it("returns nothing for a non-finite or non-positive step", () => {
    expect(generateTimeSlots(0)).toEqual([]);
    expect(generateTimeSlots(-1)).toEqual([]);
    expect(generateTimeSlots(Number.NaN)).toEqual([]);
  });

  it("is empty when max is before min", () => {
    expect(generateTimeSlots(30 * MS_PER_MINUTE, t(17), t(9))).toEqual([]);
  });
});

describe("addMinutesToTime", () => {
  it("adds within the day", () => {
    expect(addMinutesToTime(t(9, 45), 30)).toEqual(t(10, 15));
  });

  it("wraps across midnight in both directions", () => {
    expect(addMinutesToTime(t(23, 45), 30)).toEqual(t(0, 15));
    expect(addMinutesToTime(t(0, 15), -30)).toEqual(t(23, 45));
  });
});

describe("TimePicker: opening and ARIA", () => {
  it("links the trigger to the dialog and reports expansion", async () => {
    const user = userEvent.setup();
    render(<Picker />);
    const trigger = screen.getByRole("button", { name: /choose a time|time/i });
    expect(trigger).toHaveAttribute("aria-expanded", "false");
    expect(trigger).toHaveAttribute("aria-haspopup", "dialog");

    await user.click(trigger);
    await screen.findByRole("listbox");
    expect(trigger).toHaveAttribute("aria-expanded", "true");
  });

  it("keeps DOM focus on the listbox and points at the highlight with aria-activedescendant", async () => {
    const user = userEvent.setup();
    render(<Picker defaultValue={t(9)} />);
    const listbox = await open(user);

    await waitFor(() => expect(listbox).toHaveFocus());
    // Virtual focus: no option is ever the focused element.
    for (const option of screen.getAllByRole("option")) {
      expect(option).not.toHaveFocus();
    }
    expect(listbox).toHaveAttribute("aria-activedescendant");
    expect(activeOptionText(listbox)).toMatch(/9:00/);
  });

  it("marks the selected slot with aria-selected", async () => {
    const user = userEvent.setup();
    render(<Picker defaultValue={t(9, 30)} />);
    await open(user);
    const selected = screen.getAllByRole("option").filter((o) => o.getAttribute("aria-selected") === "true");
    expect(selected).toHaveLength(1);
    expect(must(selected[0]).textContent).toMatch(/9:30/);
  });
});

describe("TimePicker: list keyboard", () => {
  it("moves the highlight with ArrowDown and ArrowUp", async () => {
    const user = userEvent.setup();
    render(<Picker defaultValue={t(9)} />);
    const listbox = await open(user);

    await user.keyboard("{ArrowDown}");
    expect(activeOptionText(listbox)).toMatch(/9:30/);
    await user.keyboard("{ArrowUp}");
    expect(activeOptionText(listbox)).toMatch(/9:00/);
  });

  it("clamps rather than looping at both ends", async () => {
    const user = userEvent.setup();
    render(<Picker defaultValue={t(0)} />);
    const listbox = await open(user);

    // A time list is an ordered quantity: Up at 00:00 must not jump to 23:30.
    await user.keyboard("{ArrowUp}");
    expect(activeOptionText(listbox)).toMatch(/12:00\s*AM/);

    await user.keyboard("{End}");
    expect(activeOptionText(listbox)).toMatch(/11:30\s*PM/);
    await user.keyboard("{ArrowDown}");
    expect(activeOptionText(listbox)).toMatch(/11:30\s*PM/);
  });

  it("jumps to the ends with Home and End", async () => {
    const user = userEvent.setup();
    render(<Picker defaultValue={t(12)} />);
    const listbox = await open(user);

    await user.keyboard("{Home}");
    expect(activeOptionText(listbox)).toMatch(/12:00\s*AM/);
    await user.keyboard("{End}");
    expect(activeOptionText(listbox)).toMatch(/11:30\s*PM/);
  });

  it("moves by a page with PageDown and PageUp", async () => {
    const user = userEvent.setup();
    render(<Picker defaultValue={t(0)} />);
    const listbox = await open(user);

    const before = activeOptionText(listbox);
    await user.keyboard("{PageDown}");
    const after = activeOptionText(listbox);
    expect(after).not.toBe(before);
    await user.keyboard("{PageUp}");
    expect(activeOptionText(listbox)).toBe(before);
  });

  it("selects the highlighted slot with Enter and with Space", async () => {
    const onValueChange = vi.fn();
    const user = userEvent.setup();
    render(<Picker defaultValue={t(9)} onValueChange={onValueChange} />);
    await open(user);

    await user.keyboard("{ArrowDown}{Enter}");
    expect(onValueChange).toHaveBeenCalledWith(t(9, 30));

    await open(user);
    await user.keyboard("{ArrowDown}[Space]");
    expect(onValueChange).toHaveBeenLastCalledWith(t(10));
  });
});

describe("TimePicker: typeahead", () => {
  it("jumps to an hour from one digit, and to the 24-hour hour from two", async () => {
    const user = userEvent.setup();
    render(<Picker defaultValue={t(0)} />);
    const listbox = await open(user);

    await user.keyboard("9");
    expect(activeOptionText(listbox)).toMatch(/9:00\s*AM/);

    // Two digits read as a 24-hour hour, so "14" finds 2 PM even in an h12 list.
    await user.keyboard("14");
    expect(activeOptionText(listbox)).toMatch(/2:00\s*PM/);
  });

  it("does not move the highlight for an hour that is not offered", async () => {
    const user = userEvent.setup();
    render(<Picker defaultValue={t(9)} minTime={t(9)} maxTime={t(12)} />);
    const listbox = await open(user);

    await user.keyboard("3");
    expect(activeOptionText(listbox)).toMatch(/9:00/);
  });
});

describe("TimePicker: selection and control", () => {
  it("selects a slot on click, fires the callback and closes", async () => {
    const onValueChange = vi.fn();
    const user = userEvent.setup();
    render(<Picker onValueChange={onValueChange} />);
    await open(user);

    await user.click(screen.getByRole("option", { name: /^9:30\s*AM$/i }));
    expect(onValueChange).toHaveBeenCalledWith(t(9, 30));
    await waitFor(() => expect(screen.queryByRole("listbox")).not.toBeInTheDocument());
  });

  it("stays open when closeOnSelect is false", async () => {
    const user = userEvent.setup();
    render(<Picker closeOnSelect={false} />);
    await open(user);

    await user.click(screen.getByRole("option", { name: /^9:30\s*AM$/i }));
    expect(screen.getByRole("listbox")).toBeInTheDocument();
  });

  it("does not change a controlled value until the prop does", async () => {
    const onValueChange = vi.fn();
    const user = userEvent.setup();
    const { rerender } = render(
      <Picker value={t(9)} onValueChange={onValueChange} closeOnSelect={false} />,
    );
    await open(user);

    await user.click(screen.getByRole("option", { name: /^11:00\s*AM$/i }));
    expect(onValueChange).toHaveBeenCalledWith(t(11));
    // The value is the consumer's to change.
    expect(screen.getByLabelText("Time")).toHaveValue("09:00");

    rerender(<Picker value={t(11)} onValueChange={onValueChange} closeOnSelect={false} />);
    expect(screen.getByLabelText("Time")).toHaveValue("11:00");
  });

  it("tracks the value when uncontrolled", async () => {
    const user = userEvent.setup();
    render(<Picker defaultValue={t(9)} />);
    await open(user);
    await user.click(screen.getByRole("option", { name: /^2:00\s*PM$/i }));
    expect(screen.getByLabelText("Time")).toHaveValue("14:00");
  });

  it("reports opening and closing", async () => {
    const onOpenChange = vi.fn();
    const user = userEvent.setup();
    render(<Picker onOpenChange={onOpenChange} />);
    await open(user);
    expect(onOpenChange).toHaveBeenCalledWith(true);

    await user.keyboard("{Escape}");
    await waitFor(() => expect(onOpenChange).toHaveBeenLastCalledWith(false));
  });
});

describe("TimePicker: bounds and step", () => {
  it("offers only slots inside min/max", async () => {
    const user = userEvent.setup();
    render(<Picker minTime={t(9)} maxTime={t(11)} step={60} />);
    await open(user);
    expect(optionTexts()).toEqual(["9:00 AM", "10:00 AM", "11:00 AM"]);
  });

  it("honours the step", async () => {
    const user = userEvent.setup();
    render(<Picker minTime={t(9)} maxTime={t(10)} step={15} />);
    await open(user);
    expect(optionTexts()).toEqual(["9:00 AM", "9:15 AM", "9:30 AM", "9:45 AM", "10:00 AM"]);
  });

  it("disables a loaded slot rather than hiding it", async () => {
    const loadSlots: LoadTimeSlots = async () => [
      { time: t(9) },
      { time: t(9, 30), disabled: true },
      { time: t(10) },
    ];
    const user = userEvent.setup();
    render(<Picker loadSlots={loadSlots} slotsKey="2026-12-11" />);
    await user.click(screen.getByRole("button", { name: /choose a time|time/i }));
    await screen.findByRole("option", { name: /9:30/ });

    const disabled = screen.getByRole("option", { name: /9:30/ });
    expect(disabled).toHaveAttribute("aria-disabled", "true");
  });

  it("skips a disabled slot with the arrow keys and will not select it", async () => {
    const onValueChange = vi.fn();
    const loadSlots: LoadTimeSlots = async () => [
      { time: t(9) },
      { time: t(9, 30), disabled: true },
      { time: t(10) },
    ];
    const user = userEvent.setup();
    render(<Picker loadSlots={loadSlots} slotsKey="2026-12-11" onValueChange={onValueChange} />);
    await user.click(screen.getByRole("button", { name: /choose a time|time/i }));
    await screen.findByRole("option", { name: /9:30/ });
    const listbox = screen.getByRole("listbox");
    await waitFor(() => expect(listbox).toHaveFocus());

    await user.keyboard("{Home}");
    expect(activeOptionText(listbox)).toMatch(/9:00/);
    await user.keyboard("{ArrowDown}");
    expect(activeOptionText(listbox)).toMatch(/10:00/);

    await user.click(screen.getByRole("option", { name: /9:30/ }));
    expect(onValueChange).not.toHaveBeenCalled();
  });
});

describe("TimePicker: async slots", () => {
  it("shows a busy state, then the loaded slots", async () => {
    let release: (slots: readonly TimeSlot[]) => void = () => {};
    const loadSlots: LoadTimeSlots = () =>
      new Promise<readonly TimeSlot[]>((resolve) => {
        release = resolve;
      });

    const user = userEvent.setup();
    render(<Picker loadSlots={loadSlots} slotsKey="2026-12-11" />);
    await user.click(screen.getByRole("button", { name: /choose a time|time/i }));

    const busy = await screen.findByRole("status");
    expect(busy).toHaveAttribute("aria-busy", "true");

    release([{ time: t(9) }, { time: t(10) }]);
    await waitFor(() => expect(optionTexts()).toEqual(["9:00 AM", "10:00 AM"]));
  });

  it("shows an alert with Retry on failure, and recovers", async () => {
    let attempt = 0;
    const loadSlots: LoadTimeSlots = async () => {
      attempt += 1;
      if (attempt === 1) throw new Error("offline");
      return [{ time: t(9) }];
    };

    const user = userEvent.setup();
    render(<Picker loadSlots={loadSlots} slotsKey="2026-12-11" />);
    await user.click(screen.getByRole("button", { name: /choose a time|time/i }));

    const alert = await screen.findByRole("alert");
    const retry = within(alert).getByRole("button", { name: /retry/i });
    await user.click(retry);
    await waitFor(() => expect(optionTexts()).toEqual(["9:00 AM"]));
  });

  it("drops a stale response when the key changes", async () => {
    const resolvers = new Map<string, (slots: readonly TimeSlot[]) => void>();
    const loadSlots: LoadTimeSlots = (date) =>
      new Promise<readonly TimeSlot[]>((resolve) => {
        resolvers.set(date ?? "", resolve);
      });

    // The key changes through a prop rather than a click on an outside button: the panel is a
    // popover with `focusOutDismiss`, so clicking anything outside it legitimately closes it,
    // and the picker would be gone before the second request could be observed.
    const user = userEvent.setup();
    const { rerender } = render(<Picker loadSlots={loadSlots} slotsKey="day-1" />);
    // Only the skeleton is on screen while loading, so wait for the request, not for a listbox.
    await user.click(screen.getByRole("button", { name: /choose a time|time/i }));
    await waitFor(() => expect(resolvers.has("day-1")).toBe(true));

    rerender(<Picker loadSlots={loadSlots} slotsKey="day-2" />);
    await waitFor(() => expect(resolvers.has("day-2")).toBe(true));

    // The second request settles first; the first must never overwrite it.
    must(resolvers.get("day-2"))([{ time: t(14) }]);
    await waitFor(() => expect(optionTexts()).toEqual(["2:00 PM"]));

    must(resolvers.get("day-1"))([{ time: t(9) }]);
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(optionTexts()).toEqual(["2:00 PM"]);
  });

  it("announces how many slots are offered", async () => {
    const user = userEvent.setup();
    render(<Picker minTime={t(9)} maxTime={t(10)} step={60} />);
    await open(user);
    await waitFor(() => {
      const live = screen.getAllByRole("status").map((node) => node.textContent ?? "");
      expect(live.join(" ")).toMatch(/2/);
    });
  });
});

describe("TimePicker: footer", () => {
  beforeEach(() => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("rounds Now UP to the next slot, never into the past", async () => {
    vi.setSystemTime(new Date("2026-12-11T09:07:00Z"));
    const onValueChange = vi.fn();
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    render(<Picker timeZone="UTC" step={15} onValueChange={onValueChange} />);
    await open(user);

    await user.click(screen.getByText("Now"));
    // 09:07 with a 15-minute step is 09:15 — 09:00 has already gone.
    expect(onValueChange).toHaveBeenCalledWith(t(9, 15));
  });

  it("keeps an exact reading rather than advancing a whole step", async () => {
    vi.setSystemTime(new Date("2026-12-11T09:30:00Z"));
    const onValueChange = vi.fn();
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    render(<Picker timeZone="UTC" step={15} onValueChange={onValueChange} />);
    await open(user);

    await user.click(screen.getByText("Now"));
    expect(onValueChange).toHaveBeenCalledWith(t(9, 30));
  });

  it("disables Now rather than clamping when no slot is left", async () => {
    vi.setSystemTime(new Date("2026-12-11T18:00:00Z"));
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    render(<Picker timeZone="UTC" minTime={t(9)} maxTime={t(17)} step={30} />);
    await open(user);

    // A button labelled "Now" that picks 17:00 would be a lie.
    expect(screen.getByText("Now").closest("button")).toBeDisabled();
  });

  it("clears the value", async () => {
    const onValueChange = vi.fn();
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    render(<Picker defaultValue={t(9)} onValueChange={onValueChange} />);
    await open(user);

    await user.click(screen.getByText("Clear"));
    expect(onValueChange).toHaveBeenCalledWith(null);
  });
});

describe("TimePicker: draft mode", () => {
  it("holds the change until Apply", async () => {
    const onValueChange = vi.fn();
    const user = userEvent.setup();
    render(<Picker draft defaultValue={t(9)} onValueChange={onValueChange} />);
    await open(user);

    await user.click(screen.getByRole("option", { name: /^11:00\s*AM$/i }));
    expect(onValueChange).not.toHaveBeenCalled();

    await user.click(screen.getByText("Apply"));
    expect(onValueChange).toHaveBeenCalledWith(t(11));
  });

  it("reverts on Cancel, and on Escape", async () => {
    const onValueChange = vi.fn();
    const user = userEvent.setup();
    render(<Picker draft defaultValue={t(9)} onValueChange={onValueChange} />);

    await open(user);
    await user.click(screen.getByRole("option", { name: /^11:00\s*AM$/i }));
    await user.click(screen.getByText("Cancel"));
    expect(onValueChange).not.toHaveBeenCalled();
    expect(screen.getByLabelText("Time")).toHaveValue("09:00");

    await open(user);
    await user.click(screen.getByRole("option", { name: /^11:00\s*AM$/i }));
    await user.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByRole("listbox")).not.toBeInTheDocument());
    expect(onValueChange).not.toHaveBeenCalled();
    expect(screen.getByLabelText("Time")).toHaveValue("09:00");
  });
});

describe("TimePicker: disabled and read-only", () => {
  it("does not open when disabled", async () => {
    const user = userEvent.setup();
    render(<Picker disabled />);
    const trigger = screen.getByRole("button", { name: /choose a time|time/i });
    expect(trigger).toBeDisabled();

    await user.click(trigger);
    expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
  });

  it("does not change the value when read-only", async () => {
    const onValueChange = vi.fn();
    const user = userEvent.setup();
    render(<Picker readOnly defaultValue={t(9)} onValueChange={onValueChange} />);
    const trigger = screen.getByRole("button", { name: /choose a time|time/i });
    await user.click(trigger);

    if (screen.queryByRole("listbox")) {
      await user.click(screen.getByRole("option", { name: /^11:00\s*AM$/i }));
    }
    expect(onValueChange).not.toHaveBeenCalled();
    expect(screen.getByLabelText("Time")).toHaveValue("09:00");
  });
});

describe("TimePicker: forms", () => {
  it("submits HH:mm under its name", async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn((event: React.FormEvent<HTMLFormElement>) => {
      event.preventDefault();
    });
    render(
      <form onSubmit={onSubmit}>
        <Picker name="start" defaultValue={t(14, 30)} />
        <button type="submit">Save</button>
      </form>,
    );

    const form = must(document.querySelector("form"));
    expect(new FormData(form).get("start")).toBe("14:30");
    await user.click(screen.getByRole("button", { name: "Save" }));
    expect(onSubmit).toHaveBeenCalled();
  });

  it("submits an empty string with no value", () => {
    render(
      <form>
        <Picker name="start" />
      </form>,
    );
    const form = must(document.querySelector("form"));
    expect(new FormData(form).get("start")).toBe("");
  });

  it("renders no hidden input without a name", () => {
    const { container } = render(<Picker />);
    expect(container.querySelector("input[type=hidden]")).toBeNull();
  });
});

describe("TimePicker: messages", () => {
  it("takes a partial override without blanking the rest", async () => {
    const user = userEvent.setup();
    render(<Picker messages={{ now: "Right now" }} />);
    await open(user);
    expect(screen.getByText("Right now")).toBeInTheDocument();
    expect(screen.getByText("Clear")).toBeInTheDocument();
  });
});

describe("TimePicker: axe", () => {
  it("has no violations when closed", async () => {
    const { container } = render(<Picker defaultValue={t(9)} />);
    await expectNoAxeViolations(container);
  });

  it("has no violations with the list open", async () => {
    const user = userEvent.setup();
    render(<Picker defaultValue={t(9)} />);
    await open(user);
    await expectNoAxeViolations(must(document.body));
  });

  it("has no violations while loading", async () => {
    const loadSlots: LoadTimeSlots = () => new Promise<readonly TimeSlot[]>(() => {});
    const user = userEvent.setup();
    render(<Picker loadSlots={loadSlots} slotsKey="2026-12-11" />);
    await user.click(screen.getByRole("button", { name: /choose a time|time/i }));
    await screen.findByRole("status");
    await expectNoAxeViolations(must(document.body));
  });

  it("has no violations in the error state", async () => {
    const loadSlots: LoadTimeSlots = async () => {
      throw new Error("offline");
    };
    const user = userEvent.setup();
    render(<Picker loadSlots={loadSlots} slotsKey="2026-12-11" />);
    await user.click(screen.getByRole("button", { name: /choose a time|time/i }));
    await screen.findByRole("alert");
    await expectNoAxeViolations(must(document.body));
  });
});
