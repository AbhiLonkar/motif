import * as React from "react";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Controller, useForm } from "react-hook-form";
import { describe, expect, it, vi } from "vitest";
import { expectNoAxeViolations } from "@/test/axe";
import { must } from "@/test/must";
import { Field, FieldError, FieldLabel } from "@/registry/ui/field";
import { RadioGroup, RadioGroupItem, getRadioTargetIndex } from "./radio-group";
import { RadioCard } from "./card-radio-group";
import { SegmentedRadioGroup, SegmentedRadioItem } from "./segmented-radio-group";
import { MediaRadioItem } from "./media-radio-group";
import { AnimatedRadioItem } from "./animated-radio-group";

const Items = () => (
  <>
    <RadioGroupItem value="a" label="Alpha" />
    <RadioGroupItem value="b" label="Beta" disabled />
    <RadioGroupItem value="c" label="Gamma" />
  </>
);

describe("getRadioTargetIndex", () => {
  it("moves forward / backward, wraps, and flips ←/→ in RTL", () => {
    expect(getRadioTargetIndex("ArrowDown", 0, 3, "ltr")).toBe(1);
    expect(getRadioTargetIndex("ArrowUp", 0, 3, "ltr")).toBe(2);
    expect(getRadioTargetIndex("ArrowRight", 2, 3, "ltr")).toBe(0);
    expect(getRadioTargetIndex("ArrowRight", 1, 3, "rtl")).toBe(0);
    expect(getRadioTargetIndex("ArrowLeft", 1, 3, "rtl")).toBe(2);
    expect(getRadioTargetIndex("a", 0, 3, "ltr")).toBe(-1);
    expect(getRadioTargetIndex("ArrowDown", -1, 3, "ltr")).toBe(-1);
    expect(getRadioTargetIndex("ArrowDown", 0, 0, "ltr")).toBe(-1);
  });
});

