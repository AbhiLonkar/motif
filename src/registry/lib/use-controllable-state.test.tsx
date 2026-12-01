import { act, renderHook } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { useControllableState } from "./use-controllable-state";

describe("useControllableState", () => {
  it("uncontrolled: updates internal state and calls onChange", () => {
    const onChange = vi.fn();
    const { result } = renderHook(() => useControllableState({ defaultValue: 1, onChange }));
    expect(result.current[0]).toBe(1);
    act(() => result.current[1](2));
    expect(result.current[0]).toBe(2);
    expect(onChange).toHaveBeenCalledWith(2);
  });

  it("supports functional updates", () => {
    const { result } = renderHook(() => useControllableState({ defaultValue: 1 }));
    act(() => result.current[1]((n) => n + 10));
    expect(result.current[0]).toBe(11);
  });

  it("does not call onChange when the value is unchanged", () => {
    const onChange = vi.fn();
    const { result } = renderHook(() => useControllableState({ defaultValue: "a", onChange }));
    act(() => result.current[1]("a"));
    expect(onChange).not.toHaveBeenCalled();
  });

  it("controlled: reports changes but renders the prop until it changes", () => {
    const onChange = vi.fn();
    const { result, rerender } = renderHook(
      ({ value }) => useControllableState({ value, defaultValue: 0, onChange }),
      { initialProps: { value: 5 } },
    );
    act(() => result.current[1](6));
    expect(onChange).toHaveBeenCalledWith(6);
    expect(result.current[0]).toBe(5);
    rerender({ value: 6 });
    expect(result.current[0]).toBe(6);
  });

  it("treats null as a controlled value (not uncontrolled)", () => {
    const { result } = renderHook(() =>
      useControllableState<string | null>({ value: null, defaultValue: "fallback" }),
    );
    expect(result.current[0]).toBeNull();
  });

  it("switching from controlled to uncontrolled falls back to internal state", () => {
    const { result, rerender } = renderHook(
      ({ value }: { value: number | undefined }) =>
        useControllableState({ value, defaultValue: 1 }),
      { initialProps: { value: 9 as number | undefined } },
    );
    expect(result.current[0]).toBe(9);
    rerender({ value: undefined });
    // Internal state was never written while controlled, so it is the default.
    expect(result.current[0]).toBe(1);
    act(() => result.current[1](3));
    expect(result.current[0]).toBe(3);
  });

  it("functional updates in controlled mode are based on the controlled value", () => {
    const onChange = vi.fn();
    const { result } = renderHook(() =>
      useControllableState({ value: 10, defaultValue: 0, onChange }),
    );
    act(() => result.current[1]((n) => n + 1));
    expect(onChange).toHaveBeenCalledWith(11);
  });
});
