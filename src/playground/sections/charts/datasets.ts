/**
 * Seeded chart datasets for the playground. Every value is deterministic (mulberry32), so
 * screenshots, summaries and tests are stable across reloads.
 */

export function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export interface MonthlyRow {
  [key: string]: unknown;
  name: string;
  month: string;
  revenue: number;
  expenses: number;
  profit: number;
  target: number;
  lastYear: number;
  forecast: number | null;
}

/** Twelve months of revenue / expenses (plus last year and a target). */
export const monthly: MonthlyRow[] = (() => {
  const rand = mulberry32(17);
  return MONTHS.map((name, i) => {
    const season = Math.sin((i / 12) * Math.PI * 2 - 1) * 1800;
    const revenue = Math.round(12000 + i * 420 + season + rand() * 1500);
    const expenses = Math.round(revenue * (0.55 + rand() * 0.15));
    const lastYear = Math.round(revenue * (0.82 + rand() * 0.12));
    return {
      name,
      month: `2026-${String(i + 1).padStart(2, "0")}-01`,
      revenue,
      expenses,
      profit: revenue - expenses,
      target: Math.round((13000 + i * 400) / 500) * 500,
      lastYear,
      forecast: null,
    };
  });
})();

export interface DailyRow {
  [key: string]: unknown;
  date: string;
  visits: number;
  signups: number;
}

/** Two years of daily traffic as ISO dates (plain dates: no zone can shift them). */
export const dailyTraffic: DailyRow[] = (() => {
  const rand = mulberry32(42);
  const rows: DailyRow[] = [];
  // 2025-01-01 is a Wednesday; walk 730 days with plain calendar maths.
  const days = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  let i = 0;
  for (const year of [2025, 2026]) {
    days.forEach((length, m) => {
      for (let d = 1; d <= length; d++) {
        const weekday = (3 + i) % 7;
        const weekend = weekday === 0 || weekday === 6;
        const trend = 800 + i * 1.6;
        const visits = Math.round(trend * (weekend ? 0.62 : 1) * (0.85 + rand() * 0.3) + (m === 10 && d > 24 ? 900 : 0));
        rows.push({
          date: `${year}-${String(m + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`,
          visits,
          signups: Math.round(visits * (0.03 + rand() * 0.02)),
        });
        i++;
      }
    });
  }
  return rows;
})();

export interface SensorRow {
  [key: string]: unknown;
  t: number;
  temperature: number | null;
}

/** 10,000 sensor readings every 30 s (epoch ms), with drift, noise, spikes and a dropout gap. */
export const sensor: SensorRow[] = (() => {
  const rand = mulberry32(7);
  const start = Date.UTC(2026, 11, 1, 0, 0, 0);
  let value = 21;
  return Array.from({ length: 10_000 }, (_, i) => {
    value += (rand() - 0.5) * 0.18 + Math.sin(i / 480) * 0.02;
    const spike = i % 1777 === 0 ? 6 * (rand() > 0.5 ? 1 : -1) : 0;
    const dropout = i > 6200 && i < 6320;
    return { t: start + i * 30_000, temperature: dropout ? null : Math.round((value + spike) * 100) / 100 };
  });
})();

/** Categories with long, multilingual labels (truncation, angling, horizontal bars). */
export const longLabels = [
  { name: "North America and the Caribbean", value: 48200 },
  { name: "Europe, Middle East & Africa", value: 39100 },
  { name: "Asia-Pacific (excluding Japan)", value: 35600 },
  { name: "日本", value: 21800 },
  { name: "Latin America", value: 16400 },
  { name: "Australia and New Zealand", value: 12900 },
  { name: "المملكة العربية السعودية", value: 9100 },
  { name: "Nordics and the Baltic states", value: 7800 },
  { name: "Central and Eastern Europe", value: 6400 },
  { name: "India", value: 5900 },
  { name: "Southeast Asia", value: 4700 },
  { name: "Southern Africa", value: 3100 },
  { name: "Unallocated", value: 900 },
];

/** Month-over-month change with negatives. */
export const negatives = MONTHS.map((name, i) => {
  const rand = mulberry32(99 + i);
  return { name, change: Math.round((rand() - 0.45) * 28) / 10 };
});

/** A series with missing values (gaps). */
export const withNulls = MONTHS.map((name, i) => ({
  name,
  revenue: [3, 4, 8].includes(i) ? null : 9000 + i * 500 + (i % 3) * 700,
  expenses: i === 6 ? null : 6000 + i * 300,
}));

export const singlePoint = [{ name: "Mar", revenue: 12400, expenses: 8100 }];
export const allZero = MONTHS.slice(0, 6).map((name) => ({ name, revenue: 0, expenses: 0 }));
export const empty: { name: string; revenue: number; expenses: number }[] = [];

