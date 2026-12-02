import * as React from "react";
import { Slider, type SliderProps } from "./slider";

export type SteppedSliderProps = Omit<
  SliderProps,
  | "min"
  | "max"
  | "step"
  | "marks"
  | "formatValue"
  | "value"
  | "defaultValue"
  | "onValueChange"
  | "onValueCommit"
> & {
  /** One label per stop; the slider value is the index of the selected stop. */
  steps: readonly string[];
  value?: number;
  defaultValue?: number;
  onValueChange?: (index: number) => void;
  onValueCommit?: (index: number) => void;
};

/**
 * A slider with a handful of named stops ("Low / Medium / High"). The value is the stop's
 * index, the labels are shown under the track and read as `aria-valuetext`.
 */
export function SteppedSlider({
  steps,
  value,
  defaultValue,
  onValueChange,
  onValueCommit,
  ...rest
}: SteppedSliderProps) {
  const last = Math.max(steps.length - 1, 1);
  const marks = React.useMemo(
    () => steps.map((label, index) => ({ value: index, label })),
    [steps],
  );
  return (
    <Slider
      {...rest}
      min={0}
      max={last}
      step={1}
      value={value}
      defaultValue={defaultValue ?? 0}
      onValueChange={(next) => onValueChange?.(next as number)}
      onValueCommit={(next) => onValueCommit?.(next as number)}
      marks={marks}
      formatValue={(index) => steps[index] ?? String(index)}
    />
  );
}
