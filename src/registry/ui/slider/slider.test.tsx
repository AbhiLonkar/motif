import * as React from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Controller, useForm } from "react-hook-form";
import { describe, expect, it, vi } from "vitest";
import { expectNoAxeViolations } from "@/test/axe";
import { Field, FieldLabel } from "@/registry/ui/field";
import {
  PriceRangeSlider,
  Slider,
  SpringSlider,
  SteppedSlider,
  VolumeSlider,
  clampNumber,
  decimalsOf,
  getFractions,
  getKeyboardValue,
  getNearestThumb,
  getValueFromPointer,
  normalizeValues,
  sanitizeBounds,
  snapToStep,
  updateThumbValue,
  type SliderProps,
} from "./index";

const bounds = sanitizeBounds(0, 100, 1);
const rect = { left: 0, top: 0, width: 200, height: 200 };

/** jsdom has no layout: give the track a 200px box. */
function mockRect() {
  vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(
    () =>
      ({
        ...rect,
        right: 200,
        bottom: 200,
        x: 0,
        y: 0,
        toJSON: () => ({}),
      }) as DOMRect,
  );
}

const control = () => document.querySelector<HTMLElement>('[data-slot="slider-control"]');
function must<T>(value: T | null | undefined): T {
  if (value === null || value === undefined) throw new Error("missing element");
  return value;
}
const press = (x: number, y = 0) =>
  fireEvent.pointerDown(must(control()), { pointerId: 1, clientX: x, clientY: y, button: 0 });
const move = (x: number, y = 0) =>
  fireEvent.pointerMove(must(control()), { pointerId: 1, clientX: x, clientY: y });
const release = (x: number, y = 0) =>
  fireEvent.pointerUp(must(control()), { pointerId: 1, clientX: x, clientY: y });

/* =================================================================================================
 * Pure maths
 * ===============================================================================================*/

