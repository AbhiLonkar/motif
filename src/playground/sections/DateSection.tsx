import { useMemo, useState } from "react";
import {
  BookingCalendar,
  Calendar,
  EventCalendar,
  MiniCalendar,
  MultipleCalendar,
  RangeCalendar,
  calendarMeta,
  nightsInRange,
  type CalendarRange,
} from "@/registry/ui/calendar";
import {
  addDays,
  addMonths,
  isEqual,
  parseISODate,
  startOfMonth,
  toISODate,
  today as todayIn,
  type PlainDate,
  type WeekDay,
} from "@/lib/date";
import type { RegistryVariant } from "@/registry/types";
import { KeyboardMap } from "@/playground/components/KeyboardMap";
import { PreviewFrame } from "@/playground/components/PreviewFrame";
import { RenderProbe } from "@/playground/components/RenderProbe";
import { Segmented, type SegmentedOption } from "@/playground/components/Segmented";
import { Switch } from "@/playground/components/Switch";
import { usePlaygroundSettings } from "@/playground/lib/settings";
import { SectionHeader } from "./SectionHeader";
import { DateCoreLab } from "./date/DateCoreLab";
import { DebugValue } from "./date/DebugValue";
import {
  DateFieldKeyboardMap,
  DateFieldLab,
  MobileKeyboardNotes,
  TypingScripts,
} from "./date/DateFieldLab";
import {
  BirthdayDatePickerDemo,
  ClassicDatePickerDemo,
  DatePickerKeyboardMap,
  NativeDatePickerDemo,
  PresetsDatePickerDemo,
} from "./date/DatePickerLab";
import {
  AnalyticsRangeDemo,
  BookingRangeDemo,
  RangePickerDemo,
  SingleButtonRangeDemo,
} from "./date/DateRangePickerLab";
import {
  DateFormLab,
  LocaleProviderLab,
  PickerNestingLab,
} from "./date/DateIntegrationLabs";
import { DstLab } from "./date/DstLab";
import { TimeFieldKeyboardMap, TimeLab, TimeRangeLab } from "./date/TimeLab";
import {
  BookingSlotsDemo,
  TimePickerKeyboardMap,
  TimePickerLab,
  TimePickerVariantsDemo,
} from "./date/TimePickerLab";
import {
  RelativeTimeDemo,
  TimeZoneSearchExamples,
  TimeZoneSelectLab,
  WorldClockDemo,
} from "./date/TimeZoneLab";
import { MeetingSchedulerDemo, OrganiserVersusViewerDemo } from "./date/MeetingLab";
import { dateFieldsMetas } from "./date/date-metas";
import { makeLoadBookingMonth, makeLoadEventMonth } from "./date/calendar-mocks";

function variantMeta(name: string): RegistryVariant {
  const found = calendarMeta.variants.find((variant) => variant.name === name);
  if (!found) throw new Error(`calendar meta has no variant "${name}"`);
  return found;
}

const LOCALES = [
  "en-US",
  "en-GB",
  "de-DE",
  "fr-FR",
  "ar-EG",
  "he-IL",
  "ja-JP",
  "hi-IN",
] as const;
type Locale = (typeof LOCALES)[number];

const localeOptions: readonly SegmentedOption<Locale>[] = LOCALES.map((locale) => ({
  value: locale,
  label: locale,
}));

/** Segmented is string-keyed, so the numeric choices travel as strings and are parsed back. */
const weekStartOptions: readonly SegmentedOption<string>[] = [
  { value: "locale", label: "locale" },
  { value: "0", label: "Sun" },
  { value: "1", label: "Mon" },
  { value: "6", label: "Sat" },
];

const monthCountOptions: readonly SegmentedOption<string>[] = [
  { value: "1", label: "1" },
  { value: "2", label: "2" },
  { value: "3", label: "3" },
];

