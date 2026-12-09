import { useId, useMemo, useState } from "react";
import { CalendarClock } from "lucide-react";
import {
  addDays,
  addMonths,
  addWeeks,
  addYears,
  dayOfWeek,
  endOfMonth,
  endOfWeek,
  getMonthGrid,
  parseISODate,
  startOfMonth,
  startOfWeek,
  getISOWeek,
  toISODate,
  today,
  type PlainDate,
  type WeekDay,
} from "@/lib/date";
import {
  formatDateLabel,
  formatDayNumber,
  formatMonthYear,
  formatNumber,
  getMonthNames,
  getWeekInfo,
  getWeekStartsOn,
  getWeekdayName,
  getWeekdayNames,
  isRTLLocale,
} from "@/lib/date-locale";
import { PreviewFrame } from "@/playground/components/PreviewFrame";
import { Segmented, type SegmentedOption } from "@/playground/components/Segmented";
import { Switch } from "@/playground/components/Switch";
import { cn } from "@/lib/utils";

/* Shared bits ------------------------------------------------------------------------------------ */

const fieldClass = cn(
  "h-7 rounded-md border border-input bg-background px-2 text-xs text-foreground",
  "outline-none focus-visible:ring-2 focus-visible:ring-ring",
);

const cellClass = "px-2 py-1 text-xs whitespace-nowrap";
const headClass =
  "px-2 py-1 text-start text-xs font-medium text-muted-foreground whitespace-nowrap";

