import { useMemo, useState } from "react";
import {
  ContributionsHeatmap,
  YearlyActivityHeatmap,
  type CalendarHeatmapDatum,
  type CalendarHeatmapMissing,
  type CalendarHeatmapWeekdayLabels,
  type HeatmapBucketMode,
} from "@/registry/ui/chart/heatmap";
import { Tabs, TabsList, TabsTrigger, useTabsContent } from "@/registry/ui/tabs";
import { addDays, addMonths, fromEpochDay, toEpochDay, today as todayInZone, type PlainDate, type WeekDay } from "@/lib/date";
import { formatDateLabel } from "@/lib/date-locale";
import type { ChartStatus } from "@/lib/chart-core";
import { KeyboardMap } from "../../components/KeyboardMap";
import { PreviewFrame } from "../../components/PreviewFrame";
import { RenderProbe } from "../../components/RenderProbe";
import { Segmented } from "../../components/Segmented";
import { Switch } from "../../components/Switch";
import { useMockRequest } from "../../lib/mock";
import { useChartsSettings, useSharedChartProps } from "./chart-settings";
import { mulberry32 } from "./datasets";

/**
 * Calendar heatmaps (an HTML table role=grid, no recharts). The calendar demos take
 * "today" in the section's time zone, so switching the zone can move the last column by a day.
 */

/** The shared chart props a heatmap takes (no fill patterns: cells are flat token fills). */
function useHeatmapShared() {
  const { table, showSummary, tableComponents } = useSharedChartProps();
  return { table, showSummary, tableComponents };
}

/* -------------------------------------------------------------------------------------------------
 * Data
 * -----------------------------------------------------------------------------------------------*/

type DailyDataset = "normal" | "sparse" | "outlier" | "zero" | "invalid" | "empty";

/** Deterministic daily counts for `[start, end]`: quieter weekends, ~30% empty days. */
function dailyCounts(start: PlainDate, end: PlainDate, seed: number, dataset: DailyDataset = "normal"): CalendarHeatmapDatum[] {
  if (dataset === "empty") return [];
  const rand = mulberry32(seed);
  const out: CalendarHeatmapDatum[] = [];
  const from = toEpochDay(start);
  const to = toEpochDay(end);
  for (let epoch = from; epoch <= to; epoch++) {
    const date = fromEpochDay(epoch);
    const r = rand();
    // 1970-01-01 (epoch day 0) was a Thursday: (epoch + 4) % 7 is the weekday, 0 = Sunday.
    const weekday = (((epoch + 4) % 7) + 7) % 7;
    const weekend = weekday === 0 || weekday === 6;
    if (dataset === "sparse" && r < 0.55) continue; // no entry: zero or "no data", per `missing`
    if (dataset === "zero") {
      out.push({ date, value: 0 });
      continue;
    }
    const active = rand() > (weekend ? 0.65 : 0.25);
    out.push({ date, value: active ? Math.round(1 + rand() * (weekend ? 5 : 14)) : 0 });
  }
  if (dataset === "outlier") out.push({ date: addDays(end, -10), value: 420 });
  if (dataset === "invalid") {
    out.push({ date: "2026-02-30", value: 9 }, { date: addDays(end, -3), value: Number.NaN }, { date: addDays(end, -4), value: null });
  }
  return out;
}

const CALENDAR_KEYS = [
  { keys: ["Tab"], action: "Focus the grid (one tab stop: the selected day, else the latest)" },
  { keys: ["←", "→"], action: "Previous / next week (flipped in RTL)" },
  { keys: ["↑", "↓"], action: "Previous / next day" },
  { keys: ["Home", "End"], action: "First / last day of the week" },
  { keys: ["Page Up", "Page Down"], action: "Previous / next month (day clamped to the month)" },
  { keys: ["Ctrl+Home", "Ctrl+End"], action: "First / last day of the range" },
  { keys: ["Enter", "Space"], action: "Select the day (onCellClick)" },
];

/* -------------------------------------------------------------------------------------------------
 * Contributions calendar (most controls live here)
 * -----------------------------------------------------------------------------------------------*/

type Range = "12m" | "year" | "90d";
type WeekStart = "locale" | "0" | "1";
type WeekdayLabelsOption = "alternate" | "all" | "none";

