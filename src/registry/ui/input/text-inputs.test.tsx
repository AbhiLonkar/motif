import * as React from "react";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MotionConfig } from "motion/react";
import { Controller, useForm } from "react-hook-form";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { expectNoAxeViolations } from "@/test/axe";
import { Field, FieldDescription, FieldError, FieldLabel } from "@/registry/ui/field";
import { Textarea, type TextareaProps } from "./textarea";
import { PasswordInput, getPasswordStrength, type PasswordInputProps } from "./password-input";
import { SearchInput, type SearchInputProps } from "./search-input";
import { FloatingLabelInput, type FloatingLabelInputProps } from "./floating-label-input";
import { AnimatedBorderInput, type AnimatedBorderInputProps } from "./animated-border-input";
import { UnderlineInput, type UnderlineInputProps } from "./underline-input";
import { CounterInput, type CounterInputProps } from "./counter-input";
import { CopyInput } from "./copy-input";

type Control = HTMLInputElement | HTMLTextAreaElement;
type AnyProps = Record<string, unknown>;

interface Case {
  name: string;
  tag: "INPUT" | "TEXTAREA";
  render: (props: AnyProps) => React.ReactElement;
}

const cases: Case[] = [
  { name: "Textarea", tag: "TEXTAREA", render: (p) => <Textarea {...(p as TextareaProps)} /> },
  {
    name: "PasswordInput",
    tag: "INPUT",
    render: (p) => <PasswordInput {...(p as PasswordInputProps)} />,
  },
  {
    name: "SearchInput",
    tag: "INPUT",
    render: (p) => <SearchInput {...(p as SearchInputProps)} />,
  },
  {
    name: "FloatingLabelInput",
    tag: "INPUT",
    render: (p) => (
      <FloatingLabelInput label="Floating" {...(p as Partial<FloatingLabelInputProps>)} />
    ),
  },
  {
    name: "AnimatedBorderInput",
    tag: "INPUT",
    render: (p) => <AnimatedBorderInput {...(p as AnimatedBorderInputProps)} />,
  },
  {
    name: "UnderlineInput",
    tag: "INPUT",
    render: (p) => <UnderlineInput {...(p as UnderlineInputProps)} />,
  },
  {
    name: "CounterInput",
    tag: "INPUT",
    render: (p) => <CounterInput limit={100} {...(p as Partial<CounterInputProps>)} />,
  },
  {
    name: "CounterInput multiline",
    tag: "TEXTAREA",
    render: (p) => (
      <CounterInput multiline limit={100} {...(p as Partial<CounterInputProps> as object)} />
    ),
  },
];

function getControl(container: HTMLElement = document.body) {
  const el = container.querySelector<Control>('[data-slot="input"], [data-slot="textarea"]');
  if (!el) throw new Error("control not found");
  return el;
}

/* -------------------------------------------------------------------------------------------------
 * Shared form-library-agnostic contract
 * -----------------------------------------------------------------------------------------------*/

