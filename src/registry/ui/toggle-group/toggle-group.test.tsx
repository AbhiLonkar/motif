import * as React from "react";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Controller, useForm } from "react-hook-form";
import { describe, expect, it, vi } from "vitest";
import { expectNoAxeViolations } from "@/test/axe";
import { Field, FieldLabel } from "@/registry/ui/field";
import {
  FormatToggleGroup,
  SlidingToggleGroup,
  ToggleGroup,
  ToggleGroupItem,
  ViewToggleGroup,
} from "./index";

const control = (value: unknown, setValue = vi.fn()) => ({
  name: "align",
  value,
  setValue,
  onBlur: vi.fn(),
  ref: vi.fn(),
});

function Single(props: Partial<React.ComponentProps<typeof ToggleGroup>> = {}) {
  return (
    <ToggleGroup aria-label="Align" {...(props as object)}>
      <ToggleGroupItem value="left">Left</ToggleGroupItem>
      <ToggleGroupItem value="center">Center</ToggleGroupItem>
      <ToggleGroupItem value="right" disabled>
        Right
      </ToggleGroupItem>
      <ToggleGroupItem value="justify">Justify</ToggleGroupItem>
    </ToggleGroup>
  );
}

function Multiple(props: Record<string, unknown> = {}) {
  return (
    <ToggleGroup type="multiple" aria-label="Format" {...props}>
      <ToggleGroupItem value="b">Bold</ToggleGroupItem>
      <ToggleGroupItem value="i">Italic</ToggleGroupItem>
      <ToggleGroupItem value="u" disabled>
        Underline
      </ToggleGroupItem>
    </ToggleGroup>
  );
}

describe("ToggleGroup single (radio semantics)", () => {
  it("uses radiogroup / radio with aria-checked and one tab stop", async () => {
    const { container } = render(<Single defaultValue="center" />);
    expect(screen.getByRole("radiogroup", { name: "Align" })).toBeInTheDocument();
    const radios = screen.getAllByRole("radio");
    expect(radios).toHaveLength(4);
    expect(screen.getByRole("radio", { name: "Center" })).toHaveAttribute("aria-checked", "true");
    expect(screen.getByRole("radio", { name: "Left" })).toHaveAttribute("aria-checked", "false");
    expect(radios.filter((r) => r.tabIndex === 0)).toHaveLength(1);
    expect(screen.getByRole("radio", { name: "Center" })).toHaveAttribute("tabindex", "0");
    await expectNoAxeViolations(container);
  });

  it("clicking selects, never clears (unless deselectable)", async () => {
    const user = userEvent.setup();
    const onValueChange = vi.fn();
    render(<Single onValueChange={onValueChange} />);
    await user.click(screen.getByRole("radio", { name: "Left" }));
    await user.click(screen.getByRole("radio", { name: "Left" }));
    expect(onValueChange).toHaveBeenCalledTimes(1);
    expect(onValueChange).toHaveBeenCalledWith("left");
  });

  it("deselectable clears to null", async () => {
    const user = userEvent.setup();
    const onValueChange = vi.fn();
    render(<Single deselectable defaultValue="left" onValueChange={onValueChange} />);
    await user.click(screen.getByRole("radio", { name: "Left" }));
    expect(onValueChange).toHaveBeenCalledWith(null);
  });

  it("arrow keys move focus and select, skipping disabled, wrapping", async () => {
    const user = userEvent.setup();
    const onValueChange = vi.fn();
    render(<Single defaultValue="left" onValueChange={onValueChange} />);
    screen.getByRole("radio", { name: "Left" }).focus();
    await user.keyboard("{ArrowRight}");
    expect(screen.getByRole("radio", { name: "Center" })).toHaveFocus();
    expect(screen.getByRole("radio", { name: "Center" })).toHaveAttribute("aria-checked", "true");
    await user.keyboard("{ArrowRight}");
    expect(screen.getByRole("radio", { name: "Justify" })).toHaveFocus();
    await user.keyboard("{ArrowRight}");
    expect(screen.getByRole("radio", { name: "Left" })).toHaveFocus();
    await user.keyboard("{End}");
    expect(screen.getByRole("radio", { name: "Justify" })).toHaveFocus();
    await user.keyboard("{Home}");
    expect(screen.getByRole("radio", { name: "Left" })).toHaveFocus();
    expect(onValueChange.mock.calls.map((c) => c[0])).toEqual([
      "center",
      "justify",
      "left",
      "justify",
      "left",
    ]);
  });

  it("flips ←/→ in RTL", async () => {
    const user = userEvent.setup();
    render(<Single dir="rtl" defaultValue="left" />);
    screen.getByRole("radio", { name: "Left" }).focus();
    await user.keyboard("{ArrowLeft}");
    expect(screen.getByRole("radio", { name: "Center" })).toHaveFocus();
  });

  it("vertical orientation uses up / down", async () => {
    const user = userEvent.setup();
    render(<Single orientation="vertical" defaultValue="left" />);
    screen.getByRole("radio", { name: "Left" }).focus();
    await user.keyboard("{ArrowRight}");
    expect(screen.getByRole("radio", { name: "Left" })).toHaveFocus();
    await user.keyboard("{ArrowDown}");
    expect(screen.getByRole("radio", { name: "Center" })).toHaveFocus();
  });

  it("controlled value does not change until the prop does; null = nothing", async () => {
    const user = userEvent.setup();
    const onValueChange = vi.fn();
    const { rerender } = render(<Single value={null} onValueChange={onValueChange} />);
    expect(screen.queryAllByRole("radio", { checked: true })).toHaveLength(0);
    await user.click(screen.getByRole("radio", { name: "Left" }));
    expect(onValueChange).toHaveBeenCalledWith("left");
    expect(screen.queryAllByRole("radio", { checked: true })).toHaveLength(0);
    rerender(<Single value="left" onValueChange={onValueChange} />);
    expect(screen.getByRole("radio", { name: "Left" })).toBeChecked();
  });

  it("disabled items and a disabled group are not activatable", async () => {
    const user = userEvent.setup();
    const onValueChange = vi.fn();
    const { rerender } = render(<Single onValueChange={onValueChange} />);
    await user.click(screen.getByRole("radio", { name: "Right" }));
    expect(onValueChange).not.toHaveBeenCalled();
    rerender(<Single disabled onValueChange={onValueChange} />);
    await user.click(screen.getByRole("radio", { name: "Left" }));
    expect(onValueChange).not.toHaveBeenCalled();
  });

  it("the tab stop returns to the selected item after focus leaves", async () => {
    const user = userEvent.setup();
    render(
      <div>
        <Single defaultValue="center" />
        <button>after</button>
      </div>,
    );
    screen.getByRole("radio", { name: "Center" }).focus();
    await user.keyboard("{ArrowRight}");
    await user.tab();
    expect(screen.getByText("after")).toHaveFocus();
    await user.tab({ shift: true });
    expect(screen.getByRole("radio", { name: "Justify" })).toHaveFocus();
  });
});

