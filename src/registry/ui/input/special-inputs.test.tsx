import * as React from "react";
import { act, fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Controller, useForm } from "react-hook-form";
import { describe, expect, it, vi } from "vitest";
import { expectNoAxeViolations } from "@/test/axe";
import { Field, FieldDescription, FieldLabel } from "@/registry/ui/field";
import {
  NumberInput,
  clampNumber,
  decimalsOf,
  getNumberSeparators,
  isPartialNumber,
  parseNumber,
  roundTo,
} from "./number-input";
import { OTPInput, sanitizeOTP } from "./otp-input";
import { TagsInput, addTags, splitTags } from "./tags-input";
import {
  MaskedInput,
  applyMask,
  caretForRawIndex,
  maskEdit,
  maskPlaceholder,
  unmask,
} from "./masked-input";

const control = (value: unknown, setValue = vi.fn()) => ({
  name: "field",
  value,
  setValue,
  onBlur: vi.fn(),
  ref: vi.fn(),
});

/* =================================================================================================
 * NumberInput
 * ===============================================================================================*/

describe("number helpers", () => {
  it("derives separators from the locale", () => {
    expect(getNumberSeparators("en-US")).toMatchObject({ group: ",", decimal: "." });
    expect(getNumberSeparators("de-DE")).toMatchObject({ group: ".", decimal: "," });
    expect(getNumberSeparators("not a locale!!")).toMatchObject({ group: ",", decimal: "." });
  });

  it("parses locale text", () => {
    expect(parseNumber("1,234.5", "en-US")).toBe(1234.5);
    expect(parseNumber("1.234,5", "de-DE")).toBe(1234.5);
    expect(parseNumber("$1,234.50", "en-US")).toBe(1234.5);
    expect(parseNumber("-12", "en-US")).toBe(-12);
    expect(parseNumber("-0", "en-US")).toBe(0);
    expect(parseNumber("１２", "en-US")).toBe(12);
    expect(parseNumber("", "en-US")).toBeNull();
    expect(parseNumber("-", "en-US")).toBeNull();
    expect(parseNumber("abc", "en-US")).toBeNull();
    expect(parseNumber("1.2.3", "en-US")).toBeNull();
  });

  it("accepts intermediate typing states only", () => {
    for (const ok of ["", "-", "1.", "-0.", "12"]) expect(isPartialNumber(ok, "en-US")).toBe(true);
    expect(isPartialNumber("1,", "de-DE")).toBe(true);
    expect(isPartialNumber("1a", "en-US")).toBe(false);
    expect(isPartialNumber("1..2", "en-US")).toBe(false);
  });

  it("clamps, rounds and counts decimals", () => {
    expect(clampNumber(5, 0, 3)).toBe(3);
    expect(clampNumber(-5, 0)).toBe(0);
    expect(roundTo(0.1 + 0.2, 2)).toBe(0.3);
    expect(decimalsOf(0.25)).toBe(2);
    expect(decimalsOf(1e-7)).toBe(7);
    expect(decimalsOf(Number.NaN)).toBe(0);
  });
});