describe("slider maths", () => {
  it("sanitises bounds", () => {
    expect(sanitizeBounds(undefined, undefined, undefined)).toEqual({ min: 0, max: 100, step: 1 });
    expect(sanitizeBounds(NaN, Infinity, NaN)).toEqual({ min: 0, max: 100, step: 1 });
    expect(sanitizeBounds(10, 10, 0)).toEqual({ min: 10, max: 11, step: 1 });
    expect(sanitizeBounds(50, 10, -5)).toEqual({ min: 50, max: 51, step: 1 });
    expect(sanitizeBounds(0, 1, 0.1)).toEqual({ min: 0, max: 1, step: 0.1 });
  });

  it("counts decimals and clamps", () => {
    expect(decimalsOf(0.25)).toBe(2);
    expect(decimalsOf(1e-7)).toBe(7);
    expect(decimalsOf(5)).toBe(0);
    expect(decimalsOf(NaN)).toBe(0);
    expect(clampNumber(5, 0, 3)).toBe(3);
  });

  it("snaps to the step grid without float noise", () => {
    const b = sanitizeBounds(0, 1, 0.1);
    expect(snapToStep(0.30000000000000004, b)).toBe(0.3);
    expect(snapToStep(0.34, b)).toBe(0.3);
    expect(snapToStep(0.36, b)).toBe(0.4);
    expect(snapToStep(NaN, b)).toBe(0);
    expect(snapToStep(-5, b)).toBe(0);
    expect(snapToStep(9, b)).toBe(1);
    expect(snapToStep(7, sanitizeBounds(5, 50, 10))).toBe(5);
    expect(snapToStep(11, sanitizeBounds(5, 50, 10))).toBe(15);
    expect(snapToStep(1e9, sanitizeBounds(0, 10, 100))).toBe(10);
  });

  it("normalises a value list (sorted, snapped, never empty, capped, gap enforced)", () => {
    expect(normalizeValues([], bounds)).toEqual([0]);
    expect(normalizeValues([80, 20], bounds)).toEqual([20, 80]);
    expect(normalizeValues([NaN, 500], bounds)).toEqual([0, 100]);
    expect(normalizeValues([10, 11], bounds, 5)).toEqual([10, 15]);
    expect(normalizeValues([99, 100], bounds, 5)).toEqual([95, 100]);
    expect(
      normalizeValues(
        Array.from({ length: 50 }, (_, i) => i),
        bounds,
      ),
    ).toHaveLength(12);
  });

  it("moves a thumb without crossing its neighbours", () => {
    expect(updateThumbValue([20, 60], 0, 80, bounds)).toEqual([60, 60]);
    expect(updateThumbValue([20, 60], 1, 5, bounds)).toEqual([20, 20]);
    expect(updateThumbValue([20, 60], 1, 5, bounds, 10)).toEqual([20, 30]);
    expect(updateThumbValue([20, 60], 0, 55, bounds, 10)).toEqual([50, 60]);
    expect(updateThumbValue([20, 60], 0, -50, bounds)).toEqual([0, 60]);
    expect(updateThumbValue([20], 3, 50, bounds)).toEqual([20]);
  });

  it("computes fractions from the start edge, inverted flips", () => {
    expect(getFractions([0, 50, 100], bounds, false)).toEqual([0, 0.5, 1]);
    expect(getFractions([25], bounds, true)).toEqual([0.75]);
  });

  it("reads the value under the pointer (LTR, RTL, inverted, vertical)", () => {
    const base = {
      rect,
      bounds,
      orientation: "horizontal" as const,
      dir: "ltr" as const,
      inverted: false,
    };
    expect(getValueFromPointer({ ...base, clientX: 50, clientY: 0 })).toBe(25);
    expect(getValueFromPointer({ ...base, dir: "rtl", clientX: 50, clientY: 0 })).toBe(75);
    expect(getValueFromPointer({ ...base, inverted: true, clientX: 50, clientY: 0 })).toBe(75);
    expect(getValueFromPointer({ ...base, clientX: -100, clientY: 0 })).toBe(0);
    expect(getValueFromPointer({ ...base, clientX: 900, clientY: 0 })).toBe(100);
    expect(getValueFromPointer({ ...base, orientation: "vertical", clientX: 0, clientY: 50 })).toBe(
      75,
    );
    expect(
      getValueFromPointer({
        ...base,
        orientation: "vertical",
        inverted: true,
        clientX: 0,
        clientY: 50,
      }),
    ).toBe(25);
    expect(
      getValueFromPointer({
        ...base,
        rect: { left: 0, top: 0, width: 0, height: 0 },
        clientX: 5,
        clientY: 5,
      }),
    ).toBeNull();
  });

  it("picks the nearest thumb, towards the click on ties", () => {
    expect(getNearestThumb([10, 90], 30)).toBe(0);
    expect(getNearestThumb([10, 90], 70)).toBe(1);
    expect(getNearestThumb([50, 50], 80)).toBe(1);
    expect(getNearestThumb([50, 50], 20)).toBe(0);
  });

  it("maps keys to values (RTL and inverted aware)", () => {
    const o = { bounds, largeStep: 10, dir: "ltr" as const, inverted: false };
    expect(getKeyboardValue("ArrowRight", 10, o)).toBe(11);
    expect(getKeyboardValue("ArrowLeft", 10, o)).toBe(9);
    expect(getKeyboardValue("ArrowUp", 10, o)).toBe(11);
    expect(getKeyboardValue("ArrowDown", 10, o)).toBe(9);
    expect(getKeyboardValue("PageUp", 10, o)).toBe(20);
    expect(getKeyboardValue("PageDown", 10, o)).toBe(0);
    expect(getKeyboardValue("Home", 10, o)).toBe(0);
    expect(getKeyboardValue("End", 10, o)).toBe(100);
    expect(getKeyboardValue("a", 10, o)).toBeNull();
    expect(getKeyboardValue("ArrowLeft", 10, { ...o, dir: "rtl" })).toBe(11);
    expect(getKeyboardValue("ArrowRight", 10, { ...o, inverted: true })).toBe(9);
    expect(getKeyboardValue("ArrowUp", 10, { ...o, dir: "rtl" })).toBe(11);
  });
});

/* =================================================================================================
 * Semantics
 * ===============================================================================================*/

