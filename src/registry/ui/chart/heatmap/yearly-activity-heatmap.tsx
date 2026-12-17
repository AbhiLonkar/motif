import * as React from "react";
import { cn } from "@/lib/utils";
import type { SlotClassNames } from "@/lib/compose";
import { CalendarHeatmap, type CalendarHeatmapProps, type CalendarHeatmapSlot } from "./calendar-heatmap";

/**
 * YearlyActivityHeatmap: one calendar year at a time, with a year switcher above the chart.
 *
 * The switcher is a **slot** (`toolbar`), not built in: pass the Tabs family's `TabsList` (or a
 * Select, or buttons). It sits outside the chart's figure, so it stays mounted (and keeps focus)
 * while the next year loads. To make the chart the selected tab's panel, spread the Tabs
 * family's `useTabsContent({ value }).props` into `panelProps`.
 *
 * Days after today are not part of the current year's range (no zero days in the future).
 */

export type YearlyActivityHeatmapSlot = CalendarHeatmapSlot | "wrapper" | "toolbar" | "panel";

export type YearlyActivityHeatmapProps = Omit<CalendarHeatmapProps, "year" | "start" | "end" | "classNames"> & {
  year: number;
  /** The year switcher (Tabs list, Select…), rendered above the chart in every state. */
  toolbar?: React.ReactNode;
  /** Props for the element wrapping the chart (e.g. tabpanel props from the Tabs family). */
  panelProps?: React.ComponentProps<"div">;
  classNames?: SlotClassNames<YearlyActivityHeatmapSlot>;
};

export function YearlyActivityHeatmap({ year, toolbar, panelProps, classNames, ...props }: YearlyActivityHeatmapProps) {
  const { wrapper, toolbar: toolbarClass, panel, ...heatmapClassNames } = classNames ?? {};
  return (
    <div data-slot="yearly-activity-heatmap" className={cn("flex w-full min-w-0 flex-col gap-3", wrapper)}>
      {toolbar && (
        <div data-slot="yearly-activity-heatmap-toolbar" className={cn("flex min-w-0 flex-wrap items-center gap-2", toolbarClass)}>
          {toolbar}
        </div>
      )}
      <div data-slot="yearly-activity-heatmap-panel" {...panelProps} className={cn("min-w-0", panelProps?.className, panel)}>
        <CalendarHeatmap year={year} classNames={heatmapClassNames} {...props} />
      </div>
    </div>
  );
}
