import { addDays, differenceInDays, eachDayOfInterval, toEpochDay, toISODate, type PlainDate } from "@/lib/date";
import { mulberry32 } from "../charts/datasets";

/**
 * The dashboard's seeded mock API. Every daily figure is a pure function of its date, so the
 * same day always has the same numbers whichever range asks for it, a previous period is just
 * another range, and tests can compute what the screen should show.
 */

export type DashboardWidget = "kpis" | "traffic" | "channels" | "devices" | "activity" | "pages";

export const DASHBOARD_WIDGETS: readonly { id: DashboardWidget; label: string }[] = [
  { id: "kpis", label: "KPIs" },
  { id: "traffic", label: "Traffic" },
  { id: "channels", label: "Channels" },
  { id: "devices", label: "Devices" },
  { id: "activity", label: "Activity" },
  { id: "pages", label: "Top pages" },
];

export interface DashboardRange {
  start: PlainDate;
  end: PlainDate;
}

export interface DayMetrics {
  visits: number;
  signups: number;
  revenue: number;
  /** Bounce rate as a fraction. */
  bounce: number;
}

/** Longest range the mock answers for (a dashboard asking for more would page or aggregate). */
export const MAX_RANGE_DAYS = 366;

export function clampRange(range: DashboardRange): DashboardRange {
  const span = differenceInDays(range.start, range.end);
  if (span < 0) return { start: range.end, end: range.start };
  if (span >= MAX_RANGE_DAYS) return { start: addDays(range.end, -(MAX_RANGE_DAYS - 1)), end: range.end };
  return range;
}

/** The figures for one day (deterministic). */
export function dayMetrics(date: PlainDate): DayMetrics {
  const epoch = toEpochDay(date);
  const rand = mulberry32(epoch * 7919 + 17);
  const weekday = (((epoch + 4) % 7) + 7) % 7; // 1970-01-01 was a Thursday (4)
  const weekend = weekday === 0 || weekday === 6;
  const trend = 1800 + (epoch - 20000) * 0.9;
  const visits = Math.max(0, Math.round(trend * (weekend ? 0.64 : 1) * (0.85 + rand() * 0.3)));
  const signups = Math.round(visits * (0.028 + rand() * 0.016));
  const revenue = Math.round(signups * (38 + rand() * 24));
  const bounce = Math.round((0.38 + rand() * 0.14 + (weekend ? 0.04 : 0)) * 1000) / 1000;
  return { visits, signups, revenue, bounce };
}

export function previousRange(range: DashboardRange): DashboardRange {
  const length = differenceInDays(range.start, range.end) + 1;
  return { start: addDays(range.start, -length), end: addDays(range.start, -1) };
}

function days(range: DashboardRange) {
  return eachDayOfInterval(range.start, range.end);
}

export interface KpiTotals {
  visits: number;
  signups: number;
  revenue: number;
  bounce: number;
}

export interface KpiPayload {
  current: KpiTotals;
  previous: KpiTotals | null;
  trend: Record<keyof KpiTotals, number[]>;
  labels: string[];
}

function totals(list: DayMetrics[]): KpiTotals {
  const visits = list.reduce((s, d) => s + d.visits, 0);
  return {
    visits,
    signups: list.reduce((s, d) => s + d.signups, 0),
    revenue: list.reduce((s, d) => s + d.revenue, 0),
    // Visit-weighted, so a quiet Sunday doesn't count as much as a busy Tuesday.
    bounce: visits > 0 ? Math.round((list.reduce((s, d) => s + d.bounce * d.visits, 0) / visits) * 1000) / 1000 : 0,
  };
}

export function computeKpis(range: DashboardRange, compare: boolean): KpiPayload {
  const r = clampRange(range);
  const list = days(r).map(dayMetrics);
  return {
    current: totals(list),
    previous: compare ? totals(days(previousRange(r)).map(dayMetrics)) : null,
    trend: {
      visits: list.map((d) => d.visits),
      signups: list.map((d) => d.signups),
      revenue: list.map((d) => d.revenue),
      bounce: list.map((d) => d.bounce),
    },
    labels: days(r).map(toISODate),
  };
}

export interface TrafficRow {
  [key: string]: unknown;
  date: string;
  visits: number;
  signups: number;
  previousVisits?: number;
  previousSignups?: number;
}

export function computeTraffic(range: DashboardRange, compare: boolean): TrafficRow[] {
  const r = clampRange(range);
  const previous = compare ? days(previousRange(r)) : [];
  return days(r).map((date, i) => {
    const m = dayMetrics(date);
    const p = previous[i] ? dayMetrics(previous[i]) : null;
    return {
      date: toISODate(date),
      visits: m.visits,
      signups: m.signups,
      ...(p ? { previousVisits: p.visits, previousSignups: p.signups } : {}),
    };
  });
}