describe("Slider semantics", () => {
  it("renders role=slider with value, bounds, orientation and valuetext", async () => {
    const { container } = render(
      <Slider
        aria-label="Volume"
        min={0}
        max={50}
        defaultValue={20}
        formatValue={(v) => `$${v}`}
      />,
    );
    const thumb = screen.getByRole("slider", { name: "Volume" });
    expect(thumb).toHaveAttribute("aria-valuenow", "20");
    expect(thumb).toHaveAttribute("aria-valuemin", "0");
    expect(thumb).toHaveAttribute("aria-valuemax", "50");
    expect(thumb).toHaveAttribute("aria-valuetext", "$20");
    expect(thumb).toHaveAttribute("aria-orientation", "horizontal");
    expect(thumb).toHaveAttribute("tabindex", "0");
    await expectNoAxeViolations(container);
  });

  it("gives each range thumb its own name and APG-style dynamic bounds", async () => {
    const { container } = render(
      <Slider
        aria-label="Price"
        defaultValue={[20, 80]}
        thumbLabels={["Minimum price", "Maximum price"]}
        orientation="vertical"
      />,
    );
    const min = screen.getByRole("slider", { name: "Minimum price" });
    const max = screen.getByRole("slider", { name: "Maximum price" });
    expect(min).toHaveAttribute("aria-valuemax", "80");
    expect(max).toHaveAttribute("aria-valuemin", "20");
    expect(min).toHaveAttribute("aria-orientation", "vertical");
    await expectNoAxeViolations(container);
  });

  it("is named by the Field label and described by the Field parts", async () => {
    const { container } = render(
      <Field error="Too low">
        <FieldLabel>Budget</FieldLabel>
        <Slider defaultValue={10} />
      </Field>,
    );
    const thumb = screen.getByRole("slider", { name: "Budget" });
    expect(thumb).toHaveAttribute("aria-invalid", "true");
    await expectNoAxeViolations(container);
  });

  it("survives bad numeric props", () => {
    render(<Slider aria-label="x" min={NaN} max={5} step={-1} defaultValue={Infinity} />);
    expect(screen.getByRole("slider")).toHaveAttribute("aria-valuenow", "5");
    render(<Slider aria-label="y" min={10} max={10} defaultValue={3} />);
    const sliders = screen.getAllByRole("slider");
    expect(sliders[1]).toHaveAttribute("aria-valuemax", "11");
  });

  it("renders marks with labels", () => {
    const { container } = render(
      <Slider
        aria-label="Level"
        defaultValue={2}
        min={0}
        max={4}
        marks={[0, 1, 2, 3, 4].map((value) => ({ value, label: `L${value}` }))}
      />,
    );
    expect(screen.getByText("L3")).toBeInTheDocument();
    expect(container.querySelectorAll('[data-slot="slider-mark"]')).toHaveLength(5);
    expect(container.querySelectorAll('[data-slot="slider-mark"][data-active]')).toHaveLength(3);
  });
});

/* =================================================================================================
 * Keyboard
 * ===============================================================================================*/

describe("Slider keyboard", () => {
  it("implements the APG map", async () => {
    const user = userEvent.setup();
    const onValueChange = vi.fn();
    const onValueCommit = vi.fn();
    render(
      <Slider
        aria-label="v"
        defaultValue={50}
        step={5}
        onValueChange={onValueChange}
        onValueCommit={onValueCommit}
      />,
    );
    const thumb = screen.getByRole("slider");
    thumb.focus();
    await user.keyboard("{ArrowRight}");
    expect(thumb).toHaveAttribute("aria-valuenow", "55");
    await user.keyboard("{ArrowUp}");
    expect(thumb).toHaveAttribute("aria-valuenow", "60");
    await user.keyboard("{ArrowLeft}{ArrowDown}");
    expect(thumb).toHaveAttribute("aria-valuenow", "50");
    await user.keyboard("{PageUp}");
    expect(thumb).toHaveAttribute("aria-valuenow", "100");
    await user.keyboard("{PageDown}");
    expect(thumb).toHaveAttribute("aria-valuenow", "50");
    await user.keyboard("{Home}");
    expect(thumb).toHaveAttribute("aria-valuenow", "0");
    await user.keyboard("{End}");
    expect(thumb).toHaveAttribute("aria-valuenow", "100");
    expect(onValueChange).toHaveBeenLastCalledWith(100);
    expect(onValueCommit).toHaveBeenLastCalledWith(100);
    const calls = onValueChange.mock.calls.length;
    await user.keyboard("{End}");
    expect(onValueChange).toHaveBeenCalledTimes(calls);
  });

  it("flips the arrows in RTL", async () => {
    const user = userEvent.setup();
    render(<Slider aria-label="v" defaultValue={50} dir="rtl" />);
    const thumb = screen.getByRole("slider");
    thumb.focus();
    await user.keyboard("{ArrowLeft}");
    expect(thumb).toHaveAttribute("aria-valuenow", "51");
    await user.keyboard("{ArrowRight}");
    expect(thumb).toHaveAttribute("aria-valuenow", "50");
  });

  it("range thumbs do not cross, and keep minStepsBetweenThumbs", async () => {
    const user = userEvent.setup();
    render(<Slider aria-label="r" defaultValue={[40, 50]} minStepsBetweenThumbs={5} />);
    const [low, high] = screen.getAllByRole("slider");
    must(low).focus();
    await user.keyboard("{ArrowRight}{End}");
    expect(low).toHaveAttribute("aria-valuenow", "45");
    must(high).focus();
    await user.keyboard("{Home}");
    expect(high).toHaveAttribute("aria-valuenow", "50");
    await user.keyboard("{End}");
    expect(high).toHaveAttribute("aria-valuenow", "100");
  });

  it("ignores keys when disabled", async () => {
    const user = userEvent.setup();
    const onValueChange = vi.fn();
    render(<Slider aria-label="v" defaultValue={5} disabled onValueChange={onValueChange} />);
    const thumb = screen.getByRole("slider");
    expect(thumb).toHaveAttribute("aria-disabled", "true");
    expect(thumb).toHaveAttribute("tabindex", "-1");
    thumb.focus();
    await user.keyboard("{ArrowRight}");
    expect(onValueChange).not.toHaveBeenCalled();
  });
});

