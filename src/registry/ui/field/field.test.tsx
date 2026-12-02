import * as React from "react";
import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { expectNoAxeViolations } from "@/test/axe";
import { must } from "@/test/must";
import { Input } from "@/registry/ui/input/input";
import {
  Field,
  FieldCounter,
  FieldDescription,
  FieldError,
  FieldLabel,
  FieldLegend,
  Fieldset,
} from "./field";

const fieldRoot = () => must(document.querySelector("[data-slot=field]"));

describe("Field wiring", () => {
  it("links the label and only the parts that exist via aria-describedby", () => {
    const { rerender } = render(
      <Field>
        <FieldLabel>Email</FieldLabel>
        <Input />
      </Field>,
    );
    const input = screen.getByRole("textbox", { name: "Email" });
    expect(input).not.toHaveAttribute("aria-describedby");

    rerender(
      <Field>
        <FieldLabel>Email</FieldLabel>
        <Input />
        <FieldDescription>We never share it.</FieldDescription>
      </Field>,
    );
    expect(input).toHaveAccessibleDescription("We never share it.");

    rerender(
      <Field error="Enter a valid email.">
        <FieldLabel>Email</FieldLabel>
        <Input aria-describedby="extra" />
        <FieldDescription>We never share it.</FieldDescription>
        <FieldError />
        <FieldCounter value={3} max={50} />
      </Field>,
    );
    const ids = must(input.getAttribute("aria-describedby")).split(" ");
    expect(ids[0]).toBe("extra");
    expect(ids).toHaveLength(4);
    expect(input).toHaveAttribute("aria-invalid", "true");
    const error = must(document.querySelector("[data-slot=field-error]"));
    expect(input).toHaveAttribute("aria-errormessage", error.id);
    expect(ids).toContain(error.id);
  });

  it("marks required with the native attribute and an aria-hidden asterisk (not read twice)", () => {
    render(
      <Field required>
        <FieldLabel>Name</FieldLabel>
        <Input />
      </Field>,
    );
    const input = screen.getByRole("textbox", { name: "Name" });
    expect(input).toBeRequired();
    expect(document.querySelector("[data-slot=field-required]")).toHaveAttribute(
      "aria-hidden",
      "true",
    );
    expect(fieldRoot()).toHaveAttribute("data-required");
  });

  it("shows '(optional)' in optional mode for fields that aren't required", () => {
    render(
      <Field requiredIndicator="optional">
        <FieldLabel>Company</FieldLabel>
        <Input />
      </Field>,
    );
    expect(screen.getByRole("textbox", { name: /^Company\s*\(optional\)$/ })).not.toBeRequired();
  });

  it("renders the error inside a live region that exists before the error appears", () => {
    const { rerender } = render(
      <Field>
        <FieldLabel>Email</FieldLabel>
        <Input />
        <FieldError />
      </Field>,
    );
    const region = must(document.querySelector("[data-slot=field-error-region]"));
    expect(region).toHaveAttribute("aria-live", "polite");
    expect(region).toBeEmptyDOMElement();
    rerender(
      <Field error={["Too short.", "Needs a digit."]}>
        <FieldLabel>Email</FieldLabel>
        <Input />
        <FieldError />
      </Field>,
    );
    expect(document.querySelector("[data-slot=field-error-region]")).toBe(region);
    expect(screen.getAllByRole("listitem").map((li) => li.textContent)).toEqual([
      "Too short.",
      "Needs a digit.",
    ]);
  });

  it("exposes state data attributes (focused, touched, disabled, readonly, validating)", async () => {
    const user = userEvent.setup();
    const { rerender } = render(
      <Field>
        <FieldLabel>Name</FieldLabel>
        <Input />
      </Field>,
    );
    await user.click(screen.getByRole("textbox"));
    expect(fieldRoot()).toHaveAttribute("data-focused");
    await user.tab();
    expect(fieldRoot()).not.toHaveAttribute("data-focused");
    expect(fieldRoot()).toHaveAttribute("data-touched");

    rerender(
      <Field disabled readOnly validating>
        <FieldLabel>Name</FieldLabel>
        <Input />
      </Field>,
    );
    const input = screen.getByRole("textbox");
    expect(input).toBeDisabled();
    expect(input).toHaveAttribute("readonly");
    expect(input).toHaveAttribute("aria-busy", "true");
    expect(fieldRoot()).toHaveAttribute("data-disabled");
    expect(fieldRoot()).toHaveAttribute("data-readonly");
    expect(fieldRoot()).toHaveAttribute("data-validating");
    expect(document.querySelector("[data-slot=input-spinner]")).toBeInTheDocument();
  });

  it("lets direct props win over the Field", () => {
    render(
      <Field disabled id="custom">
        <FieldLabel>Name</FieldLabel>
        <Input disabled={false} />
      </Field>,
    );
    const input = screen.getByRole("textbox", { name: "Name" });
    expect(input).toBeEnabled();
    // A custom id goes on the Field so the label stays linked.
    expect(input.id).toBe("custom");
  });

  it("disables everything in a disabled fieldset", () => {
    render(
      <Fieldset disabled>
        <FieldLegend>Address</FieldLegend>
        <Field>
          <FieldLabel>Street</FieldLabel>
          <Input />
        </Field>
      </Fieldset>,
    );
    expect(screen.getByRole("group", { name: "Address" })).toBeDisabled();
    expect(screen.getByRole("textbox", { name: "Street" })).toBeDisabled();
  });

  it("supports a horizontal layout", () => {
    render(
      <Field orientation="horizontal">
        <FieldLabel>Name</FieldLabel>
        <Input />
      </Field>,
    );
    expect(fieldRoot()).toHaveAttribute("data-orientation", "horizontal");
  });

  it("has no axe violations (with error, description and counter)", async () => {
    const { container } = render(
      <Field error="Required." required>
        <FieldLabel>Bio</FieldLabel>
        <Input />
        <FieldDescription>Short bio.</FieldDescription>
        <FieldError />
        <FieldCounter value={0} max={160} />
      </Field>,
    );
    await act(async () => {});
    await expectNoAxeViolations(container);
  });
});

void React;
