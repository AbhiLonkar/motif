import * as React from "react";
import { previousPeriod, type DateRangeValue } from "@/lib/date-picker-core";
import { DEFAULT_RANGE_PRESETS, type DateRangePreset } from "./date-range-picker";

/**
 * The "compare to previous period" behaviour of a dashboard range picker.
 *
 * The comparison range is **derived, never picked**: it is the span of the same length ending the
 * day before the selected range starts. That is the only definition that keeps the two periods
 * comparable — "last month" against a 7-day window would be meaningless — and it means the toggle
 * needs no second picker.
 *
 * ```tsx
 * const compare = useCompareRange(range);
 * // compare.enabled, compare.toggle(), compare.range → feed both series to the chart
 * ```
 */
export interface UseCompareRangeOptions {
  enabled?: boolean;
  defaultEnabled?: boolean;
  onEnabledChange?: (enabled: boolean) => void;
  /** Called whenever the derived range changes, so a dashboard can refetch. */
  onRangeChange?: (range: DateRangeValue | null) => void;
}

export interface CompareRangeState {
  enabled: boolean;
  setEnabled: (enabled: boolean) => void;
  toggle: () => void;
  /** The previous period, or null while comparison is off or the range is incomplete. */
  range: DateRangeValue | null;
}

export function useCompareRange(
  range: DateRangeValue,
  {
    enabled: enabledProp,
    defaultEnabled = false,
    onEnabledChange,
    onRangeChange,
  }: UseCompareRangeOptions = {},
): CompareRangeState {
  const [enabledState, setEnabledState] = React.useState(defaultEnabled);
  const enabled = enabledProp ?? enabledState;

  const comparison = React.useMemo(
    () => (enabled ? previousPeriod(range) : null),
    [enabled, range],
  );

  // Report only when the derived range actually changes, not on every render.
  const lastReported = React.useRef<string>("");
  React.useEffect(() => {
    const key = comparison ? `${key_(comparison.start)}/${key_(comparison.end)}` : "";
    if (key === lastReported.current) return;
    lastReported.current = key;
    onRangeChange?.(comparison);
  }, [comparison, onRangeChange]);

  const setEnabled = React.useCallback(
    (next: boolean) => {
      if (enabledProp === undefined) setEnabledState(next);
      onEnabledChange?.(next);
    },
    [enabledProp, onEnabledChange],
  );

  return {
    enabled,
    setEnabled,
    toggle: () => setEnabled(!enabled),
    range: comparison,
  };
}

function key_(date: { year: number; month: number; day: number } | null): string {
  return date ? `${date.year}-${date.month}-${date.day}` : "";
}

/** The preset set a dashboard usually wants. */
export const ANALYTICS_PRESETS: DateRangePreset[] = DEFAULT_RANGE_PRESETS;

export { previousPeriod };
