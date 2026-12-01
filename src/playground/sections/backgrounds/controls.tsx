import { useId } from "react";
import { Segmented } from "@/playground/components/Segmented";
import { fadeOptions, type CommonBackgroundState } from "./shared";

interface SliderProps {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  onChange: (value: number) => void;
}

/** Labelled range input with its current value. */
export function Slider({ label, value, min, max, step, onChange }: SliderProps) {
  const id = useId();
  return (
    <div className="flex items-center gap-2">
      <label htmlFor={id} className="text-xs text-muted-foreground">
        {label}
      </label>
      <input
        id={id}
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(event) => onChange(Number(event.target.value))}
        className="w-24 cursor-pointer accent-primary"
      />
      <output htmlFor={id} className="w-9 font-mono text-xs text-muted-foreground tabular-nums">
        {value}
      </output>
    </div>
  );
}

/** Density / speed / opacity / fade controls shared by every background demo. */
export function CommonControls({
  value,
  onChange,
  showSpeed = true,
}: {
  value: CommonBackgroundState;
  onChange: (next: CommonBackgroundState) => void;
  /** Static variants have nothing to speed up. */
  showSpeed?: boolean;
}) {
  return (
    <>
      <Slider
        label="Density"
        value={value.density}
        min={0.25}
        max={3}
        step={0.25}
        onChange={(density) => onChange({ ...value, density })}
      />
      {showSpeed && (
        <Slider
          label="Speed"
          value={value.speed}
          min={0.25}
          max={4}
          step={0.25}
          onChange={(speed) => onChange({ ...value, speed })}
        />
      )}
      <Slider
        label="Opacity"
        value={value.opacity}
        min={0}
        max={1}
        step={0.01}
        onChange={(opacity) => onChange({ ...value, opacity })}
      />
      <Segmented
        label="Fade"
        value={value.fade}
        options={fadeOptions}
        onChange={(fade) => onChange({ ...value, fade })}
      />
    </>
  );
}