/** Two-column "name → value" table used by three of the four blocks. */
function FactTable({ rows }: { rows: readonly { label: string; value: React.ReactNode }[] }) {
  return (
    <div className="w-full overflow-x-auto rounded-lg border border-border">
      <table className="w-full border-collapse text-start">
        <tbody>
          {rows.map((row, index) => (
            <tr key={row.label} className={index > 0 ? "border-t border-border" : undefined}>
              <th scope="row" className={cn(headClass, "w-[42%] align-top")}>
                {row.label}
              </th>
              <td className={cn(cellClass, "align-top text-foreground")}>{row.value}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function TextInput({
  label,
  value,
  onChange,
  type = "text",
  width = "w-28",
  ...rest
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  type?: "text" | "number";
  width?: string;
  min?: number;
  max?: number;
}) {
  const id = useId();
  return (
    <div className="flex items-center gap-2">
      <label htmlFor={id} className="text-xs text-muted-foreground">
        {label}
      </label>
      <input
        id={id}
        type={type}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className={cn(fieldClass, width)}
        {...rest}
      />
    </div>
  );
}

/* 1. Locale explorer ----------------------------------------------------------------------------- */

const LOCALES = ["en-US", "en-GB", "de-DE", "fr-FR", "ar-EG", "he-IL", "ja-JP", "hi-IN"] as const;
type Locale = (typeof LOCALES)[number];

const localeOptions: readonly SegmentedOption<Locale>[] = LOCALES.map((locale) => ({
  value: locale,
  label: locale,
}));

/** A fixed date, so the explorer reads the same on every run and in screenshots. */
const SAMPLE: PlainDate = { year: 2026, month: 12, day: 8 };

function LocaleExplorer() {
  const [locale, setLocale] = useState<Locale>("en-US");

  const info = getWeekInfo(locale);
  const weekStartsOn = getWeekStartsOn(locale);
  const rtl = isRTLLocale(locale);
  const weekdays = getWeekdayNames(locale, "short", weekStartsOn);
  const months = getMonthNames(locale);

  return (
    <PreviewFrame
      title="Locale explorer"
      description="Everything the calendar reads from Intl for a locale: week start, weekend, direction, and localized names and digits."
      meta="date-locale.ts"
      previewClassName="block p-0 sm:p-2"
      controls={
        <Segmented label="Locale" value={locale} options={localeOptions} onChange={setLocale} />
      }
    >
      {/* dir on the sample row only: the surrounding table stays in the page direction so the
          labels keep lining up, while the names render the way the locale writes them. */}
      <FactTable
        rows={[
          {
            label: "Week starts on",
            value: `${formatNumber(weekStartsOn)} — ${getWeekdayName(weekStartsOn, locale)}`,
          },
          {
            label: "Weekend days",
            value:
              info.weekend.length === 0
                ? "none"
                : info.weekend.map((day) => `${day} (${getWeekdayName(day, locale)})`).join(", "),
          },
          { label: "Direction", value: rtl ? "rtl" : "ltr" },
          {
            label: "Weekday headers (grid order)",
            value: (
              <span dir={rtl ? "rtl" : "ltr"} className="inline-flex flex-wrap gap-1.5">
                {weekdays.map((name, index) => (
                  // Short weekday names repeat in several locales ("S", "S"), so the column
                  // index is the only stable key here.
                  <span
                    key={`${name}-${String(index)}`}
                    className="rounded-sm bg-muted px-1.5 py-0.5"
                  >
                    {name}
                  </span>
                ))}
              </span>
            ),
          },
          {
            label: "Month names",
            value: (
              <span dir={rtl ? "rtl" : "ltr"} className="inline-flex flex-wrap gap-x-2 gap-y-1">
                {months.map((name, index) => (
                  <span key={`${name}-${String(index)}`}>{name}</span>
                ))}
              </span>
            ),
          },
          {
            label: "formatMonthYear",
            value: <span dir={rtl ? "rtl" : "ltr"}>{formatMonthYear(SAMPLE, locale)}</span>,
          },
          {
            label: "formatDayNumber",
            value: <span dir={rtl ? "rtl" : "ltr"}>{formatDayNumber(SAMPLE, locale)}</span>,
          },
          {
            label: "formatDateLabel (2026-12-08)",
            value: <span dir={rtl ? "rtl" : "ltr"}>{formatDateLabel(SAMPLE, locale)}</span>,
          },
        ]}
      />
    </PreviewFrame>
  );
}

/* 2. Time-zone "today" --------------------------------------------------------------------------- */

const ZONES = [
  "Pacific/Kiritimati",
  "Asia/Tokyo",
  "Europe/London",
  "UTC",
  "America/New_York",
  "America/Los_Angeles",
  "Pacific/Pago_Pago",
] as const;

function TimeZoneToday() {
  // Read once per mount: a re-render in the middle of a UTC midnight would otherwise show two
  // halves of the list computed from different instants.
  const rows = useMemo(() => {
    const utc = toISODate(today("UTC"));
    const zones = ZONES.map((zone) => {
      const iso = toISODate(today(zone));
      return { zone, iso, differs: iso !== utc };
    });
    const host = toISODate(today());
    return { zones, host, hostDiffers: host !== utc };
  }, []);

  return (
    <PreviewFrame
      title="today(timeZone)"
      description="The same instant, read as a calendar date in seven zones. Pass the zone the dates are about, not the viewer's."
      meta="date.ts"
      previewClassName="block p-0 sm:p-2"
    >
      <div className="w-full space-y-3">
        <div className="w-full overflow-x-auto rounded-lg border border-border">
          <table className="w-full border-collapse text-start">
            <thead>
              <tr className="border-b border-border">
                <th scope="col" className={headClass}>
                  Time zone
                </th>
                <th scope="col" className={headClass}>
                  today(zone)
                </th>
              </tr>
            </thead>
            <tbody>
              {rows.zones.map((row) => (
                <tr key={row.zone} className="border-t border-border first:border-t-0">
                  <th scope="row" className={cn(headClass, "font-mono")}>
                    {row.zone}
                  </th>
                  <td
                    className={cn(
                      cellClass,
                      "font-mono",
                      row.differs ? "text-primary" : "text-foreground",
                    )}
                  >
                    {row.iso}
                  </td>
                </tr>
              ))}
              <tr className="border-t border-border">
                <th scope="row" className={cn(headClass, "font-mono")}>
                  today() — this host
                </th>
                <td
                  className={cn(
                    cellClass,
                    "font-mono",
                    rows.hostDiffers ? "text-primary" : "text-foreground",
                  )}
                >
                  {rows.host}
                </td>
              </tr>
            </tbody>
          </table>
        </div>
        <p className="flex items-start gap-2 text-xs text-muted-foreground">
          <CalendarClock aria-hidden className="mt-0.5 size-3.5 shrink-0" />
          <span>
            Highlighted rows are on a different calendar date from UTC right now. That is correct,
            not a bug: for roughly two hours either side of midnight UTC the world spans three
            calendar dates, so a &ldquo;today&rdquo; highlight is only meaningful once you say whose
            today you mean.
          </span>
        </p>
      </div>
    </PreviewFrame>
  );
}

/* 3. Month grid inspector ------------------------------------------------------------------------ */

const weekStartOptions: readonly SegmentedOption<"0" | "1" | "6">[] = [
  { value: "0", label: "0 Sun" },
  { value: "1", label: "1 Mon" },
  { value: "6", label: "6 Sat" },
];

/** Keeps a free-typed number input usable: a half-typed or cleared field falls back. */
function clampInt(value: string, fallback: number, min: number, max: number): number {
  const parsed = Number.parseInt(value, 10);
  if (!Number.isFinite(parsed)) return fallback;
  return Math.min(max, Math.max(min, parsed));
}

function MonthGridInspector() {
  const [yearText, setYearText] = useState("2026");
  const [monthText, setMonthText] = useState("12");
  const [weekStart, setWeekStart] = useState<"0" | "1" | "6">("1");
  const [fixedWeeks, setFixedWeeks] = useState(false);

  const year = clampInt(yearText, 2026, 1, 9999);
  const month = clampInt(monthText, 12, 1, 12);
  const weekStartsOn = Number(weekStart) as WeekDay;

  const weeks = getMonthGrid(year, month, { weekStartsOn, fixedWeeks });
  const headers = getWeekdayNames("en-US", "short", weekStartsOn);

  return (
    <PreviewFrame
      title="getMonthGrid"
      description="The weeks × days grid, including the neighbouring days that fill the first and last rows. Pure: the same arguments give the same grid in any time zone."
      meta="date.ts"
      previewClassName="block p-0 sm:p-2"
      controls={
        <>
          <TextInput
            label="Year"
            type="number"
            width="w-20"
            min={1}
            max={9999}
            value={yearText}
            onChange={setYearText}
          />
          <TextInput
            label="Month"
            type="number"
            width="w-16"
            min={1}
            max={12}
            value={monthText}
            onChange={setMonthText}
          />
          <Segmented
            label="weekStartsOn"
            value={weekStart}
            options={weekStartOptions}
            onChange={setWeekStart}
          />
          <Switch label="fixedWeeks" checked={fixedWeeks} onChange={setFixedWeeks} />
        </>
      }
    >
      <div className="w-full space-y-3">
        <div className="w-full overflow-x-auto rounded-lg border border-border">
          <table className="w-full border-collapse text-start">
            <caption className="px-2 py-1 text-start text-xs text-muted-foreground">
              {formatMonthYear({ year, month, day: 1 }, "en-US")}
            </caption>
            <thead>
              <tr className="border-b border-border">
                <th scope="col" className={cn(headClass, "font-mono")} title="ISO week number">
                  wk
                </th>
                {headers.map((name, index) => (
                  <th key={`${name}-${String(index)}`} scope="col" className={headClass}>
                    {name}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {weeks.map((week) => (
                <tr
                  key={`${String(week.isoWeek.year)}-${String(week.isoWeek.week)}`}
                  className="border-t border-border"
                >
                  <th scope="row" className={cn(headClass, "font-mono")}>
                    {week.isoWeek.week}
                  </th>
                  {week.days.map((day) => (
                    <td
                      key={toISODate(day.date)}
                      className={cn(
                        cellClass,
                        "font-mono",
                        day.outsideMonth ? "text-muted-foreground" : "text-foreground",
                      )}
                    >
                      {toISODate(day.date)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="text-xs text-muted-foreground">
          {weeks.length} row{weeks.length === 1 ? "" : "s"}
          {fixedWeeks
            ? " — fixedWeeks pins it to 6 so the grid never changes height while paging."
            : " — without fixedWeeks a month needs 4-6 rows, so the grid height moves as you page."}
        </p>
      </div>
    </PreviewFrame>
  );
}

/* 4. Arithmetic playground ----------------------------------------------------------------------- */

const WEEKDAY_LABELS = [
  "Sunday",
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
] as const;

function ArithmeticPlayground() {
  // 2026-01-31 by default because it is the case that breaks naive month arithmetic.
  const [iso, setIso] = useState("2026-01-31");
  const [weekStart, setWeekStart] = useState<"0" | "1" | "6">("1");
  const weekStartsOn = Number(weekStart) as WeekDay;

  const date = parseISODate(iso);

  return (
    <PreviewFrame
      title="Arithmetic"
      description="Epoch-day maths on a PlainDate: no Date, no time zone, no DST off-by-one. Month and year arithmetic clamps the day to the target month's length."
      meta="date.ts"
      previewClassName="block p-0 sm:p-2"
      controls={
        <>
          <TextInput label="ISO date" value={iso} onChange={setIso} width="w-32" />
          <Segmented
            label="weekStartsOn"
            value={weekStart}
            options={weekStartOptions}
            onChange={setWeekStart}
          />
        </>
      }
    >
      {date === null ? (
        <p className="text-sm text-destructive">
          parseISODate({JSON.stringify(iso)}) returned null — it must be exactly
          &ldquo;YYYY-MM-DD&rdquo; and name a real date (2026-02-30 is rejected, never rolled over
          to 2 March).
        </p>
      ) : (
        <ArithmeticTable date={date} weekStartsOn={weekStartsOn} />
      )}
    </PreviewFrame>
  );
}

function ArithmeticTable({ date, weekStartsOn }: { date: PlainDate; weekStartsOn: WeekDay }) {
  const iso = (value: PlainDate) => <span className="font-mono">{toISODate(value)}</span>;
  const dow = dayOfWeek(date);
  const { week, year: weekYear } = getISOWeek(date);
  const plusMonth = addMonths(date, 1);
  const clamped = plusMonth.day !== date.day;

  return (
    <FactTable
      rows={[
        { label: "addDays(d, -1)", value: iso(addDays(date, -1)) },
        { label: "addDays(d, +1)", value: iso(addDays(date, 1)) },
        { label: "addWeeks(d, -1)", value: iso(addWeeks(date, -1)) },
        { label: "addWeeks(d, +1)", value: iso(addWeeks(date, 1)) },
        { label: "addMonths(d, -1)", value: iso(addMonths(date, -1)) },
        {
          label: "addMonths(d, +1)",
          value: (
            <span className="flex flex-wrap items-baseline gap-x-2">
              {iso(plusMonth)}
              {clamped && (
                // The whole reason addMonths exists: next-month must land in the next month.
                <span className="text-primary">
                  clamped from day {date.day} to {plusMonth.day}
                </span>
              )}
            </span>
          ),
        },
        { label: "addYears(d, -1)", value: iso(addYears(date, -1)) },
        { label: "addYears(d, +1)", value: iso(addYears(date, 1)) },
        {
          label: `startOfWeek(d, ${String(weekStartsOn)})`,
          value: iso(startOfWeek(date, weekStartsOn)),
        },
        {
          label: `endOfWeek(d, ${String(weekStartsOn)})`,
          value: iso(endOfWeek(date, weekStartsOn)),
        },
        { label: "startOfMonth(d)", value: iso(startOfMonth(date)) },
        { label: "endOfMonth(d)", value: iso(endOfMonth(date)) },
        {
          label: "getISOWeek(d)",
          value: (
            <span className="font-mono">
              week {week} of {weekYear}
            </span>
          ),
        },
        {
          label: "dayOfWeek(d)",
          value: `${String(dow)} — ${WEEKDAY_LABELS[dow] ?? "?"}`,
        },
      ]}
    />
  );
}

/* Lab -------------------------------------------------------------------------------------------- */

/**
 * Interactive explorer for the date core (`@/lib/date` + `@/lib/date-locale`).
 *
 * Deliberately imports no calendar UI: these two modules are the layer every calendar family
 * sits on, and the lab's job is to make their behaviour inspectable on its own.
 */
export function DateCoreLab() {
  return (
    <div className="space-y-6">
      <LocaleExplorer />
      <TimeZoneToday />
      <MonthGridInspector />
      <ArithmeticPlayground />
    </div>
  );
}