export const CHANNELS = ["Organic search", "Paid search", "Social", "Email", "Referral", "Direct"] as const;
const CHANNEL_WEIGHTS = [0.31, 0.22, 0.17, 0.12, 0.08, 0.1];
const CAMPAIGNS: Record<string, string[]> = {
  "Organic search": ["Blog", "Docs", "Landing pages"],
  "Paid search": ["Brand terms", "Competitor terms", "Generic terms"],
  Social: ["LinkedIn", "YouTube", "Instagram"],
  Email: ["Newsletter", "Onboarding", "Win-back"],
  Referral: ["Partners", "Affiliates"],
  Direct: ["Typed URL", "Bookmarks"],
};

export interface ChannelPayload {
  channels: { name: string; revenue: number }[];
  campaigns: Record<string, { name: string; revenue: number }[]>;
}

export function computeChannels(range: DashboardRange): ChannelPayload {
  const revenue = totals(days(clampRange(range)).map(dayMetrics)).revenue;
  const channels = CHANNELS.map((name, i) => ({ name, revenue: Math.round(revenue * (CHANNEL_WEIGHTS[i] ?? 0)) }));
  const campaigns = Object.fromEntries(
    channels.map((c) => {
      const names = CAMPAIGNS[c.name] ?? [];
      const rand = mulberry32(c.revenue);
      const weights = names.map(() => 0.5 + rand());
      const sum = weights.reduce((s, w) => s + w, 0);
      return [c.name, names.map((name, i) => ({ name, revenue: Math.round((c.revenue * (weights[i] ?? 0)) / sum) }))];
    }),
  );
  return { channels, campaigns };
}

export const DEVICES = ["Mobile", "Desktop", "Tablet"] as const;

export function computeDevices(range: DashboardRange): { name: string; sessions: number }[] {
  const visits = totals(days(clampRange(range)).map(dayMetrics)).visits;
  return [
    { name: "Mobile", sessions: Math.round(visits * 0.57) },
    { name: "Desktop", sessions: Math.round(visits * 0.36) },
    { name: "Tablet", sessions: Math.round(visits * 0.07) },
  ];
}

/** A year of daily visits ending on the range's last day (the calendar heatmap). */
export function computeActivity(range: DashboardRange): { date: string; value: number | null }[] {
  const end = range.end;
  return eachDayOfInterval(addDays(end, -364), end).map((date) => {
    const epoch = toEpochDay(date);
    // A few days the tracker was down: "no data", not zero.
    const outage = epoch % 97 === 0;
    return { date: toISODate(date), value: outage ? null : dayMetrics(date).visits };
  });
}

export interface PageRow {
  id: string;
  path: string;
  device: (typeof DEVICES)[number];
  views: number;
  trend: number[];
}

const PAGES: readonly [string, (typeof DEVICES)[number], number][] = [
  ["/", "Mobile", 0.21],
  ["/pricing", "Desktop", 0.12],
  ["/docs/install", "Desktop", 0.1],
  ["/blog/launch", "Mobile", 0.09],
  ["/signup", "Mobile", 0.08],
  ["/docs/api", "Desktop", 0.07],
  ["/changelog", "Desktop", 0.05],
  ["/app/reports", "Tablet", 0.03],
  ["/careers", "Tablet", 0.015],
  ["/legal/privacy", "Mobile", 0.01],
];

export function computePages(range: DashboardRange): PageRow[] {
  const r = clampRange(range);
  const list = days(r).map(dayMetrics);
  const visits = totals(list).visits;
  const last = list.slice(-14);
  return PAGES.map(([path, device, share], i) => {
    const rand = mulberry32(i + 1);
    const wobble = 0.8 + rand() * 0.4;
    return {
      id: path,
      path,
      device,
      views: Math.round(visits * share * wobble),
      trend: last.map((d, k) => Math.round(d.visits * share * (0.7 + mulberry32(i * 100 + k)() * 0.6))),
    };
  });
}

/* -------------------------------------------------------------------------------------------------
 * Transport
 * -----------------------------------------------------------------------------------------------*/

export interface MockFetchOptions {
  signal: AbortSignal;
  latency: number;
  fail: boolean;
}

/** Resolve `compute()` after `latency` ms, or reject (simulated failure / abort). */
export function mockFetch<T>(compute: () => T, { signal, latency, fail }: MockFetchOptions): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    if (signal.aborted) {
      reject(new DOMException("Aborted", "AbortError"));
      return;
    }
    const timer = window.setTimeout(() => {
      signal.removeEventListener("abort", onAbort);
      if (fail) reject(new Error("Request failed (simulated)"));
      else resolve(compute());
    }, latency);
    function onAbort() {
      window.clearTimeout(timer);
      reject(new DOMException("Aborted", "AbortError"));
    }
    signal.addEventListener("abort", onAbort, { once: true });
  });
}
