import * as React from "react";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useForm } from "react-hook-form";
import { describe, expect, it, vi } from "vitest";
import { expectNoAxeViolations } from "@/test/axe";
import { must } from "@/test/must";
import { Field, FieldError, FieldLabel } from "@/registry/ui/field";
import { Checkbox } from "./checkbox";
import { CheckboxGroup, getSelectAllState, normalizeLimit } from "./checkbox-group";
import { DrawCheckbox } from "./draw-checkbox";
import { CheckboxCard } from "./checkbox-card";
import { CheckboxList } from "./checkbox-list";

const formData = (form: HTMLFormElement) => new FormData(form);

describe("Checkbox", () => {
  it("is a native checkbox that toggles with Space and by clicking its label", async () => {
    const user = userEvent.setup();
    render(<Checkbox label="Subscribe" />);
    const box = screen.getByRole("checkbox", { name: "Subscribe" });
    expect(box.tagName).toBe("INPUT");
    await user.tab();
    expect(box).toHaveFocus();
    await user.keyboard(" ");
    expect(box).toBeChecked();
    await user.click(screen.getByText("Subscribe"));
    expect(box).not.toBeChecked();
  });

  it("uncontrolled: defaultChecked, callback fires with the new boolean, FormData has name/value", async () => {
    const user = userEvent.setup();
    const onCheckedChange = vi.fn();
    const { container } = render(
      <form>
        <Checkbox
          name="terms"
          value="yes"
          defaultChecked
          label="Terms"
          onCheckedChange={onCheckedChange}
        />
      </form>,
    );
    const form = must(container.querySelector("form"));
    expect(formData(form).get("terms")).toBe("yes");
    await user.click(screen.getByRole("checkbox"));
    expect(onCheckedChange).toHaveBeenCalledWith(false);
    expect(formData(form).has("terms")).toBe(false);
  });

  it("controlled: does not change until the prop does", async () => {
    const user = userEvent.setup();
    const onCheckedChange = vi.fn();
    const { rerender } = render(
      <Checkbox checked={false} onCheckedChange={onCheckedChange} label="C" />,
    );
    await user.click(screen.getByRole("checkbox"));
    expect(onCheckedChange).toHaveBeenCalledWith(true);
    expect(screen.getByRole("checkbox")).not.toBeChecked();
    rerender(<Checkbox checked onCheckedChange={onCheckedChange} label="C" />);
    expect(screen.getByRole("checkbox")).toBeChecked();
  });

  it("indeterminate sets the DOM property and aria-checked=mixed, and a click resolves it", async () => {
    const user = userEvent.setup();
    function Controlled() {
      const [checked, setChecked] = React.useState<boolean | "indeterminate">("indeterminate");
      return <Checkbox label="All" checked={checked} onCheckedChange={setChecked} />;
    }
    render(<Controlled />);
    const box = screen.getByRole("checkbox") as HTMLInputElement;
    expect(box.indeterminate).toBe(true);
    expect(box).toHaveAttribute("aria-checked", "mixed");
    expect(box.closest("[data-slot=checkbox]")).toHaveAttribute("data-state", "indeterminate");
    await user.click(box);
    expect(box.indeterminate).toBe(false);
    expect(box).not.toHaveAttribute("aria-checked");
    expect(box).toBeChecked();
  });

  it("disabled is native; soft-disabled (aria-disabled) stays focusable and does nothing", async () => {
    const user = userEvent.setup();
    const onCheckedChange = vi.fn();
    render(
      <>
        <Checkbox label="Hard" disabled onCheckedChange={onCheckedChange} />
        <Checkbox label="Soft" aria-disabled onCheckedChange={onCheckedChange} />
      </>,
    );
    await user.click(screen.getByRole("checkbox", { name: "Hard" }));
    await user.click(screen.getByRole("checkbox", { name: "Soft" }));
    expect(onCheckedChange).not.toHaveBeenCalled();
    // Focusable: clicking it focused it, and it stays in the tab order.
    expect(screen.getByRole("checkbox", { name: "Soft" })).toHaveFocus();
    expect(screen.getByRole("checkbox", { name: "Soft" })).toHaveProperty("tabIndex", 0);
  });

  it("read-only blocks toggling", async () => {
    const user = userEvent.setup();
    render(<Checkbox label="RO" readOnly defaultChecked />);
    await user.click(screen.getByRole("checkbox"));
    expect(screen.getByRole("checkbox")).toBeChecked();
    expect(screen.getByRole("checkbox")).toHaveAttribute("aria-readonly", "true");
  });

  it("wires into Field: label, invalid, required", () => {
    render(
      <Field required error="Accept the terms">
        <FieldLabel>Terms</FieldLabel>
        <Checkbox />
        <FieldError />
      </Field>,
    );
    const box = screen.getByRole("checkbox", { name: /Terms/ });
    expect(box).toBeRequired();
    expect(box).toHaveAttribute("aria-invalid", "true");
    expect(box.getAttribute("aria-describedby")).toBeTruthy();
  });

  it("works with React Hook Form register", async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn();
    function Rhf() {
      const { register, handleSubmit } = useForm<{ agree: boolean }>({
        defaultValues: { agree: false },
      });
      return (
        <form onSubmit={handleSubmit((values) => onSubmit(values))}>
          <Checkbox label="Agree" {...register("agree")} />
          <button type="submit">Send</button>
        </form>
      );
    }
    render(<Rhf />);
    await user.click(screen.getByRole("checkbox"));
    await user.click(screen.getByRole("button", { name: "Send" }));
    await vi.waitFor(() => expect(onSubmit).toHaveBeenCalledWith({ agree: true }));
  });

  it("has no axe violations (variants)", async () => {
    const { container } = render(
      <div>
        <Checkbox label="One" description="Help" />
        <Checkbox label="Mixed" checked="indeterminate" onCheckedChange={() => {}} />
        <Checkbox aria-label="Icon only" />
        <DrawCheckbox label="Draw" defaultChecked />
        <CheckboxCard label="Card" description="d" />
      </div>,
    );
    await expectNoAxeViolations(container);
  });
});

