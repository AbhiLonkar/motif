import { TrendingDown, TrendingUp } from "lucide-react";
import { useMessages } from "@/lib/locale";
import { BarChart, type BarChartProps } from "./bar-chart";

export interface DivergingBarChartMessages {
  positive: string;
  negative: string;
}

export const DEFAULT_DIVERGING_BAR_CHART_MESSAGES: DivergingBarChartMessages = {
  positive: "Increase",
  negative: "Decrease",
};

export type DivergingBarChartProps = Omit<BarChartProps, "stack" | "diverging" | "messages"> & {
  messages?: BarChartProps["messages"] & Partial<DivergingBarChartMessages>;
};

/**
 * One series of gains and losses around zero: bars grow both ways from a zero baseline and are
 * coloured with the positive / negative tokens (a diverging pair, never two series colours).
 * Colour is never the only cue: direction from the baseline, signed value labels and the legend
 * (icon + word) all carry the sign. Give the series format `signDisplay: "exceptZero"` so labels,
 * tooltips and the table print the + too.
 */
export function DivergingBarChart({ valueLabels = "auto", messages: messageOverrides, legend, ...props }: DivergingBarChartProps) {
  const messages = useMessages(DEFAULT_DIVERGING_BAR_CHART_MESSAGES, messageOverrides);
  const legendNode =
    legend === undefined || legend === true ? (
      <div data-slot="diverging-bar-chart-legend" className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-xs text-foreground">
        <SignKey tone="positive" label={messages.positive} />
        <SignKey tone="negative" label={messages.negative} />
      </div>
    ) : (
      legend
    );
  return <BarChart {...props} stack="none" diverging valueLabels={valueLabels} legend={legendNode} messages={messageOverrides} />;
}

function SignKey({ tone, label }: { tone: "positive" | "negative"; label: string }) {
  const Icon = tone === "positive" ? TrendingUp : TrendingDown;
  return (
    <span className="inline-flex min-h-8 items-center gap-1.5">
      <span aria-hidden className={tone === "positive" ? "size-3 rounded-sm bg-chart-positive" : "size-3 rounded-sm bg-chart-negative"} />
      <Icon aria-hidden className="size-3.5 text-muted-foreground" />
      {label}
    </span>
  );
}

