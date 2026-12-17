import { useMemo, useRef, useState, type ReactNode } from "react";
import { ArrowLeft } from "lucide-react";
import { addDays, toISODate, today as todayIn, type PlainDate } from "@/lib/date";
import type { ChartConfig, ChartStatus } from "@/lib/chart-core";
import { RangeCalendar } from "@/registry/ui/calendar";
import { DateField } from "@/registry/ui/date-field";
import {
  ANALYTICS_PRESETS,
  DateRangePicker,
  DateRangePickerCalendar,
  DateRangePickerContent,
  DateRangePickerField,
  DateRangePickerFooter,
  DateRangePickerPresets,
  DateRangePickerTrigger,
  useCompareRange,
  type DateRangeValue,
} from "@/registry/ui/date-range-picker";
import { Switch } from "@/registry/ui/switch";
import { LineChart } from "@/registry/ui/chart/line";
import { BarChart } from "@/registry/ui/chart/bar";
import { FilterDonutChart } from "@/registry/ui/chart/pie";
import { CalendarHeatmap } from "@/registry/ui/chart/heatmap";
import { Sparkline } from "@/registry/ui/chart/sparkline";
import { Stat, StatGrid, type StatFormat } from "@/registry/ui/stat";
import { DataTable, numberColumn, sparklineColumn, textColumn, useDataTable, type DataTableStatus } from "@/registry/ui/data-table";
import { usePlaygroundSettings } from "@/playground/lib/settings";
import { BASE_LATENCY_MS, SLOW_NETWORK_MS } from "@/playground/lib/mock";
import { usePortalScope } from "@/playground/sections/overlays/portal-scope";
import { tableComponents } from "../charts/chart-settings";
import {
  computeActivity,
  computeChannels,
  computeDevices,
  computeKpis,
  computePages,
  computeTraffic,
  mockFetch,
  type ChannelPayload,
  type DashboardRange,
  type DashboardWidget,
  type KpiPayload,
  type KpiTotals,
  type PageRow,
  type TrafficRow,
} from "./dashboard-api";
import { useWidgetQuery, type WidgetQuery, type WidgetStatus } from "./use-widget-query";

export interface AnalyticsDashboardProps {
  /** Controlled range (tests); otherwise the picker owns it. */
  range?: DashboardRange;
  /** "Today" for presets and the default range (default: today in UTC). */
  today?: PlainDate;
  /** Widgets whose requests fail (in addition to the header's "Fail requests" toggle). */
  failWidgets?: readonly DashboardWidget[];
  /** Override the latency per widget (tests). */
  latency?: (widget: DashboardWidget, range: DashboardRange) => number;
  /** Start with "compare to previous period" on. */
  defaultCompare?: boolean;
}

const LOCALE = "en-US";
const SYNC_ID = "dashboard-traffic";
const usd: Intl.NumberFormatOptions = { style: "currency", currency: "USD", maximumFractionDigits: 0 };

function chartStatus(status: WidgetStatus): ChartStatus {
  return status === "success" ? "ready" : status;
}

function tableStatus(status: WidgetStatus): DataTableStatus {
  return status === "success" ? "idle" : status;
}

/**
 * Analytics dashboard: one date range (with presets) and a compare toggle drive six widgets,
 * each with its own request, loading, refetching and error state, so one failure never blanks
 * the page. Changing the range aborts every request in flight; a slow answer for an old range
 * can never replace a newer one.
 */
