import { useId } from "react";
import { cn } from "@/lib/utils";

interface SwitchProps {
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  className?: string;
}

/** Labelled toggle switch for playground controls. */
export function Switch({ label, checked, onChange, className }: SwitchProps) {
  const id = useId();
  return (
    <div className={cn("flex items-center gap-2", className)}>
      <button
        id={id}
        type="button"
        role="switch"
        aria-checked={checked}
        onClick={() => onChange(!checked)}
        className={cn(
          "relative inline-flex h-5 w-9 shrink-0 cursor-pointer items-center rounded-full border border-transparent transition-colors duration-motion-fast",
          "outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
          checked ? "bg-primary" : "bg-input",
        )}
      >
        <span
          aria-hidden
          className={cn(
            "size-4 rounded-full bg-background shadow-sm transition-transform duration-motion-fast ease-motion-out",
            checked ? "translate-x-4" : "translate-x-0.5",
          )}
        />
      </button>
      <label htmlFor={id} className="cursor-pointer text-xs text-muted-foreground select-none">
        {label}
      </label>
    </div>
  );
}
