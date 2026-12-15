import { useCallback, useMemo, useState } from "react";
import {
  BrushLineChart,
  ComparisonLineChart,
  ForecastLineChart,
  LineChart,
  RealtimeLineChart,
  SyncedLineCharts,
  ThresholdLineChart,
  type LineCurve,
  type LineDots,
} from "@/registry/ui/chart/line";
import { AreaChart, GradientAreaChart, PercentAreaChart, StackedAreaChart } from "@/registry/ui/chart/area";
import type { ChartConfig } from "@/lib/chart-core";
import type { ChartRow } from "@/lib/chart-data";
import { PreviewFrame } from "../../components/PreviewFrame";
import { RenderProbe } from "../../components/RenderProbe";
import { Segmented } from "../../components/Segmented";
import { Switch } from "../../components/Switch";
import { currencyFormat, useChartsSettings, useSharedChartProps } from "./chart-settings";
import { channels, dailyTraffic, forecast, latency, monthly, mulberry32, withNulls } from "./datasets";

export function TrendLineDemo() {
  const shared = useSharedChartProps();
  const { currency } = useChartsSettings();
  const [curve, setCurve] = useState<LineCurve>("monotone");
  const [dots, setDots] = useState<LineDots>("auto");
  const [multi, setMulti] = useState(true);
  const [gaps, setGaps] = useState<"gap" | "connect" | "zero">("gap");
  const [reference, setReference] = useState(false);
  const config = useMemo<ChartConfig>(
    () => ({
      revenue: { label: "Revenue", format: currencyFormat(currency) },
      expenses: { label: "Expenses", format: currencyFormat(currency) },
    }),
    [currency],
  );
  return (
    <PreviewFrame
      title="Simple trend and multi-series"
      description="Monthly data with three missing values. Each series has its own marker shape; the legend toggles series. Gaps are the default for missing data."
      meta="line-chart.tsx"
      controls={
        <>
          <Switch label="Two series" checked={multi} onChange={setMulti} />
          <Segmented
            label="Curve"
            value={curve}
            options={[
              { value: "linear", label: "Linear" },
              { value: "monotone", label: "Monotone" },
              { value: "step", label: "Step" },
            ]}
            onChange={setCurve}
          />
          <Segmented
            label="Dots"
            value={dots}
            options={[
              { value: "none", label: "None" },
              { value: "hover", label: "Hover" },
              { value: "always", label: "Always" },
              { value: "auto", label: "Auto" },
            ]}
            onChange={setDots}
          />
          <Segmented
            label="Missing"
            value={gaps}
            options={[
              { value: "gap", label: "Gap" },
              { value: "connect", label: "Connect" },
              { value: "zero", label: "Zero" },
            ]}
            onChange={setGaps}
          />
          <Switch label="Reference line" checked={reference} onChange={setReference} />
        </>
      }
    >
      <RenderProbe label="Trend line">
        <LineChart
          {...shared}
          title="Revenue and expenses"
          config={config}
          data={withNulls}
          seriesKeys={multi ? ["revenue", "expenses"] : ["revenue"]}
          curve={curve}
          dots={dots}
          nullMode={gaps}
          referenceLines={reference ? [{ value: 10000, label: "Break-even" }] : undefined}
        />
      </RenderProbe>
    </PreviewFrame>
  );
}

export function ComparisonLineDemo() {
  const shared = useSharedChartProps();
  const { currency } = useChartsSettings();
  const config = useMemo<ChartConfig>(
    () => ({
      revenue: { label: "This year", format: currencyFormat(currency) },
      lastYear: { label: "Last year", format: currencyFormat(currency), color: "chart-neutral" },
    }),
    [currency],
  );
  return (
    <PreviewFrame title="Comparison" description="Last year dashed and muted; the tooltip shows the change with an arrow and a word." meta="comparison-line-chart.tsx">
      <ComparisonLineChart {...shared} title="Revenue against last year" config={config} data={monthly} valueKey="revenue" comparisonKey="lastYear" />
    </PreviewFrame>
  );
}

export function ForecastLineDemo() {
  const shared = useSharedChartProps();
  const { currency } = useChartsSettings();
  const config = useMemo<ChartConfig>(
    () => ({
      revenue: { label: "Revenue", format: currencyFormat(currency) },
      lower: { label: "Lower bound (80%)", format: currencyFormat(currency) },
      upper: { label: "Upper bound (80%)", format: currencyFormat(currency) },
    }),
    [currency],
  );
  return (
    <PreviewFrame
      title="Forecast with confidence band"
      description="Monthly plain dates (labels at month precision in every zone). From October the line is dotted and an 80% band is shaded; the bounds are columns in the table."
      meta="forecast-line-chart.tsx"
    >
      <ForecastLineChart {...shared} title="Revenue forecast" config={config} data={forecast} categoryKey="month" forecastFrom="2026-10-01" lower="lower" upper="upper" />
    </PreviewFrame>
  );
}

export function ThresholdLineDemo() {
  const shared = useSharedChartProps();
  const config = useMemo<ChartConfig>(() => ({ p95: { label: "p95 latency", format: { style: "unit", unit: "millisecond", maximumFractionDigits: 0 } } }), []);
  return (
    <PreviewFrame
      title="Threshold"
      description="The line turns the negative token above the 300 ms SLO, which is drawn, labelled and shaded; markers show each point's side."
      meta="threshold-line-chart.tsx"
    >
      <ThresholdLineChart {...shared} title="API latency by hour" config={config} data={latency} threshold={{ value: 300, label: "SLO 300 ms" }} />
    </PreviewFrame>
  );
}