export function AnalyticsDashboard({ range: rangeProp, today: todayProp, failWidgets = [], latency, defaultCompare = false }: AnalyticsDashboardProps) {
  const scope = usePortalScope();
  const { slowNetwork, failNetwork } = usePlaygroundSettings();
  const today = useMemo(() => todayProp ?? todayIn("UTC"), [todayProp]);
  const [picked, setPicked] = useState<DateRangeValue>(() => ({ start: addDays(today, -29), end: today }));
  // Keep the last complete range while the picker holds a half-finished one.
  const [complete, setComplete] = useState<DashboardRange>({ start: addDays(today, -29), end: today });
  const range = rangeProp ?? complete;
  const pickerValue: DateRangeValue = rangeProp ? { start: rangeProp.start, end: rangeProp.end } : picked;
  const compare = useCompareRange(pickerValue, { defaultEnabled: defaultCompare });

  const rangeKey = `${toISODate(range.start)}/${toISODate(range.end)}`;
  const failSet = new Set(failWidgets);
  const request = <T,>(widget: DashboardWidget, compute: () => T) => (signal: AbortSignal) =>
    mockFetch(compute, {
      signal,
      latency: latency ? latency(widget, range) : BASE_LATENCY_MS + (slowNetwork ? SLOW_NETWORK_MS : 0),
      fail: failNetwork || failSet.has(widget),
    });
  const netKey = `${slowNetwork}:${failNetwork}:${[...failSet].sort().join(",")}`;

  const kpis = useWidgetQuery(`kpis:${rangeKey}:${compare.enabled}:${netKey}`, request("kpis", () => computeKpis(range, compare.enabled)));
  const traffic = useWidgetQuery(`traffic:${rangeKey}:${compare.enabled}:${netKey}`, request("traffic", () => computeTraffic(range, compare.enabled)));
  const channels = useWidgetQuery(`channels:${rangeKey}:${netKey}`, request("channels", () => computeChannels(range)));
  const devices = useWidgetQuery(`devices:${rangeKey}:${netKey}`, request("devices", () => computeDevices(range)));
  const activity = useWidgetQuery(`activity:${toISODate(range.end)}:${netKey}`, request("activity", () => computeActivity(range)));
  const pages = useWidgetQuery(`pages:${rangeKey}:${netKey}`, request("pages", () => computePages(range)));

  const [device, setDevice] = useState<string | null>(null);

  return (
    <div data-testid="analytics-dashboard" className="min-w-0 space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3 rounded-xl border border-border bg-card p-3">
        <DateRangePicker
          locale={LOCALE}
          value={pickerValue}
          onValueChange={(next) => {
            setPicked(next);
            if (next.start && next.end) setComplete({ start: next.start, end: next.end });
          }}
          draft
        >
          <div className="flex items-end gap-2">
            <DateRangePickerField>{(props) => <DateField {...props} />}</DateRangePickerField>
            <DateRangePickerTrigger />
          </div>
          <DateRangePickerContent {...scope}>
            <div className="flex flex-col gap-3 sm:flex-row">
              <DateRangePickerPresets presets={ANALYTICS_PRESETS} />
              <DateRangePickerCalendar>{(props) => <RangeCalendar {...props} />}</DateRangePickerCalendar>
            </div>
            <DateRangePickerFooter />
          </DateRangePickerContent>
        </DateRangePicker>
        <Switch label="Compare to previous period" checked={compare.enabled} onCheckedChange={compare.setEnabled} />
      </div>

      <KpiGrid query={kpis} compare={compare.enabled} />

      <div className="grid min-w-0 gap-4 lg:grid-cols-2">
        <TrafficChart query={traffic} metric="visits" compare={compare.enabled} />
        <TrafficChart query={traffic} metric="signups" compare={compare.enabled} />
      </div>

      <div className="grid min-w-0 gap-4 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <ChannelChart query={channels} />
        <Panel>
          <FilterDonutChart
            title="Sessions by device"
            description="Select a slice to filter Top pages"
            config={DEVICE_CONFIG}
            data={devices.data ?? []}
            status={chartStatus(devices.status)}
            error={devices.error?.message}
            onRetry={devices.retry}
            value={device}
            onValueChange={setDevice}
            table="toggle"
            tableComponents={tableComponents}
            locale={LOCALE}
          />
        </Panel>
      </div>

      <Panel>
        <CalendarHeatmap
          title="Daily visits, last 12 months"
          data={activity.data ?? []}
          end={toISODate(range.end)}
          missing="no-data"
          status={chartStatus(activity.status)}
          error={activity.error?.message}
          onRetry={activity.retry}
          locale={LOCALE}
          messages={{ valueLabel: "Visits", valueText: ({ formattedValue }) => `${formattedValue} visits` }}
        />
      </Panel>

      <PagesTable query={pages} device={device} />
    </div>
  );
}

function Panel({ children }: { children: ReactNode }) {
  return <div className="min-w-0 rounded-xl border border-border bg-card p-4">{children}</div>;
}

/* KPIs --------------------------------------------------------------------------------------- */

const KPI_DEFS: readonly { key: keyof KpiTotals; label: string; format: StatFormat; positive: "up" | "down"; description: string }[] = [
  { key: "visits", label: "Visitors", format: "number", positive: "up", description: "Sessions started in the period, all devices." },
  { key: "signups", label: "Sign-ups", format: "number", positive: "up", description: "Accounts created in the period." },
  { key: "revenue", label: "Revenue", format: usd, positive: "up", description: "Gross revenue before refunds." },
  { key: "bounce", label: "Bounce rate", format: "percent", positive: "down", description: "Share of sessions with one page view, weighted by sessions. Lower is better." },
];

function KpiGrid({ query, compare }: { query: WidgetQuery<KpiPayload>; compare: boolean }) {
  const data = query.data;
  return (
    <StatGrid label="Key metrics" columns={4}>
      {KPI_DEFS.map((kpi) => (
        <Stat
          key={kpi.key}
          label={kpi.label}
          value={data?.current[kpi.key]}
          previous={compare ? (data?.previous?.[kpi.key] ?? null) : undefined}
          period={compare ? "vs previous period" : undefined}
          positiveDirection={kpi.positive}
          format={kpi.format}
          locale={LOCALE}
          description={kpi.description}
          status={query.status === "success" ? "ready" : query.status}
          error={query.error?.message}
          onRetry={query.retry}
          sparkline={
            data ? (
              <Sparkline
                data={data.trend[kpi.key]}
                labels={data.labels}
                type={kpi.key === "revenue" ? "bar" : "area"}
                label={kpi.label}
                period={`${data.labels.length} days`}
                format={kpi.format === "percent" ? { style: "percent", maximumFractionDigits: 1 } : typeof kpi.format === "object" ? kpi.format : undefined}
                className="h-10 w-full"
              />
            ) : null
          }
        />
      ))}
    </StatGrid>
  );
}