describe("NumberInput", () => {
  it("is a spinbutton; empty is null, not 0; formats on blur", async () => {
    const user = userEvent.setup();
    const onValueChange = vi.fn();
    render(<NumberInput aria-label="Qty" locale="en-US" onValueChange={onValueChange} />);
    const input = screen.getByRole("spinbutton", { name: "Qty" });
    expect(input).toHaveAttribute("type", "text");
    expect(input).toHaveAttribute("inputmode", "decimal");
    expect(input).not.toHaveAttribute("aria-valuenow");

    await user.type(input, "1234.5");
    expect(onValueChange).toHaveBeenLastCalledWith(1234.5);
    await user.tab();
    expect(input).toHaveValue("1,234.5");
    expect(input).toHaveAttribute("aria-valuenow", "1234.5");

    await user.clear(input);
    expect(onValueChange).toHaveBeenLastCalledWith(null);
    await user.type(input, "0");
    expect(onValueChange).toHaveBeenLastCalledWith(0);
  });

  it("parses de-DE input", async () => {
    const user = userEvent.setup();
    const onValueChange = vi.fn();
    render(<NumberInput aria-label="Betrag" locale="de-DE" onValueChange={onValueChange} />);
    const input = screen.getByRole("spinbutton");
    await user.type(input, "1234,5");
    expect(onValueChange).toHaveBeenLastCalledWith(1234.5);
    await user.tab();
    expect(input).toHaveValue("1.234,5");
  });

  it("allows intermediate states and rejects letters", async () => {
    const user = userEvent.setup();
    const onValueChange = vi.fn();
    render(<NumberInput aria-label="Qty" locale="en-US" onValueChange={onValueChange} />);
    const input = screen.getByRole("spinbutton");
    await user.type(input, "-");
    expect(input).toHaveValue("-");
    expect(onValueChange).not.toHaveBeenCalled();
    await user.type(input, "1.");
    expect(input).toHaveValue("-1.");
    expect(onValueChange).toHaveBeenLastCalledWith(-1);
    await user.type(input, "x");
    expect(input).toHaveValue("-1.");
  });

  it("clamps and rounds on blur and on Enter", async () => {
    const user = userEvent.setup();
    const onValueChange = vi.fn();
    render(
      <NumberInput
        aria-label="Qty"
        locale="en-US"
        min={0}
        max={10}
        precision={1}
        onValueChange={onValueChange}
      />,
    );
    const input = screen.getByRole("spinbutton");
    await user.type(input, "50");
    await user.tab();
    expect(input).toHaveValue("10.0");
    expect(onValueChange).toHaveBeenLastCalledWith(10);
    await user.clear(input);
    await user.type(input, "3.14{Enter}");
    expect(input).toHaveValue("3.1");
    expect(onValueChange).toHaveBeenLastCalledWith(3.1);
  });

  it("formats currency on blur and shows the raw number while focused", async () => {
    const user = userEvent.setup();
    render(
      <NumberInput
        aria-label="Price"
        locale="en-US"
        defaultValue={1234.5}
        formatOptions={{ style: "currency", currency: "USD" }}
      />,
    );
    const input = screen.getByRole("spinbutton");
    expect(input).toHaveValue("$1,234.50");
    await user.click(input);
    expect(input).toHaveValue("1234.5");
    await user.tab();
    expect(input).toHaveValue("$1,234.50");
  });

  it("steps with the keyboard", async () => {
    const user = userEvent.setup();
    const onValueChange = vi.fn();
    render(
      <NumberInput
        aria-label="Qty"
        locale="en-US"
        defaultValue={5}
        min={0}
        max={100}
        step={2}
        onValueChange={onValueChange}
      />,
    );
    const input = screen.getByRole("spinbutton");
    await user.click(input);
    await user.keyboard("{ArrowUp}");
    expect(onValueChange).toHaveBeenLastCalledWith(7);
    await user.keyboard("{ArrowDown}{ArrowDown}");
    expect(onValueChange).toHaveBeenLastCalledWith(3);
    await user.keyboard("{PageUp}");
    expect(onValueChange).toHaveBeenLastCalledWith(23);
    await user.keyboard("{PageDown}");
    expect(onValueChange).toHaveBeenLastCalledWith(3);
    await user.keyboard("{End}");
    expect(onValueChange).toHaveBeenLastCalledWith(100);
    expect(screen.getByRole("button", { name: "Increase" })).toBeDisabled();
    await user.keyboard("{Home}");
    expect(onValueChange).toHaveBeenLastCalledWith(0);
    expect(screen.getByRole("button", { name: "Decrease" })).toBeDisabled();
    expect(input).toHaveAttribute("aria-valuemin", "0");
    expect(input).toHaveAttribute("aria-valuemax", "100");
  });

  it("is controlled: the value only changes when the prop does", async () => {
    const user = userEvent.setup();
    const onValueChange = vi.fn();
    const { rerender } = render(
      <NumberInput aria-label="Qty" locale="en-US" value={5} onValueChange={onValueChange} />,
    );
    const input = screen.getByRole("spinbutton");
    await user.click(input);
    await user.keyboard("{ArrowUp}");
    expect(onValueChange).toHaveBeenCalledWith(6);
    expect(input).toHaveValue("5");
    rerender(
      <NumberInput aria-label="Qty" locale="en-US" value={6} onValueChange={onValueChange} />,
    );
    expect(input).toHaveValue("6");
    rerender(
      <NumberInput aria-label="Qty" locale="en-US" value={null} onValueChange={onValueChange} />,
    );
    expect(input).toHaveValue("");
  });

  it("repeats while a button is held and stops on pointerup", () => {
    vi.useFakeTimers();
    const onValueChange = vi.fn();
    render(
      <NumberInput
        aria-label="Qty"
        locale="en-US"
        defaultValue={0}
        onValueChange={onValueChange}
      />,
    );
    const increase = screen.getByRole("button", { name: "Increase" });
    expect(increase).toHaveAttribute("tabindex", "-1");
    fireEvent.pointerDown(increase);
    expect(onValueChange).toHaveBeenCalledTimes(1);
    act(() => {
      vi.advanceTimersByTime(400 + 50 * 3);
    });
    expect(onValueChange.mock.calls.length).toBeGreaterThanOrEqual(3);
    fireEvent.pointerUp(increase);
    const count = onValueChange.mock.calls.length;
    act(() => {
      vi.advanceTimersByTime(1000);
    });
    expect(onValueChange).toHaveBeenCalledTimes(count);
  });

  it("only uses the wheel when allowed and focused", () => {
    const onValueChange = vi.fn();
    render(
      <NumberInput
        aria-label="Qty"
        locale="en-US"
        defaultValue={1}
        allowWheel
        onValueChange={onValueChange}
      />,
    );
    const input = screen.getByRole("spinbutton");
    fireEvent.wheel(input, { deltaY: -10 });
    expect(onValueChange).not.toHaveBeenCalled();
    act(() => input.focus());
    fireEvent.wheel(input, { deltaY: -10 });
    expect(onValueChange).toHaveBeenLastCalledWith(2);
  });

  it("submits the text under name and the number under rawName", async () => {
    const user = userEvent.setup();
    render(
      <form aria-label="f">
        <NumberInput aria-label="Qty" locale="en-US" name="qty" rawName="qtyRaw" />
      </form>,
    );
    await user.type(screen.getByRole("spinbutton"), "1234.5");
    await user.tab();
    const data = new FormData(screen.getByRole("form"));
    expect(data.get("qty")).toBe("1,234.5");
    expect(data.get("qtyRaw")).toBe("1234.5");
  });

  it("forwards the ref to the real input", () => {
    const ref = React.createRef<HTMLInputElement>();
    render(<NumberInput aria-label="Qty" ref={ref} />);
    expect(ref.current).toBe(screen.getByRole("spinbutton"));
  });

  it("works with React Hook Form register()", async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn();
    function Form() {
      const { register, handleSubmit } = useForm<{ qty: number | null }>();
      return (
        <form onSubmit={(e) => void handleSubmit((d) => onSubmit(d))(e)}>
          <NumberInput
            aria-label="Qty"
            locale="en-US"
            max={1000}
            {...register("qty", { setValueAs: (v: string) => parseNumber(v, "en-US") })}
          />
          <button type="submit">Save</button>
        </form>
      );
    }
    render(<Form />);
    await user.type(screen.getByRole("spinbutton"), "1500");
    await user.tab();
    await user.click(screen.getByRole("button", { name: "Save" }));
    expect(onSubmit).toHaveBeenCalledWith({ qty: 1000 });
  });

  it("is wired inside Field and binds to form state", async () => {
    const user = userEvent.setup();
    const setValue = vi.fn();
    render(
      <Field control={control(3, setValue)}>
        <FieldLabel>Quantity</FieldLabel>
        <NumberInput locale="en-US" />
        <FieldDescription>How many</FieldDescription>
      </Field>,
    );
    const input = screen.getByLabelText("Quantity");
    expect(input).toHaveAccessibleDescription("How many");
    expect(input).toHaveAttribute("name", "field");
    expect(input).toHaveValue("3");
    await user.click(input);
    await user.keyboard("{ArrowUp}");
    expect(setValue).toHaveBeenCalledWith(4);
  });

  it("disables the buttons with a disabled Field", () => {
    render(
      <Field disabled>
        <FieldLabel>Qty</FieldLabel>
        <NumberInput />
      </Field>,
    );
    expect(screen.getByLabelText("Qty")).toBeDisabled();
    expect(screen.getByRole("button", { name: "Increase" })).toBeDisabled();
  });

  it("does not parse mid-composition (IME)", () => {
    const onValueChange = vi.fn();
    render(<NumberInput aria-label="Qty" locale="en-US" onValueChange={onValueChange} />);
    const input = screen.getByRole("spinbutton");
    fireEvent.compositionStart(input);
    fireEvent.change(input, { target: { value: "１２" } });
    expect(onValueChange).not.toHaveBeenCalled();
    fireEvent.compositionEnd(input);
    expect(onValueChange).toHaveBeenLastCalledWith(12);
  });

  it("has no axe violations", async () => {
    const { container } = render(
      <Field>
        <FieldLabel>Qty</FieldLabel>
        <NumberInput defaultValue={2} min={0} max={5} />
      </Field>,
    );
    await expectNoAxeViolations(container);
  });
});

