import { useEffect, useMemo, useState } from "react";
import { DollarSign, Pause, Play, Users } from "lucide-react";
import { Sparkline, type SparklineDatum, type SparklineType } from "@/registry/ui/chart/sparkline";
import {
  BreakdownStat,
  CompactStat,
  ComparisonStat,
  GoalStat,
  LiveStat,
  SimpleStat,
  SparklineStat,
  Stat,
  StatGrid,
  type GoalStatProgressRole,
  type StatPositiveDirection,
  type StatSize,
  type StatStatus,
  type StatVariant,
} from "@/registry/ui/stat";
import { KeyboardMap } from "../../components/KeyboardMap";
import { PreviewFrame } from "../../components/PreviewFrame";
import { RenderProbe } from "../../components/RenderProbe";
import { Segmented } from "../../components/Segmented";
import { Switch } from "../../components/Switch";
import { useMockRequest } from "../../lib/mock";
import { currencyFormat, useChartsSettings } from "./chart-settings";
import { mulberry32 } from "./datasets";

/* -------------------------------------------------------------------------------------------------
 * Datasets (seeded, so summaries are stable across reloads)
 * -----------------------------------------------------------------------------------------------*/

const DAYS = Array.from({ length: 30 }, (_, i) => `Dec ${i + 1}`);

/** 30 days of a gently rising series with noise. */
const trend30 = (() => {
  const rand = mulberry32(31);
  return DAYS.map((_, i) => Math.round(120 + i * 3.2 + Math.sin(i / 3) * 14 + rand() * 18));
})();

const SPARK_DATASETS = {
  trend: { label: "30-day trend", data: trend30 as SparklineDatum[] },
  negatives: {
    label: "Negatives",
    data: (() => {
      const rand = mulberry32(8);
      return DAYS.slice(0, 20).map((_, i) => Math.round((Math.sin(i / 2.4) * 8 + (rand() - 0.5) * 6) * 10) / 10);
    })() as SparklineDatum[],
  },
  nulls: { label: "With gaps", data: trend30.map((v, i) => ([4, 5, 12, 20].includes(i) ? null : v)) as SparklineDatum[] },
  flat: { label: "All equal", data: Array.from({ length: 12 }, () => 42) as SparklineDatum[] },
  zero: { label: "All zero", data: Array.from({ length: 12 }, () => 0) as SparklineDatum[] },
  single: { label: "One point", data: [17] as SparklineDatum[] },
  empty: { label: "Empty", data: [] as SparklineDatum[] },
  huge: {
    label: "Huge numbers",
    data: trend30.map((v) => v * 1_000_000_000) as SparklineDatum[],
  },
  dirty: {
    label: "NaN / Infinity / strings",
    data: [3, Number.NaN, 5, Infinity, 4, -Infinity, 6, null, 7] as SparklineDatum[],
  },
} as const;

type SparkDatasetKey = keyof typeof SPARK_DATASETS;

const WIN_LOSS = (() => {
  const rand = mulberry32(55);
  return Array.from({ length: 24 }, () => {
    const r = rand();
    return r < 0.55 ? 1 : r < 0.92 ? -1 : 0;
  });
})();

/* -------------------------------------------------------------------------------------------------
 * Sparklines
 * -----------------------------------------------------------------------------------------------*/

const SPARK_KEYS = [
  { keys: ["Tab"], action: "Focus an interactive sparkline (static ones are not tab stops)" },
  { keys: ["→", "↑"], action: "Next point: shown in the tooltip and announced politely" },
  { keys: ["←", "↓"], action: "Previous point" },
  { keys: ["Home", "End"], action: "First / last point" },
  { keys: ["Esc"], action: "Hide the point (only consumed when one is shown)" },
];