const BINDINGS = [
  { keys: ["←", "→"], action: "Previous / next day (flipped in RTL)" },
  { keys: ["↑", "↓"], action: "Same weekday, previous / next week" },
  { keys: ["Home", "End"], action: "First / last day of the week (locale-aware)" },
  { keys: ["PageUp", "PageDown"], action: "Previous / next month, clamping the day" },
  { keys: ["Shift", "PageUp"], action: "Previous year" },
  { keys: ["Shift", "PageDown"], action: "Next year" },
  { keys: ["Enter"], action: "Select the focused day (also Space)" },
  { keys: ["Tab"], action: "Header controls → the one tabbable day → whatever follows" },
  { keys: ["Esc"], action: "In the month / year view: go up one level, without closing a parent overlay" },
];

/** Shared controls so every demo honours the locale and week-start pickers. */
interface SharedOptions {
  locale: Locale;
  weekStartsOn: WeekDay | undefined;
  numberOfMonths: number;
  fixedWeeks: boolean;
  showOutsideDays: boolean;
  showWeekNumbers: boolean;
}

function useSharedControls() {
  const [locale, setLocale] = useState<Locale>("en-US");
  const [weekStart, setWeekStart] = useState("locale");
  const [monthCount, setMonthCount] = useState("1");
  const [fixedWeeks, setFixedWeeks] = useState(true);
  const [showOutsideDays, setShowOutsideDays] = useState(true);
  const [showWeekNumbers, setShowWeekNumbers] = useState(false);

  const numberOfMonths = Number(monthCount);
  const options: SharedOptions = {
    locale,
    weekStartsOn: weekStart === "locale" ? undefined : (Number(weekStart) as WeekDay),
    numberOfMonths,
    fixedWeeks,
    showOutsideDays,
    showWeekNumbers,
  };

  const controls = (
    <>
      <Segmented label="Locale" value={locale} options={localeOptions} onChange={setLocale} />
      <Segmented
        label="Week start"
        value={weekStart}
        options={weekStartOptions}
        onChange={setWeekStart}
      />
      <Segmented
        label="Months"
        value={monthCount}
        options={monthCountOptions}
        onChange={setMonthCount}
      />
      <Switch label="fixedWeeks" checked={fixedWeeks} onChange={setFixedWeeks} />
      <Switch label="outside days" checked={showOutsideDays} onChange={setShowOutsideDays} />
      <Switch label="week numbers" checked={showWeekNumbers} onChange={setShowWeekNumbers} />
    </>
  );

  return { options, controls };
}

/* Base -------------------------------------------------------------------------------------- */

function BaseDemo() {
  const meta = variantMeta("default");
  const { options, controls } = useSharedControls();
  const [value, setValue] = useState<PlainDate | null>(null);
  const [disabled, setDisabled] = useState(false);
  const [noWeekends, setNoWeekends] = useState(false);
  const [bounded, setBounded] = useState(false);

  const today = useMemo(() => todayIn(), []);
  const bounds = bounded
    ? { minDate: addDays(today, -10), maxDate: addDays(today, 20) }
    : {};

  return (
    <PreviewFrame
      title={meta.title}
      description={meta.description}
      meta="calendar.tsx"
      controls={
        <>
          {controls}
          <Switch label="no weekends" checked={noWeekends} onChange={setNoWeekends} />
          <Switch label="min/max (±10/20d)" checked={bounded} onChange={setBounded} />
          <Switch label="disabled" checked={disabled} onChange={setDisabled} />
        </>
      }
      customize={
        <Calendar
          {...options}
          numberOfMonths={1}
          className="[--calendar-day-size:3rem] [--calendar-font-size:1rem]"
          aria-label="Customized"
        />
      }
      customizeLabel="[--calendar-day-size:3rem] [--calendar-font-size:1rem]"
    >
      <div className="flex flex-col gap-3">
        <RenderProbe label="calendar">
          <Calendar
            {...options}
            {...bounds}
            value={value}
            onValueChange={setValue}
            disabled={disabled}
            disabledDaysOfWeek={noWeekends ? [0, 6] : undefined}
            aria-label="Pick a date"
          />
        </RenderProbe>
        <DebugValue label="value" value={value ? toISODate(value) : "null"} />
      </div>
    </PreviewFrame>
  );
}

/* Range + presets --------------------------------------------------------------------------- */