/* Traffic (two synced line charts) ------------------------------------------------------------- */

function TrafficChart({
  query,
  metric,
  compare,
}: {
  query: WidgetQuery<TrafficRow[]>;
  metric: "visits" | "signups";
  compare: boolean;
}) {
  const previousKey = metric === "visits" ? "previousVisits" : "previousSignups";
  const label = metric === "visits" ? "Visits" : "Sign-ups";
  const config = useMemo<ChartConfig>(
    () => ({ [metric]: { label }, ...(compare ? { [previousKey]: { label: "Previous period" } } : {}) }),
    [metric, label, compare, previousKey],
  );
  const comparisonKeys = useMemo(() => (compare ? [previousKey] : undefined), [compare, previousKey]);
  return (
    <Panel>
      <LineChart
        title={metric === "visits" ? "Traffic" : "Sign-ups"}
        description={compare ? "Daily, against the previous period" : "Daily"}
        config={config}
        data={query.data ?? []}
        categoryKey="date"
        comparisonKeys={comparisonKeys}
        syncId={SYNC_ID}
        status={chartStatus(query.status)}
        error={query.error?.message}
        onRetry={query.retry}
        table="toggle"
        tableComponents={tableComponents}
        locale={LOCALE}
        timeZone="UTC"
      />
    </Panel>
  );
}

/* Channels (bars with drill-down) -------------------------------------------------------------- */

const REVENUE_CONFIG = { revenue: { label: "Revenue", format: usd } } satisfies ChartConfig;
const DEVICE_CONFIG = { sessions: { label: "Sessions" } } satisfies ChartConfig;

function ChannelChart({ query }: { query: WidgetQuery<ChannelPayload> }) {
  const [channel, setChannel] = useState<string | null>(null);
  const backRef = useRef<HTMLButtonElement>(null);
  const hostRef = useRef<HTMLDivElement>(null);
  const campaigns = channel ? query.data?.campaigns[channel] : undefined;
  return (
    <Panel>
      <div ref={hostRef} className="space-y-2">
        {channel && (
          <button
            ref={backRef}
            type="button"
            onClick={() => {
              setChannel(null);
              requestAnimationFrame(() => hostRef.current?.querySelector<HTMLElement>('[data-slot="chart-surface"]')?.focus());
            }}
            className="inline-flex h-8 items-center gap-1.5 rounded-md border border-border px-3 text-xs font-medium focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
          >
            <ArrowLeft className="size-3.5 rtl:-scale-x-100" aria-hidden />
            All channels
          </button>
        )}
        <BarChart
          title={channel ? `Revenue from ${channel}, by campaign` : "Revenue by channel"}
          description={channel ? undefined : "Select a channel to see its campaigns"}
          config={REVENUE_CONFIG}
          data={(channel ? campaigns : query.data?.channels) ?? []}
          status={chartStatus(query.status)}
          error={query.error?.message}
          onRetry={query.retry}
          table="toggle"
          tableComponents={tableComponents}
          locale={LOCALE}
          onBarClick={
            channel
              ? undefined
              : (point) => {
                  if (typeof point.categoryValue === "string") {
                    setChannel(point.categoryValue);
                    requestAnimationFrame(() => backRef.current?.focus());
                  }
                }
          }
        />
      </div>
    </Panel>
  );
}

/* Top pages (DataTable + sparkline column, filtered by the donut) ------------------------------ */

function PagesTable({ query, device }: { query: WidgetQuery<PageRow[]>; device: string | null }) {
  const columns = useMemo(
    () => [
      textColumn<PageRow>({ header: "Page", accessor: (row) => row.path }),
      textColumn<PageRow>({ header: "Main device", accessor: (row) => row.device }),
      numberColumn<PageRow>({ header: "Views", accessor: (row) => row.views }),
      sparklineColumn<PageRow>({
        header: "Last 14 days",
        accessor: (row) => row.trend,
        render: (values, row) => <Sparkline data={values} label={`Views of ${row.path}`} period="14 days" className="h-6 w-28" />,
      }),
    ],
    [],
  );
  const data = useMemo(() => {
    const rows = query.data ?? [];
    return device ? rows.filter((row) => row.device === device) : rows;
  }, [query.data, device]);
  const { table } = useDataTable<PageRow>({ data, columns, getRowId: (row) => row.id, pageSize: 10, locale: LOCALE, defaultSorting: [{ id: "Views", desc: true }] });
  return (
    <Panel>
      <h3 className="mb-2 text-sm font-semibold">Top pages{device ? ` on ${device}` : ""}</h3>
      <DataTable
        table={table}
        components={tableComponents}
        caption={device ? `Top pages on ${device}` : "Top pages"}
        status={tableStatus(query.status)}
        onRetry={query.retry}
        filtered={device !== null}
        scrollAreaLabel="Top pages"
        density="compact"
      />
    </Panel>
  );
}