describe.each(cases)("$name: form contract", (c) => {
  it("renders the real element and forwards the ref to it", () => {
    const ref = React.createRef<Control>();
    render(c.render({ "aria-label": "Field", ref }));
    expect(ref.current).toBe(getControl());
    expect(ref.current?.tagName).toBe(c.tag);
  });

  it("uncontrolled: FormData has the value under its name", async () => {
    const user = userEvent.setup();
    render(
      <form data-testid="form">
        {c.render({ "aria-label": "Field", name: "f", defaultValue: "ab" })}
      </form>,
    );
    await user.type(getControl(), "c");
    const form = screen.getByTestId("form") as HTMLFormElement;
    expect(new FormData(form).get("f")).toBe("abc");
  });

  it("controlled: follows the value prop", async () => {
    const user = userEvent.setup();
    function Controlled() {
      const [value, setValue] = React.useState("a");
      return c.render({
        "aria-label": "Field",
        value,
        onChange: (e: React.ChangeEvent<Control>) => setValue(e.target.value),
      });
    }
    render(<Controlled />);
    await user.type(getControl(), "b");
    expect(getControl()).toHaveValue("ab");
  });

  it("controlled: does not change until the prop does", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(c.render({ "aria-label": "Field", value: "abc", onChange }));
    await user.type(getControl(), "d");
    expect(onChange).toHaveBeenCalled();
    expect(getControl()).toHaveValue("abc");
  });

  it("works with React Hook Form register()", async () => {
    const user = userEvent.setup();
    const onValid = vi.fn();
    function Form() {
      const { register, handleSubmit } = useForm<{ field: string }>({
        defaultValues: { field: "hello" },
      });
      return (
        <form onSubmit={(e) => void handleSubmit(onValid)(e)}>
          {c.render({ "aria-label": "Field", ...register("field") })}
          <button type="submit">Submit</button>
        </form>
      );
    }
    render(<Form />);
    expect(getControl()).toHaveValue("hello");
    await user.type(getControl(), "!");
    await user.click(screen.getByRole("button", { name: "Submit" }));
    await waitFor(() => expect(onValid).toHaveBeenCalled());
    expect(onValid.mock.calls[0]?.[0]).toEqual({ field: "hello!" });
  });

  it("is wired by Field (id, describedby, invalid, required) and passes axe", async () => {
    const { container } = render(
      <Field error="Required" required>
        <FieldLabel>Label</FieldLabel>
        {c.render({})}
        <FieldDescription>Help text</FieldDescription>
        <FieldError />
      </Field>,
    );
    const control = getControl();
    const label = screen.getByText("Label").closest("label");
    expect(label).toHaveAttribute("for", control.id);
    expect(control).toHaveAttribute("aria-invalid", "true");
    expect(control).toBeRequired();
    const describedBy = control.getAttribute("aria-describedby") ?? "";
    expect(describedBy).toContain(screen.getByText("Help text").id);
    expect(describedBy).toContain(screen.getByText("Required").id);
    expect(control).toHaveAttribute("aria-errormessage", screen.getByText("Required").id);
    await expectNoAxeViolations(container);
  });

  it("disabled via Field disables the control", () => {
    render(
      <Field disabled>
        <FieldLabel>Label</FieldLabel>
        {c.render({})}
      </Field>,
    );
    expect(getControl()).toBeDisabled();
  });
});

/* -------------------------------------------------------------------------------------------------
 * Textarea
 * -----------------------------------------------------------------------------------------------*/

describe("Textarea autosize", () => {
  let restore: (() => void) | undefined;
  beforeEach(() => {
    const original = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "scrollHeight");
    Object.defineProperty(HTMLTextAreaElement.prototype, "scrollHeight", {
      configurable: true,
      get(this: HTMLTextAreaElement) {
        return this.value.split("\n").length * 20;
      },
    });
    restore = () => {
      if (original) Object.defineProperty(HTMLTextAreaElement.prototype, "scrollHeight", original);
      else delete (HTMLTextAreaElement.prototype as { scrollHeight?: number }).scrollHeight;
    };
  });
  afterEach(() => restore?.());

  const style = { lineHeight: "20px", padding: "0px", borderWidth: "0px" };

  it("sets the height on programmatic (controlled) value changes, clamped to min/max rows", () => {
    const { rerender } = render(
      <Textarea aria-label="Bio" style={style} value="a" onChange={() => {}} maxRows={4} />,
    );
    const el = screen.getByRole("textbox", { name: "Bio" });
    expect(el.style.height).toBe("40px"); // minRows 2
    rerender(
      <Textarea aria-label="Bio" style={style} value={"a\nb\nc"} onChange={() => {}} maxRows={4} />,
    );
    expect(el.style.height).toBe("60px");
    expect(el.style.overflowY).toBe("hidden");
    rerender(
      <Textarea
        aria-label="Bio"
        style={style}
        value={"1\n2\n3\n4\n5\n6"}
        onChange={() => {}}
        maxRows={4}
      />,
    );
    expect(el.style.height).toBe("80px");
    expect(el.style.overflowY).toBe("auto");
  });

  it("grows while typing (uncontrolled)", async () => {
    const user = userEvent.setup();
    render(<Textarea aria-label="Bio" style={style} minRows={1} />);
    const el = screen.getByRole("textbox", { name: "Bio" });
    expect(el.style.height).toBe("20px");
    await user.type(el, "a{Enter}b{Enter}c");
    expect(el.style.height).toBe("60px");
  });

  it("does not autosize with resize=vertical / none; invalid numbers fall back", () => {
    const { rerender } = render(<Textarea aria-label="Bio" style={style} resize="vertical" />);
    const el = screen.getByRole("textbox", { name: "Bio" });
    expect(el.style.height).toBe("");
    expect(el).toHaveAttribute("data-resize", "vertical");
    rerender(<Textarea aria-label="Bio" style={style} minRows={Number.NaN} maxRows={-3} />);
    expect(el.style.height).toBe("40px");
  });

  it("works with a React Hook Form Controller", async () => {
    const user = userEvent.setup();
    const onValid = vi.fn();
    function Form() {
      const { control, handleSubmit } = useForm<{ bio: string }>({ defaultValues: { bio: "" } });
      return (
        <form onSubmit={(e) => void handleSubmit(onValid)(e)}>
          <Controller
            control={control}
            name="bio"
            render={({ field }) => <Textarea aria-label="Bio" {...field} />}
          />
          <button type="submit">Save</button>
        </form>
      );
    }
    render(<Form />);
    await user.type(screen.getByRole("textbox", { name: "Bio" }), "hi");
    await user.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(onValid).toHaveBeenCalled());
    expect(onValid.mock.calls[0]?.[0]).toEqual({ bio: "hi" });
  });

  it("shows the validating spinner with aria-busy", () => {
    render(<Textarea aria-label="Bio" validating />);
    expect(screen.getByRole("textbox", { name: "Bio" })).toHaveAttribute("aria-busy", "true");
    expect(document.querySelector('[data-slot="input-spinner"]')).not.toBeNull();
  });
});

