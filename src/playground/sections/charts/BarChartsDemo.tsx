import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft, Pause, Play } from "lucide-react";
import {
  BarChart,
  DivergingBarChart,
  GroupedBarChart,
  PercentBarChart,
  RaceBarChart,
  RankedBarChart,
  SeriesSwitcherBarChart,
  StackedBarChart,
  TargetBarChart,
  type BarChartLayout,
} from "@/registry/ui/chart/bar";
import { ToggleGroup, ToggleGroupItem } from "@/registry/ui/toggle-group";
import type { ChartConfig, ChartPoint } from "@/lib/chart-core";
import type { ChartValueLabelPosition } from "@/lib/chart-parts";
import { PreviewFrame } from "../../components/PreviewFrame";
import { RenderProbe } from "../../components/RenderProbe";
import { Segmented } from "../../components/Segmented";
import { Switch } from "../../components/Switch";
import { currencyFormat, useChartsSettings, useSharedChartProps } from "./chart-settings";
import { countriesByRegion, longLabels, manyCategories, monthly, negatives, raceFrames, RACE_FRAMES, regions } from "./datasets";

function useMoneyConfig(keys: Record<string, string>) {
  const { currency } = useChartsSettings();
  return useMemo<ChartConfig>(
    () => Object.fromEntries(Object.entries(keys).map(([key, label]) => [key, { label, format: currencyFormat(currency) }])),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `keys` is a literal per call site
    [currency],
  );
}

type Mode = "single" | "grouped" | "stacked" | "percent";

export function MonthlyBarDemo() {
  const shared = useSharedChartProps();
  const config = useMoneyConfig({ revenue: "Revenue", expenses: "Expenses" });
  const [mode, setMode] = useState<Mode>("grouped");
  const [layout, setLayout] = useState<BarChartLayout>("auto");
  const [labels, setLabels] = useState<ChartValueLabelPosition | "off">("off");
  const [reference, setReference] = useState(false);
  const average = Math.round(monthly.reduce((s, r) => s + r.revenue, 0) / monthly.length);
  const common = {
    ...shared,
    title: "Monthly revenue and expenses",
    description: "2026, by month",
    config,
    data: monthly,
    seriesKeys: mode === "single" ? ["revenue"] : ["revenue", "expenses"],
    layout,
    valueLabels: labels === "off" ? (false as const) : labels,
    referenceLines: reference ? [{ value: average, label: "Average revenue" }] : undefined,
    exportFilename: "monthly-revenue",
  };
  const controls = (
    <>
      <Segmented
        label="Mode"
        value={mode}
        options={[
          { value: "single", label: "Single" },
          { value: "grouped", label: "Grouped" },
          { value: "stacked", label: "Stacked" },
          { value: "percent", label: "100%" },
        ]}
        onChange={setMode}
      />
      <Segmented
        label="Layout"
        value={layout}
        options={[
          { value: "vertical", label: "Columns" },
          { value: "horizontal", label: "Bars" },
          { value: "auto", label: "Auto" },
        ]}
        onChange={setLayout}
      />
      <Segmented
        label="Labels"
        value={labels}
        options={[
          { value: "off", label: "Off" },
          { value: "auto", label: "Auto" },
          { value: "inside", label: "Inside" },
          { value: "outside", label: "Outside" },
        ]}
        onChange={setLabels}
      />
      <Switch label="Reference line" checked={reference} onChange={setReference} />
    </>
  );
  return (
    <PreviewFrame
      title="Simple, grouped, stacked and 100%"
      description="One chart, four modes. Auto layout switches to horizontal bars below 480px of plot width. Tab to the chart and use the arrow keys; the legend toggles series (the last one can't be hidden)."
      meta="bar-chart.tsx · grouped / stacked / percent"
      controls={controls}
    >
      <RenderProbe label="Monthly bars">
        {mode === "stacked" ? (
          <StackedBarChart {...common} />
        ) : mode === "percent" ? (
          <PercentBarChart {...common} />
        ) : mode === "grouped" ? (
          <GroupedBarChart {...common} />
        ) : (
          <BarChart {...common} />
        )}
      </RenderProbe>
    </PreviewFrame>
  );
}