export function ContributionsDemo() {
  const shared = useHeatmapShared();
  const { timeZone, locale } = useChartsSettings();
  const request = useMockRequest(() => true);
  const [range, setRange] = useState<Range>("12m");
  const [bucket, setBucket] = useState<HeatmapBucketMode>("quantile");
  const [missing, setMissing] = useState<CalendarHeatmapMissing>("zero");
  const [dataset, setDataset] = useState<DailyDataset>("normal");
  const [weekStart, setWeekStart] = useState<WeekStart>("locale");
  const [weekdayLabels, setWeekdayLabels] = useState<WeekdayLabelsOption>("alternate");
  const [large, setLarge] = useState(false);
  const [selected, setSelected] = useState<PlainDate | null>(null);

  // "Today" in the section's zone (read when the zone changes; a demo needn't tick at midnight).
  const now = useMemo(() => todayInZone(timeZone), [timeZone]);
  const bounds = useMemo(() => {
    if (range === "year") return { year: now.year, start: undefined, end: undefined };
    if (range === "90d") return { year: undefined, start: addDays(now, -89), end: now };
    return { year: undefined, start: undefined, end: undefined };
  }, [range, now]);
  const data = useMemo(() => dailyCounts(addMonths(now, -13), now, 7, dataset), [now, dataset]);
  const status: ChartStatus = request.status === "loading" ? "loading" : request.status === "error" ? "error" : "ready";
  const weekdayValue: CalendarHeatmapWeekdayLabels = weekdayLabels;

  return (
    <div className="grid gap-4">
      <KeyboardMap title="Calendar heatmap" source="https://www.w3.org/WAI/ARIA/apg/patterns/grid/" bindings={CALENDAR_KEYS} />
      <PreviewFrame
        title="Contributions calendar"
        description="Weeks as columns, weekdays as rows from the locale's week start (Sunday in en-US, Monday in de-DE). Zero is its own level; missing days are zero or “no data” (dashed, labelled). Buckets: quantize (equal widths), quantile (equal counts: try the outlier) or fixed thresholds. Narrow the preview: the grid scrolls inside and starts at the latest week (the visual left in RTL). Hovering cells doesn't re-render the grid."
        meta="contributions-heatmap.tsx · calendar-heatmap.tsx"
        controls={
          <>
            <Segmented
              label="Range"
              value={range}
              options={[
                { value: "12m", label: "Last 12 months" },
                { value: "year", label: "This year" },
                { value: "90d", label: "Last 90 days" },
              ]}
              onChange={setRange}
            />
            <Segmented
              label="Buckets"
              value={bucket}
              options={[
                { value: "quantize", label: "Quantize" },
                { value: "quantile", label: "Quantile" },
                { value: "thresholds", label: "Thresholds 1/5/10" },
              ]}
              onChange={setBucket}
            />
            <Segmented
              label="Missing days"
              value={missing}
              options={[
                { value: "zero", label: "Zero" },
                { value: "no-data", label: "No data" },
              ]}
              onChange={setMissing}
            />
            <Segmented
              label="Data"
              value={dataset}
              options={[
                { value: "normal", label: "Normal" },
                { value: "sparse", label: "Missing days" },
                { value: "outlier", label: "Outlier" },
                { value: "zero", label: "All zero" },
                { value: "invalid", label: "NaN / bad dates" },
                { value: "empty", label: "Empty" },
              ]}
              onChange={setDataset}
            />
            <Segmented
              label="Week starts"
              value={weekStart}
              options={[
                { value: "locale", label: "Locale" },
                { value: "0", label: "Sunday" },
                { value: "1", label: "Monday" },
              ]}
              onChange={setWeekStart}
            />
            <Segmented
              label="Weekday labels"
              value={weekdayLabels}
              options={[
                { value: "alternate", label: "Alternate" },
                { value: "all", label: "All" },
                { value: "none", label: "None" },
              ]}
              onChange={setWeekdayLabels}
            />
            <Switch label="Large cells" checked={large} onChange={setLarge} />
          </>
        }
        customize={
          <ContributionsHeatmap
            title="Customized"
            data={data}
            {...bounds}
            hideCaption
            table="none"
            actions={false}
            className="[--heatmap-cell-radius:999px] [--heatmap-scale-end:var(--color-success)]"
          />
        }
        customizeLabel="[--heatmap-cell-radius:999px] [--heatmap-scale-end:var(--color-success)]"
      >
        <div className="grid w-full min-w-0 gap-2">
          <RenderProbe label="Contributions">
            <ContributionsHeatmap
              {...shared}
              title="Contributions"
              description={`Today is ${formatDateLabel(now, locale)} in ${timeZone}`}
              data={data}
              {...bounds}
              status={status}
              onRetry={request.retry}
              bucket={bucket}
              thresholds={THRESHOLDS}
              missing={missing}
              weekStartsOn={weekStart === "locale" ? undefined : (Number(weekStart) as WeekDay)}
              weekdayLabels={weekdayValue}
              selected={selected}
              onSelectedChange={setSelected}
              exportFilename="contributions"
              className={large ? "[--heatmap-cell-size:1.125rem] [--heatmap-cell-gap:4px]" : undefined}
            />
          </RenderProbe>
          <p role="status" className="text-xs text-muted-foreground">
            {selected ? `Selected ${formatDateLabel(selected, locale)}` : "Click a day or press Enter to select it."}
          </p>
        </div>
      </PreviewFrame>
    </div>
  );
}

const THRESHOLDS = [1, 5, 10];

/* -------------------------------------------------------------------------------------------------
 * Yearly activity with year tabs
 * -----------------------------------------------------------------------------------------------*/

export function YearlyActivityDemo() {
  const { timeZone } = useChartsSettings();
  const current = todayInZone(timeZone).year;
  const years = [current - 2, current - 1, current];
  const [year, setYear] = useState(String(current));
  return (
    <PreviewFrame
      title="Yearly activity with year tabs"
      description="One calendar year at a time. The year switcher is the Tabs family passed into the toolbar slot; the chart is the selected tab's panel. Days after today aren't part of the current year (no zeros in the future)."
      meta="yearly-activity-heatmap.tsx + tabs"
    >
      <Tabs value={year} onValueChange={setYear} className="w-full min-w-0">
        <YearPanel year={Number(year)} years={years} />
      </Tabs>
    </PreviewFrame>
  );
}

function YearPanel({ year, years }: { year: number; years: number[] }) {
  const shared = useHeatmapShared();
  const panel = useTabsContent({ value: String(year) });
  const data = useMemo(() => dailyCounts({ year, month: 1, day: 1 }, { year, month: 12, day: 31 }, year), [year]);
  return (
    <YearlyActivityHeatmap
      {...shared}
      title={`Activity in ${year}`}
      year={year}
      data={data}
      panelProps={panel.props}
      toolbar={
        <TabsList aria-label="Year">
          {years.map((y) => (
            <TabsTrigger key={y} value={String(y)}>
              {y}
            </TabsTrigger>
          ))}
        </TabsList>
      }
    />
  );
}

/** Every heatmap demo, for the Charts section. */
export function HeatmapDemos() {
  return (
    <div className="grid gap-6">
      <ContributionsDemo />
      <YearlyActivityDemo />
    </div>
  );
}