/* =================================================================================================
 * OTPInput
 * ===============================================================================================*/

describe("OTPInput", () => {
  it("sanitizes codes", () => {
    expect(sanitizeOTP("12a-3 4", "numeric", 6)).toBe("1234");
    expect(sanitizeOTP("ab-12c", "alphanumeric", 4)).toBe("ab12");
    expect(sanitizeOTP("１２３", "numeric", 6)).toBe("123");
    expect(sanitizeOTP("123", "numeric", 0)).toBe("");
  });

  it("is ONE labelled text field with autofill attributes; slots are hidden", () => {
    const { container } = render(<OTPInput aria-label="Code" />);
    const input = screen.getByRole("textbox", { name: "Code" });
    expect(input).toHaveAttribute("autocomplete", "one-time-code");
    expect(input).toHaveAttribute("maxlength", "6");
    expect(input).toHaveAttribute("inputmode", "numeric");
    const slots = container.querySelectorAll('[data-slot="otp-input-slot"]');
    expect(slots).toHaveLength(6);
    slots.forEach((slot) => expect(slot).toHaveAttribute("aria-hidden", "true"));
  });

  it("filters invalid characters and fills slots", async () => {
    const user = userEvent.setup();
    const { container } = render(<OTPInput aria-label="Code" length={4} />);
    const input = screen.getByRole("textbox");
    await user.type(input, "1a2-3");
    expect(input).toHaveValue("123");
    const slots = container.querySelectorAll('[data-slot="otp-input-slot"]');
    expect(slots[0]).toHaveTextContent("1");
    expect(slots[2]).toHaveTextContent("3");
    expect(slots[3]).not.toHaveAttribute("data-filled");
  });

  it("paste fills the whole code and onComplete fires once", async () => {
    const user = userEvent.setup();
    const onComplete = vi.fn();
    render(<OTPInput aria-label="Code" onComplete={onComplete} />);
    const input = screen.getByRole("textbox");
    await user.click(input);
    await user.paste("123-456");
    expect(input).toHaveValue("123456");
    expect(onComplete).toHaveBeenCalledTimes(1);
    expect(onComplete).toHaveBeenCalledWith("123456");
  });

  it("onComplete fires again only after the code changes away and back", async () => {
    const user = userEvent.setup();
    const onComplete = vi.fn();
    render(<OTPInput aria-label="Code" length={4} onComplete={onComplete} />);
    const input = screen.getByRole("textbox");
    await user.type(input, "12345");
    expect(input).toHaveValue("1234");
    expect(onComplete).toHaveBeenCalledTimes(1);
    await user.keyboard("{Backspace}");
    expect(input).toHaveValue("123");
    await user.keyboard("4");
    expect(onComplete).toHaveBeenCalledTimes(2);
  });

  it("Backspace deletes backwards", async () => {
    const user = userEvent.setup();
    render(<OTPInput aria-label="Code" />);
    const input = screen.getByRole("textbox");
    await user.type(input, "1234{Backspace}{Backspace}");
    expect(input).toHaveValue("12");
  });

  it("typing on a filled slot overwrites it", async () => {
    const user = userEvent.setup();
    render(<OTPInput aria-label="Code" defaultValue="123456" />);
    const input = screen.getByRole("textbox");
    await user.type(input, "9", { initialSelectionStart: 2, initialSelectionEnd: 2 });
    expect(input).toHaveValue("129456");
  });

  it("controlled: value changes only through the prop", async () => {
    const user = userEvent.setup();
    const onValueChange = vi.fn();
    const { rerender } = render(
      <OTPInput aria-label="Code" value="12" onValueChange={onValueChange} />,
    );
    const input = screen.getByRole("textbox");
    await user.type(input, "3");
    expect(onValueChange).toHaveBeenCalledWith("123");
    expect(input).toHaveValue("12");
    rerender(<OTPInput aria-label="Code" value="123" onValueChange={onValueChange} />);
    expect(input).toHaveValue("123");
  });

  it("submits under name, forwards ref, masks and shows the error state", async () => {
    const user = userEvent.setup();
    const ref = React.createRef<HTMLInputElement>();
    const { container } = render(
      <form aria-label="f">
        <OTPInput aria-label="Code" name="code" mask invalid ref={ref} length={4} />
      </form>,
    );
    expect(ref.current).toHaveAttribute("type", "password");
    await user.type(ref.current as HTMLInputElement, "1234");
    expect(new FormData(screen.getByRole("form")).get("code")).toBe("1234");
    const root = container.querySelector('[data-slot="otp-input"]');
    expect(root).toHaveAttribute("data-invalid");
    expect(root).toHaveAttribute("data-complete");
    expect(container.querySelector('[data-slot="otp-input-slot"]')).toHaveTextContent("•");
    expect(ref.current).toHaveAttribute("aria-invalid", "true");
  });

  it("works with React Hook Form register()", async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn();
    function Form() {
      const { register, handleSubmit } = useForm<{ code: string }>();
      return (
        <form onSubmit={(e) => void handleSubmit((d) => onSubmit(d))(e)}>
          <OTPInput aria-label="Code" {...register("code")} />
          <button type="submit">Verify</button>
        </form>
      );
    }
    render(<Form />);
    await user.click(screen.getByRole("textbox"));
    await user.paste("654321");
    await user.click(screen.getByRole("button", { name: "Verify" }));
    expect(onSubmit).toHaveBeenCalledWith({ code: "654321" });
  });

  it("is wired inside Field", () => {
    render(
      <Field required>
        <FieldLabel>Verification code</FieldLabel>
        <OTPInput />
        <FieldDescription>Sent by SMS</FieldDescription>
      </Field>,
    );
    // The label's text includes the aria-hidden required asterisk.
    const input = screen.getByLabelText(/^Verification code/);
    expect(input).toHaveAccessibleName("Verification code");
    expect(input).toBeRequired();
    expect(input).toHaveAccessibleDescription("Sent by SMS");
  });

  it("ignores input mid-composition (IME)", () => {
    const onValueChange = vi.fn();
    render(<OTPInput aria-label="Code" onValueChange={onValueChange} />);
    const input = screen.getByRole("textbox");
    fireEvent.compositionStart(input);
    fireEvent.change(input, { target: { value: "１２" } });
    expect(onValueChange).not.toHaveBeenCalled();
    fireEvent.compositionEnd(input);
    expect(onValueChange).toHaveBeenLastCalledWith("12");
  });

  it("has no axe violations", async () => {
    const { container } = render(
      <Field>
        <FieldLabel>Code</FieldLabel>
        <OTPInput groupSize={3} defaultValue="12" />
      </Field>,
    );
    await expectNoAxeViolations(container);
  });
});

