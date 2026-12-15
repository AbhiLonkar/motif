import { useState } from "react";
import { TimeField, type TimeFieldValidation } from "@/registry/ui/time-field";
import { TimeRangePicker, type TimeRangeValue } from "@/registry/ui/time-range-picker";
import { LocaleProvider } from "@/lib/locale";
import { plainTime, toISOTime, type PlainTime } from "@/lib/datetime";
import {
  displayHour,
  formatTime,
  getDayPeriodNames,
  getHourCycle,
  storedHour,
} from "@/lib/time-locale";
import { PreviewFrame } from "@/playground/components/PreviewFrame";
import { RenderProbe } from "@/playground/components/RenderProbe";
import { Segmented, type SegmentedOption } from "@/playground/components/Segmented";
import { Switch } from "@/playground/components/Switch";
import { KeyboardMap } from "@/playground/components/KeyboardMap";
import { DebugValue } from "./DebugValue";

/** The locales whose clocks differ in ways that break a hard-coded format. */
const LOCALES: SegmentedOption<string>[] = [
  { value: "en-US", label: "en-US" },
  { value: "en-GB", label: "en-GB" },
  { value: "de-DE", label: "de-DE" },
  { value: "ja-JP", label: "ja-JP" },
  { value: "ko-KR", label: "ko-KR" },
  { value: "ar-EG", label: "ar-EG" },
  { value: "hi-IN", label: "hi-IN" },
];

const STEPS: SegmentedOption<string>[] = [
  { value: "1", label: "1 min" },
  { value: "5", label: "5 min" },
  { value: "15", label: "15 min" },
  { value: "30", label: "30 min" },
];

export const TimeFieldKeyboardMap = (
  <KeyboardMap
    title="TimeField"
    bindings={[
      { keys: ["0", "–", "9"], action: "Fill the focused segment; advance once no further digit could be valid" },
      { keys: ["a", "p"], action: "Set AM / PM (plus the locale's own first letters)" },
      { keys: ["ArrowUp"], action: "Step the segment up, wrapping within it" },
      { keys: ["ArrowDown"], action: "Step down, wrapping" },
      { keys: ["ArrowLeft"], action: "Previous segment (flipped in RTL)" },
      { keys: ["ArrowRight"], action: "Next segment (flipped in RTL)" },
      { keys: ["PageUp"], action: "Larger step (6 hours, 15 minutes)" },
      { keys: ["PageDown"], action: "Larger step down" },
      { keys: ["Home"], action: "The segment's minimum" },
      { keys: ["End"], action: "The segment's maximum" },
      { keys: ["Backspace"], action: "Drop the last digit, then walk back a segment" },
      { keys: ["Delete"], action: "Clear the segment" },
      { keys: ["Tab"], action: "Leave the whole field — a time is ONE tab stop" },
    ]}
  />
);

/**
 * The time lab: one field, every clock.
 *
 * The point of the locale switcher is that nothing in `TimeField` knows what "9:00 AM" looks
 * like. The segment order, the separators, the AM/PM text and whether there is an AM/PM segment
 * at all come from `Intl` — so ko-KR putting the day period FIRST, and ar-EG using Arabic-Indic
 * digits, are not special cases anywhere in the code.
 */
export function TimeLab() {
  const [locale, setLocale] = useState("en-US");
  const [step, setStep] = useState("15");
  const [carry, setCarry] = useState(false);
  const [bounded, setBounded] = useState(false);
  const [value, setValue] = useState<PlainTime | null>(plainTime(9, 30));
  const [validation, setValidation] = useState<TimeFieldValidation | null>(null);

  const hourCycle = getHourCycle(locale);
  const periods = getDayPeriodNames(locale);

  return (
    <PreviewFrame
      title="Time lab"
      description="One TimeField under every clock. Order, separators and AM/PM come from Intl, never from a format string."
      controls={
        <>
          <Segmented label="Locale" options={LOCALES} value={locale} onChange={setLocale} />
          <Segmented label="Step" options={STEPS} value={step} onChange={setStep} />
          <Switch label="Minute wrap carries" checked={carry} onChange={setCarry} />
          <Switch label="09:00–17:00 only" checked={bounded} onChange={setBounded} />
        </>
      }
      meta="src/registry/ui/time-field/time-field.tsx"
    >
      <div className="flex w-full flex-col gap-4">
        <LocaleProvider locale={locale}>
          <RenderProbe label="TimeField">
            <TimeField
              value={value}
              onValueChange={setValue}
              onValidationChange={setValidation}
              step={Number(step)}
              carry={carry}
              clearable
              minTime={bounded ? plainTime(9, 0) : undefined}
              maxTime={bounded ? plainTime(17, 0) : undefined}
              name="time"
            />
          </RenderProbe>
        </LocaleProvider>

        <div className="rounded-md border border-border p-3">
          <h4 className="mb-2 text-sm font-medium">Value</h4>
          <DebugValue label="PlainTime" value={value ? JSON.stringify(value) : "null"} />
          <DebugValue label="ISO (submitted)" value={value ? toISOTime(value) : "(empty)"} />
          <DebugValue
            label="Formatted"
            value={value ? formatTime(value, { locale }) : "(empty)"}
          />
          <DebugValue label="Hour cycle" value={hourCycle} />
          <DebugValue label="Day periods" value={`${periods.am} / ${periods.pm}`} />
          <DebugValue label="Error" value={validation?.error ?? "none"} />
        </div>

        <TwelveHourEdgeCases locale={locale} />
      </div>
    </PreviewFrame>
  );
}