export function RankedBarDemo() {
  const shared = useSharedChartProps();
  const { currency } = useChartsSettings();
  const [limit, setLimit] = useState<"5" | "8" | "all">("8");
  const config = useMemo<ChartConfig>(() => ({ value: { label: "Revenue", format: currencyFormat(currency, true) } }), [currency]);
  return (
    <PreviewFrame
      title="Ranked, long labels, top N + Other"
      description="Horizontal bars for long and multilingual labels (truncated with the full text in a tooltip). The tail folds into “Other (n)”."
      meta="ranked-bar-chart.tsx"
      controls={
        <Segmented
          label="Show"
          value={limit}
          options={[
            { value: "5", label: "Top 5" },
            { value: "8", label: "Top 8" },
            { value: "all", label: "All" },
          ]}
          onChange={setLimit}
        />
      }
    >
      <RankedBarChart {...shared} title="Revenue by region" config={config} data={longLabels} limit={limit === "all" ? undefined : Number(limit)} />
    </PreviewFrame>
  );
}

export function DivergingBarDemo() {
  const shared = useSharedChartProps();
  const config = useMemo<ChartConfig>(
    () => ({ change: { label: "Change", format: { style: "unit", unit: "percent", maximumFractionDigits: 1, signDisplay: "exceptZero" } } }),
    [],
  );
  return (
    <PreviewFrame
      title="Diverging (negatives)"
      description="Gains and losses from a zero baseline in the positive / negative tokens; the sign also reads from direction, signed labels and the icon + word legend."
      meta="diverging-bar-chart.tsx"
    >
      <DivergingBarChart {...shared} title="Month-over-month change" config={config} data={negatives} />
    </PreviewFrame>
  );
}

export function TargetBarDemo() {
  const shared = useSharedChartProps();
  const config = useMoneyConfig({ revenue: "Revenue", target: "Target" });
  return (
    <PreviewFrame
      title="Target markers"
      description="A bullet-style marker per bar; the tooltip shows the difference against the target. ↑/↓ moves between the bar and its target."
      meta="target-bar-chart.tsx"
    >
      <TargetBarChart {...shared} title="Revenue against target" config={config} data={monthly} targetKey="target" />
    </PreviewFrame>
  );
}

export function SeriesSwitcherDemo() {
  const shared = useSharedChartProps();
  const config = useMoneyConfig({ revenue: "Revenue", expenses: "Expenses", profit: "Profit" });
  const [useToggleGroup, setUseToggleGroup] = useState(true);
  return (
    <PreviewFrame
      title="Interactive series switcher"
      description="One measure at a time. The switcher is a render prop: here the ToggleGroup family, or the built-in roving radio group. Each series keeps its own colour."
      meta="series-switcher-bar-chart.tsx"
      controls={<Switch label="Use ToggleGroup" checked={useToggleGroup} onChange={setUseToggleGroup} />}
    >
      <SeriesSwitcherBarChart
        {...shared}
        title="Monthly figures"
        config={config}
        data={monthly}
        renderSwitcher={
          useToggleGroup
            ? (p) => (
                <ToggleGroup type="single" aria-label={p.label} value={p.value} onValueChange={(v) => v && p.onValueChange(v)}>
                  {p.options.map((o) => (
                    <ToggleGroupItem key={o.value} value={o.value}>
                      {o.label}
                    </ToggleGroupItem>
                  ))}
                </ToggleGroup>
              )
            : undefined
        }
      />
    </PreviewFrame>
  );
}

