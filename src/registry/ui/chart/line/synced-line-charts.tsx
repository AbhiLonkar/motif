import * as React from "react";
import { cn } from "@/lib/utils";
import { LineChart, type LineChartProps } from "./line-chart";

export type SyncedLineChartsProps = Omit<React.ComponentProps<"div">, "children"> & {
  /** One entry per chart, top to bottom. Each needs its own `title`. */
  charts: readonly (Omit<LineChartProps, "syncId"> & { id?: string })[];
  /** Shared id (default: generated). */
  syncId?: string;
};

/**
 * Two or more charts over the same x, stacked, with a shared pointer cursor and tooltip
 * (recharts' `syncId`). This is the recommended alternative to a dual y-axis: each measure keeps
 * its own honest scale. Each chart stays its own figure, keyboard tab stop, summary and table;
 * the keyboard cursor is per chart.
 */
export function SyncedLineCharts({ charts, syncId, className, ...props }: SyncedLineChartsProps) {
  const generated = React.useId();
  const id = syncId ?? generated;
  return (
    <div data-slot="synced-line-charts" className={cn("flex min-w-0 flex-col gap-4", className)} {...props}>
      {charts.map(({ id: key, ...chart }, index) => (
        <LineChart key={key ?? index} aspectRatio={3} {...chart} syncId={id} />
      ))}
    </div>
  );
}