function SparklineExplorer() {
  const [type, setType] = useState<SparklineType>("line");
  const [dataset, setDataset] = useState<SparkDatasetKey>("trend");
  const [baseline, setBaseline] = useState<"auto" | "zero">("auto");
  const [interactive, setInteractive] = useState(true);
  const [minMax, setMinMax] = useState(true);
  const [reference, setReference] = useState(false);
  const [gradient, setGradient] = useState(true);
  const set = SPARK_DATASETS[dataset];
  const data = type === "win-loss" && dataset === "trend" ? WIN_LOSS : set.data;
  const common = {
    type,
    data,
    labels: DAYS,
    baseline,
    interactive,
    showMinMax: minMax,
    gradient,
    reference: reference ? 150 : undefined,
    label: type === "win-loss" ? "Match results" : "Daily orders",
    period: dataset === "trend" ? "30 days" : undefined,
  };
  return (
    <PreviewFrame
      title="Sparkline"
      description="A word-sized chart in plain SVG: no axes, no engine, no measuring. Its accessible name is a generated summary; interactive mode adds ←/→ point reading. Try the edge-case datasets: nothing ever draws NaN."
      meta="sparkline.tsx"
      controls={
        <>
          <Segmented
            label="Type"
            value={type}
            options={[
              { value: "line", label: "Line" },
              { value: "area", label: "Area" },
              { value: "bar", label: "Bar" },
              { value: "win-loss", label: "Win-loss" },
            ]}
            onChange={setType}
          />
          <Segmented
            label="Data"
            value={dataset}
            options={(Object.keys(SPARK_DATASETS) as SparkDatasetKey[]).map((key) => ({ value: key, label: SPARK_DATASETS[key].label }))}
            onChange={setDataset}
          />
          <Segmented
            label="Baseline"
            value={baseline}
            options={[
              { value: "auto", label: "Auto" },
              { value: "zero", label: "Zero" },
            ]}
            onChange={setBaseline}
          />
          <Switch label="Interactive" checked={interactive} onChange={setInteractive} />
          <Switch label="Min / max" checked={minMax} onChange={setMinMax} />
          <Switch label="Target 150" checked={reference} onChange={setReference} />
          <Switch label="Gradient" checked={gradient} onChange={setGradient} />
        </>
      }
      customize={
        <div className="w-full max-w-md">
          <Sparkline {...common} className="[--sparkline-color:var(--chart-3)] [--sparkline-height:4rem] [--sparkline-stroke-width:2.5px]" />
        </div>
      }
      customizeLabel="[--sparkline-color:var(--chart-3)] [--sparkline-height:4rem] [--sparkline-stroke-width:2.5px]"
    >
      <div className="flex w-full max-w-md flex-col gap-3">
        <RenderProbe label="Sparkline">
          <Sparkline {...common} className="[--sparkline-height:3rem]" />
        </RenderProbe>
        <p className="text-xs text-muted-foreground">
          Accessible name: the summary of “{set.label}” is read as one sentence; the SVG itself is hidden.
        </p>
      </div>
    </PreviewFrame>
  );
}

function SparklineEdgeCases() {
  const cases: [string, SparklineDatum[], SparklineType, "auto" | "zero"][] = [
    ["Empty", [], "line", "auto"],
    ["One point", [17], "line", "auto"],
    ["All zero", [0, 0, 0, 0, 0], "area", "auto"],
    ["All equal", [9, 9, 9, 9], "line", "auto"],
    ["Gaps", SPARK_DATASETS.nulls.data, "line", "auto"],
    ["Negatives, zero line", SPARK_DATASETS.negatives.data, "line", "zero"],
    ["Negative bars", SPARK_DATASETS.negatives.data, "bar", "zero"],
    ["Win-loss", WIN_LOSS, "win-loss", "auto"],
    ["Dirty values", SPARK_DATASETS.dirty.data, "area", "auto"],
    ["Huge numbers", SPARK_DATASETS.huge.data, "line", "auto"],
  ];
  return (
    <PreviewFrame
      title="Edge cases"
      description="Each one is named by what it shows: “No data”, a single value, “Flat around 0”, a broken line for gaps, a zero line for negatives."
      meta="sparkline.tsx · data hygiene"
    >
      <ul role="list" className="grid w-full list-none grid-cols-[repeat(auto-fill,minmax(10rem,1fr))] gap-4 p-0">
        {cases.map(([title, data, type, baseline]) => (
          <li key={title} className="flex min-w-0 flex-col gap-1.5 rounded-lg border border-border bg-card p-3">
            <span className="text-xs font-medium text-muted-foreground">{title}</span>
            <Sparkline data={data} type={type} baseline={baseline} label={title} />
          </li>
        ))}
      </ul>
    </PreviewFrame>
  );
}