function RangeDemo() {
  const meta = variantMeta("range");
  const { options, controls } = useSharedControls();
  const [value, setValue] = useState<CalendarRange | null>(null);

  return (
    <PreviewFrame
      title={meta.title}
      description={meta.description}
      meta="range-calendar.tsx"
      controls={controls}
    >
      <div className="flex flex-col gap-3">
        <RangeCalendar
          {...options}
          numberOfMonths={Math.max(2, options.numberOfMonths)}
          value={value}
          onValueChange={setValue}
        />
        <DebugValue
          label="value"
          value={
            value
              ? `{ start: ${toISODate(value.start)}, end: ${value.end ? toISODate(value.end) : "null"} }`
              : "null"
          }
        />
      </div>
    </PreviewFrame>
  );
}

/* Booking ------------------------------------------------------------------------------------ */

function BookingDemo() {
  const meta = variantMeta("booking");
  const { options, controls } = useSharedControls();
  const { slowNetwork, failNetwork } = usePlaygroundSettings();
  const [value, setValue] = useState<CalendarRange | null>(null);
  const [minNights, setMinNights] = useState(2);

  // Rebuilt when the toggles change so the new flags take effect at once.
  const loadMonth = useMemo(
    () => makeLoadBookingMonth({ slow: slowNetwork, fail: failNetwork }),
    [slowNetwork, failNetwork],
  );

  return (
    <PreviewFrame
      title={meta.title}
      description={meta.description}
      meta="booking-calendar.tsx"
      controls={
        <>
          {controls}
          <Segmented
            label="Min nights"
            value={String(minNights)}
            options={[
              { value: "1", label: "1" },
              { value: "2", label: "2" },
              { value: "5", label: "5" },
            ]}
            onChange={(next) => setMinNights(Number(next))}
          />
        </>
      }
    >
      <div className="flex flex-col gap-3">
        <BookingCalendar
          key={`${slowNetwork}-${failNetwork}`}
          locale={options.locale}
          weekStartsOn={options.weekStartsOn}
          numberOfMonths={Math.max(2, options.numberOfMonths)}
          fixedWeeks={options.fixedWeeks}
          showWeekNumbers={options.showWeekNumbers}
          loadMonth={loadMonth}
          minNights={minNights}
          value={value}
          onValueChange={setValue}
        />
        <DebugValue
          label="nights"
          value={`${nightsInRange(value)} (min ${minNights})`}
        />
        <p className="text-xs text-muted-foreground">
          Prices and booked nights load per month and are cached; the neighbouring months are
          prefetched. Page quickly with the arrows to check that a slow response for a month you
          have left never paints. Turn on <strong>Slow network</strong> and{" "}
          <strong>Fail requests</strong> in the header to see the shimmer and the retry.
        </p>
      </div>
    </PreviewFrame>
  );
}

/* Events -------------------------------------------------------------------------------------- */

function EventDemo() {
  const meta = variantMeta("event");
  const { options, controls } = useSharedControls();
  const { slowNetwork, failNetwork } = usePlaygroundSettings();
  const loadMonth = useMemo(
    () => makeLoadEventMonth({ slow: slowNetwork, fail: failNetwork }),
    [slowNetwork, failNetwork],
  );

  return (
    <PreviewFrame
      title={meta.title}
      description={meta.description}
      meta="event-calendar.tsx"
      controls={controls}
    >
      <EventCalendar
        key={`${slowNetwork}-${failNetwork}`}
        locale={options.locale}
        weekStartsOn={options.weekStartsOn}
        fixedWeeks={options.fixedWeeks}
        showWeekNumbers={options.showWeekNumbers}
        loadMonth={loadMonth}
      />
    </PreviewFrame>
  );
}

/* Multiple -------------------------------------------------------------------------------------- */

function MultipleDemo() {
  const meta = variantMeta("multiple");
  const { options, controls } = useSharedControls();
  const [value, setValue] = useState<PlainDate[]>([]);

  return (
    <PreviewFrame
      title={meta.title}
      description={meta.description}
      meta="multiple-calendar.tsx"
      controls={controls}
    >
      <div className="flex flex-col gap-3">
        <MultipleCalendar {...options} max={5} value={value} onValueChange={setValue} />
        <DebugValue label="value" value={`[${value.map(toISODate).join(", ")}]`} />
      </div>
    </PreviewFrame>
  );
}

/* Mini -------------------------------------------------------------------------------------- */

