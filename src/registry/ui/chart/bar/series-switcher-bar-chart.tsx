import * as React from "react";
import { cn } from "@/lib/utils";
import { useControllableState } from "@/lib/use-controllable-state";
import { useRovingFocus, useRovingFocusItem, RovingFocusProvider } from "@/lib/use-roving-focus";
import { useMessages } from "@/lib/locale";
import { BarChart, type BarChartProps } from "./bar-chart";

export interface SeriesSwitcherOption {
  value: string;
  label: string;
}

export interface SeriesSwitcherRenderProps {
  options: SeriesSwitcherOption[];
  value: string;
  onValueChange: (value: string) => void;
  /** Accessible name for the control. */
  label: string;
}

export interface SeriesSwitcherBarChartMessages {
  switcher: string;
}

export const DEFAULT_SERIES_SWITCHER_BAR_CHART_MESSAGES: SeriesSwitcherBarChartMessages = {
  switcher: "Series",
};

export type SeriesSwitcherBarChartProps = Omit<BarChartProps, "hiddenSeries" | "defaultHiddenSeries" | "onHiddenSeriesChange" | "messages"> & {
  /** The series shown (controlled). */
  value?: string;
  defaultValue?: string;
  onValueChange?: (value: string) => void;
  /**
   * Render your own switcher (e.g. the ToggleGroup family:
   * `(p) => <ToggleGroup type="single" aria-label={p.label} value={p.value} onValueChange={…}>…`).
   * Default: a built-in segmented radio group.
   */
  renderSwitcher?: (props: SeriesSwitcherRenderProps) => React.ReactNode;
  messages?: BarChartProps["messages"] & Partial<SeriesSwitcherBarChartMessages>;
};

/**
 * One measure at a time (Revenue / Orders / Visitors) on the same categories. The chosen series
 * keeps its own colour (colour follows the entity, never the slot), the others are hidden, and
 * the data table still lists all of them.
 *
 * The switcher is a render prop because a registry family may not import another family: pass
 * the ToggleGroup for a matching look. The default is a radio group with a roving tab stop
 * (arrow keys move and select, RTL-aware).
 */
export function SeriesSwitcherBarChart({
  config,
  seriesKeys,
  value: valueProp,
  defaultValue,
  onValueChange,
  renderSwitcher,
  messages: messageOverrides,
  title,
  description,
  ...props
}: SeriesSwitcherBarChartProps) {
  const messages = useMessages(DEFAULT_SERIES_SWITCHER_BAR_CHART_MESSAGES, messageOverrides);
  const keys = React.useMemo(() => seriesKeys ?? Object.keys(config), [seriesKeys, config]);
  const [value, setValue] = useControllableState<string>({
    value: valueProp,
    defaultValue: defaultValue ?? keys[0] ?? "",
    onChange: onValueChange,
  });
  const selected = keys.includes(value) ? value : (keys[0] ?? "");
  const hidden = React.useMemo(() => keys.filter((k) => k !== selected), [keys, selected]);
  const options = keys.flatMap((k) => (config[k] ? [{ value: k, label: config[k].label }] : []));
  const switcherProps: SeriesSwitcherRenderProps = { options, value: selected, onValueChange: setValue, label: messages.switcher };

  return (
    <BarChart
      {...props}
      config={config}
      seriesKeys={keys}
      hiddenSeries={hidden}
      legend={false}
      messages={messageOverrides}
      title={title}
      description={
        <>
          {description}
          <span data-slot="series-switcher-bar-chart-switcher" className="mt-2 block">
            {renderSwitcher ? renderSwitcher(switcherProps) : <SeriesSwitcher {...switcherProps} />}
          </span>
        </>
      }
    />
  );
}

/** The default switcher: a segmented radio group (APG radio group with roving focus). */
export function SeriesSwitcher({ options, value, onValueChange, label }: SeriesSwitcherRenderProps) {
  const roving = useRovingFocus({ orientation: "horizontal", activeValue: value, onNavigate: onValueChange });
  return (
    <span
      role="radiogroup"
      aria-label={label}
      data-slot="series-switcher"
      onKeyDown={roving.onKeyDown}
      onBlur={roving.onBlur}
      className="inline-flex max-w-full flex-wrap gap-0.5 rounded-md bg-muted p-0.5"
    >
      <RovingFocusProvider value={roving}>
        {options.map((option) => (
          <SwitcherItem key={option.value} option={option} checked={option.value === value} onSelect={onValueChange} />
        ))}
      </RovingFocusProvider>
    </span>
  );
}

function SwitcherItem({ option, checked, onSelect }: { option: SeriesSwitcherOption; checked: boolean; onSelect: (value: string) => void }) {
  const item = useRovingFocusItem({ value: option.value });
  return (
    <button
      ref={item.ref}
      type="button"
      role="radio"
      aria-checked={checked}
      data-state={checked ? "checked" : "unchecked"}
      tabIndex={item.tabIndex}
      onFocus={item.onFocus}
      onClick={() => onSelect(option.value)}
      className={cn(
        "inline-flex h-7 items-center rounded-sm px-2.5 text-xs font-medium text-muted-foreground transition-colors duration-motion-fast ease-motion-out",
        "hover:text-foreground data-[state=checked]:bg-background data-[state=checked]:text-foreground data-[state=checked]:shadow-sm",
        "focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background focus-visible:outline-none",
      )}
    >
      {option.label}
    </button>
  );
}