/**
 * The 12 AM / 12 PM table.
 *
 * This is the single most commonly wrong thing in a hand-rolled time input, and it is wrong in
 * both directions at once: midnight is 12 **AM** (hour 0) and noon is 12 **PM** (hour 12), so the
 * same two digits mean two different hours depending on a separate segment. The table renders the
 * round trip for every boundary hour, so a regression is visible rather than theoretical.
 */
function TwelveHourEdgeCases({ locale }: { locale: string }) {
  const hourCycle = getHourCycle(locale);
  const rows = [0, 1, 11, 12, 13, 23];

  return (
    <div className="rounded-md border border-border p-3">
      <h4 className="mb-1 text-sm font-medium">12 AM / 12 PM round trip</h4>
      <p className="mb-2 text-xs text-muted-foreground">
        Midnight is 12 AM (hour 0) and noon is 12 PM (hour 12): the same digits, different hours.
        Every row must come back to the hour it started from.
      </p>
      <table className="w-full text-left font-mono text-xs tabular-nums">
        <thead className="text-muted-foreground">
          <tr>
            <th scope="col" className="pe-3 font-medium">Stored</th>
            <th scope="col" className="pe-3 font-medium">Shown</th>
            <th scope="col" className="pe-3 font-medium">Period</th>
            <th scope="col" className="pe-3 font-medium">Back</th>
            <th scope="col" className="font-medium">Formatted</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((hour) => {
            const shown = displayHour(hour, hourCycle);
            const period = hour >= 12 ? 1 : 0;
            const back = storedHour(shown, hourCycle, period);
            const ok = back === hour;
            return (
              <tr key={hour} data-ok={ok ? "" : undefined}>
                <td className="pe-3">{String(hour).padStart(2, "0")}</td>
                <td className="pe-3">{shown}</td>
                <td className="pe-3">{period === 0 ? "AM" : "PM"}</td>
                <td className={`pe-3 ${ok ? "text-success" : "text-destructive"}`}>
                  {String(back).padStart(2, "0")}
                </td>
                <td className="text-muted-foreground">
                  {formatTime(plainTime(hour, 0), { locale })}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

/** The range picker, wired to a real TimeField — the render prop the family documents. */
export function TimeRangeLab() {
  const [overnight, setOvernight] = useState(true);
  const [range, setRange] = useState<TimeRangeValue>({
    start: plainTime(22, 0),
    end: plainTime(2, 0),
  });

  return (
    <PreviewFrame
      title="Time range"
      description="Start and end with order, duration and the overnight rule. 22:00 to 02:00 is four hours, not minus twenty."
      controls={<Switch label="Allow overnight" checked={overnight} onChange={setOvernight} />}
      meta="src/registry/ui/time-range-picker/time-range-picker.tsx"
    >
      <div className="flex w-full flex-col gap-4">
        <TimeRangePicker
          value={range}
          onValueChange={setRange}
          allowOvernight={overnight}
          name="shift"
          renderField={(props) => (
            <TimeField
              value={props.value}
              onValueChange={props.onValueChange}
              aria-label={props["aria-label"]}
              granularity={props.granularity}
              hourCycle={props.hourCycle}
              locale={props.locale}
              step={props.step}
              disabled={props.disabled}
              readOnly={props.readOnly}
              required={props.required}
              invalid={props.invalid}
            />
          )}
        />

        <div className="rounded-md border border-border p-3">
          <h4 className="mb-2 text-sm font-medium">Submitted</h4>
          <DebugValue label="shift.start" value={range.start ? toISOTime(range.start) : "(empty)"} />
          <DebugValue label="shift.end" value={range.end ? toISOTime(range.end) : "(empty)"} />
        </div>
      </div>
    </PreviewFrame>
  );
}
