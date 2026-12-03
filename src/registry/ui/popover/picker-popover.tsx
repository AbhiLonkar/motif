import * as React from "react";
import { Check } from "lucide-react";
import { cn } from "@/lib/utils";
import { useControllableState } from "@/lib/use-controllable-state";
import { RovingFocusProvider, useRovingFocus, useRovingFocusItem } from "@/lib/use-roving-focus";
import {
  Popover,
  PopoverContent,
  PopoverTitle,
  PopoverTrigger,
  type PopoverContentProps,
} from "./popover";

export interface PickerOption {
  value: string;
  /** Accessible name ("Violet", "Thumbs up"). */
  label: string;
  /** What the cell shows: a swatch, an emoji… Default: the label. */
  display?: React.ReactNode;
  disabled?: boolean;
}

export type PickerPopoverProps = {
  options: PickerOption[];
  value?: string | null;
  defaultValue?: string | null;
  onValueChange?: (value: string | null) => void;
  /** Names the popover and the radio group. */
  title: string;
  /** Show the title visually. Default true. */
  showTitle?: boolean;
  /** Cells per row. Default 6. */
  columns?: number;
  /** Close after picking. Default true. */
  closeOnSelect?: boolean;
  /** Trigger content; receives the selected option. */
  children?: React.ReactNode | ((selected: PickerOption | undefined) => React.ReactNode);
  open?: boolean;
  defaultOpen?: boolean;
  onOpenChange?: (open: boolean) => void;
  triggerProps?: Omit<React.ComponentProps<"button">, "children">;
  contentProps?: Omit<PopoverContentProps, "children">;
  /** Class for each cell. */
  cellClassName?: string;
};

const clampColumns = (n: number) =>
  Number.isFinite(n) ? Math.min(12, Math.max(1, Math.round(n))) : 6;

/**
 * Colour / emoji picker shell: a popover with a radio group laid out as a grid. One tab stop
 * (the selected cell), arrow keys move between cells (RTL-aware), Home / End jump, Space /
 * Enter pick. Picking closes it and returns focus to the trigger (`closeOnSelect`).
 */
export function PickerPopover({
  options,
  value: valueProp,
  defaultValue = null,
  onValueChange,
  title,
  showTitle = true,
  columns = 6,
  closeOnSelect = true,
  children,
  open: openProp,
  defaultOpen = false,
  onOpenChange,
  triggerProps,
  contentProps,
  cellClassName,
}: PickerPopoverProps) {
  const [value, setValue] = useControllableState<string | null>({
    value: valueProp,
    defaultValue,
    onChange: onValueChange,
  });
  const [open, setOpen] = useControllableState({
    value: openProp,
    defaultValue: defaultOpen,
    onChange: onOpenChange,
  });
  const selected = options.find((option) => option.value === value);
  const gridRef = React.useRef<HTMLDivElement | null>(null);
  const roving = useRovingFocus({
    orientation: "both",
    loop: true,
    activeValue: selected && !selected.disabled ? selected.value : null,
  });
  const cols = clampColumns(columns);

  // Focus the tab stop (the selected cell, else the first) on open.
  const initialFocus = () => gridRef.current?.querySelector<HTMLElement>('[tabindex="0"]') ?? null;

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger {...triggerProps}>
        {typeof children === "function"
          ? children(selected)
          : (children ?? selected?.display ?? title)}
      </PopoverTrigger>
      <PopoverContent size="auto" initialFocus={initialFocus} {...contentProps}>
        <div className="grid gap-2">
          <PopoverTitle className={cn(!showTitle && "sr-only")}>{title}</PopoverTitle>
          <div
            role="radiogroup"
            aria-label={title}
            ref={gridRef}
            data-slot="picker-popover-grid"
            onKeyDown={roving.onKeyDown}
            onBlur={roving.onBlur}
            className="grid gap-1"
            style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}
          >
            <RovingFocusProvider value={roving}>
              {options.map((option) => (
                <PickerCell
                  key={option.value}
                  option={option}
                  checked={option.value === value}
                  className={cellClassName}
                  onPick={() => {
                    if (option.disabled) return;
                    setValue(option.value);
                    if (closeOnSelect) setOpen(false);
                  }}
                />
              ))}
            </RovingFocusProvider>
          </div>
        </div>
      </PopoverContent>
    </Popover>
  );
}

function PickerCell({
  option,
  checked,
  className,
  onPick,
}: {
  option: PickerOption;
  checked: boolean;
  className?: string;
  onPick: () => void;
}) {
  const item = useRovingFocusItem({ value: option.value, disabled: option.disabled });
  return (
    <button
      type="button"
      role="radio"
      aria-checked={checked}
      aria-label={option.label}
      aria-disabled={option.disabled || undefined}
      ref={item.ref}
      tabIndex={item.tabIndex}
      onFocus={item.onFocus}
      onClick={onPick}
      data-slot="picker-popover-cell"
      data-state={checked ? "checked" : "unchecked"}
      className={cn(
        "relative grid size-9 place-items-center rounded-md text-lg transition-colors duration-motion-fast ease-motion-out outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring aria-disabled:cursor-not-allowed aria-disabled:opacity-40 data-[state=checked]:bg-accent",
        className,
      )}
    >
      <span aria-hidden className="grid place-items-center">
        {option.display ?? option.label}
      </span>
      {checked ? (
        <Check
          aria-hidden
          className="absolute -end-0.5 -top-0.5 size-3.5 rounded-full bg-primary p-0.5 text-primary-foreground"
        />
      ) : null}
    </button>
  );
}