export function BrushLineDemo() {
  const shared = useSharedChartProps();
  const config = useMemo<ChartConfig>(() => ({ visits: { label: "Visits" }, signups: { label: "Sign-ups" } }), []);
  const [range, setRange] = useState<[number, number]>([dailyTraffic.length - 120, dailyTraffic.length - 1]);
  return (
    <PreviewFrame
      title="Brush / zoom (2 years daily)"
      description="Two sliders under the chart select the window (arrows, PageUp/PageDown, Home/End, or drag). Controlled: the range is shown below."
      meta="brush-line-chart.tsx"
    >
      <BrushLineChart
        {...shared}
        title="Daily traffic"
        config={config}
        data={dailyTraffic}
        categoryKey="date"
        seriesKeys={["visits"]}
        range={range}
        onRangeChange={setRange}
        annotations={[{ at: "2026-11-25", label: "Launch" }]}
      />
      <p className="mt-2 text-xs text-muted-foreground tabular-nums">
        {dailyTraffic[range[0]]?.date} → {dailyTraffic[range[1]]?.date}
      </p>
    </PreviewFrame>
  );
}

export function RealtimeLineDemo() {
  const shared = useSharedChartProps();
  const [running, setRunning] = useState(true);
  const config = useMemo<ChartConfig>(() => ({ cpu: { label: "CPU", format: { style: "percent", maximumFractionDigits: 0 } } }), []);
  const initial = useMemo(() => {
    const now = Date.now();
    const rand = mulberry32(3);
    return Array.from({ length: 60 }, (_, i) => ({ t: now - (60 - i) * 1000, cpu: 0.3 + rand() * 0.3 }));
  }, []);
  const subscribe = useCallback(
    (push: (rows: ChartRow | readonly ChartRow[]) => void, isActive: () => boolean) => {
      if (!running) return () => {};
      let value = 0.45;
      const timer = setInterval(() => {
        // The source skips work while the chart is hidden or offscreen.
        if (!isActive()) return;
        value = Math.min(0.98, Math.max(0.02, value + (Math.random() - 0.5) * 0.08));
        push({ t: Date.now(), cpu: value });
      }, 250);
      return () => clearInterval(timer);
    },
    [running],
  );
  return (
    <PreviewFrame
      title="Real-time streaming"
      description="4 points a second in a 120-point window, committed at most once per frame on the shared loop and only while visible. Check the RenderProbe: renders follow data, never the pointer."
      meta="realtime-line-chart.tsx"
      controls={<Switch label="Streaming" checked={running} onChange={setRunning} />}
    >
      <RenderProbe label="Realtime">
        <RealtimeLineChart {...shared} title="CPU usage" config={config} categoryKey="t" initialData={initial} subscribe={subscribe} yDomain={[0, 1]} />
      </RenderProbe>
    </PreviewFrame>
  );
}

export function SyncedLinesDemo() {
  const shared = useSharedChartProps();
  const last90 = useMemo(() => dailyTraffic.slice(-90), []);
  return (
    <PreviewFrame
      title="Synced pair (syncId)"
      description="Two measures with different scales as two charts sharing a cursor and tooltip: the honest alternative to a dual axis."
      meta="synced-line-charts.tsx"
    >
      <SyncedLineCharts
        charts={[
          { ...shared, title: "Visits", config: { visits: { label: "Visits" } }, data: last90, categoryKey: "date" },
          { ...shared, title: "Sign-ups", config: { signups: { label: "Sign-ups", color: "chart-2" } }, data: last90, categoryKey: "date" },
        ]}
      />
    </PreviewFrame>
  );
}

export function AreaDemo() {
  const shared = useSharedChartProps();
  const [mode, setMode] = useState<"single" | "stacked" | "percent" | "gradient">("stacked");
  const [baseline, setBaseline] = useState<"zero" | "min">("zero");
  const config = useMemo<ChartConfig>(
    () => ({ organic: { label: "Organic" }, paid: { label: "Paid" }, referral: { label: "Referral" }, social: { label: "Social" } }),
    [],
  );
  const common = { ...shared, title: "Sessions by channel", config, data: channels };
  return (
    <PreviewFrame
      title="Area: single, stacked, 100%, gradient"
      description="Stacks follow legend order (bottom first). Baseline “min” is for single metrics far from zero."
      meta="area-chart.tsx · stacked / percent / gradient"
      controls={
        <>
          <Segmented
            label="Mode"
            value={mode}
            options={[
              { value: "single", label: "Single" },
              { value: "stacked", label: "Stacked" },
              { value: "percent", label: "100%" },
              { value: "gradient", label: "Gradient" },
            ]}
            onChange={setMode}
          />
          <Segmented
            label="Baseline"
            value={baseline}
            options={[
              { value: "zero", label: "Zero" },
              { value: "min", label: "Min" },
            ]}
            onChange={setBaseline}
          />
        </>
      }
    >
      {mode === "stacked" ? (
        <StackedAreaChart {...common} />
      ) : mode === "percent" ? (
        <PercentAreaChart {...common} />
      ) : mode === "gradient" ? (
        <GradientAreaChart {...common} seriesKeys={["organic"]} baseline={baseline} />
      ) : (
        <AreaChart {...common} seriesKeys={["organic"]} baseline={baseline} />
      )}
    </PreviewFrame>
  );
}
