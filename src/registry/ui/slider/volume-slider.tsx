import * as React from "react";
import { Volume1, Volume2, VolumeX } from "lucide-react";
import { cn } from "@/lib/utils";
import { Slider, sanitizeBounds, type SliderProps } from "./slider";

export type VolumeSliderProps = Omit<
  SliderProps,
  "value" | "defaultValue" | "onValueChange" | "onValueCommit" | "orientation"
> & {
  value?: number;
  defaultValue?: number;
  onValueChange?: (value: number) => void;
  onValueCommit?: (value: number) => void;
};

type Level = "muted" | "low" | "high";

function levelOf(value: number, min: number, max: number): Level {
  if (value <= min) return "muted";
  return value - min < (max - min) / 2 ? "low" : "high";
}

/**
 * A single-thumb slider with a speaker icon that changes with the level and a fixed loud icon
 * at the end. Only the icon's level is React state, so a drag re-renders at most when it
 * crosses a threshold.
 */
export function VolumeSlider({
  value,
  defaultValue = 50,
  onValueChange,
  onValueCommit,
  min: minProp,
  max: maxProp,
  className,
  "aria-label": ariaLabel = "Volume",
  formatValue,
  ...rest
}: VolumeSliderProps) {
  const { min, max } = sanitizeBounds(minProp, maxProp, undefined);
  const [liveLevel, setLiveLevel] = React.useState<Level>(() =>
    levelOf(value ?? defaultValue, min, max),
  );
  const level = value !== undefined ? levelOf(value, min, max) : liveLevel;
  const Icon = level === "muted" ? VolumeX : level === "low" ? Volume1 : Volume2;
  return (
    <div
      data-slot="volume-slider"
      data-level={level}
      className={cn("flex w-full items-center gap-3", className)}
    >
      <Icon aria-hidden="true" className="size-5 shrink-0 text-muted-foreground" />
      <Slider
        {...rest}
        aria-label={ariaLabel}
        min={min}
        max={max}
        value={value}
        defaultValue={defaultValue}
        onValueChange={(next) => {
          setLiveLevel(levelOf(next as number, min, max));
          onValueChange?.(next as number);
        }}
        onValueCommit={(next) => onValueCommit?.(next as number)}
        formatValue={formatValue ?? ((v) => `${Math.round(v)}%`)}
      />
      <Volume2 aria-hidden="true" className="size-5 shrink-0 text-muted-foreground" />
    </div>
  );
}
