import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expectNoAxeViolations } from "@/test/axe";
import { ChartBrush } from "./chart-brush";

const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun", "Mon2", "Tue2", "Wed2", "Thu2"];
const format = (i: number) => DAYS[i] ?? String(i);

const sliders = () => {
  const [start, end] = screen.getAllByRole("slider");
  if (!start || !end) throw new Error("expected two sliders");
  return { start, end };
};

describe("ChartBrush", () => {
  it("is a labelled group of two sliders with values and spoken text", async () => {
    const { container } = render(<ChartBrush count={11} defaultValue={[2, 8]} formatValue={format} />);
    expect(screen.getByRole("group", { name: "Select a range" })).toBeInTheDocument();
    const { start, end } = sliders();
    expect(start).toHaveAccessibleName("Range start");
    expect(start).toHaveAttribute("aria-valuemin", "0");
    expect(start).toHaveAttribute("aria-valuemax", "7");
    expect(start).toHaveAttribute("aria-valuenow", "2");
    expect(start).toHaveAttribute("aria-valuetext", "Wed");
    expect(end).toHaveAccessibleName("Range end");
    expect(end).toHaveAttribute("aria-valuemin", "3");
    expect(end).toHaveAttribute("aria-valuemax", "10");
    expect(end).toHaveAttribute("aria-valuenow", "8");
    await expectNoAxeViolations(container);
  });

  it("keys: arrows by one, PageUp/Down by a tenth, Home/End, never crossing", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<ChartBrush count={101} defaultValue={[10, 50]} onValueChange={onChange} />);
    const { start, end } = sliders();
    start.focus();
    await user.keyboard("{ArrowRight}");
    expect(onChange).toHaveBeenLastCalledWith([11, 50]);
    await user.keyboard("{ArrowDown}");
    expect(onChange).toHaveBeenLastCalledWith([10, 50]);
    await user.keyboard("{PageUp}");
    expect(onChange).toHaveBeenLastCalledWith([20, 50]);
    await user.keyboard("{End}");
    expect(start).toHaveAttribute("aria-valuenow", "49");
    await user.keyboard("{Home}");
    expect(start).toHaveAttribute("aria-valuenow", "0");
    end.focus();
    await user.keyboard("{Home}");
    expect(end).toHaveAttribute("aria-valuenow", "1");
    await user.keyboard("{End}");
    expect(end).toHaveAttribute("aria-valuenow", "100");
    const calls = onChange.mock.calls.length;
    await user.keyboard("{ArrowRight}");
    // Already at the end: no change, no callback.
    expect(onChange).toHaveBeenCalledTimes(calls);
  });

  it("flips ← / → in RTL", () => {
    render(<ChartBrush count={11} defaultValue={[2, 8]} dir="rtl" />);
    const { start } = sliders();
    fireEvent.keyDown(start, { key: "ArrowRight" });
    expect(start).toHaveAttribute("aria-valuenow", "1");
    fireEvent.keyDown(start, { key: "ArrowLeft" });
    expect(start).toHaveAttribute("aria-valuenow", "2");
  });

  it("reads RTL from an ancestor too", () => {
    render(
      <div dir="rtl">
        <ChartBrush count={11} defaultValue={[2, 8]} />
      </div>,
    );
    const { start } = sliders();
    fireEvent.keyDown(start, { key: "ArrowRight" });
    expect(start).toHaveAttribute("aria-valuenow", "1");
  });

  it("controlled: reports changes but only moves when the prop does", () => {
    const onChange = vi.fn();
    const { rerender } = render(<ChartBrush count={11} value={[2, 8]} onValueChange={onChange} />);
    const { start } = sliders();
    fireEvent.keyDown(start, { key: "ArrowRight" });
    expect(onChange).toHaveBeenCalledWith([3, 8]);
    expect(start).toHaveAttribute("aria-valuenow", "2");
    rerender(<ChartBrush count={11} value={[3, 8]} onValueChange={onChange} />);
    expect(start).toHaveAttribute("aria-valuenow", "3");
  });

  it("clamps invalid values and disables itself with a single point", () => {
    const { rerender } = render(<ChartBrush count={11} defaultValue={[9, -4]} />);
    expect(sliders().start).toHaveAttribute("aria-valuenow", "0");
    expect(sliders().end).toHaveAttribute("aria-valuenow", "9");
    rerender(<ChartBrush count={1} />);
    expect(sliders().start).toHaveAttribute("aria-disabled", "true");
    expect(sliders().start).toHaveAttribute("tabindex", "-1");
  });
});
