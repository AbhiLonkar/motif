import { useMemo, useState } from "react";
import {
  ComparisonDonutChart,
  FilterDonutChart,
  HalfDonutChart,
  LabeledPieChart,
  LegendTableDonutChart,
  PieChart,
  TotalDonutChart,
  type PieLabelMode,
} from "@/registry/ui/chart/pie";
import type { ChartConfig } from "@/lib/chart-core";
import { PreviewFrame } from "../../components/PreviewFrame";
import { RenderProbe } from "../../components/RenderProbe";
import { Segmented } from "../../components/Segmented";
import { Switch } from "../../components/Switch";
import { A11yLog } from "./A11yLog";
import { currencyFormat, useChartsSettings, useSharedChartProps } from "./chart-settings";
import { deviceShare, dirtySlices, fiftySlices, spendByChannel } from "./datasets";

type PieVariant = "total" | "labeled" | "half" | "table" | "comparison" | "pie";
type PieDataset = "channels" | "devices" | "fifty" | "dirty" | "single" | "zero" | "empty";

const PIE_DATA: Record<PieDataset, { rows: Record<string, unknown>[]; key: string }> = {
  channels: { rows: spendByChannel, key: "current" },
  devices: { rows: deviceShare, key: "sessions" },
  fifty: { rows: fiftySlices, key: "value" },
  dirty: { rows: dirtySlices, key: "value" },
  single: { rows: [{ name: "Search", current: 12400 }], key: "current" },
  zero: { rows: spendByChannel.map((r) => ({ name: r.name, current: 0 })), key: "current" },
  empty: { rows: [], key: "current" },
};

export function PieDemo() {
  const shared = useSharedChartProps();
  const { currency } = useChartsSettings();
  const [variant, setVariant] = useState<PieVariant>("total");
  const [dataset, setDataset] = useState<PieDataset>("channels");
  const [labels, setLabels] = useState<PieLabelMode>("auto");
  const [group, setGroup] = useState(true);
  const { rows, key } = PIE_DATA[dataset];
  const money = dataset !== "devices" && dataset !== "fifty" && dataset !== "dirty";
  const config = useMemo<ChartConfig>(
    () =>
      variant === "comparison" && dataset === "channels"
        ? { current: { label: "This quarter", format: currencyFormat(currency) }, previous: { label: "Last quarter", format: currencyFormat(currency) } }
        : { [key]: { label: key === "sessions" ? "Sessions" : money ? "Spend" : "Value", format: money ? currencyFormat(currency) : undefined } },
    [variant, dataset, key, money, currency],
  );
  const common = {
    ...shared,
    title: dataset === "devices" ? "Sessions by device" : "Marketing spend by channel",
    description: dataset === "fifty" ? "Fifty categories: a bar chart reads this better" : "Q4 2026",
    config,
    data: rows,
    labels,
    group: group ? { threshold: 0.03, maxSlices: 7 } : (false as const),
    exportFilename: "spend-by-channel",
  };
  const chart =
    variant === "total" ? (
      <TotalDonutChart {...common} />
    ) : variant === "labeled" ? (
      <LabeledPieChart {...common} />
    ) : variant === "half" ? (
      <HalfDonutChart {...common} />
    ) : variant === "table" ? (
      <LegendTableDonutChart {...common} />
    ) : variant === "comparison" ? (
      <ComparisonDonutChart {...common} />
    ) : (
      <PieChart {...common} />
    );
  return (
    <PreviewFrame
      title="Pie and donut"
      description="Largest-remainder percentages (always 100%), small slices folded into “Other” (its tooltip lists them), auto labels, a centre that follows the active slice. ←/→ go round the ring, ↑/↓ switch rings. Zero, negative and NaN slices are excluded with a console warning; 50 slices warn that bars would read better."
      meta="pie-chart.tsx · total / labeled / half / table / comparison"
      controls={
        <>
          <Segmented
            label="Variant"
            value={variant}
            options={[
              { value: "total", label: "Donut + total" },
              { value: "labeled", label: "Outside labels" },
              { value: "half", label: "Half" },
              { value: "table", label: "Legend table" },
              { value: "comparison", label: "Two rings" },
              { value: "pie", label: "Pie" },
            ]}
            onChange={setVariant}
          />
          <Segmented
            label="Data"
            value={dataset}
            options={[
              { value: "channels", label: "8 channels" },
              { value: "devices", label: "3 devices" },
              { value: "fifty", label: "50 slices" },
              { value: "dirty", label: "0 / − / NaN" },
              { value: "single", label: "1 slice" },
              { value: "zero", label: "All zero" },
              { value: "empty", label: "Empty" },
            ]}
            onChange={setDataset}
          />
          <Segmented
            label="Labels"
            value={labels}
            options={[
              { value: "auto", label: "Auto" },
              { value: "outside", label: "Outside" },
              { value: "inside", label: "Inside" },
              { value: "none", label: "None" },
            ]}
            onChange={setLabels}
          />
          <Switch label="Group into Other" checked={group} onChange={setGroup} />
        </>
      }
    >
      <A11yLog>
        <RenderProbe label="Pie">{chart}</RenderProbe>
      </A11yLog>
    </PreviewFrame>
  );
}

const TOP_PAGES = [
  { path: "/", device: "Mobile", views: 18200 },
  { path: "/pricing", device: "Desktop", views: 9400 },
  { path: "/docs/install", device: "Desktop", views: 8100 },
  { path: "/blog/launch", device: "Mobile", views: 7700 },
  { path: "/signup", device: "Mobile", views: 6900 },
  { path: "/docs/api", device: "Desktop", views: 5200 },
  { path: "/app/reports", device: "Tablet", views: 2100 },
  { path: "/careers", device: "Tablet", views: 900 },
];

export function FilterDonutDemo() {
  const shared = useSharedChartProps();
  const [device, setDevice] = useState<string | null>(null);
  const config = useMemo<ChartConfig>(() => ({ sessions: { label: "Sessions" } }), []);
  const pages = device ? TOP_PAGES.filter((p) => p.device === device) : TOP_PAGES;
  return (
    <PreviewFrame
      title="Interactive filter donut"
      description="Selecting a slice (click, the legend, or Enter on the keyboard's slice) filters the list; selecting it again, or Clear filter, removes it. The status line is a polite live region."
      meta="filter-donut-chart.tsx"
    >
      <A11yLog>
        <div className="grid gap-4 md:grid-cols-2">
          <FilterDonutChart {...shared} title="Sessions by device" config={config} data={deviceShare} value={device} onValueChange={setDevice} />
          <div className="min-w-0">
            <h4 className="mb-2 text-sm font-semibold">Top pages{device ? ` on ${device}` : ""}</h4>
            <ul className="divide-y divide-border rounded-md border border-border text-sm">
              {pages.map((p) => (
                <li key={p.path} className="flex justify-between gap-3 px-3 py-2">
                  <span className="truncate font-mono">{p.path}</span>
                  <span className="text-muted-foreground tabular-nums">{p.views.toLocaleString()}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </A11yLog>
    </PreviewFrame>
  );
}
