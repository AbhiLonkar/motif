import * as React from "react";
import { LayoutGrid, List } from "lucide-react";
import { ToggleGroup, ToggleGroupItem, type SingleToggleGroupProps } from "./toggle-group";

export interface ViewOption {
  value: string;
  /** Accessible name (and visible text when `showLabels`). */
  label: string;
  icon: React.ReactNode;
}

const DEFAULT_VIEWS: ViewOption[] = [
  { value: "grid", label: "Grid", icon: <LayoutGrid /> },
  { value: "list", label: "List", icon: <List /> },
];

export type ViewToggleGroupProps = Omit<SingleToggleGroupProps, "type" | "children"> & {
  /** The views. Default grid + list. */
  views?: ViewOption[];
  /** Show the text next to the icon. Default false (icon-only with aria-label). */
  showLabels?: boolean;
};

/** View switcher (grid / list…): `type="single"` radio group, icon buttons with names. */
export function ViewToggleGroup({
  views = DEFAULT_VIEWS,
  showLabels = false,
  "aria-label": ariaLabel = "View",
  ...props
}: ViewToggleGroupProps) {
  return (
    <ToggleGroup {...props} type="single" aria-label={ariaLabel}>
      {views.map((view) =>
        showLabels ? (
          <ToggleGroupItem key={view.value} value={view.value}>
            {view.icon}
            {view.label}
          </ToggleGroupItem>
        ) : (
          <ToggleGroupItem key={view.value} value={view.value} iconOnly aria-label={view.label}>
            {view.icon}
          </ToggleGroupItem>
        ),
      )}
    </ToggleGroup>
  );
}