/* -------------------------------------------------------------------------------------------------
 * PasswordInput
 * -----------------------------------------------------------------------------------------------*/

describe("PasswordInput", () => {
  it("toggles visibility with aria-pressed, never submits, keeps caret and focus", async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn((e: React.FormEvent) => e.preventDefault());
    const onVisibleChange = vi.fn();
    render(
      <form onSubmit={onSubmit}>
        <PasswordInput aria-label="Password" name="pw" onVisibleChange={onVisibleChange} />
      </form>,
    );
    const input = getControl() as HTMLInputElement;
    expect(input).toHaveAttribute("type", "password");
    expect(input).toHaveAttribute("autocomplete", "current-password");
    await user.type(input, "secret");
    input.setSelectionRange(2, 4);

    const toggle = screen.getByRole("button", { name: "Show password" });
    expect(toggle).toHaveAttribute("type", "button");
    expect(toggle).toHaveAttribute("aria-pressed", "false");
    await user.click(toggle);

    expect(onSubmit).not.toHaveBeenCalled();
    expect(onVisibleChange).toHaveBeenCalledWith(true);
    expect(input).toHaveAttribute("type", "text");
    expect(input).toHaveAttribute("autocomplete", "current-password");
    expect(input).toHaveFocus();
    expect([input.selectionStart, input.selectionEnd]).toEqual([2, 4]);
    const hide = screen.getByRole("button", { name: "Hide password" });
    expect(hide).toHaveAttribute("aria-pressed", "true");

    // Keyboard activation keeps focus on the toggle.
    hide.focus();
    await user.keyboard("{Enter}");
    expect(input).toHaveAttribute("type", "password");
    expect(screen.getByRole("button", { name: "Show password" })).toHaveFocus();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("controlled visibility only changes with the prop", async () => {
    const user = userEvent.setup();
    const onVisibleChange = vi.fn();
    render(
      <PasswordInput aria-label="Password" visible={false} onVisibleChange={onVisibleChange} />,
    );
    await user.click(screen.getByRole("button", { name: "Show password" }));
    expect(onVisibleChange).toHaveBeenCalledWith(true);
    expect(getControl()).toHaveAttribute("type", "password");
  });

  it("shows a Caps Lock warning referenced by aria-describedby", () => {
    render(<PasswordInput aria-label="Password" aria-describedby="hint" />);
    const input = getControl();
    expect(screen.queryByText("Caps Lock is on")).toBeNull();
    fireEvent.keyDown(input, { key: "A", modifierCapsLock: true });
    const warning = screen.getByText("Caps Lock is on");
    expect(input.getAttribute("aria-describedby")).toBe(`hint ${warning.id}`);
    expect(warning.parentElement).toHaveAttribute("aria-live", "polite");
    fireEvent.keyUp(input, { key: "CapsLock", modifierCapsLock: false });
    expect(screen.queryByText("Caps Lock is on")).toBeNull();
    expect(input).toHaveAttribute("aria-describedby", "hint");
    fireEvent.keyDown(input, { key: "A", modifierCapsLock: true });
    fireEvent.blur(input);
    expect(screen.queryByText("Caps Lock is on")).toBeNull();
  });

  it("announces strength once typing pauses, not per keystroke", () => {
    vi.useFakeTimers();
    const { container } = render(
      <PasswordInput aria-label="Password" strength autoComplete="new-password" />,
    );
    const input = getControl();
    expect(input).toHaveAttribute("autocomplete", "new-password");
    const live = container.querySelector('[data-slot="password-input-strength"] [aria-live]');
    for (const value of ["a", "ab", "abc"]) {
      fireEvent.input(input, { target: { value } });
      act(() => vi.advanceTimersByTime(300));
      expect(live).toHaveTextContent("");
    }
    fireEvent.input(input, { target: { value: "Tr0ub4dor&3xyz" } });
    act(() => vi.advanceTimersByTime(599));
    expect(live).toHaveTextContent("");
    act(() => vi.advanceTimersByTime(1));
    expect(live).toHaveTextContent("Password strength: Strong");
    expect(container.querySelector('[data-slot="password-input-strength"]')).toHaveAttribute(
      "data-score",
      "4",
    );
  });

  it("accepts a custom scorer and clamps its score", () => {
    render(
      <PasswordInput
        aria-label="Password"
        defaultValue="x"
        strength={() => ({ score: 9 as 4, label: "Custom" })}
      />,
    );
    expect(document.querySelector('[data-slot="password-input-strength"]')).toHaveAttribute(
      "data-score",
      "4",
    );
    expect(screen.getByText("Custom")).toBeInTheDocument();
  });

  it("getPasswordStrength edge cases", () => {
    expect(getPasswordStrength("")).toEqual({ score: 0, label: "" });
    expect(getPasswordStrength("aaaaaaaaaaaaaa").score).toBe(0);
    expect(getPasswordStrength("abc").score).toBeLessThanOrEqual(1);
    expect(getPasswordStrength("Abcdefgh12!").score).toBe(4);
  });
});

/* -------------------------------------------------------------------------------------------------
 * SearchInput
 * -----------------------------------------------------------------------------------------------*/

describe("SearchInput", () => {
  it("Escape clears first, blurs second; clear button clears and refocuses", async () => {
    const user = userEvent.setup();
    const onSearch = vi.fn();
    render(<SearchInput aria-label="Search" onSearch={onSearch} debounceMs={0} />);
    const input = screen.getByRole("searchbox", { name: "Search" });
    expect(screen.queryByRole("button", { name: "Clear search" })).toBeNull();
    await user.type(input, "abc");
    expect(screen.getByRole("button", { name: "Clear search" })).toBeInTheDocument();
    await user.keyboard("{Escape}");
    expect(input).toHaveValue("");
    expect(input).toHaveFocus();
    expect(onSearch).toHaveBeenLastCalledWith("");
    await user.keyboard("{Escape}");
    expect(input).not.toHaveFocus();

    await user.type(input, "xy");
    await user.click(screen.getByRole("button", { name: "Clear search" }));
    expect(input).toHaveValue("");
    expect(input).toHaveFocus();
    expect(screen.queryByRole("button", { name: "Clear search" })).toBeNull();
  });

  it("clear updates a controlled value through onChange", async () => {
    const user = userEvent.setup();
    function Controlled() {
      const [value, setValue] = React.useState("query");
      return (
        <SearchInput aria-label="Search" value={value} onChange={(e) => setValue(e.target.value)} />
      );
    }
    render(<Controlled />);
    await user.click(screen.getByRole("button", { name: "Clear search" }));
    expect(screen.getByRole("searchbox")).toHaveValue("");
  });

  it("debounces onSearch, flushes on Enter, cancels on unmount", () => {
    vi.useFakeTimers();
    const onSearch = vi.fn();
    const { unmount } = render(<SearchInput aria-label="Search" onSearch={onSearch} />);
    const input = screen.getByRole("searchbox");
    fireEvent.input(input, { target: { value: "a" } });
    act(() => vi.advanceTimersByTime(200));
    fireEvent.input(input, { target: { value: "ab" } });
    act(() => vi.advanceTimersByTime(299));
    expect(onSearch).not.toHaveBeenCalled();
    act(() => vi.advanceTimersByTime(1));
    expect(onSearch).toHaveBeenCalledTimes(1);
    expect(onSearch).toHaveBeenCalledWith("ab");

    fireEvent.input(input, { target: { value: "abc" } });
    fireEvent.keyDown(input, { key: "Enter" });
    expect(onSearch).toHaveBeenLastCalledWith("abc");
    act(() => vi.advanceTimersByTime(500));
    expect(onSearch).toHaveBeenCalledTimes(2);

    fireEvent.input(input, { target: { value: "abcd" } });
    unmount();
    act(() => vi.advanceTimersByTime(1000));
    expect(onSearch).toHaveBeenCalledTimes(2);
  });

  it("waits for IME composition to end", () => {
    vi.useFakeTimers();
    const onSearch = vi.fn();
    render(<SearchInput aria-label="Search" onSearch={onSearch} debounceMs={100} />);
    const input = screen.getByRole("searchbox");
    fireEvent.compositionStart(input);
    fireEvent.input(input, { target: { value: "に" } });
    fireEvent.input(input, { target: { value: "日本" } });
    act(() => vi.advanceTimersByTime(500));
    expect(onSearch).not.toHaveBeenCalled();
    fireEvent.compositionEnd(input);
    act(() => vi.advanceTimersByTime(100));
    expect(onSearch).toHaveBeenCalledTimes(1);
    expect(onSearch).toHaveBeenCalledWith("日本");
  });

  it("shortcut focuses the input, but not while typing in another field", async () => {
    const user = userEvent.setup();
    render(
      <>
        <input aria-label="Other" />
        <SearchInput aria-label="Search" shortcut="/" />
      </>,
    );
    const search = screen.getByRole("searchbox", { name: "Search" });
    expect(search).toHaveAttribute("aria-keyshortcuts", "/");
    expect(document.querySelector('[data-slot="search-input-shortcut"]')).toHaveTextContent("/");

    const other = screen.getByRole("textbox", { name: "Other" });
    await user.click(other);
    await user.keyboard("/");
    expect(other).toHaveFocus();
    expect(other).toHaveValue("/");

    other.blur();
    await user.keyboard("/");
    expect(search).toHaveFocus();
    expect(search).toHaveValue("");
  });

  it("mod+k shortcut, and the listener is removed on unmount", () => {
    const removeSpy = vi.spyOn(document, "removeEventListener");
    const { unmount } = render(<SearchInput aria-label="Search" shortcut="mod+k" />);
    const search = screen.getByRole("searchbox");
    expect(search).toHaveAttribute("aria-keyshortcuts", "Control+K Meta+K");
    fireEvent.keyDown(document.body, { key: "k", ctrlKey: true });
    expect(search).toHaveFocus();
    unmount();
    expect(removeSpy).toHaveBeenCalledWith("keydown", expect.any(Function));
    removeSpy.mockRestore();
  });

  it("loading sets aria-busy and shows a spinner", () => {
    render(<SearchInput aria-label="Search" loading />);
    expect(screen.getByRole("searchbox")).toHaveAttribute("aria-busy", "true");
    expect(document.querySelector('[data-slot="search-input"]')).toHaveAttribute("data-loading");
    expect(document.querySelector('[data-slot="input-spinner"]')).not.toBeNull();
  });

  it("clearing reaches React Hook Form", async () => {
    const user = userEvent.setup();
    const onValid = vi.fn();
    function Form() {
      const { register, handleSubmit } = useForm<{ q: string }>({ defaultValues: { q: "shoes" } });
      return (
        <form onSubmit={(e) => void handleSubmit(onValid)(e)}>
          <SearchInput aria-label="Search" {...register("q")} />
          <button type="submit">Go</button>
        </form>
      );
    }
    render(<Form />);
    await user.click(screen.getByRole("button", { name: "Clear search" }));
    await user.click(screen.getByRole("button", { name: "Go" }));
    await waitFor(() => expect(onValid).toHaveBeenCalled());
    expect(onValid.mock.calls[0]?.[0]).toEqual({ q: "" });
  });
});

/* -------------------------------------------------------------------------------------------------
 * Visual variants
 * -----------------------------------------------------------------------------------------------*/

describe("FloatingLabelInput", () => {
  it("uses a real label and a placeholder for :placeholder-shown", async () => {
    const { container, rerender } = render(<FloatingLabelInput label="Email" required />);
    const input = screen.getByLabelText(/Email/);
    expect(input).toHaveAttribute("placeholder", " ");
    expect(input).toBeRequired();
    expect(container.querySelector('[data-slot="floating-label-input-label"]')).toHaveAttribute(
      "for",
      input.id,
    );
    rerender(<FloatingLabelInput label="Email" placeholder="jane@example.com" />);
    expect(screen.getByLabelText("Email")).toHaveAttribute("placeholder", "jane@example.com");
    await expectNoAxeViolations(container);
  });
});

describe("AnimatedBorderInput", () => {
  it("mounts the beam only while focused", async () => {
    const user = userEvent.setup();
    render(<AnimatedBorderInput aria-label="Name" />);
    const beam = () => document.querySelector('[data-slot="animated-border-input-beam"]');
    expect(beam()).toBeNull();
    await user.click(screen.getByRole("textbox", { name: "Name" }));
    expect(beam()).not.toBeNull();
    await user.tab();
    expect(beam()).toBeNull();
  });

  it("reduced motion: static ring, no beam", async () => {
    const user = userEvent.setup();
    render(
      <MotionConfig reducedMotion="always">
        <AnimatedBorderInput aria-label="Name" />
      </MotionConfig>,
    );
    await user.click(screen.getByRole("textbox", { name: "Name" }));
    expect(document.querySelector('[data-slot="animated-border-input-beam"]')).toBeNull();
    expect(document.querySelector('[data-slot="animated-border-input-track"]')).not.toBeNull();
  });
});

describe("UnderlineInput", () => {
  it("renders the focus line and RTL-aware origin", () => {
    render(<UnderlineInput aria-label="Name" origin="start" invalid />);
    const line = document.querySelector('[data-slot="underline-input-line"]');
    expect(line).toHaveAttribute("aria-hidden", "true");
    expect(line?.className).toContain("rtl:origin-right");
    expect(screen.getByRole("textbox", { name: "Name" })).toHaveAttribute("aria-invalid", "true");
  });
});

describe("CounterInput", () => {
  it("announces only when crossing 80% and the limit; over limit is invalid", async () => {
    const user = userEvent.setup();
    const { container } = render(<CounterInput aria-label="Title" limit={10} />);
    const input = screen.getByRole("textbox", { name: "Title" });
    const live = container.querySelector('[data-slot="counter-input-footer"] [aria-live]');
    const ring = container.querySelector('[data-slot="counter-input-ring"]');

    await user.type(input, "1234567");
    expect(live).toHaveTextContent("");
    expect(ring?.getAttribute("class")).toContain("opacity-0");
    await user.type(input, "8");
    expect(live).toHaveTextContent("2 characters left");
    expect(ring?.getAttribute("class")).toContain("opacity-100");
    await user.type(input, "9");
    expect(live).toHaveTextContent("2 characters left"); // unchanged: no per-keystroke updates
    await user.type(input, "0");
    expect(live).toHaveTextContent("Character limit reached");
    expect(input).not.toHaveAttribute("aria-invalid");
    await user.type(input, "1");
    expect(live).toHaveTextContent("Character limit reached");
    expect(input).toHaveAttribute("aria-invalid", "true");
    expect(container.querySelector('[data-slot="counter-input"]')).toHaveAttribute("data-over");
    expect(screen.getByText("11 of 10 characters")).toBeInTheDocument();

    // The counter describes the input.
    const count = container.querySelector('[data-slot="counter-input-count"]');
    expect(input.getAttribute("aria-describedby")).toContain(count?.id);
  });

  it("enforce blocks typing past the limit", async () => {
    const user = userEvent.setup();
    render(<CounterInput aria-label="Title" limit={3} enforce />);
    const input = screen.getByRole("textbox", { name: "Title" });
    expect(input).toHaveAttribute("maxlength", "3");
    await user.type(input, "abcdef");
    expect(input).toHaveValue("abc");
  });

  it("registers as the Field counter inside a Field", () => {
    render(
      <Field>
        <FieldLabel>Bio</FieldLabel>
        <CounterInput multiline limit={50} defaultValue="hello" />
      </Field>,
    );
    const textarea = screen.getByRole("textbox", { name: "Bio" });
    const count = document.querySelector('[data-slot="counter-input-count"]');
    expect(textarea.getAttribute("aria-describedby")).toBe(count?.id);
    expect(count).toHaveTextContent("5/50");
  });
});

describe("CopyInput", () => {
  const original = Object.getOwnPropertyDescriptor(navigator, "clipboard");
  function mockClipboard(writeText: ((text: string) => Promise<void>) | undefined) {
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: writeText ? { writeText } : undefined,
    });
  }
  afterEach(() => {
    if (original) Object.defineProperty(navigator, "clipboard", original);
    else delete (navigator as { clipboard?: unknown }).clipboard;
  });

  it("copies, announces Copied, and resets after 2s", async () => {
    vi.useFakeTimers();
    const writeText = vi.fn(() => Promise.resolve());
    mockClipboard(writeText);
    const onCopied = vi.fn();
    const { container } = render(
      <CopyInput aria-label="API key" value="sk-123" onCopied={onCopied} />,
    );
    const input = screen.getByRole("textbox", { name: "API key" });
    expect(input).toHaveAttribute("readonly");
    fireEvent.click(screen.getByRole("button", { name: "Copy" }));
    await act(async () => {});
    expect(writeText).toHaveBeenCalledWith("sk-123");
    expect(onCopied).toHaveBeenCalledWith("sk-123");
    expect(screen.getByRole("status")).toHaveTextContent("Copied");
    expect(container.querySelector('[data-slot="copy-input"]')).toHaveAttribute(
      "data-state",
      "copied",
    );
    act(() => vi.advanceTimersByTime(2000));
    expect(screen.getByRole("status")).toHaveTextContent("");
  });

  it("falls back to selecting the text when the Clipboard API refuses", async () => {
    mockClipboard(() => Promise.reject(new Error("denied")));
    const onCopyError = vi.fn();
    render(<CopyInput aria-label="Link" value="https://x.dev" onCopyError={onCopyError} />);
    fireEvent.click(screen.getByRole("button", { name: "Copy" }));
    await waitFor(() => expect(screen.getByRole("status")).toHaveTextContent(/to copy/));
    const input = screen.getByRole<HTMLInputElement>("textbox", { name: "Link" });
    expect(onCopyError).toHaveBeenCalled();
    expect(input).toHaveFocus();
    expect([input.selectionStart, input.selectionEnd]).toEqual([0, "https://x.dev".length]);
  });

  it("never throws when the Clipboard API is missing", async () => {
    mockClipboard(undefined);
    render(<CopyInput aria-label="Link" value="abc" />);
    fireEvent.click(screen.getByRole("button", { name: "Copy" }));
    await waitFor(() => expect(screen.getByRole("status")).toHaveTextContent(/to copy/));
  });

  it("submits with the form, forwards ref, works with register(), passes axe", async () => {
    const ref = React.createRef<HTMLInputElement>();
    const onValid = vi.fn();
    function Form() {
      const { register, handleSubmit } = useForm<{ token: string; plain: string }>();
      return (
        <form data-testid="form" onSubmit={(e) => void handleSubmit(onValid)(e)}>
          <Field>
            <FieldLabel>Token</FieldLabel>
            <CopyInput value="tok-1" name="plain" ref={ref} />
          </Field>
          <CopyInput aria-label="Registered" value="tok-2" {...register("token")} />
          <button type="submit">Send</button>
        </form>
      );
    }
    const { container } = render(<Form />);
    expect(ref.current).toBe(screen.getByRole("textbox", { name: "Token" }));
    expect(new FormData(screen.getByTestId("form") as HTMLFormElement).get("plain")).toBe("tok-1");
    fireEvent.submit(screen.getByTestId("form"));
    await waitFor(() => expect(onValid).toHaveBeenCalled());
    expect(onValid.mock.calls[0]?.[0]).toMatchObject({ token: "tok-2" });
    await expectNoAxeViolations(container);
  });
});