export function RaceBarDemo() {
  const shared = useSharedChartProps();
  const [frame, setFrame] = useState(0);
  const [playing, setPlaying] = useState(false);
  const config = useMemo<ChartConfig>(() => ({ downloads: { label: "Downloads", format: { notation: "compact" } } }), []);
  useEffect(() => {
    if (!playing) return;
    const timer = setInterval(() => setFrame((f) => (f + 1) % raceFrames.length), 1200);
    return () => clearInterval(timer);
  }, [playing]);
  return (
    <PreviewFrame
      title="Race-style update"
      description="Bars are matched by category, so they travel to their new rank. A visible Play / Pause control is required for anything that advances on its own (WCAG 2.2.2). Reduced motion: instant."
      meta="race-bar-chart.tsx"
      controls={
        <>
          <button
            type="button"
            onClick={() => setPlaying((p) => !p)}
            className="inline-flex h-8 items-center gap-1.5 rounded-md border border-border px-3 text-xs font-medium focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
          >
            {playing ? <Pause className="size-3.5" aria-hidden /> : <Play className="size-3.5" aria-hidden />}
            {playing ? "Pause" : "Play"}
          </button>
          <span className="text-xs text-muted-foreground tabular-nums">{RACE_FRAMES[frame]}</span>
        </>
      }
    >
      <RaceBarChart {...shared} title={`Cumulative downloads, ${RACE_FRAMES[frame] ?? ""}`} config={config} data={raceFrames[frame]} limit={8} />
    </PreviewFrame>
  );
}

export function ManyCategoriesDemo() {
  const shared = useSharedChartProps();
  const [mode, setMode] = useState<"scroll" | "auto" | "fit">("scroll");
  const config = useMemo<ChartConfig>(() => ({ units: { label: "Units sold" } }), []);
  return (
    <PreviewFrame
      title="Many categories"
      description="40 SKUs. Scroll keeps bars ≥ 36px and scrolls the plot (the keyboard brings the active bar into view); Auto switches to horizontal bars on narrow screens; Fit thins the labels."
      meta="bar-chart.tsx · overflow"
      controls={
        <Segmented
          label="Overflow"
          value={mode}
          options={[
            { value: "scroll", label: "Scroll" },
            { value: "auto", label: "Auto layout" },
            { value: "fit", label: "Fit" },
          ]}
          onChange={setMode}
        />
      }
    >
      <BarChart
        {...shared}
        title="Units sold by SKU"
        config={config}
        data={manyCategories}
        overflow={mode === "scroll" ? "scroll" : "fit"}
        layout={mode === "auto" ? "auto" : "vertical"}
        horizontalBelow={720}
      />
    </PreviewFrame>
  );
}

export function DrillDownDemo() {
  const shared = useSharedChartProps();
  const config = useMoneyConfig({ revenue: "Revenue" });
  const [region, setRegion] = useState<string | null>(null);
  const backRef = useRef<HTMLButtonElement>(null);
  const chartRef = useRef<HTMLElement>(null);
  const data = region ? countriesByRegion[region] : regions;
  // Moving focus keeps the keyboard user oriented: into Back when drilling down, onto the chart when returning.
  useEffect(() => {
    if (region) backRef.current?.focus();
  }, [region]);
  const drill = (point: ChartPoint) => {
    if (!region && typeof point.categoryValue === "string" && countriesByRegion[point.categoryValue]) setRegion(point.categoryValue);
  };
  return (
    <PreviewFrame
      title="Drill-down"
      description="Click a bar, or press Enter on the keyboard's active bar, to open the region. Back returns focus to the chart."
      meta="bar-chart.tsx · onBarClick"
    >
      <div className="space-y-2">
        {region && (
          <button
            ref={backRef}
            type="button"
            onClick={() => {
              setRegion(null);
              requestAnimationFrame(() => chartRef.current?.querySelector<HTMLElement>('[data-slot="chart-surface"]')?.focus());
            }}
            className="inline-flex h-8 items-center gap-1.5 rounded-md border border-border px-3 text-xs font-medium focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
          >
            <ArrowLeft className="size-3.5 rtl:-scale-x-100" aria-hidden />
            Back to all regions
          </button>
        )}
        <BarChart
          {...shared}
          ref={chartRef}
          title={region ? `Revenue in ${region}` : "Revenue by region"}
          description={region ? undefined : "Select a region to see its countries"}
          config={config}
          data={data}
          onBarClick={region ? undefined : drill}
        />
      </div>
    </PreviewFrame>
  );
}
