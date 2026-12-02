import * as React from "react";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useForm as useRhfForm } from "react-hook-form";
import { describe, expect, it, vi } from "vitest";
import { expectNoAxeViolations } from "@/test/axe";
import { must } from "@/test/must";
import { Input, InputAction, InputAddon, InputGroup, getInputDefaults } from "./input";

describe("Input", () => {
  it("works uncontrolled in a form (FormData)", async () => {
    const user = userEvent.setup();
    let data: FormData | null = null;
    render(
      <form
        onSubmit={(e) => {
          e.preventDefault();
          data = new FormData(e.currentTarget);
        }}
      >
        <Input name="city" aria-label="City" defaultValue="Pune" />
        <button type="submit">Go</button>
      </form>,
    );
    await user.type(screen.getByRole("textbox"), "!");
    await user.click(screen.getByRole("button"));
    expect(must<FormData>(data).get("city")).toBe("Pune!");
  });

  it("works controlled", async () => {
    const user = userEvent.setup();
    function Controlled() {
      const [value, setValue] = React.useState("a");
      return (
        <>
          <Input
            aria-label="Name"
            value={value}
            onChange={(e) => setValue(e.target.value.toUpperCase())}
          />
          <output>{value}</output>
        </>
      );
    }
    render(<Controlled />);
    await user.type(screen.getByRole("textbox"), "b");
    expect(screen.getByRole("textbox")).toHaveValue("AB");
  });

  it("forwards the ref to the real <input>", () => {
    const ref = React.createRef<HTMLInputElement>();
    render(<Input ref={ref} aria-label="X" />);
    expect(ref.current).toBeInstanceOf(HTMLInputElement);
  });

  it("works with React Hook Form register()", async () => {
    const user = userEvent.setup();
    const onValid = vi.fn();
    function RhfForm() {
      const { register, handleSubmit } = useRhfForm({ defaultValues: { email: "" } });
      return (
        <form onSubmit={handleSubmit(onValid)}>
          <Input aria-label="Email" type="email" {...register("email", { required: true })} />
          <button type="submit">Go</button>
        </form>
      );
    }
    render(<RhfForm />);
    await user.type(screen.getByRole("textbox"), "a@b.co");
    await user.click(screen.getByRole("button"));
    expect(onValid).toHaveBeenCalledWith({ email: "a@b.co" }, expect.anything());
  });

  it("applies per-type defaults that can be overridden", () => {
    render(<Input aria-label="Email" type="email" autoComplete="username" />);
    const input = screen.getByRole("textbox");
    expect(input).toHaveAttribute("inputmode", "email");
    expect(input).toHaveAttribute("autocomplete", "username");
    expect(input).toHaveAttribute("spellcheck", "false");
    expect(getInputDefaults("tel")).toEqual({ autoComplete: "tel", inputMode: "tel" });
  });

  it("shows the validating spinner and aria-busy", () => {
    render(<Input aria-label="User" validating />);
    expect(screen.getByRole("textbox")).toHaveAttribute("aria-busy", "true");
    expect(document.querySelector("[data-slot=input-spinner]")).toBeInTheDocument();
  });

  it("warns in development when it has no accessible name", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    render(<Input placeholder="Search" />);
    expect(warn).toHaveBeenCalledWith(expect.stringContaining("accessible name"));
  });

  it("InputGroup: clicking an addon focuses the input; actions are type=button", async () => {
    const user = userEvent.setup();
    const onClear = vi.fn();
    render(
      <form onSubmit={(e) => e.preventDefault()}>
        <InputGroup>
          <InputAddon>https://</InputAddon>
          <Input aria-label="Site" />
          <InputAction aria-label="Clear" onClick={onClear}>
            x
          </InputAction>
        </InputGroup>
      </form>,
    );
    await user.click(screen.getByText("https://"));
    expect(screen.getByRole("textbox")).toHaveFocus();
    const clear = screen.getByRole("button", { name: "Clear" });
    expect(clear).toHaveAttribute("type", "button");
    await user.click(clear);
    expect(onClear).toHaveBeenCalled();
  });

  it("has no axe violations", async () => {
    const { container } = render(
      <InputGroup>
        <InputAddon>@</InputAddon>
        <Input aria-label="Handle" invalid />
        <InputAction aria-label="Copy">c</InputAction>
      </InputGroup>,
    );
    await expectNoAxeViolations(container);
  });
});