/** Market share by channel over the year (stacked / 100% areas). */
export const channels = MONTHS.map((name, i) => {
  const rand = mulberry32(300 + i);
  return {
    name,
    organic: Math.round(4200 + i * 120 + rand() * 600),
    paid: Math.round(2600 + Math.sin(i / 2) * 700 + rand() * 400),
    referral: Math.round(1400 + i * 60 + rand() * 300),
    social: Math.round(900 + (i > 6 ? 800 : 0) + rand() * 300),
  };
});

/** Forecast: actuals for nine months, then three forecast months with a confidence band. */
export const forecast = monthly.map((row, i) => {
  const actual = i < 9;
  const spread = actual ? 0 : 600 + (i - 8) * 450;
  const value = actual ? row.revenue : Math.round(monthly[8]?.revenue ?? 0) + (i - 8) * 380;
  return {
    month: row.month,
    revenue: value,
    lower: actual ? null : value - spread,
    upper: actual ? null : value + spread,
  };
});

/** Response latency per hour with an SLO threshold. */
export const latency = Array.from({ length: 24 }, (_, h) => {
  const rand = mulberry32(500 + h);
  return {
    name: `${String(h).padStart(2, "0")}:00`,
    p95: Math.round(180 + Math.sin(h / 3.5) * 60 + (h >= 13 && h <= 15 ? 140 : 0) + rand() * 30),
  };
});

/** A bar race: cumulative downloads per framework per quarter. */
export const RACE_FRAMES = ["2024 Q1", "2024 Q2", "2024 Q3", "2024 Q4", "2025 Q1", "2025 Q2", "2025 Q3", "2025 Q4"];
const RACE_ITEMS = ["Atlas", "Birch", "Cedar", "Delta", "Ember", "Fjord", "Gale", "Harbor"];
export const raceFrames = RACE_FRAMES.map((_, f) =>
  RACE_ITEMS.map((name, i) => {
    const rand = mulberry32(900 + i);
    const growth = 0.6 + rand() * 1.4;
    const late = i === 6 ? Math.max(0, f - 3) * 2.2 : 0;
    return { name, downloads: Math.round((10 + i * 3 + f * 10 * growth + late * 10) * 1000) };
  }),
);

/** Many categories (scroll / auto-horizontal / top-N). */
export const manyCategories = Array.from({ length: 40 }, (_, i) => {
  const rand = mulberry32(1200 + i);
  return { name: `SKU-${String(i + 1).padStart(3, "0")}`, units: Math.round(200 + rand() * 1800) };
});

/* -------------------------------------------------------------------------------------------------
 * Day 18: pie
 * -----------------------------------------------------------------------------------------------*/

/** Marketing spend by channel (a donut's parts of a whole), this period and last. */
export const spendByChannel = [
  { name: "Search", current: 12400, previous: 11800 },
  { name: "Social", current: 9800, previous: 7200 },
  { name: "Display", current: 6100, previous: 6900 },
  { name: "Email", current: 3900, previous: 3600 },
  { name: "Affiliates", current: 2300, previous: 2600 },
  { name: "Podcasts", current: 1100, previous: 400 },
  { name: "Print", current: 600, previous: 900 },
  { name: "Events", current: 450, previous: 1200 },
];

/** Device share of sessions. */
export const deviceShare = [
  { name: "Mobile", sessions: 58200 },
  { name: "Desktop", sessions: 34900 },
  { name: "Tablet", sessions: 6900 },
];

/** Fifty categories: a pie that should have been a bar chart (grouping + the dev warning). */
export const fiftySlices = Array.from({ length: 50 }, (_, i) => {
  const rand = mulberry32(1500 + i);
  return { name: `Item ${i + 1}`, value: Math.round(4000 / (i + 1) + rand() * 120) };
});

/** Edge cases for slices: zero, negative and non-numeric values are excluded with a warning. */
export const dirtySlices = [
  { name: "Valid A", value: 420 },
  { name: "Zero", value: 0 },
  { name: "Negative", value: -80 },
  { name: "Not a number", value: Number.NaN },
  { name: "Valid B", value: 260 },
];

/** Drill-down: regions → countries. */
export const regions = [
  { name: "Europe", revenue: 412000 },
  { name: "Americas", revenue: 538000 },
  { name: "Asia-Pacific", revenue: 361000 },
];
export const countriesByRegion: Record<string, { name: string; revenue: number }[]> = {
  Europe: [
    { name: "Germany", revenue: 128000 },
    { name: "France", revenue: 96000 },
    { name: "United Kingdom", revenue: 112000 },
    { name: "Spain", revenue: 76000 },
  ],
  Americas: [
    { name: "United States", revenue: 341000 },
    { name: "Brazil", revenue: 88000 },
    { name: "Canada", revenue: 109000 },
  ],
  "Asia-Pacific": [
    { name: "Japan", revenue: 142000 },
    { name: "India", revenue: 97000 },
    { name: "Australia", revenue: 122000 },
  ],
};