describe("ToggleGroup multiple (aria-pressed)", () => {
  it("is a group of aria-pressed buttons", async () => {
    const user = userEvent.setup();
    const onValueChange = vi.fn();
    const { container } = render(<Multiple onValueChange={onValueChange} />);
    expect(screen.getByRole("group", { name: "Format" })).toBeInTheDocument();
    const bold = screen.getByRole("button", { name: "Bold" });
    expect(bold).toHaveAttribute("aria-pressed", "false");
    await user.click(bold);
    await user.click(screen.getByRole("button", { name: "Italic" }));
    expect(bold).toHaveAttribute("aria-pressed", "true");
    expect(onValueChange).toHaveBeenLastCalledWith(["b", "i"]);
    await user.click(bold);
    expect(onValueChange).toHaveBeenLastCalledWith(["i"]);
    await expectNoAxeViolations(container);
  });

  it("arrows move focus only; Space / Enter toggle", async () => {
    const user = userEvent.setup();
    const onValueChange = vi.fn();
    render(<Multiple onValueChange={onValueChange} />);
    screen.getByRole("button", { name: "Bold" }).focus();
    await user.keyboard("{ArrowRight}");
    expect(screen.getByRole("button", { name: "Italic" })).toHaveFocus();
    expect(onValueChange).not.toHaveBeenCalled();
    await user.keyboard(" ");
    await user.keyboard("{Enter}");
    expect(onValueChange.mock.calls.map((c) => c[0])).toEqual([["i"], []]);
  });

  it("has a single tab stop and skips disabled items", async () => {
    const user = userEvent.setup();
    render(
      <div>
        <Multiple />
        <button>after</button>
      </div>,
    );
    const tabbable = screen.getAllByRole("button").filter((b) => b.tabIndex === 0);
    expect(tabbable.map((b) => b.textContent).filter((t) => t !== "after")).toEqual(["Bold"]);
    screen.getByRole("button", { name: "Italic" }).focus();
    await user.keyboard("{ArrowRight}");
    expect(screen.getByRole("button", { name: "Bold" })).toHaveFocus();
  });

  it("uncontrolled defaultValue and controlled value", () => {
    const { rerender } = render(<Multiple defaultValue={["b"]} />);
    expect(screen.getByRole("button", { name: "Bold" })).toHaveAttribute("aria-pressed", "true");
    rerender(<Multiple value={["i"]} />);
    expect(screen.getByRole("button", { name: "Italic" })).toHaveAttribute("aria-pressed", "true");
  });
});

