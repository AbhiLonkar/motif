import { useId, type ComponentProps } from "react";
import { Segmented, type SegmentedOption } from "@/playground/components/Segmented";
import { cn } from "@/lib/utils";

type SizeOption = "sm" | "md" | "lg";
type SpeedOption = "slow" | "normal" | "fast";

const sizeOptions: readonly SegmentedOption<SizeOption>[] = [
  { value: "sm", label: "sm" },
  { value: "md", label: "md" },
  { value: "lg", label: "lg" },
];

const speedOptions: readonly SegmentedOption<SpeedOption>[] = [
  { value: "slow", label: "Slow" },
  { value: "normal", label: "Normal" },
  { value: "fast", label: "Fast" },
];

const fieldClass = cn(
  "h-7 rounded-md border border-input bg-background px-2 text-xs text-foreground",
  "outline-none focus-visible:ring-2 focus-visible:ring-ring",
);

/** Size + speed + label controls shared by the loader demos. */
export function LoaderControls({
  size,
  onSizeChange,
  speed,
  onSpeedChange,
  label,
  onLabelChange,
}: {
  size: SizeOption;
  onSizeChange: (size: SizeOption) => void;
  speed?: SpeedOption;
  onSpeedChange?: (speed: SpeedOption) => void;
  label: string;
  onLabelChange: (label: string) => void;
}) {
  return (
    <>
      <Segmented label="Size" value={size} options={sizeOptions} onChange={onSizeChange} />
      {speed && onSpeedChange && (
        <Segmented label="Speed" value={speed} options={speedOptions} onChange={onSpeedChange} />
      )}
      <TextField label="Label" value={label} onChange={onLabelChange} />
    </>
  );
}

export function TextField({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
}) {
  const id = useId();
  return (
    <div className="flex items-center gap-2">
      <label htmlFor={id} className="text-xs text-muted-foreground">
        {label}
      </label>
      <input
        id={id}
        type="text"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className={cn(fieldClass, "w-32")}
      />
    </div>
  );
}

export function RangeField({
  label,
  value,
  onChange,
  disabled,
}: {
  label: string;
  /** May be NaN / out of range (edge-case demos); the slider shows a clamped position. */
  value: number;
  onChange: (value: number) => void;
  disabled?: boolean;
}) {
  const id = useId();
  const position = Number.isFinite(value) ? Math.min(100, Math.max(0, value)) : 0;
  return (
    <div className="flex items-center gap-2">
      <label htmlFor={id} className="text-xs text-muted-foreground">
        {label}
      </label>
      <input
        id={id}
        type="range"
        min={0}
        max={100}
        step={1}
        value={position}
        disabled={disabled}
        onChange={(event) => onChange(Number(event.target.value))}
        className="w-32 cursor-pointer accent-primary disabled:cursor-not-allowed disabled:opacity-50"
      />
      <output htmlFor={id} className="w-10 font-mono text-xs text-muted-foreground tabular-nums">
        {Number.isNaN(value) ? "NaN" : value}
      </output>
    </div>
  );
}

/** Small neutral button for playground toolbars. */
export function ToolbarButton({ className, ...props }: ComponentProps<"button">) {
  return (
    <button
      type="button"
      className={cn(
        "inline-flex h-7 cursor-pointer items-center rounded-md border border-input bg-background px-2 text-xs font-medium text-foreground",
        "transition-colors duration-motion-fast hover:bg-accent hover:text-accent-foreground",
        "outline-none focus-visible:ring-2 focus-visible:ring-ring",
        className,
      )}
      {...props}
    />
  );
}
