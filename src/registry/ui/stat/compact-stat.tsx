import { cn } from "@/lib/utils";
import { Stat, type StatProps } from "./stat";

export interface CompactStatProps
  extends Omit<StatProps, "sparkline" | "progress" | "layout" | "variant" | "size" | "footer" | "icon"> {
  /** Show the comparison period after the delta. Default false (it is still spoken). */
  showPeriod?: boolean;
}

/**
 * One row: label, value and delta on a single line, for toolbars, table cells and page headers.
 * No surface or padding (`variant="plain"`), a smaller value (`--stat-value-size: 1rem`), and it
 * wraps instead of overflowing on a narrow screen. Semantics are unchanged: still a `<dl>` that
 * reads "Revenue, $12,400, up 12%, favourable".
 */
export function CompactStat({ showPeriod = false, className, classNames, ...props }: CompactStatProps) {
  return (
    <Stat
      {...props}
      variant="plain"
      className={cn("inline-flex w-auto [--stat-gap:0.5rem] [--stat-value-size:1rem]", className)}
      classNames={{
        ...classNames,
        body: cn("flex-row flex-wrap items-baseline gap-x-(--stat-gap) gap-y-0.5", classNames?.body),
        label: cn("text-xs", classNames?.label),
        value: cn("font-semibold tracking-normal", classNames?.value),
        delta: cn("text-xs", !showPeriod && "[&_[data-slot=stat-delta-period]]:hidden", classNames?.delta),
        skeleton: cn("h-4 w-16", classNames?.skeleton),
      }}
    />
  );
}