/* =================================================================================================
 * TagsInput
 * ===============================================================================================*/

describe("tag helpers", () => {
  it("splits on delimiters, new lines and tabs", () => {
    expect(splitTags("a, b ,c", [","])).toEqual(["a", "b", "c"]);
    expect(splitTags("a\nb\tc;d", [";"])).toEqual(["a", "b", "c", "d"]);
    expect(splitTags(" , ,", [","])).toEqual([]);
  });

  it("dedupes, validates and enforces max", () => {
    expect(addTags(["a"], ["a", "b"]).tags).toEqual(["a", "b"]);
    expect(addTags(["React"], ["react"]).tags).toEqual(["React", "react"]);
    const ci = addTags(["React"], ["react"], { caseInsensitive: true });
    expect(ci.tags).toEqual(["React"]);
    expect(ci.rejected[0]?.reason).toBe("duplicate");
    const max = addTags(["a"], ["b", "c"], { max: 2 });
    expect(max.tags).toEqual(["a", "b"]);
    expect(max.rejected[0]).toMatchObject({ tag: "c", reason: "max" });
    const invalid = addTags([], ["x", "yy"], {
      validate: (t) => (t.length < 2 ? "Too short" : undefined),
    });
    expect(invalid.tags).toEqual(["yy"]);
    expect(invalid.rejected[0]).toMatchObject({ reason: "invalid", message: "Too short" });
    expect(addTags([], ["A"], { transform: (t) => t.toLowerCase() }).tags).toEqual(["a"]);
    expect(addTags(["a"], ["a"], { allowDuplicates: true }).tags).toEqual(["a", "a"]);
    expect(addTags([], ["x"], { max: Number.NaN }).tags).toEqual(["x"]);
  });
});