function SparklineInline() {
  const rows = useMemo(
    () =>
      ["Atlas", "Birch", "Cedar", "Delta", "Ember"].map((name, i) => {
        const rand = mulberry32(700 + i);
        const series = Array.from({ length: 14 }, (_, d) => Math.round(50 + d * (i - 2) * 1.5 + rand() * 20));
        return { name, series, last: series[series.length - 1] ?? 0 };
      }),
    [],
  );
  return (
    <PreviewFrame
      title="Inline and in a list"
      description="Word-sized: inside a sentence (it inherits nothing but the colour tokens) and one per row. A hundred of these cost no observers and no listeners."
      meta="sparkline.tsx · inline"
    >
      <div className="flex w-full max-w-lg flex-col gap-4">
        <p className="text-sm">
          Orders this fortnight{" "}
          <Sparkline data={trend30.slice(-14)} className="inline-block w-20 align-middle [--sparkline-height:1rem]" label="Orders" />{" "}
          are trending up.
        </p>
        <ul role="list" aria-label="Product orders, last 14 days" className="m-0 grid list-none gap-2 p-0">
          {rows.map((row) => (
            <li key={row.name} className="grid grid-cols-[6rem_1fr_3rem] items-center gap-3 text-sm">
              <span className="truncate">{row.name}</span>
              <Sparkline data={row.series} label={`${row.name} orders`} period="14 days" showLast />
              <span className="text-end tabular-nums">{row.last}</span>
            </li>
          ))}
        </ul>
      </div>
    </PreviewFrame>
  );
}

export function SparklineDemos() {
  return (
    <div className="grid gap-6">
      <KeyboardMap title="Interactive sparkline" bindings={SPARK_KEYS} />
      <SparklineExplorer />
      <SparklineEdgeCases />
      <SparklineInline />
    </div>
  );
}

/* -------------------------------------------------------------------------------------------------
 * Stats
 * -----------------------------------------------------------------------------------------------*/

const STAT_KEYS = [
  { keys: ["Tab"], action: "Stretched link (the whole card), then the info button, then Retry in an error" },
  { keys: ["Enter"], action: "Follow the card's link" },
  { keys: ["Focus"], action: "The info tooltip opens at once on keyboard focus" },
  { keys: ["Esc"], action: "Close the info tooltip (a parent dialog stays open)" },
];

type DemoState = "ready" | "loading" | "refetching" | "error" | "empty" | "partial";

function stateProps(state: DemoState, onRetry: () => void) {
  const status: StatStatus = state === "empty" || state === "partial" ? "ready" : state;
  return {
    status,
    onRetry,
    partial: state === "partial" ? true : undefined,
    emptyDescription: state === "empty" ? "No orders yet this month" : undefined,
  };
}