describe("RadioGroup", () => {
  it("has radiogroup / radio roles, a shared name and native inputs", () => {
    render(
      <RadioGroup aria-label="Letters" name="letters">
        <Items />
      </RadioGroup>,
    );
    expect(screen.getByRole("radiogroup", { name: "Letters" })).toBeInTheDocument();
    const radios = screen.getAllByRole("radio");
    expect(radios).toHaveLength(3);
    for (const radio of radios) {
      expect(radio.tagName).toBe("INPUT");
      expect(radio).toHaveAttribute("name", "letters");
    }
  });

  it("generates distinct names so two groups never merge", () => {
    render(
      <>
        <RadioGroup aria-label="One">
          <RadioGroupItem value="x" label="X1" />
        </RadioGroup>
        <RadioGroup aria-label="Two">
          <RadioGroupItem value="x" label="X2" />
        </RadioGroup>
      </>,
    );
    expect(screen.getByLabelText("X1").getAttribute("name")).not.toBe(
      screen.getByLabelText("X2").getAttribute("name"),
    );
  });

  it("arrow keys select and move focus, skipping disabled items and wrapping", async () => {
    const user = userEvent.setup();
    const onValueChange = vi.fn();
    render(
      <RadioGroup aria-label="L" defaultValue="a" onValueChange={onValueChange}>
        <Items />
      </RadioGroup>,
    );
    await user.tab();
    expect(screen.getByRole("radio", { name: "Alpha" })).toHaveFocus();
    await user.keyboard("{ArrowDown}");
    expect(screen.getByRole("radio", { name: "Gamma" })).toHaveFocus();
    expect(screen.getByRole("radio", { name: "Gamma" })).toBeChecked();
    expect(onValueChange).toHaveBeenLastCalledWith("c");
    await user.keyboard("{ArrowRight}");
    expect(screen.getByRole("radio", { name: "Alpha" })).toBeChecked();
    await user.keyboard("{ArrowUp}");
    expect(screen.getByRole("radio", { name: "Gamma" })).toBeChecked();
    await user.keyboard("{ArrowLeft}");
    expect(screen.getByRole("radio", { name: "Alpha" })).toBeChecked();
  });

  it("RTL: ArrowLeft moves forward, ArrowRight backward", async () => {
    const user = userEvent.setup();
    render(
      <RadioGroup aria-label="L" dir="rtl" defaultValue="a">
        <Items />
      </RadioGroup>,
    );
    await user.tab();
    await user.keyboard("{ArrowLeft}");
    expect(screen.getByRole("radio", { name: "Gamma" })).toBeChecked();
    await user.keyboard("{ArrowRight}");
    expect(screen.getByRole("radio", { name: "Alpha" })).toBeChecked();
  });

  it("has a single tab stop (the checked radio) and Tab leaves the group", async () => {
    const user = userEvent.setup();
    render(
      <>
        <RadioGroup aria-label="L" defaultValue="c">
          <Items />
        </RadioGroup>
        <button>after</button>
      </>,
    );
    await user.tab();
    expect(screen.getByRole("radio", { name: "Gamma" })).toHaveFocus();
    await user.tab();
    expect(screen.getByRole("button", { name: "after" })).toHaveFocus();
  });

  it("uncontrolled: submits the selected value in FormData", async () => {
    const user = userEvent.setup();
    const { container } = render(
      <form>
        <RadioGroup aria-label="L" name="plan" defaultValue="a">
          <Items />
        </RadioGroup>
      </form>,
    );
    const form = must(container.querySelector("form"));
    expect(new FormData(form).get("plan")).toBe("a");
    await user.click(screen.getByRole("radio", { name: "Gamma" }));
    expect(new FormData(form).get("plan")).toBe("c");
  });

  it("controlled: only changes with the prop; callback only on a real change", async () => {
    const user = userEvent.setup();
    const onValueChange = vi.fn();
    const { rerender } = render(
      <RadioGroup aria-label="L" value="a" onValueChange={onValueChange}>
        <Items />
      </RadioGroup>,
    );
    await user.click(screen.getByRole("radio", { name: "Alpha" }));
    expect(onValueChange).not.toHaveBeenCalled();
    await user.click(screen.getByRole("radio", { name: "Gamma" }));
    expect(onValueChange).toHaveBeenCalledWith("c");
    expect(screen.getByRole("radio", { name: "Alpha" })).toBeChecked();
    rerender(
      <RadioGroup aria-label="L" value="c" onValueChange={onValueChange}>
        <Items />
      </RadioGroup>,
    );
    expect(screen.getByRole("radio", { name: "Gamma" })).toBeChecked();
  });

  it("disabled items can't be selected; a disabled group disables all; read-only blocks", async () => {
    const user = userEvent.setup();
    const onValueChange = vi.fn();
    const { rerender, unmount } = render(
      <RadioGroup aria-label="L" onValueChange={onValueChange}>
        <Items />
      </RadioGroup>,
    );
    await user.click(screen.getByRole("radio", { name: "Beta" }));
    expect(onValueChange).not.toHaveBeenCalled();
    rerender(
      <RadioGroup aria-label="L" disabled onValueChange={onValueChange}>
        <Items />
      </RadioGroup>,
    );
    for (const radio of screen.getAllByRole("radio")) expect(radio).toBeDisabled();
    unmount();
    render(
      <RadioGroup aria-label="L" readOnly defaultValue="a" onValueChange={onValueChange}>
        <Items />
      </RadioGroup>,
    );
    await user.click(screen.getByRole("radio", { name: "Gamma" }));
    expect(onValueChange).not.toHaveBeenCalled();
    expect(screen.getByRole("radio", { name: "Alpha" })).toBeChecked();
  });

  it("required: native validity fails until one is chosen", async () => {
    const user = userEvent.setup();
    const { container } = render(
      <form>
        <RadioGroup aria-label="L" required name="r">
          <Items />
        </RadioGroup>
      </form>,
    );
    const form = must(container.querySelector("form"));
    expect(screen.getByRole("radiogroup")).toHaveAttribute("aria-required", "true");
    expect(form.checkValidity()).toBe(false);
    await user.click(screen.getByRole("radio", { name: "Alpha" }));
    expect(form.checkValidity()).toBe(true);
  });

  it("wires into Field: labelled by FieldLabel, invalid + described by the error", () => {
    render(
      <Field error="Choose a plan">
        <FieldLabel>Plan</FieldLabel>
        <RadioGroup>
          <Items />
        </RadioGroup>
        <FieldError />
      </Field>,
    );
    const group = screen.getByRole("radiogroup", { name: "Plan" });
    expect(group).toHaveAttribute("aria-invalid", "true");
    expect(group.getAttribute("aria-describedby")).toBeTruthy();
    expect(screen.getAllByRole("radio")[0]).toHaveAttribute("aria-invalid", "true");
  });

  it("works with React Hook Form register on native items", async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn();
    function Rhf() {
      const { register, handleSubmit } = useForm<{ size: string }>({
        defaultValues: { size: "" },
      });
      return (
        <form onSubmit={handleSubmit((values) => onSubmit(values))}>
          <RadioGroup aria-label="Size">
            <RadioGroupItem label="S" value="s" {...register("size")} />
            <RadioGroupItem label="M" value="m" {...register("size")} />
          </RadioGroup>
          <button type="submit">Send</button>
        </form>
      );
    }
    render(<Rhf />);
    await user.click(screen.getByRole("radio", { name: "M" }));
    await user.click(screen.getByRole("button", { name: "Send" }));
    await vi.waitFor(() => expect(onSubmit).toHaveBeenCalledWith({ size: "m" }));
  });

  it("works with React Hook Form Controller", async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn();
    function Rhf() {
      const { control, handleSubmit } = useForm<{ size: string }>({
        defaultValues: { size: "s" },
      });
      return (
        <form onSubmit={handleSubmit((values) => onSubmit(values))}>
          <Controller
            control={control}
            name="size"
            render={({ field }) => (
              <RadioGroup
                aria-label="Size"
                name={field.name}
                value={field.value}
                onValueChange={field.onChange}
              >
                <RadioGroupItem label="S" value="s" />
                <RadioGroupItem label="M" value="m" />
              </RadioGroup>
            )}
          />
          <button type="submit">Send</button>
        </form>
      );
    }
    render(<Rhf />);
    expect(screen.getByRole("radio", { name: "S" })).toBeChecked();
    await user.click(screen.getByRole("radio", { name: "M" }));
    await user.click(screen.getByRole("button", { name: "Send" }));
    await vi.waitFor(() => expect(onSubmit).toHaveBeenCalledWith({ size: "m" }));
  });

  it("variants select through the same native radios and have no axe violations", async () => {
    const user = userEvent.setup();
    const onValueChange = vi.fn();
    const { container } = render(
      <div>
        <RadioGroup aria-label="Plans" onValueChange={onValueChange}>
          <RadioCard value="free" label="Free" description="For hobby" meta="$0" />
          <RadioCard value="pro" label="Pro" badge="Recommended" meta="$12" />
        </RadioGroup>
        <SegmentedRadioGroup aria-label="View" defaultValue="grid">
          <SegmentedRadioItem value="grid" label="Grid" />
          <SegmentedRadioItem value="list" label="List" />
        </SegmentedRadioGroup>
        <RadioGroup aria-label="Theme" orientation="horizontal">
          <MediaRadioItem value="light" label="Light" media={<span>L</span>} />
          <MediaRadioItem value="dark" label="Dark" media={<span>D</span>} />
        </RadioGroup>
        <RadioGroup aria-label="Dots" defaultValue="x">
          <AnimatedRadioItem value="x" label="X" />
          <AnimatedRadioItem value="y" label="Y" />
        </RadioGroup>
      </div>,
    );
    await user.click(screen.getByRole("radio", { name: /Pro/ }));
    expect(onValueChange).toHaveBeenCalledWith("pro");
    expect(screen.getByRole("radio", { name: /Recommended/ })).toBeChecked();
    await expectNoAxeViolations(container);
  });
});