/* =================================================================================================
 * Pointer
 * ===============================================================================================*/

describe("Slider pointer", () => {
  it("a track click jumps the nearest thumb; commit fires on release only", () => {
    mockRect();
    const onValueChange = vi.fn();
    const onValueCommit = vi.fn();
    render(
      <Slider
        aria-label="r"
        defaultValue={[10, 90]}
        onValueChange={onValueChange}
        onValueCommit={onValueCommit}
      />,
    );
    press(150); // 75 → nearer the max thumb
    expect(onValueChange).toHaveBeenLastCalledWith([10, 75]);
    expect(onValueCommit).not.toHaveBeenCalled();
    release(150);
    expect(onValueCommit).toHaveBeenCalledTimes(1);
    expect(onValueCommit).toHaveBeenCalledWith([10, 75]);
    expect(screen.getAllByRole("slider")[1]).toHaveAttribute("aria-valuenow", "75");
    vi.restoreAllMocks();
  });

  it("batches onValueChange per frame during a drag and commits once on release", async () => {
    mockRect();
    const onValueChange = vi.fn();
    const onValueCommit = vi.fn();
    render(
      <Slider
        aria-label="v"
        defaultValue={0}
        onValueChange={onValueChange}
        onValueCommit={onValueCommit}
      />,
    );
    press(0);
    move(20);
    move(40);
    move(60);
    // Several moves within a frame collapse into one call.
    await waitFor(() => expect(onValueChange).toHaveBeenLastCalledWith(30));
    expect(onValueChange.mock.calls.length).toBeLessThan(4);
    expect(onValueCommit).not.toHaveBeenCalled();
    release(60);
    expect(onValueCommit).toHaveBeenCalledTimes(1);
    expect(onValueCommit).toHaveBeenCalledWith(30);
    vi.restoreAllMocks();
  });

  it("does not re-render while the pointer moves", () => {
    mockRect();
    let renders = 0;
    render(
      <Slider
        aria-label="v"
        defaultValue={0}
        renderThumb={() => {
          renders += 1;
          return null;
        }}
      />,
    );
    press(0);
    const afterPress = renders;
    for (let x = 4; x <= 200; x += 4) move(x);
    expect(renders).toBe(afterPress);
    expect(screen.getByRole("slider")).toHaveAttribute("aria-valuenow", "100");
    release(200);
    vi.restoreAllMocks();
  });

  it("drags a grabbed thumb without jumping, and thumbs never cross while dragging", () => {
    mockRect();
    render(<Slider aria-label="r" defaultValue={[40, 60]} />);
    const [low] = screen.getAllByRole("slider");
    fireEvent.pointerDown(must(low), { pointerId: 1, clientX: 90, clientY: 0, button: 0 });
    expect(low).toHaveAttribute("aria-valuenow", "40");
    move(190);
    expect(low).toHaveAttribute("aria-valuenow", "60");
    release(190);
    vi.restoreAllMocks();
  });

  it("maps pointer positions logically in RTL and when inverted", () => {
    mockRect();
    const { unmount } = render(<Slider aria-label="v" defaultValue={0} dir="rtl" />);
    press(50);
    expect(screen.getByRole("slider")).toHaveAttribute("aria-valuenow", "75");
    release(50);
    unmount();
    render(<Slider aria-label="v" defaultValue={0} inverted />);
    press(50);
    expect(screen.getByRole("slider")).toHaveAttribute("aria-valuenow", "75");
    release(50);
    vi.restoreAllMocks();
  });

  it("vertical: the bottom is the minimum", () => {
    mockRect();
    render(<Slider aria-label="v" defaultValue={0} orientation="vertical" />);
    press(0, 50);
    expect(screen.getByRole("slider")).toHaveAttribute("aria-valuenow", "75");
    release(0, 50);
    vi.restoreAllMocks();
  });

  it("sets touch-action so the page can still scroll the other way", () => {
    const { unmount } = render(<Slider aria-label="h" />);
    expect(control()).toHaveClass("touch-pan-y");
    unmount();
    render(<Slider aria-label="v" orientation="vertical" />);
    expect(control()).toHaveClass("touch-pan-x");
  });

  it("a cancelled pointer snaps back and never commits", () => {
    mockRect();
    const onValueCommit = vi.fn();
    render(<Slider aria-label="v" defaultValue={10} onValueCommit={onValueCommit} />);
    press(100);
    expect(screen.getByRole("slider")).toHaveAttribute("aria-valuenow", "50");
    fireEvent.pointerCancel(must(control()), { pointerId: 1 });
    expect(screen.getByRole("slider")).toHaveAttribute("aria-valuenow", "10");
    expect(onValueCommit).not.toHaveBeenCalled();
    vi.restoreAllMocks();
  });

  it("ignores pointers when disabled", () => {
    mockRect();
    const onValueChange = vi.fn();
    render(<Slider aria-label="v" defaultValue={10} disabled onValueChange={onValueChange} />);
    press(100);
    expect(onValueChange).not.toHaveBeenCalled();
    vi.restoreAllMocks();
  });

  it("cleans up a pending frame callback on unmount", () => {
    mockRect();
    const onValueChange = vi.fn();
    const { unmount } = render(
      <Slider aria-label="v" defaultValue={0} onValueChange={onValueChange} />,
    );
    press(0);
    move(100);
    unmount();
    expect(() => fireEvent.pointerUp(document.body)).not.toThrow();
    vi.restoreAllMocks();
  });
});