function StatVariantsDemo() {
  const { currency } = useChartsSettings();
  const money = useMemo(() => currencyFormat(currency), [currency]);
  const [variant, setVariant] = useState<StatVariant>("default");
  const [size, setSize] = useState<StatSize>("md");
  const [state, setState] = useState<DemoState>("ready");
  const [positive, setPositive] = useState<StatPositiveDirection>("up");
  const [retries, setRetries] = useState(0);
  const s = stateProps(state, () => setRetries((n) => n + 1));
  const empty = state === "empty";
  const look = { variant, size };
  return (
    <PreviewFrame
      title="Stat variants"
      description="Seven variants in a StatGrid (a real list: “list, 7 items”). The delta's spoken sentence carries direction and meaning; flip “Good direction” and the same numbers become unfavourable."
      meta="stat/*.tsx"
      controls={
        <>
          <Segmented
            label="Surface"
            value={variant}
            options={[
              { value: "default", label: "Default" },
              { value: "outline", label: "Outline" },
              { value: "elevated", label: "Elevated" },
              { value: "ghost", label: "Ghost" },
            ]}
            onChange={setVariant}
          />
          <Segmented
            label="Size"
            value={size}
            options={[
              { value: "sm", label: "S" },
              { value: "md", label: "M" },
              { value: "lg", label: "L" },
            ]}
            onChange={setSize}
          />
          <Segmented
            label="State"
            value={state}
            options={[
              { value: "ready", label: "Ready" },
              { value: "loading", label: "Loading" },
              { value: "refetching", label: "Refetching" },
              { value: "error", label: "Error" },
              { value: "empty", label: "Empty" },
              { value: "partial", label: "Partial" },
            ]}
            onChange={setState}
          />
          <Segmented
            label="Good direction"
            value={positive}
            options={[
              { value: "up", label: "Up" },
              { value: "down", label: "Down" },
              { value: "neutral", label: "Neutral" },
            ]}
            onChange={setPositive}
          />
          {retries > 0 && <span className="text-xs text-muted-foreground tabular-nums">Retries: {retries}</span>}
        </>
      }
      customize={
        <div className="w-full max-w-xs">
          <SimpleStat
            label="Orders"
            value={empty ? null : 1284}
            previous={1170}
            period="vs last month"
            {...s}
            className="[--stat-padding:2rem] [--stat-positive-color:var(--color-primary)] [--stat-value-size:3rem]"
          />
        </div>
      }
      customizeLabel="[--stat-padding:2rem] [--stat-value-size:3rem] [--stat-positive-color:var(--color-primary)]"
    >
      <div className="w-full">
        <StatGrid label="Store metrics">
          <SimpleStat
            {...look}
            {...s}
            label="Orders"
            value={empty ? null : 1284}
            previous={1170}
            period="vs last month"
            positiveDirection={positive}
            description="Completed orders, excluding cancellations."
            href="#stat-orders"
            icon={<Users />}
          />
          <SparklineStat
            {...look}
            {...s}
            label="Revenue"
            value={empty ? null : 48_210}
            previous={51_900}
            period="vs last month"
            format={money}
            positiveDirection={positive}
            tint
            sparkline={<Sparkline data={empty ? [] : trend30} labels={DAYS} type="area" label="Revenue" period="30 days" />}
            icon={<DollarSign />}
          />
          <GoalStat
            {...look}
            {...s}
            label="Quarterly sales"
            value={empty ? null : 36_000}
            target={50_000}
            format={money}
          />
          <ComparisonStat
            {...look}
            status={s.status}
            onRetry={s.onRetry}
            label="Revenue"
            value={empty ? null : 12_400}
            previous={11_000}
            currentLabel="December"
            previousLabel="November"
            format={money}
            positiveDirection={positive}
          />
          <BreakdownStat
            {...look}
            {...s}
            label="Sessions"
            parts={
              empty
                ? []
                : [
                    { label: "Mobile", value: 58_200 },
                    { label: "Desktop", value: 34_900 },
                    { label: "Tablet", value: 6_900 },
                  ]
            }
            previous={92_400}
            period="vs last month"
            positiveDirection={positive}
          />
          <Stat
            {...look}
            {...s}
            label="Avg. session"
            value={empty ? null : 3725}
            previous={3400}
            format="duration"
            period="vs last week"
            positiveDirection={positive}
          />
          <Stat {...look} {...s} label="Storage used" value={empty ? null : 1_234_567_890} previous={1_100_000_000} format="bytes" positiveDirection="neutral" />
        </StatGrid>
        <div className="mt-6 flex flex-wrap items-center gap-x-6 gap-y-2 rounded-lg border border-border bg-card px-4 py-2" role="group" aria-label="Toolbar stats">
          <CompactStat {...s} label="MRR" value={empty ? null : 84_300} previous={80_100} format={money} positiveDirection={positive} />
          <CompactStat {...s} label="Churn" value={empty ? null : 0.021} previous={0.025} format="percent" positiveDirection="down" />
          <CompactStat {...s} label="NPS" value={empty ? null : 41} previous={41} />
        </div>
      </div>
    </PreviewFrame>
  );
}

function StatEdgeCasesDemo() {
  const { currency } = useChartsSettings();
  const money = currencyFormat(currency);
  return (
    <PreviewFrame
      title="Edge cases"
      description="Previous = 0 is “New”, never Infinity; negative baselines divide by |previous|; float noise is no change; huge numbers compact with the full value in the title and for screen readers; NaN and Infinity are “No data”."
      meta="stat.tsx · computeDelta / formatStatValue"
    >
      <div className="w-full">
        <StatGrid label="Edge cases" columns={4}>
          <Stat label="Previous was 0" value={42} previous={0} period="vs last week" />
          <Stat label="Nothing to nothing" value={0} previous={0} period="vs last week" />
          <Stat label="Negative baseline" value={-5} previous={-10} period="vs last month" />
          <Stat label="Float noise" value={0.1 + 0.2} previous={0.3} />
          <Stat label="Huge" value={9_876_543_210_123} previous={9_100_000_000_000} format={money} deltaDisplay="both" />
          <Stat label="Tiny percent" value={0.000_42} previous={0.000_4} format="percent" />
          <Stat label="NaN value" value={Number.NaN} previous={10} emptyDescription="The source returned a non-number." />
          <Stat label="Infinite previous" value={10} previous={Infinity} />
          <ComparisonStat label="Comparison from 0" value={3} previous={0} currentLabel="This week" previousLabel="Last week" />
          <GoalStat label="No target" value={12} target={0} />
          <GoalStat label="Over target" value={60_000} target={50_000} format={money} />
          <BreakdownStat label="Dirty parts" parts={[{ label: "Valid", value: 3 }, { label: "Zero", value: 0 }, { label: "NaN", value: Number.NaN }, { label: "Negative", value: -2 }]} />
        </StatGrid>
      </div>
    </PreviewFrame>
  );
}

interface KpiPayload {
  revenue: number;
  previous: number;
  trend: number[];
}

