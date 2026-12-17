import { X } from "lucide-react";
import { useMessages } from "@/lib/locale";
import { useControllableState } from "@/lib/use-controllable-state";
import { DonutChart, type PieChartProps, type PieSlice } from "./pie-chart";

export interface FilterDonutChartMessages {
  /** Footer status while a filter is applied. */
  filteredBy: (category: string) => string;
  /** Footer status with no filter. */
  noFilter: string;
  clear: string;
}

export const DEFAULT_FILTER_DONUT_CHART_MESSAGES: FilterDonutChartMessages = {
  filteredBy: (category) => `Filtered to ${category}`,
  noFilter: "Select a slice to filter",
  clear: "Clear filter",
};

export type FilterDonutChartProps = Omit<PieChartProps, "selected" | "onSliceClick" | "footer" | "messages"> & {
  /** The selected category (`null` = no filter). Controlled with `onValueChange`. */
  value?: string | null;
  defaultValue?: string | null;
  onValueChange?: (value: string | null) => void;
  /** The chart's strings and the filter's own, in one object (as the bar variants take them). */
  messages?: PieChartProps["messages"] & Partial<FilterDonutChartMessages>;
};

/**
 * A donut that filters something else: clicking a slice (or its legend item, or Enter on the
 * keyboard's slice) selects that category, clicking it again clears it. The selected slice stays
 * full and the rest dim; the legend items are `aria-pressed` toggle buttons; a footer line says
 * what is applied and offers "Clear filter". Wire `value` / `onValueChange` to the list it
 * filters. "Other" can't be selected (it is several categories).
 */
export function FilterDonutChart({
  value,
  defaultValue = null,
  onValueChange,
  messages: messageOverrides,
  labels = "none",
  ...props
}: FilterDonutChartProps) {
  const messages = useMessages(DEFAULT_FILTER_DONUT_CHART_MESSAGES, messageOverrides);
  const [selected, setSelected] = useControllableState<string | null>({ value, defaultValue, onChange: onValueChange });
  const toggle = (slice: PieSlice) => {
    if (slice.isOther) return;
    setSelected((current) => (current === slice.name ? null : slice.name));
  };
  return (
    <DonutChart
      {...props}
      messages={messageOverrides}
      labels={labels}
      selected={selected}
      onSliceClick={toggle}
      footer={
        <div data-slot="filter-donut-chart-status" className="flex min-h-8 flex-wrap items-center justify-center gap-2 text-xs text-muted-foreground">
          <span aria-live="polite">{selected === null ? messages.noFilter : messages.filteredBy(selected)}</span>
          {selected !== null && (
            <button
              type="button"
              onClick={() => setSelected(null)}
              className="inline-flex h-7 items-center gap-1 rounded-md border border-border px-2 font-medium text-foreground transition-colors duration-motion-fast ease-motion-out hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background focus-visible:outline-none"
            >
              <X className="size-3.5" aria-hidden />
              {messages.clear}
            </button>
          )}
        </div>
      }
    />
  );
}

export type { PieSlice };