describe("TagsInput", () => {
  it("adds with Enter and comma, and announces", async () => {
    const user = userEvent.setup();
    const onValueChange = vi.fn();
    render(<TagsInput aria-label="Tags" onValueChange={onValueChange} />);
    const input = screen.getByRole("textbox", { name: "Tags" });
    await user.type(input, "react{Enter}");
    expect(onValueChange).toHaveBeenLastCalledWith(["react"]);
    expect(input).toHaveValue("");
    expect(screen.getByRole("status")).toHaveTextContent("Added react");
    await user.type(input, "vue,");
    expect(onValueChange).toHaveBeenLastCalledWith(["react", "vue"]);
    expect(screen.getAllByRole("listitem")).toHaveLength(2);
  });

  it("paste adds several", async () => {
    const user = userEvent.setup();
    const onValueChange = vi.fn();
    render(<TagsInput aria-label="Tags" onValueChange={onValueChange} />);
    await user.click(screen.getByRole("textbox"));
    await user.paste("a, b, c");
    expect(onValueChange).toHaveBeenLastCalledWith(["a", "b", "c"]);
    expect(screen.getByRole("status")).toHaveTextContent("Added 3 tags");
  });

  it("Backspace on empty input highlights, then removes the last tag", async () => {
    const user = userEvent.setup();
    const onValueChange = vi.fn();
    render(<TagsInput aria-label="Tags" defaultValue={["a", "b"]} onValueChange={onValueChange} />);
    await user.click(screen.getByRole("textbox"));
    await user.keyboard("{Backspace}");
    const items = screen.getAllByRole("listitem");
    expect(items[1]).toHaveAttribute("data-highlighted");
    expect(onValueChange).not.toHaveBeenCalled();
    await user.keyboard("{Backspace}");
    expect(onValueChange).toHaveBeenLastCalledWith(["a"]);
    expect(screen.getByRole("textbox")).toHaveFocus();
    expect(screen.getByRole("status")).toHaveTextContent("Removed b");
  });

  it("rejects duplicates (case-insensitive) with a message and keeps the text", async () => {
    const user = userEvent.setup();
    render(<TagsInput aria-label="Tags" defaultValue={["React"]} caseInsensitive />);
    const input = screen.getByRole("textbox");
    await user.type(input, "react{Enter}");
    expect(screen.getAllByRole("listitem")).toHaveLength(1);
    expect(input).toHaveValue("react");
    expect(input).toHaveAttribute("aria-invalid", "true");
    expect(input).toHaveAccessibleDescription('"react" is already added.');
  });

  it("validates each tag", async () => {
    const user = userEvent.setup();
    render(
      <TagsInput
        aria-label="Emails"
        validate={(tag) => (tag.includes("@") ? undefined : `${tag} is not an email`)}
      />,
    );
    const input = screen.getByRole("textbox");
    await user.type(input, "nope{Enter}");
    expect(screen.queryAllByRole("listitem")).toHaveLength(0);
    expect(screen.getByText("nope is not an email")).toBeInTheDocument();
    await user.clear(input);
    expect(screen.queryByText("nope is not an email")).not.toBeInTheDocument();
  });

  it("blocks typing at max with a message", async () => {
    const user = userEvent.setup();
    render(<TagsInput aria-label="Tags" defaultValue={["a"]} max={2} />);
    const input = screen.getByRole("textbox");
    await user.type(input, "b{Enter}");
    expect(screen.getAllByRole("listitem")).toHaveLength(2);
    expect(screen.getByText("Maximum of 2 tags reached.")).toBeInTheDocument();
    await user.type(input, "c");
    expect(input).toHaveValue("");
  });

  it("remove buttons move focus to the next tag, then the previous, then the input", async () => {
    const user = userEvent.setup();
    render(<TagsInput aria-label="Tags" defaultValue={["a", "b", "c"]} />);
    await user.click(screen.getByRole("button", { name: "Remove b" }));
    expect(screen.getByRole("button", { name: "Remove c" })).toHaveFocus();
    expect(screen.getByRole("status")).toHaveTextContent("Removed b");
    await user.keyboard("{Enter}");
    expect(screen.getByRole("button", { name: "Remove a" })).toHaveFocus();
    await user.keyboard("{Delete}");
    expect(screen.getByRole("textbox")).toHaveFocus();
  });

  it("submits one hidden input per tag; the text input has no name", () => {
    render(
      <form aria-label="f">
        <TagsInput aria-label="Tags" name="tags" defaultValue={["a", "b"]} />
      </form>,
    );
    expect(new FormData(screen.getByRole("form")).getAll("tags")).toEqual(["a", "b"]);
    expect(screen.getByRole("textbox")).not.toHaveAttribute("name");
  });

  it("controlled: tags change only through the prop; ref is the text input", async () => {
    const user = userEvent.setup();
    const onValueChange = vi.fn();
    const ref = React.createRef<HTMLInputElement>();
    render(<TagsInput aria-label="Tags" value={["a"]} onValueChange={onValueChange} ref={ref} />);
    expect(ref.current).toBe(screen.getByRole("textbox"));
    await user.type(ref.current as HTMLInputElement, "b{Enter}");
    expect(onValueChange).toHaveBeenCalledWith(["a", "b"]);
    expect(screen.getAllByRole("listitem")).toHaveLength(1);
  });

  it("works with React Hook Form Controller", async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn();
    function Form() {
      const { control: c, handleSubmit } = useForm<{ tags: string[] }>({
        defaultValues: { tags: ["x"] },
      });
      return (
        <form onSubmit={(e) => void handleSubmit((d) => onSubmit(d))(e)}>
          <Controller
            name="tags"
            control={c}
            render={({ field }) => (
              <TagsInput
                aria-label="Tags"
                name={field.name}
                value={field.value}
                onValueChange={field.onChange}
                onBlur={field.onBlur}
                ref={field.ref}
              />
            )}
          />
          <button type="submit">Save</button>
        </form>
      );
    }
    render(<Form />);
    await user.type(screen.getByRole("textbox"), "y{Enter}");
    await user.click(screen.getByRole("button", { name: "Save" }));
    expect(onSubmit).toHaveBeenCalledWith({ tags: ["x", "y"] });
  });

  it("is wired inside Field and binds to form state", async () => {
    const user = userEvent.setup();
    const setValue = vi.fn();
    const { container } = render(
      <Field required control={control(["a"], setValue)}>
        <FieldLabel>Topics</FieldLabel>
        <TagsInput />
        <FieldDescription>Press Enter to add</FieldDescription>
      </Field>,
    );
    const input = screen.getByLabelText(/^Topics/);
    expect(input).toHaveAccessibleName("Topics");
    expect(input).toHaveAttribute("aria-required", "true");
    // Native `required` would demand pending text; the empty list is reported via validity.
    expect(input).not.toHaveAttribute("required");
    expect((input as HTMLInputElement).validity.valid).toBe(true);
    expect(input).toHaveAccessibleDescription("Press Enter to add");
    expect(container.querySelector('input[type="hidden"][name="field"]')).toHaveValue("a");
    await user.type(input, "b{Enter}");
    expect(setValue).toHaveBeenCalledWith(["a", "b"]);
  });

  it("required with no tags blocks the form through constraint validation", async () => {
    const user = userEvent.setup();
    render(
      <form aria-label="f">
        <TagsInput aria-label="Tags" required requiredMessage="Add a tag" />
      </form>,
    );
    const form = screen.getByRole<HTMLFormElement>("form");
    expect(form.checkValidity()).toBe(false);
    expect(screen.getByRole<HTMLInputElement>("textbox").validationMessage).toBe("Add a tag");
    await user.type(screen.getByRole("textbox"), "a{Enter}");
    expect(form.checkValidity()).toBe(true);
  });

  it("Enter during IME composition never adds a tag", () => {
    const onValueChange = vi.fn();
    render(<TagsInput aria-label="Tags" onValueChange={onValueChange} />);
    const input = screen.getByRole("textbox");
    fireEvent.compositionStart(input);
    fireEvent.change(input, { target: { value: "にほん" } });
    fireEvent.keyDown(input, { key: "Enter" });
    expect(onValueChange).not.toHaveBeenCalled();
    fireEvent.compositionEnd(input);
    fireEvent.keyDown(input, { key: "Enter" });
    expect(onValueChange).toHaveBeenLastCalledWith(["にほん"]);
  });

  it("has no axe violations", async () => {
    const { container } = render(
      <Field>
        <FieldLabel>Tags</FieldLabel>
        <TagsInput defaultValue={["a", "b"]} max={2} />
      </Field>,
    );
    await expectNoAxeViolations(container);
  });
});