function MiniDemo() {
  const meta = variantMeta("mini");
  const { options, controls } = useSharedControls();
  return (
    <PreviewFrame
      title={meta.title}
      description={meta.description}
      meta="mini-calendar.tsx"
      controls={controls}
    >
      <div className="w-full max-w-60 rounded-lg border border-border bg-card p-3">
        <MiniCalendar {...options} numberOfMonths={1} aria-label="Mini" />
      </div>
    </PreviewFrame>
  );
}

/* Time zone lab -------------------------------------------------------------------------------- */

const ZONES = [
  "Pacific/Kiritimati",
  "Asia/Tokyo",
  "Europe/London",
  "UTC",
  "America/New_York",
  "Pacific/Pago_Pago",
] as const;

function TimeZoneLab() {
  const [zone, setZone] = useState<string>("UTC");
  return (
    <PreviewFrame
      title="Lab: which day is “today”?"
      description="“Today” is a question about a time zone, not an absolute. Near midnight UTC these calendars legitimately highlight different days — which is why today(timeZone) takes an explicit zone."
      meta="calendar.tsx (timeZone)"
      controls={
        <Segmented
          label="Zone"
          value={zone}
          options={ZONES.map((value) => ({ value, label: value.split("/").at(-1) ?? value }))}
          onChange={setZone}
        />
      }
    >
      <div className="flex flex-col gap-3">
        <MiniCalendar locale="en-US" timeZone={zone} aria-label={`Today in ${zone}`} />
        <DebugValue label={`today(${zone})`} value={toISODate(todayIn(zone))} />
        <DebugValue label="today() [host]" value={toISODate(todayIn())} />
      </div>
    </PreviewFrame>
  );
}

/* Form lab -------------------------------------------------------------------------------- */

function FormLab() {
  const [submitted, setSubmitted] = useState<string | null>(null);
  return (
    <PreviewFrame
      title="Lab: FormData output"
      description="Hidden inputs carry ISO values, so a plain <form> works with no JavaScript glue: one input for single, one per value for multiple, and name[start] / name[end] for a range."
      meta="calendar.tsx (name)"
    >
      <form
        className="flex w-full flex-col gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          const data = new FormData(event.currentTarget);
          setSubmitted(JSON.stringify([...data.entries()]));
        }}
      >
        <div className="flex flex-wrap items-start gap-6">
          <label className="flex flex-col gap-2 text-sm">
            <span className="font-medium">Single (name=&quot;due&quot;)</span>
            <MiniCalendar locale="en-US" name="due" aria-label="Due date" />
          </label>
          <label className="flex flex-col gap-2 text-sm">
            <span className="font-medium">Range (name=&quot;stay&quot;)</span>
            <MiniCalendar locale="en-US" mode="range" name="stay" aria-label="Stay" />
          </label>
        </div>
        <button
          type="submit"
          className="w-fit rounded-md bg-primary px-3 py-2 text-sm font-medium text-primary-foreground"
        >
          Submit
        </button>
        {submitted && (
          <pre className="overflow-x-auto rounded-md bg-muted p-2 text-xs">{submitted}</pre>
        )}
      </form>
    </PreviewFrame>
  );
}

/* Controlled month lab ------------------------------------------------------------------------ */

