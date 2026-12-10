import { useMemo, useState } from "react";
import { BookingCalendar, RangeCalendar } from "@/registry/ui/calendar";
import { DateField } from "@/registry/ui/date-field";
import {
  ANALYTICS_PRESETS,
  BookingSummary,
  DEFAULT_RANGE_PRESETS,
  DateRangePicker,
  DateRangePickerCalendar,
  DateRangePickerContent,
  DateRangePickerField,
  DateRangePickerFooter,
  DateRangePickerPresets,
  DateRangePickerTrigger,
  EMPTY_RANGE,
  bookingConstraints,
  dateRangePickerMeta,
  formatRange,
  useCompareRange,
  type DateRangeValidation,
  type DateRangeValue,
  type EndBeforeStartBehaviour,
} from "@/registry/ui/date-range-picker";
import { addDays, toISODate, today as todayIn, type PlainDate } from "@/lib/date";
import type { RegistryVariant } from "@/registry/types";
import { PreviewFrame } from "@/playground/components/PreviewFrame";
import { Segmented, type SegmentedOption } from "@/playground/components/Segmented";
import { Switch } from "@/playground/components/Switch";
import { usePortalScope } from "@/playground/sections/overlays/portal-scope";
import { DebugValue } from "./DebugValue";

function variantMeta(name: string): RegistryVariant {
  const found = dateRangePickerMeta.variants.find((variant) => variant.name === name);
  if (!found) throw new Error(`date-range-picker meta has no variant "${name}"`);
  return found;
}

const swapOptions: readonly SegmentedOption<EndBeforeStartBehaviour>[] = [
  { value: "error", label: "error" },
  { value: "swap", label: "swap" },
];

function rangeText(value: DateRangeValue): string {
  const start = value.start ? toISODate(value.start) : "null";
  const end = value.end ? toISODate(value.end) : "null";
  return `{ start: ${start}, end: ${end} }`;
}

/* Base ------------------------------------------------------------------------------------- */

export function RangePickerDemo() {
  const meta = variantMeta("default");
  const scope = usePortalScope();
  const [value, setValue] = useState<DateRangeValue>(EMPTY_RANGE);
  const [partial, setPartial] = useState<DateRangeValue>(EMPTY_RANGE);
  const [validation, setValidation] = useState<DateRangeValidation | null>(null);
  const [draft, setDraft] = useState(true);
  const [autoAdvance, setAutoAdvance] = useState(true);
  const [swap, setSwap] = useState<EndBeforeStartBehaviour>("error");
  const [bounded, setBounded] = useState(false);

  const today = todayIn();
  const limits = bounded ? { minRangeLength: 3, maxRangeLength: 14 } : {};

  return (
    <PreviewFrame
      title={meta.title}
      description={meta.description}
      meta="date-range-picker.tsx"
      controls={
        <>
          <Switch label="draft (Apply/Cancel)" checked={draft} onChange={setDraft} />
          <Switch label="autoAdvance" checked={autoAdvance} onChange={setAutoAdvance} />
          <Segmented
            label="End before start"
            value={swap}
            options={swapOptions}
            onChange={setSwap}
          />
          <Switch label="min 3 / max 14 nights" checked={bounded} onChange={setBounded} />
        </>
      }
    >
      <div className="flex flex-col gap-3">
        <p className="text-xs text-muted-foreground">
          <strong>draft defaults to true here</strong>, unlike DatePicker: a range is two
          interactions, and the half-finished state between them is not a value anyone wants
          committed. Turn it off to watch <code className="font-mono">onPartialChange</code> fire
          mid-selection while <code className="font-mono">onValueChange</code> stays quiet.
        </p>
        <DateRangePicker
          locale="en-US"
          value={value}
          onValueChange={setValue}
          onPartialChange={setPartial}
          onValidationChange={setValidation}
          draft={draft}
          autoAdvance={autoAdvance}
          onEndBeforeStart={swap}
          minDate={addDays(today, -365)}
          {...limits}
        >
          <div className="flex items-end gap-2">
            <DateRangePickerField>
              {(props) => <DateField {...props} clearable />}
            </DateRangePickerField>
            <DateRangePickerTrigger />
          </div>
          <DateRangePickerContent {...scope}>
            <div className="flex flex-col gap-3 sm:flex-row">
              <DateRangePickerPresets presets={DEFAULT_RANGE_PRESETS} />
              <DateRangePickerCalendar>
                {(props) => <RangeCalendar {...props} />}
              </DateRangePickerCalendar>
            </div>
            <DateRangePickerFooter />
          </DateRangePickerContent>
        </DateRangePicker>
        <div className="rounded-md border border-border bg-muted/30 p-3">
          <DebugValue label="value (complete only)" value={rangeText(value)} />
          <DebugValue label="partial (every change)" value={rangeText(partial)} />
          <DebugValue label="validation.error" value={validation?.error ?? "null"} />
        </div>
      </div>
    </PreviewFrame>
  );
}