/* =================================================================================================
 * MaskedInput
 * ===============================================================================================*/

const PHONE = "(999) 999-9999";

describe("mask helpers", () => {
  it("applies and removes masks", () => {
    expect(applyMask("5551234567", PHONE)).toEqual({
      raw: "5551234567",
      formatted: "(555) 123-4567",
    });
    expect(applyMask("555", PHONE).formatted).toBe("(555");
    expect(applyMask("5555", PHONE).formatted).toBe("(555) 5");
    expect(applyMask("", PHONE).formatted).toBe("");
    expect(unmask("(555) 123-4567 99", PHONE)).toBe("5551234567");
    expect(unmask("ab12", "aa-99")).toBe("ab12");
    expect(unmask("1a", "aa")).toBe("a");
    expect(applyMask("4111111111111111", "card").formatted).toBe("4111 1111 1111 1111");
    expect(applyMask("12312026", "date").formatted).toBe("12/31/2026");
    // "\9" is a literal 9: a typed 9 in its place is consumed as that literal.
    expect(applyMask("95", "\\9-9").formatted).toBe("9-5");
    expect(applyMask("5", "\\9-9").formatted).toBe("9-5");
    expect(maskPlaceholder("phone")).toBe("(___) ___-____");
  });

  it("computes carets and literal deletion", () => {
    expect(caretForRawIndex("(555) 123-4567", PHONE, 4)).toBe(7);
    expect(caretForRawIndex("(555) 123-4567", PHONE, 0)).toBe(0);
    expect(caretForRawIndex("(555", PHONE, 9)).toBe(4);
    // Backspace removed the "-" only: the digit before it goes instead.
    expect(
      maskEdit({
        text: "(555) 1234567",
        caret: 9,
        previousRaw: "5551234567",
        inputType: "deleteContentBackward",
        mask: PHONE,
      }),
    ).toEqual({ raw: "555124567", formatted: "(555) 124-567", caret: 8 });
  });
});