describe("ToggleGroup forms", () => {
  it("submits one hidden input per value (multiple) and one for single", async () => {
    const user = userEvent.setup();
    let data: FormData | null = null;
    render(
      <form
        onSubmit={(event) => {
          event.preventDefault();
          data = new FormData(event.currentTarget);
        }}
      >
        <Multiple name="format" defaultValue={["b"]} />
        <Single name="align" defaultValue="left" />
        <button>go</button>
      </form>,
    );
    await user.click(screen.getByRole("button", { name: "Italic" }));
    await user.click(screen.getByText("go"));
    const result = data as FormData | null;
    expect(result?.getAll("format")).toEqual(["b", "i"]);
    expect(result?.getAll("align")).toEqual(["left"]);
  });

  it("works with React Hook Form Controller", async () => {
    const user = userEvent.setup();
    const onValid = vi.fn();
    function Demo() {
      const { control: c, handleSubmit } = useForm<{ align: string; format: string[] }>({
        defaultValues: { align: "left", format: [] },
      });
      return (
        <form onSubmit={handleSubmit(onValid)}>
          <Controller
            control={c}
            name="align"
            render={({ field }) => (
              <Single
                value={field.value}
                onValueChange={(v: string | null) => field.onChange(v ?? "")}
              />
            )}
          />
          <Controller
            control={c}
            name="format"
            render={({ field }) => <Multiple value={field.value} onValueChange={field.onChange} />}
          />
          <button>go</button>
        </form>
      );
    }
    render(<Demo />);
    await user.click(screen.getByRole("radio", { name: "Center" }));
    await user.click(screen.getByRole("button", { name: "Bold" }));
    await user.click(screen.getByText("go"));
    await waitFor(() => expect(onValid).toHaveBeenCalled());
    expect(onValid.mock.calls[0]?.[0]).toEqual({ align: "center", format: ["b"] });
  });

  it("binds to a Field control and is named by the Field label", async () => {
    const user = userEvent.setup();
    const setValue = vi.fn();
    const { container } = render(
      <Field control={control("left", setValue)}>
        <FieldLabel>Alignment</FieldLabel>
        <Single aria-label={undefined} />
      </Field>,
    );
    expect(screen.getByRole("radiogroup", { name: /Alignment/ })).toBeInTheDocument();
    expect(screen.getByRole("radio", { name: "Left" })).toBeChecked();
    await user.click(screen.getByRole("radio", { name: "Center" }));
    expect(setValue).toHaveBeenCalledWith("center");
    await expectNoAxeViolations(container);
  });
});

describe("ToggleGroup variants", () => {
  it("FormatToggleGroup is a labelled multiple group with translatable names", async () => {
    const { container } = render(
      <FormatToggleGroup labels={{ bold: "Fett" }} defaultValue={["bold"]} />,
    );
    expect(screen.getByRole("button", { name: "Fett" })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("group", { name: "Text formatting" })).toBeInTheDocument();
    await expectNoAxeViolations(container);
  });

  it("ViewToggleGroup is a single radio group", async () => {
    const user = userEvent.setup();
    const onValueChange = vi.fn();
    const { container } = render(
      <ViewToggleGroup defaultValue="grid" onValueChange={onValueChange} />,
    );
    await user.click(screen.getByRole("radio", { name: "List" }));
    expect(onValueChange).toHaveBeenCalledWith("list");
    await expectNoAxeViolations(container);
  });

  it("SlidingToggleGroup renders one indicator, inside the selected item", async () => {
    const user = userEvent.setup();
    const { container } = render(
      <SlidingToggleGroup aria-label="Range" defaultValue="a">
        <ToggleGroupItem value="a">A</ToggleGroupItem>
        <ToggleGroupItem value="b">B</ToggleGroupItem>
      </SlidingToggleGroup>,
    );
    const indicators = () =>
      container.querySelectorAll("[data-slot='sliding-toggle-group-indicator']");
    expect(indicators()).toHaveLength(1);
    expect(screen.getByRole("radio", { name: "A" })).toContainElement(
      indicators()[0] as HTMLElement,
    );
    await user.click(screen.getByRole("radio", { name: "B" }));
    await waitFor(() =>
      expect(screen.getByRole("radio", { name: "B" })).toContainElement(
        indicators()[0] as HTMLElement,
      ),
    );
    expect(indicators()).toHaveLength(1);
    await expectNoAxeViolations(container);
  });
});