describe("CheckboxGroup", () => {
  const Items = () => (
    <>
      <Checkbox value="a" label="Alpha" />
      <Checkbox value="b" label="Beta" />
      <Checkbox value="c" label="Gamma" disabled />
    </>
  );

  it("helpers", () => {
    expect(normalizeLimit(NaN)).toBeUndefined();
    expect(normalizeLimit(-1)).toBeUndefined();
    expect(normalizeLimit(2.7)).toBe(2);
    expect(getSelectAllState([], ["a", "b"])).toBe(false);
    expect(getSelectAllState(["a"], ["a", "b"])).toBe("indeterminate");
    expect(getSelectAllState(["a", "b", "z"], ["a", "b"])).toBe(true);
    expect(getSelectAllState(["a"], [])).toBe(false);
  });

  it("uncontrolled: one FormData entry per checked value; callback gets the array", async () => {
    const user = userEvent.setup();
    const onValueChange = vi.fn();
    const { container } = render(
      <form>
        <CheckboxGroup name="tags" legend="Tags" defaultValue={["a"]} onValueChange={onValueChange}>
          <Items />
        </CheckboxGroup>
      </form>,
    );
    const form = must(container.querySelector("form"));
    expect(screen.getByRole("group", { name: "Tags" })).toBeInTheDocument();
    await user.click(screen.getByRole("checkbox", { name: "Beta" }));
    expect(onValueChange).toHaveBeenCalledWith(["a", "b"]);
    expect(formData(form).getAll("tags")).toEqual(["a", "b"]);
  });

  it("controlled: value only changes with the prop", async () => {
    const user = userEvent.setup();
    const onValueChange = vi.fn();
    const { rerender } = render(
      <CheckboxGroup legend="L" value={[]} onValueChange={onValueChange}>
        <Items />
      </CheckboxGroup>,
    );
    await user.click(screen.getByRole("checkbox", { name: "Alpha" }));
    expect(onValueChange).toHaveBeenCalledWith(["a"]);
    expect(screen.getByRole("checkbox", { name: "Alpha" })).not.toBeChecked();
    rerender(
      <CheckboxGroup legend="L" value={["a"]} onValueChange={onValueChange}>
        <Items />
      </CheckboxGroup>,
    );
    expect(screen.getByRole("checkbox", { name: "Alpha" })).toBeChecked();
  });

  it("select all: indeterminate / checked / unchecked, ignores disabled items", async () => {
    const user = userEvent.setup();
    const { container } = render(
      <form>
        <CheckboxGroup name="t" legend="L" selectAll="Select all">
          <Items />
        </CheckboxGroup>
      </form>,
    );
    const all = screen.getByRole("checkbox", { name: "Select all" }) as HTMLInputElement;
    expect(all).not.toBeChecked();
    expect(all).not.toHaveAttribute("name");
    await user.click(screen.getByRole("checkbox", { name: "Alpha" }));
    expect(all.indeterminate).toBe(true);
    expect(all).toHaveAttribute("aria-checked", "mixed");
    await user.click(all);
    expect(all).toBeChecked();
    expect(screen.getByRole("checkbox", { name: "Beta" })).toBeChecked();
    expect(screen.getByRole("checkbox", { name: "Gamma" })).not.toBeChecked();
    expect(formData(must(container.querySelector("form"))).getAll("t")).toEqual(["a", "b"]);
    await user.click(all);
    expect(screen.getByRole("checkbox", { name: "Alpha" })).not.toBeChecked();
    expect(all.indeterminate).toBe(false);
  });

  it("min: error after interaction invalidates the boxes; native validity blocks submit", async () => {
    const user = userEvent.setup();
    render(
      <CheckboxGroup legend="L" min={1} defaultValue={["a"]}>
        <Items />
      </CheckboxGroup>,
    );
    const first = screen.getByRole("checkbox", { name: "Alpha" }) as HTMLInputElement;
    expect(first.validity.valid).toBe(true);
    await user.click(first);
    expect(screen.getByText("Select at least 1 option.")).toBeInTheDocument();
    expect(first).toHaveAttribute("aria-invalid", "true");
    expect(first.validity.customError).toBe(true);
  });

  it("max: further boxes are refused with a message", async () => {
    const user = userEvent.setup();
    const onValueChange = vi.fn();
    render(
      <CheckboxGroup legend="L" max={1} defaultValue={["a"]} onValueChange={onValueChange}>
        <Items />
      </CheckboxGroup>,
    );
    await user.click(screen.getByRole("checkbox", { name: "Beta" }));
    expect(onValueChange).not.toHaveBeenCalled();
    expect(screen.getByRole("checkbox", { name: "Beta" })).not.toBeChecked();
    expect(screen.getByText("You can select 1 option.")).toBeInTheDocument();
    await user.click(screen.getByRole("checkbox", { name: "Alpha" }));
    expect(onValueChange).toHaveBeenCalledWith([]);
  });

  it("disabled items are skipped by Tab", async () => {
    const user = userEvent.setup();
    render(
      <CheckboxGroup legend="L">
        <Items />
      </CheckboxGroup>,
    );
    await user.tab();
    await user.tab();
    expect(screen.getByRole("checkbox", { name: "Beta" })).toHaveFocus();
    await user.tab();
    expect(screen.getByRole("checkbox", { name: "Gamma" })).not.toHaveFocus();
  });

  it("inside a Field it is labelled by the FieldLabel and shows the Field's invalid state", () => {
    render(
      <Field error="Pick one">
        <FieldLabel>Interests</FieldLabel>
        <CheckboxGroup>
          <Items />
        </CheckboxGroup>
        <FieldError />
      </Field>,
    );
    expect(screen.getByRole("group", { name: "Interests" })).toBeInTheDocument();
    expect(screen.getByRole("checkbox", { name: "Alpha" })).toHaveAttribute("aria-invalid", "true");
  });

  it("works with React Hook Form via register on each native item", async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn();
    function Rhf() {
      const { register, handleSubmit } = useForm<{ pets: string[] }>({
        defaultValues: { pets: [] },
      });
      return (
        <form onSubmit={handleSubmit((values) => onSubmit(values))}>
          <Checkbox label="Cat" value="cat" {...register("pets")} />
          <Checkbox label="Dog" value="dog" {...register("pets")} />
          <button type="submit">Send</button>
        </form>
      );
    }
    render(<Rhf />);
    await user.click(screen.getByRole("checkbox", { name: "Cat" }));
    await user.click(screen.getByRole("checkbox", { name: "Dog" }));
    await user.click(screen.getByRole("button", { name: "Send" }));
    await vi.waitFor(() => expect(onSubmit).toHaveBeenCalledWith({ pets: ["cat", "dog"] }));
  });

  it("list and card variants work inside a group; no axe violations", async () => {
    const { container } = render(
      <div>
        <CheckboxList
          legend="List"
          selectAll="All"
          items={[
            { value: "x", label: "X", description: "first" },
            { value: "y", label: "Y", disabled: true },
          ]}
        />
        <CheckboxGroup legend="Cards" orientation="horizontal" max={2}>
          <CheckboxCard value="1" label="One" description="d" />
          <CheckboxCard value="2" label="Two" />
        </CheckboxGroup>
      </div>,
    );
    await expectNoAxeViolations(container);
  });
});