/* =================================================================================================
 * Controlled, FormData, forms
 * ===============================================================================================*/

describe("Slider state and forms", () => {
  it("is controlled: the value doesn't change until the prop does", async () => {
    const user = userEvent.setup();
    const onValueChange = vi.fn();
    function Demo() {
      const [value, setValue] = React.useState(10);
      return (
        <Slider
          aria-label="c"
          value={value}
          onValueChange={(next) => {
            onValueChange(next);
            if (next !== 12) setValue(next as number);
          }}
        />
      );
    }
    render(<Demo />);
    const thumb = screen.getByRole("slider");
    thumb.focus();
    await user.keyboard("{ArrowRight}");
    expect(thumb).toHaveAttribute("aria-valuenow", "11");
    await user.keyboard("{ArrowRight}"); // parent refuses 12
    expect(onValueChange).toHaveBeenLastCalledWith(12);
    expect(thumb).toHaveAttribute("aria-valuenow", "11");
  });

  it("submits one hidden input per thumb under the same name", () => {
    render(
      <form data-testid="form">
        <Slider aria-label="r" name="price" defaultValue={[20, 80]} />
        <Slider aria-label="s" name="volume" defaultValue={30} />
      </form>,
    );
    const data = new FormData(screen.getByTestId("form") as HTMLFormElement);
    expect(data.getAll("price")).toEqual(["20", "80"]);
    expect(data.get("volume")).toBe("30");
  });

  it("disabled sliders submit nothing", () => {
    render(
      <form data-testid="form">
        <Slider aria-label="v" name="v" defaultValue={30} disabled />
      </form>,
    );
    expect(new FormData(screen.getByTestId("form") as HTMLFormElement).has("v")).toBe(false);
  });

  it("works with React Hook Form Controller", async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn();
    function Demo() {
      const { control: formControl, handleSubmit } = useForm<{ range: number[] }>({
        defaultValues: { range: [10, 90] },
      });
      return (
        <form onSubmit={handleSubmit(onSubmit)}>
          <Controller
            control={formControl}
            name="range"
            render={({ field }) => (
              <Slider
                aria-label="range"
                name={field.name}
                value={field.value}
                onValueChange={(next) => field.onChange(next)}
                thumbLabels={["from", "to"]}
              />
            )}
          />
          <button type="submit">go</button>
        </form>
      );
    }
    render(<Demo />);
    const from = screen.getByRole("slider", { name: "from" });
    from.focus();
    await user.keyboard("{ArrowRight}{ArrowRight}");
    await user.click(screen.getByText("go"));
    await waitFor(() => expect(onSubmit).toHaveBeenCalled());
    expect(onSubmit.mock.calls[0]?.[0]).toEqual({ range: [12, 90] });
  });
});

