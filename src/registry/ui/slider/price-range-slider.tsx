import * as React from "react";
import { cn } from "@/lib/utils";
import {
  Slider,
  normalizeValues,
  sanitizeBounds,
  updateThumbValue,
  type SliderProps,
} from "./slider";

export type PriceRangeSliderProps = Omit<
  SliderProps,
  "value" | "defaultValue" | "onValueChange" | "onValueCommit" | "thumbLabels" | "formatValue"
> & {
  value?: number[];
  defaultValue?: number[];
  onValueChange?: (value: number[]) => void;
  onValueCommit?: (value: number[]) => void;
  /** ISO currency code for the labels and tooltips. Default "USD". */
  currency?: string;
  locale?: string;
  /** Accessible names. Defaults: "Minimum price", "Maximum price". */
  minLabel?: string;
  maxLabel?: string;
};

function makeFormatter(locale: string | undefined, currency: string) {
  try {
    return new Intl.NumberFormat(locale, { style: "currency", currency, maximumFractionDigits: 0 });
  } catch {
    return new Intl.NumberFormat(locale, { maximumFractionDigits: 0 });
  }
}

/**
 * A range slider with two text inputs kept in sync both ways. Dragging updates the inputs;
 * typing updates the slider on blur or Enter (clamped so the thumbs never cross). The inputs
 * are plain `<input inputMode="decimal">` without a `name`: the slider owns the FormData
 * (`name` → one hidden input per thumb).
 */
export function PriceRangeSlider({
  value: valueProp,
  defaultValue,
  onValueChange,
  onValueCommit,
  currency = "USD",
  locale,
  minLabel = "Minimum price",
  maxLabel = "Maximum price",
  min: minProp,
  max: maxProp,
  step: stepProp,
  minStepsBetweenThumbs = 0,
  disabled,
  className,
  "aria-label": ariaLabel = "Price range",
  ...rest
}: PriceRangeSliderProps) {
  const bounds = sanitizeBounds(minProp, maxProp, stepProp);
  const [internal, setInternal] = React.useState<number[]>(
    defaultValue ?? [bounds.min, bounds.max],
  );
  const raw = valueProp ?? internal;
  const values = normalizeValues(
    raw.length >= 2 ? raw.slice(0, 2) : [bounds.min, bounds.max],
    bounds,
    minStepsBetweenThumbs,
  );
  const formatter = React.useMemo(() => makeFormatter(locale, currency), [locale, currency]);
  const [draft, setDraft] = React.useState<[string | null, string | null]>([null, null]);

  const apply = (next: number[]) => {
    if (valueProp === undefined) setInternal(next);
    onValueChange?.(next);
  };

  const commitDraft = (index: 0 | 1) => {
    const text = draft[index];
    setDraft((current) => (index === 0 ? [null, current[1]] : [current[0], null]));
    if (text === null) return;
    const parsed = Number(text.replace(/[^\d.,-]/g, "").replace(",", "."));
    if (text.trim() === "" || !Number.isFinite(parsed)) return;
    const next = updateThumbValue(values, index, parsed, bounds, minStepsBetweenThumbs);
    if (next.some((v, i) => v !== values[i])) {
      apply(next);
      onValueCommit?.(next);
    }
  };

  const inputs = ([0, 1] as const).map((index) => (
    <input
      key={index}
      type="text"
      inputMode="decimal"
      autoComplete="off"
      aria-label={index === 0 ? minLabel : maxLabel}
      disabled={disabled}
      data-slot="price-range-slider-input"
      value={draft[index] ?? String(values[index] ?? "")}
      onChange={(event) => {
        const text = event.target.value;
        setDraft((current) => (index === 0 ? [text, current[1]] : [current[0], text]));
      }}
      onBlur={() => commitDraft(index)}
      onKeyDown={(event) => {
        if (event.key === "Enter") {
          event.preventDefault();
          commitDraft(index);
        }
      }}
      className={cn(
        "h-9 w-full min-w-0 rounded-md border border-input bg-background px-3 text-base text-foreground tabular-nums shadow-xs outline-none md:text-sm",
        "focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
        "disabled:cursor-not-allowed disabled:opacity-50",
      )}
    />
  ));

  return (
    <div data-slot="price-range-slider" className={cn("grid w-full max-w-full gap-4", className)}>
      <div className="flex items-center gap-3">
        {inputs[0]}
        <span aria-hidden="true" className="text-muted-foreground">
          –
        </span>
        {inputs[1]}
      </div>
      <Slider
        {...rest}
        aria-label={ariaLabel}
        min={bounds.min}
        max={bounds.max}
        step={bounds.step}
        minStepsBetweenThumbs={minStepsBetweenThumbs}
        disabled={disabled}
        value={values}
        onValueChange={(next) => {
          setDraft([null, null]);
          apply(next as number[]);
        }}
        onValueCommit={(next) => onValueCommit?.(next as number[])}
        thumbLabels={[minLabel, maxLabel]}
        formatValue={(v) => formatter.format(v)}
      />
    </div>
  );
}
