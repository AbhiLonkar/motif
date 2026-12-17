import type * as React from "react";
import { cn } from "@/lib/utils";
import { Stat, type StatProps } from "./stat";

export interface SparklineStatProps extends Omit<StatProps, "sparkline" | "progress"> {
  /**
   * The trend, usually `<Sparkline data={…} label="Revenue" />` from the Sparkline family (a
   * registry family may not import another, so it is passed in). Give it its own accessible
   * summary: the card's delta compares two values, the sparkline describes the whole period.
   */
  sparkline: React.ReactNode;
  /**
   * Colour the sparkline by the delta's sentiment (`--stat-positive-color` /
   * `--stat-negative-color`) instead of its own series colour. Default false. The meaning is
   * still carried by the delta's arrow and spoken sentence, never by this colour alone.
   */
  tint?: boolean;
}

/**
 * A KPI with a trend line: `layout="bottom"` (default) puts the sparkline under the value,
 * `layout="side"` beside it (from a 20rem card width; it wraps below on narrow cards). While
 * loading the slot is dimmed rather than removed, so the card keeps its height.
 */
export function SparklineStat({ sparkline, tint = false, classNames, ...props }: SparklineStatProps) {
  return (
    <Stat
      {...props}
      sparkline={sparkline}
      classNames={{
        ...classNames,
        sparkline: cn(
          tint && [
            "group-data-[sentiment=positive]/stat:[&_[data-slot=sparkline]]:[--sparkline-color:var(--stat-positive-color)]",
            "group-data-[sentiment=negative]/stat:[&_[data-slot=sparkline]]:[--sparkline-color:var(--stat-negative-color)]",
          ],
          classNames?.sparkline,
        ),
      }}
    />
  );
}