describe("MaskedInput", () => {
  it("formats while typing and reports raw + formatted", async () => {
    const user = userEvent.setup();
    const onValueChange = vi.fn();
    render(<MaskedInput aria-label="Phone" mask="phone" onValueChange={onValueChange} />);
    const input = screen.getByRole("textbox", { name: "Phone" });
    expect(input).toHaveAttribute("inputmode", "numeric");
    expect(input).toHaveAttribute("autocomplete", "tel-national");
    await user.type(input, "555a1234567");
    expect(input).toHaveValue("(555) 123-4567");
    expect(onValueChange).toHaveBeenLastCalledWith("5551234567", "(555) 123-4567");
  });

  it("keeps the caret when inserting in the middle", async () => {
    const user = userEvent.setup();
    render(<MaskedInput aria-label="Phone" mask={PHONE} defaultValue="5551234567" />);
    const input = screen.getByRole<HTMLInputElement>("textbox");
    await user.type(input, "9", { initialSelectionStart: 7, initialSelectionEnd: 7 });
    expect(input).toHaveValue("(555) 192-3456");
    expect(input.selectionStart).toBe(8);
  });

  it("keeps the caret when deleting in the middle and over a literal", async () => {
    const user = userEvent.setup();
    render(<MaskedInput aria-label="Phone" mask={PHONE} defaultValue="5551234567" />);
    const input = screen.getByRole<HTMLInputElement>("textbox");
    await user.type(input, "{Backspace}", { initialSelectionStart: 8, initialSelectionEnd: 8 });
    expect(input).toHaveValue("(555) 134-567");
    expect(input.selectionStart).toBe(7);
    // Caret right after "-": Backspace deletes the digit before it.
    await user.type(input, "{Backspace}", { initialSelectionStart: 10, initialSelectionEnd: 10 });
    expect(input).toHaveValue("(555) 135-67");
    expect(input.selectionStart).toBe(8);
  });

  it("handles paste", async () => {
    const user = userEvent.setup();
    render(<MaskedInput aria-label="Card" mask="card" />);
    const input = screen.getByRole("textbox");
    await user.click(input);
    await user.paste("4111-1111-1111-1111");
    expect(input).toHaveValue("4111 1111 1111 1111");
  });

  it("controlled accepts raw values", async () => {
    const user = userEvent.setup();
    const onValueChange = vi.fn();
    const { rerender } = render(
      <MaskedInput aria-label="Date" mask="date" value="1231" onValueChange={onValueChange} />,
    );
    const input = screen.getByRole("textbox");
    expect(input).toHaveValue("12/31");
    await user.type(input, "2");
    expect(onValueChange).toHaveBeenCalledWith("12312", "12/31/2");
    expect(input).toHaveValue("12/31");
    rerender(<MaskedInput aria-label="Date" mask="date" value="12/31/2026" />);
    expect(input).toHaveValue("12/31/2026");
  });

  it("submits formatted under name and raw under rawName; forwards ref", () => {
    const ref = React.createRef<HTMLInputElement>();
    render(
      <form aria-label="f">
        <MaskedInput
          aria-label="Phone"
          mask="phone"
          name="phone"
          rawName="phoneRaw"
          defaultValue="5551234567"
          ref={ref}
        />
      </form>,
    );
    expect(ref.current).toBe(screen.getByRole("textbox"));
    const data = new FormData(screen.getByRole("form"));
    expect(data.get("phone")).toBe("(555) 123-4567");
    expect(data.get("phoneRaw")).toBe("5551234567");
  });

  it("works with React Hook Form register()", async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn();
    function Form() {
      const { register, handleSubmit } = useForm<{ phone: string }>();
      return (
        <form onSubmit={(e) => void handleSubmit((d) => onSubmit(d))(e)}>
          <MaskedInput aria-label="Phone" mask="phone" {...register("phone")} />
          <button type="submit">Save</button>
        </form>
      );
    }
    render(<Form />);
    await user.type(screen.getByRole("textbox"), "5551234567");
    await user.click(screen.getByRole("button", { name: "Save" }));
    expect(onSubmit).toHaveBeenCalledWith({ phone: "(555) 123-4567" });
  });

  it("is wired inside Field and binds the formatted value", async () => {
    const user = userEvent.setup();
    const setValue = vi.fn();
    render(
      <Field control={control("", setValue)}>
        <FieldLabel>Phone</FieldLabel>
        <MaskedInput mask="phone" />
        <FieldDescription>US only</FieldDescription>
      </Field>,
    );
    const input = screen.getByLabelText("Phone");
    expect(input).toHaveAccessibleDescription("US only");
    await user.type(input, "5");
    expect(setValue).toHaveBeenLastCalledWith("(5");
  });

  it("does not re-mask mid-composition (IME)", () => {
    const onValueChange = vi.fn();
    render(<MaskedInput aria-label="Phone" mask="phone" onValueChange={onValueChange} />);
    const input = screen.getByRole("textbox");
    fireEvent.compositionStart(input);
    fireEvent.change(input, { target: { value: "555" } });
    expect(input).toHaveValue("555");
    expect(onValueChange).not.toHaveBeenCalled();
    fireEvent.compositionEnd(input);
    expect(input).toHaveValue("(555");
    expect(onValueChange).toHaveBeenLastCalledWith("555", "(555");
  });

  it("has no axe violations", async () => {
    const { container } = render(
      <Field>
        <FieldLabel>Phone</FieldLabel>
        <MaskedInput mask="phone" defaultValue="555" />
      </Field>,
    );
    await expectNoAxeViolations(container);
  });
});