function ControlledMonthLab() {
  const today = useMemo(() => todayIn(), []);
  const [month, setMonth] = useState<PlainDate>(() => startOfMonth(today));
  const [value, setValue] = useState<PlainDate | null>(null);
  const [isoInput, setIsoInput] = useState("");

  const parsed = parseISODate(isoInput);

  return (
    <PreviewFrame
      title="Lab: the visible month is controlled separately from the value"
      description="Jumping the view somewhere does not change the selection, and selecting does not move the view. This is what a DatePicker will need on Day 13."
      meta="calendar.tsx (month / onMonthChange)"
    >
      <div className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setMonth(addMonths(month, -6))}
            className="rounded-md border border-border px-2 py-1 text-xs"
          >
            −6 months
          </button>
          <button
            type="button"
            onClick={() => setMonth(startOfMonth(today))}
            className="rounded-md border border-border px-2 py-1 text-xs"
          >
            Back to today
          </button>
          <button
            type="button"
            onClick={() => setMonth(addMonths(month, 6))}
            className="rounded-md border border-border px-2 py-1 text-xs"
          >
            +6 months
          </button>
          <label className="flex items-center gap-2 text-xs">
            Go to ISO date
            <input
              value={isoInput}
              onChange={(event) => setIsoInput(event.target.value)}
              placeholder="2027-03-15"
              className="w-28 rounded-md border border-border bg-background px-2 py-1 font-mono"
            />
          </label>
          <button
            type="button"
            disabled={!parsed}
            onClick={() => {
              if (parsed) setMonth(startOfMonth(parsed));
            }}
            className="rounded-md border border-border px-2 py-1 text-xs disabled:opacity-40"
          >
            Go
          </button>
          {isoInput !== "" && !parsed && (
            <span className="text-xs text-destructive">Not a valid ISO date</span>
          )}
        </div>
        <Calendar
          locale="en-US"
          month={month}
          onMonthChange={setMonth}
          value={value}
          onValueChange={setValue}
          aria-label="Controlled month"
        />
        <DebugValue label="month" value={`${month.year}-${String(month.month).padStart(2, "0")}`} />
        <DebugValue label="value" value={value ? toISODate(value) : "null"} />
        <DebugValue
          label="value is in the visible month"
          value={String(value !== null && isEqual(startOfMonth(value), month))}
        />
      </div>
    </PreviewFrame>
  );
}

/* Section ------------------------------------------------------------------------------------ */

export function DateSection() {
  return (
    <section className="space-y-6">
      <SectionHeader
        id="date"
        title="Date & Time"
        description="The calendar model and grid, the segmented field built on it, and the two pickers that combine them."
        count={dateFieldsMetas.reduce((total, meta) => total + meta.variants.length, 0)}
      />

      <h3 className="text-sm font-semibold text-muted-foreground">Calendar</h3>
      <KeyboardMap
        title="Calendar"
        source="https://www.w3.org/WAI/ARIA/apg/patterns/dialog-modal/examples/datepicker-dialog/"
        bindings={BINDINGS}
      />
      <BaseDemo />
      <RangeDemo />
      <BookingDemo />
      <EventDemo />
      <MultipleDemo />
      <MiniDemo />
      <TimeZoneLab />
      <ControlledMonthLab />
      <FormLab />
      <DateCoreLab />

      <h3 className="text-sm font-semibold text-muted-foreground">DateField</h3>
      <DateFieldKeyboardMap />
      <DateFieldLab />
      <TypingScripts />
      <MobileKeyboardNotes />

      <h3 className="text-sm font-semibold text-muted-foreground">DatePicker</h3>
      <DatePickerKeyboardMap />
      <ClassicDatePickerDemo />
      <PresetsDatePickerDemo />
      <BirthdayDatePickerDemo />
      <NativeDatePickerDemo />

      <h3 className="text-sm font-semibold text-muted-foreground">DateRangePicker</h3>
      <RangePickerDemo />
      <AnalyticsRangeDemo />
      <BookingRangeDemo />
      <SingleButtonRangeDemo />

      <h3 className="text-sm font-semibold text-muted-foreground">Time</h3>
      {TimeFieldKeyboardMap}
      <TimeLab />
      <TimeRangeLab />

      <h3 className="text-sm font-semibold text-muted-foreground">TimePicker</h3>
      {TimePickerKeyboardMap}
      <TimePickerLab />
      <BookingSlotsDemo />
      <TimePickerVariantsDemo />

      <h3 className="text-sm font-semibold text-muted-foreground">
        Time zones and DST
      </h3>
      <DstLab />
      <TimeZoneSelectLab />
      {TimeZoneSearchExamples}
      <WorldClockDemo />
      <RelativeTimeDemo />

      <h3 className="text-sm font-semibold text-muted-foreground">
        Scheduling across zones
      </h3>
      <MeetingSchedulerDemo />
      <OrganiserVersusViewerDemo />

      <h3 className="text-sm font-semibold text-muted-foreground">
        Locale, nesting and forms
      </h3>
      <LocaleProviderLab />
      <PickerNestingLab />
      <DateFormLab />
    </section>
  );
}
