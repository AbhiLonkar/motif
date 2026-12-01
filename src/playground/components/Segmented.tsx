import { useId, type ReactNode } from "react";
import { cn } from "@/lib/utils";

export interface SegmentedOption<T extends string> {
  value: T;
  label: ReactNode;
  /** Accessible label when `label` is an icon. */
  title?: string;
}

interface SegmentedProps<T extends string> {
  label: string;
  value: T;
  options: readonly SegmentedOption<T>[];
  onChange: (value: T) => void;
  className?: string;
  hideLabel?: boolean;
}

/** Small radio-group pill used for playground controls. */
export function Segmented<T extends string>({
  label,
  value,
  options,
  onChange,
  className,
  hideLabel,
}: SegmentedProps<T>) {
  const id = useId();
  return (
    <div className={cn("flex min-w-0 flex-wrap items-center gap-2", className)}>
      <span id={id} className={cn("text-xs text-muted-foreground", hideLabel && "sr-only")}>
        {label}
      </span>
      <div
        role="radiogroup"
        aria-labelledby={id}
        className="inline-flex max-w-full flex-wrap rounded-md border border-border bg-muted p-0.5"
      >
        {options.map((option) => {
          const selected = option.value === value;
          return (
            <button
              key={option.value}
              type="button"
              role="radio"
              aria-checked={selected}
              aria-label={option.title}
              title={option.title}
              onClick={() => onChange(option.value)}
              className={cn(
                "inline-flex h-7 min-w-7 cursor-pointer items-center justify-center gap-1 rounded-sm px-2 text-xs font-medium text-muted-foreground transition-colors duration-motion-fast",
                "outline-none focus-visible:ring-2 focus-visible:ring-ring",
                "hover:text-foreground [&_svg]:size-3.5",
                selected && "bg-background text-foreground shadow-xs",
              )}
            >
              {option.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}
