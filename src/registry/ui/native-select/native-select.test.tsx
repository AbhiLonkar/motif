import * as React from "react";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useForm } from "react-hook-form";
import { describe, expect, it, vi } from "vitest";
import { expectNoAxeViolations } from "@/test/axe";
import { Field, FieldDescription, FieldError, FieldLabel } from "@/registry/ui/field";
import { NativeSelect } from "./native-select";

function Countries(props: React.ComponentProps<typeof NativeSelect>) {
  return (
    <NativeSelect aria-label="Country" {...props}>
      <option value="us">United States</option>
      <optgroup label="Europe">
        <option value="de">Germany</option>
        <option value="fr" disabled>
          France
        </option>
      </optgroup>
    </NativeSelect>
  );
}

describe("NativeSelect", () => {
  it("renders a real select with optgroups and the chevron hidden from AT", () => {
    const { container } = render(<Countries />);
    const select = screen.getByRole("combobox", { name: "Country" });
    expect(select.tagName).toBe("SELECT");
    expect(screen.getByRole("group", { name: "Europe" })).toBeInTheDocument();
    expect(container.querySelector("[data-slot=native-select-icon]")).toHaveAttribute(
      "aria-hidden",
    );
  });

  it("selects with the keyboard and fires onChange (uncontrolled)", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<Countries onChange={onChange} />);
    await user.selectOptions(screen.getByRole("combobox"), "de");
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("combobox")).toHaveValue("de");
  });

  it("controlled: the value doesn't change until the prop does", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    const { rerender } = render(<Countries value="us" onChange={onChange} />);
    await user.selectOptions(screen.getByRole("combobox"), "de");
    expect(onChange).toHaveBeenCalled();
    expect(screen.getByRole("combobox")).toHaveValue("us");
    rerender(<Countries value="de" onChange={onChange} />);
    expect(screen.getByRole("combobox")).toHaveValue("de");
  });

  it("ignores disabled options and a disabled select", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    const { rerender } = render(<Countries onChange={onChange} />);
    await user.selectOptions(screen.getByRole("combobox"), "fr");
    expect(onChange).not.toHaveBeenCalled();
    rerender(<Countries disabled onChange={onChange} />);
    expect(screen.getByRole("combobox")).toBeDisabled();
  });

  it("placeholder: selected first, selectable to clear when optional", async () => {
    const user = userEvent.setup();
    render(<Countries placeholder="Choose…" />);
    const select = screen.getByRole("combobox");
    expect(select).toHaveValue("");
    const placeholder = screen.getByRole("option", { name: "Choose…" });
    expect(placeholder).not.toBeDisabled();
    await user.selectOptions(select, "us");
    await user.selectOptions(select, "");
    expect(select).toHaveValue("");
  });

  it("placeholder: disabled + hidden and not re-selectable when required", async () => {
    const user = userEvent.setup();
    render(<Countries placeholder="Choose…" required />);
    const select = screen.getByRole("combobox");
    const placeholder = select.querySelector("option[data-placeholder]");
    expect(placeholder).toBeDisabled();
    expect(placeholder).toHaveAttribute("hidden");
    expect(select).toHaveValue("");
    expect(select).toBeRequired();
    expect(select).toBeInvalid(); // native constraint validation: nothing chosen
    await user.selectOptions(select, "us");
    expect(select).toBeValid();
    await user.selectOptions(select, "");
    expect(select).toHaveValue("us");
  });

  it("submits its value with a plain form (FormData)", async () => {
    const user = userEvent.setup();
    render(
      <form aria-label="f">
        <Countries name="country" placeholder="Choose…" />
      </form>,
    );
    const form = screen.getByRole("form", { name: "f" }) as HTMLFormElement;
    expect(new FormData(form).get("country")).toBe("");
    await user.selectOptions(screen.getByRole("combobox"), "de");
    expect(new FormData(form).get("country")).toBe("de");
  });

  it("multiple: no placeholder or chevron, FormData has every selected value", async () => {
    const user = userEvent.setup();
    const { container } = render(
      <form aria-label="f">
        <Countries name="c" multiple placeholder="ignored" />
      </form>,
    );
    expect(container.querySelector("option[data-placeholder]")).toBeNull();
    await user.selectOptions(screen.getByRole("listbox"), ["us", "de"]);
    const form = screen.getByRole("form", { name: "f" }) as HTMLFormElement;
    expect(new FormData(form).getAll("c")).toEqual(["us", "de"]);
  });

  it("works with React Hook Form register()", async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn();
    function Rhf() {
      const { register, handleSubmit } = useForm({ defaultValues: { country: "us" } });
      return (
        <form onSubmit={handleSubmit(onSubmit)}>
          <Countries {...register("country")} />
          <button type="submit">go</button>
        </form>
      );
    }
    render(<Rhf />);
    expect(screen.getByRole("combobox")).toHaveValue("us");
    await user.selectOptions(screen.getByRole("combobox"), "de");
    await user.click(screen.getByText("go"));
    expect(onSubmit).toHaveBeenCalledWith({ country: "de" }, expect.anything());
  });

  it("wires the surrounding Field: label, description, invalid", async () => {
    const user = userEvent.setup();
    render(
      <Field required error="Pick a country">
        <FieldLabel>Country</FieldLabel>
        <NativeSelect>
          <option value="us">United States</option>
        </NativeSelect>
        <FieldDescription>Where you live</FieldDescription>
        <FieldError />
      </Field>,
    );
    const select = screen.getByLabelText(/Country/);
    expect(select.tagName).toBe("SELECT");
    expect(select).toBeRequired();
    expect(select).toHaveAttribute("aria-invalid", "true");
    expect(select).toHaveAccessibleDescription(/Where you live/);
    await user.click(screen.getByText("Country"));
    expect(select).toHaveFocus();
  });

  it("has no axe violations", async () => {
    const { container } = render(
      <Field>
        <FieldLabel>Country</FieldLabel>
        <Countries aria-label={undefined} placeholder="Choose…" />
      </Field>,
    );
    await expectNoAxeViolations(container);
  });
});