function StatAsyncDemo() {
  const { currency } = useChartsSettings();
  const request = useMockRequest<KpiPayload>(() => ({ revenue: 48_210, previous: 45_300, trend: trend30 }));
  const status: StatStatus = request.status === "success" ? "ready" : request.status;
  return (
    <PreviewFrame
      title="Async: loading, error, retry"
      description="Driven by a mock request that honours the header's Slow network and Fail requests toggles. The skeleton keeps the card's shape; Retry re-runs the request."
      meta="stat.tsx · status / onRetry"
    >
      <div className="w-full max-w-sm">
        <SparklineStat
          label="Revenue"
          value={request.data?.revenue}
          previous={request.data?.previous}
          period="vs last month"
          format={currencyFormat(currency)}
          status={status}
          error={request.error?.message}
          onRetry={request.retry}
          sparkline={<Sparkline data={request.data?.trend ?? []} labels={DAYS} type="area" label="Revenue" period="30 days" />}
        />
      </div>
    </PreviewFrame>
  );
}

function GoalStatDemo() {
  const { currency } = useChartsSettings();
  const [level, setLevel] = useState<"25" | "72" | "100" | "120" | "none">("72");
  const [role, setRole] = useState<GoalStatProgressRole>("progressbar");
  const target = 50_000;
  const value = level === "none" ? 36_000 : (target * Number(level)) / 100;
  return (
    <PreviewFrame
      title="Goal progress"
      description="role=progressbar by default (meter is opt-in). aria-valuenow is clamped to 0–100; aria-valuetext says the real share, including over-achievement, and what is left."
      meta="goal-stat.tsx"
      controls={
        <>
          <Segmented
            label="Progress"
            value={level}
            options={[
              { value: "25", label: "25%" },
              { value: "72", label: "72%" },
              { value: "100", label: "100%" },
              { value: "120", label: "120%" },
              { value: "none", label: "No target" },
            ]}
            onChange={setLevel}
          />
          <Segmented
            label="Role"
            value={role}
            options={[
              { value: "progressbar", label: "progressbar" },
              { value: "meter", label: "meter" },
            ]}
            onChange={setRole}
          />
        </>
      }
    >
      <div className="w-full max-w-sm">
        <GoalStat
          label="Quarterly sales"
          value={value}
          target={level === "none" ? null : target}
          format={currencyFormat(currency)}
          progressRole={role}
          previous={31_000}
          period="vs last quarter"
        />
      </div>
    </PreviewFrame>
  );
}

function LiveStatDemo() {
  const [streaming, setStreaming] = useState(false);
  const [readings, setReadings] = useState<number[]>(() => trend30.slice(0, 20).map((v) => v * 10));
  useEffect(() => {
    if (!streaming) return;
    const rand = mulberry32(Date.now() % 1000);
    const timer = window.setInterval(() => {
      setReadings((prev) => {
        const last = prev[prev.length - 1] ?? 1200;
        return [...prev.slice(-29), Math.max(0, Math.round(last + (rand() - 0.48) * 60))];
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [streaming]);
  const current = readings[readings.length - 1];
  return (
    <PreviewFrame
      title="Live (streaming)"
      description="A reading every second. The value counts to each one (reduced motion: jumps); the polite announcement is throttled to one every 5 s and always speaks the latest value. Anything that updates on its own needs a visible pause control."
      meta="live-stat.tsx"
      controls={
        <button
          type="button"
          onClick={() => setStreaming((s) => !s)}
          className="inline-flex h-8 items-center gap-1.5 rounded-md border border-border px-3 text-xs font-medium focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
        >
          {streaming ? <Pause className="size-3.5" aria-hidden /> : <Play className="size-3.5" aria-hidden />}
          {streaming ? "Pause stream" : "Start stream"}
        </button>
      }
    >
      <div className="w-full max-w-sm">
        <RenderProbe label="Live stat">
          <LiveStat
            label="Active users"
            value={current}
            previous={readings[0]}
            period="vs 30 s ago"
            streaming={streaming}
            sparkline={<Sparkline data={readings} type="line" label="Active users" period="the last readings" />}
          />
        </RenderProbe>
      </div>
    </PreviewFrame>
  );
}

export function StatDemos() {
  return (
    <div className="grid gap-6">
      <KeyboardMap title="Stat" bindings={STAT_KEYS} />
      <StatVariantsDemo />
      <GoalStatDemo />
      <LiveStatDemo />
      <StatAsyncDemo />
      <StatEdgeCasesDemo />
    </div>
  );
}