/* =================================================================================================
 * Variants
 * ===============================================================================================*/

describe("Slider variants", () => {
  it("PriceRangeSlider syncs the inputs and the thumbs both ways", async () => {
    const user = userEvent.setup();
    const onValueChange = vi.fn();
    const { container } = render(
      <PriceRangeSlider
        min={0}
        max={1000}
        step={10}
        defaultValue={[100, 500]}
        onValueChange={onValueChange}
      />,
    );
    const minInput = screen.getByRole("textbox", { name: "Minimum price" });
    const maxInput = screen.getByRole("textbox", { name: "Maximum price" });
    expect(minInput).toHaveValue("100");
    expect(screen.getByRole("slider", { name: "Maximum price" })).toHaveAttribute(
      "aria-valuetext",
      "$500",
    );
    await user.clear(maxInput);
    await user.type(maxInput, "700{Enter}");
    expect(screen.getByRole("slider", { name: "Maximum price" })).toHaveAttribute(
      "aria-valuenow",
      "700",
    );
    // Typing a minimum above the maximum is clamped.
    await user.clear(minInput);
    await user.type(minInput, "900");
    await user.tab();
    expect(minInput).toHaveValue("700");
    // Keyboard on the thumb updates the input.
    screen.getByRole("slider", { name: "Minimum price" }).focus();
    await user.keyboard("{ArrowLeft}");
    expect(minInput).toHaveValue("690");
    expect(onValueChange).toHaveBeenCalled();
    await expectNoAxeViolations(container);
  });

  it("SteppedSlider reads the stop name as valuetext", async () => {
    const user = userEvent.setup();
    const onValueChange = vi.fn();
    const { container } = render(
      <SteppedSlider
        aria-label="Quality"
        steps={["Low", "Medium", "High"]}
        onValueChange={onValueChange}
      />,
    );
    const thumb = screen.getByRole("slider");
    expect(thumb).toHaveAttribute("aria-valuetext", "Low");
    thumb.focus();
    await user.keyboard("{ArrowRight}");
    expect(thumb).toHaveAttribute("aria-valuetext", "Medium");
    expect(onValueChange).toHaveBeenCalledWith(1);
    expect(screen.getAllByText("High").length).toBeGreaterThan(0);
    await expectNoAxeViolations(container);
  });

  it("VolumeSlider swaps its icon with the level", async () => {
    const user = userEvent.setup();
    const { container } = render(<VolumeSlider defaultValue={80} />);
    const root = must(container.querySelector('[data-slot="volume-slider"]'));
    expect(root).toHaveAttribute("data-level", "high");
    screen.getByRole("slider", { name: "Volume" }).focus();
    await user.keyboard("{Home}");
    expect(root).toHaveAttribute("data-level", "muted");
    await expectNoAxeViolations(container);
  });

  it("SpringSlider renders a scaling thumb visual and passes axe", async () => {
    const { container } = render(<SpringSlider aria-label="Spring" defaultValue={20} />);
    expect(container.querySelector('[data-slot="spring-slider-thumb"]')).toBeInTheDocument();
    await expectNoAxeViolations(container);
  });
});

describe("Slider styling hooks", () => {
  it("merges className last and passes CSS variables through style", () => {
    const props: SliderProps = {
      "aria-label": "s",
      className: "[--slider-thumb:2rem]",
      style: { "--slider-length": "20rem" } as React.CSSProperties,
    };
    const { container } = render(<Slider {...props} />);
    const root = must(container.querySelector('[data-slot="slider"]'));
    expect(root.className).toContain("[--slider-thumb:2rem]");
    expect(root.className).not.toContain("[--slider-thumb:1.25rem]");
    expect(root.style.getPropertyValue("--slider-length")).toBe("20rem");
  });
});