/* Analytics ---------------------------------------------------------------------------------- */

export function AnalyticsRangeDemo() {
  const meta = variantMeta("analytics");
  const scope = usePortalScope();
  const [value, setValue] = useState<DateRangeValue>(EMPTY_RANGE);
  const compare = useCompareRange(value);

  return (
    <PreviewFrame
      title={meta.title}
      description={meta.description}
      meta="analytics-range-picker.tsx"
      controls={
        <Switch
          label="compare to previous period"
          checked={compare.enabled}
          onChange={compare.setEnabled}
        />
      }
    >
      <div className="flex flex-col gap-3">
        <DateRangePicker locale="en-US" value={value} onValueChange={setValue} draft>
          <div className="flex items-end gap-2">
            <DateRangePickerField>{(props) => <DateField {...props} />}</DateRangePickerField>
            <DateRangePickerTrigger />
          </div>
          <DateRangePickerContent {...scope}>
            <div className="flex flex-col gap-3 sm:flex-row">
              <DateRangePickerPresets presets={ANALYTICS_PRESETS} />
              <DateRangePickerCalendar>
                {(props) => <RangeCalendar {...props} />}
              </DateRangePickerCalendar>
            </div>
            <DateRangePickerFooter />
          </DateRangePickerContent>
        </DateRangePicker>
        <div className="rounded-md border border-border bg-muted/30 p-3">
          <DebugValue label="range" value={rangeText(value)} />
          <DebugValue
            label="compare to"
            value={compare.range ? rangeText(compare.range) : "off"}
          />
        </div>
      </div>
    </PreviewFrame>
  );
}

/* Booking ------------------------------------------------------------------------------------- */

export function BookingRangeDemo() {
  const meta = variantMeta("booking");
  const scope = usePortalScope();
  const [value, setValue] = useState<DateRangeValue>(EMPTY_RANGE);

  const today = todayIn();
  // The same unavailable-day rule as the Day 12 booking calendar: every 9th and 10th is taken.
  const isDateUnavailable = useMemo(
    () => (date: PlainDate) => date.day === 9 || date.day === 10,
    [],
  );
  const constraints = bookingConstraints(2, 14);

  return (
    <PreviewFrame
      title={meta.title}
      description={meta.description}
      meta="booking-range-picker.tsx"
    >
      <div className="flex flex-col gap-3">
        <p className="text-xs text-muted-foreground">
          Minimum 2 nights, maximum 14, and a range may not contain an unavailable night — the
          9th and 10th of every month are booked.
        </p>
        <DateRangePicker
          locale="en-US"
          value={value}
          onValueChange={setValue}
          minDate={today}
          isDateUnavailable={isDateUnavailable}
          {...constraints}
          draft
        >
          <div className="flex items-end gap-2">
            <DateRangePickerField>{(props) => <DateField {...props} />}</DateRangePickerField>
            <DateRangePickerTrigger />
          </div>
          <DateRangePickerContent {...scope}>
            <DateRangePickerCalendar>
              {(props) => <BookingCalendar {...props} />}
            </DateRangePickerCalendar>
            <BookingSummary range={value} nightlyRate={120} currency="GBP" locale="en-GB" />
            <DateRangePickerFooter />
          </DateRangePickerContent>
        </DateRangePicker>
        <DebugValue label="range" value={rangeText(value)} />
      </div>
    </PreviewFrame>
  );
}

/* Single-button range -------------------------------------------------------------------------- */

export function SingleButtonRangeDemo() {
  const scope = usePortalScope();
  const [value, setValue] = useState<DateRangeValue>(EMPTY_RANGE);

  // The trigger formats the range itself; this is only for the debug line below.
  const label =
    value.start && value.end ? formatRange(value.start, value.end, "en-US") : "Select dates";

  return (
    <PreviewFrame
      title="Single-button range"
      description="No fields: one button showing the range through Intl.DateTimeFormat#formatRange, which collapses a shared month or year ('8 – 12 Dec 2026')."
      meta="date-range-picker.tsx"
    >
      <div className="flex flex-col gap-3">
        <DateRangePicker locale="en-US" value={value} onValueChange={setValue} draft>
          <DateRangePickerTrigger showLabel placeholder="Select dates" />
          <DateRangePickerContent {...scope}>
            <DateRangePickerCalendar>
              {(props) => <RangeCalendar {...props} />}
            </DateRangePickerCalendar>
            <DateRangePickerFooter />
          </DateRangePickerContent>
        </DateRangePicker>
        <DebugValue label="formatRange" value={label} />
        <DebugValue label="range" value={rangeText(value)} />
      </div>
    </PreviewFrame>
  );
}
