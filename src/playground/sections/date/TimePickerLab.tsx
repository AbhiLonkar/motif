import {
  useCallback,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { TimeField } from "@/registry/ui/time-field";
import {
  BookingTimePicker,
  CompactTimePicker,
  DurationTimePicker,
  ListTimePicker,
  TimePicker,
  TimePickerColumns,
  TimePickerContent,
  TimePickerField,
  TimePickerFooter,
  TimePickerList,
  TimePickerTrigger,
  WheelTimePicker,
  formatSpan,
  type LoadTimeSlots,
  type TimePickerPanel,
  type TimeSlot,
} from "@/registry/ui/time-picker";
import { plainTime, toISOTime, type PlainTime, type TimeGranularity } from "@/lib/datetime";
import { KeyboardMap } from "@/playground/components/KeyboardMap";
import { PreviewFrame } from "@/playground/components/PreviewFrame";
import { Segmented, type SegmentedOption } from "@/playground/components/Segmented";
import { Switch } from "@/playground/components/Switch";
import { SLOW_NETWORK_MS } from "@/playground/lib/mock";
import { usePlaygroundSettings } from "@/playground/lib/settings";
import { usePortalScope } from "@/playground/sections/overlays/portal-scope";
import { DebugValue } from "./DebugValue";

/* -------------------------------------------------------------------------------------------------
 * Keyboard map
 * -----------------------------------------------------------------------------------------------*/

export const TimePickerKeyboardMap = (
  <KeyboardMap
    title="TimePicker"
    source="https://www.w3.org/WAI/ARIA/apg/patterns/combobox/examples/combobox-select-only/"
    bindings={[
      {
        keys: ["Enter"],
        action: "On the clock button: open the dialog. DOM focus goes to the list, not to an option",
      },
      { keys: ["ArrowDown"], action: "Move the highlight down one slot (clamped, never looping)" },
      { keys: ["ArrowUp"], action: "Move the highlight up one slot (clamped at the first)" },
      { keys: ["Home"], action: "The first offered slot" },
      { keys: ["End"], action: "The last offered slot" },
      { keys: ["PageDown"], action: "Five slots down" },
      { keys: ["PageUp"], action: "Five slots up" },
      {
        keys: ["0", "–", "9"],
        action: 'Typeahead on the 24-hour hour: "9" → 9:00, "14" → 2 PM (500 ms buffer)',
      },
      { keys: ["Enter", "Space"], action: "Select the highlighted slot (disabled slots never activate)" },
      { keys: ["Esc"], action: "Close, return focus to the trigger — in draft mode also revert" },
      { keys: ["Tab"], action: "Columns panel: move between the hour / minute / AM-PM wheels" },
    ]}
  />
);

/* -------------------------------------------------------------------------------------------------
 * The lab
 * -----------------------------------------------------------------------------------------------*/

const panelOptions: readonly SegmentedOption<TimePickerPanel>[] = [
  { value: "list", label: "list" },
  { value: "columns", label: "columns" },
];

const hourCycleOptions: readonly SegmentedOption<"h12" | "h23">[] = [
  { value: "h12", label: "h12" },
  { value: "h23", label: "h23" },
];

const stepOptions: readonly SegmentedOption<string>[] = [
  { value: "15", label: "15 min" },
  { value: "30", label: "30 min" },
  { value: "60", label: "60 min" },
];

const granularityOptions: readonly SegmentedOption<Extract<TimeGranularity, "minute" | "second">>[] =
  [
    { value: "minute", label: "minute" },
    { value: "second", label: "second" },
  ];

/**
 * The time picker lab: one picker, every surface.
 *
 * The list and the columns are the same state and the same value — only the panel changes — so
 * flipping between them is the quickest way to see that the footer, the draft transaction and the
 * field all behave identically whichever surface produced the time.
 */
export function TimePickerLab() {
  const scope = usePortalScope();
  const formRef = useRef<HTMLFormElement>(null);

  const [panel, setPanel] = useState<TimePickerPanel>("list");
  const [hourCycle, setHourCycle] = useState<"h12" | "h23">("h12");
  const [step, setStep] = useState("15");
  const [granularity, setGranularity] =
    useState<Extract<TimeGranularity, "minute" | "second">>("minute");
  const [draft, setDraft] = useState(false);
  const [disabled, setDisabled] = useState(false);
  const [value, setValue] = useState<PlainTime | null>(plainTime(9, 30));

  // Read from the real <form> rather than recomputed, so the readout is what FormData actually
  // carries: the hidden input's string, not a parallel formatting of the state. A layout effect,
  // because the hidden input only exists after the picker has rendered.
  const [submitted, setSubmitted] = useState("");
  useLayoutEffect(() => {
    const form = formRef.current;
    if (!form) return;
    const entry = new FormData(form).get("time");
    setSubmitted(typeof entry === "string" ? entry : "");
  }, [value, granularity, disabled]);

  return (
    <PreviewFrame
      title="Time picker lab"
      description="A segmented field plus a clock button opening a list of slots or a set of wheels. Same state, two surfaces."
      meta="src/registry/ui/time-picker/time-picker.tsx"
      controls={
        <>
          <Segmented label="Panel" options={panelOptions} value={panel} onChange={setPanel} />
          <Segmented
            label="Hour cycle"
            options={hourCycleOptions}
            value={hourCycle}
            onChange={setHourCycle}
          />
          <Segmented label="Step" options={stepOptions} value={step} onChange={setStep} />
          <Segmented
            label="Granularity"
            options={granularityOptions}
            value={granularity}
            onChange={setGranularity}
          />
          <Switch label="draft (Apply/Cancel)" checked={draft} onChange={setDraft} />
          <Switch label="disabled" checked={disabled} onChange={setDisabled} />
        </>
      }
    >
      <div className="flex w-full flex-col gap-4">
        <form ref={formRef} onSubmit={(event) => event.preventDefault()}>
          <TimePicker
            locale="en-US"
            name="time"
            value={value}
            onValueChange={setValue}
            panel={panel}
            hourCycle={hourCycle}
            granularity={granularity}
            step={Number(step)}
            draft={draft}
            disabled={disabled}
          >
            <TimePickerField>
              {(props) => <TimeField {...props} aria-label="Time" clearable />}
            </TimePickerField>
            <TimePickerTrigger />
            <TimePickerContent {...scope}>
              {panel === "columns" ? <TimePickerColumns /> : <TimePickerList />}
              <TimePickerFooter showClear />
            </TimePickerContent>
          </TimePicker>
        </form>

        <div className="rounded-md border border-border p-3">
          <h4 className="mb-2 text-sm font-medium">Value</h4>
          <DebugValue label="PlainTime" value={value ? JSON.stringify(value) : "null"} />
          <DebugValue
            label="toISOTime(value, minute)"
            value={value ? toISOTime(value, { precision: "minute" }) : "(empty)"}
          />
          <DebugValue
            label='FormData.get("time")'
            value={`"${submitted}"`}
          />
        </div>
      </div>
    </PreviewFrame>
  );
}

/* -------------------------------------------------------------------------------------------------
 * Async slots
 * -----------------------------------------------------------------------------------------------*/

const BASE_LATENCY_MS = 400;

/** The days the mock "server" knows about. The last one is deliberately fully booked. */
const BOOKING_DAYS: readonly { key: string; label: string; from: number; to: number }[] = [
  { key: "2026-12-14", label: "Mon 14", from: 9, to: 17 },
  { key: "2026-12-15", label: "Tue 15", from: 11, to: 20 },
  { key: "2026-12-16", label: "Wed 16", from: 17, to: 21 },
  // No slots at all: the empty state is a real day, not a contrived prop.
  { key: "2026-12-17", label: "Thu 17 (full)", from: 0, to: 0 },
];

/** A stable pseudo-random number for a day + slot, so revisiting a day shows the same grid. */
function hash(seed: string, salt: number): number {
  let value = salt;
  for (let index = 0; index < seed.length; index++) {
    value = (value * 31 + seed.charCodeAt(index)) >>> 0;
  }
  value = (value ^ (value >>> 15)) >>> 0;
  return ((value * 1_597_334_677) >>> 0) / 4_294_967_296;
}

function slotsForDay(dayKey: string): TimeSlot[] {
  const day = BOOKING_DAYS.find((entry) => entry.key === dayKey);
  if (!day || day.to <= day.from) return [];

  const slots: TimeSlot[] = [];
  for (let hour = day.from; hour < day.to; hour++) {
    for (const minute of [0, 30]) {
      const roll = hash(`${dayKey}-${hour}-${minute}`, 7);
      const left = Math.round(roll * 5);
      slots.push({
        time: plainTime(hour, minute),
        disabled: left === 0,
        detail: left === 0 ? "Booked" : `${left} left`,
      });
    }
  }
  return slots;
}

/**
 * The playground's network toggles, as a promise.
 *
 * Rejects with a real `AbortError` when the signal fires, so the picker's drop-the-stale path is
 * exercised rather than bypassed — the same contract `calendar-mocks.ts` uses.
 */
function respond<T>(value: T, flags: { slow: boolean; fail: boolean }, signal: AbortSignal) {
  const delay = BASE_LATENCY_MS + (flags.slow ? SLOW_NETWORK_MS : 0);
  return new Promise<T>((resolve, reject) => {
    if (signal.aborted) {
      reject(new DOMException("Aborted", "AbortError"));
      return;
    }
    const onAbort = () => {
      window.clearTimeout(timer);
      reject(new DOMException("Aborted", "AbortError"));
    };
    const timer = window.setTimeout(() => {
      signal.removeEventListener("abort", onAbort);
      if (flags.fail) reject(new Error("Couldn't load times (playground: Fail requests)."));
      else resolve(value);
    }, delay);
    signal.addEventListener("abort", onAbort, { once: true });
  });
}

/**
 * The booking demo: availability loaded per day.
 *
 * Changing the day changes `slotsKey`, which is what reloads — the picker aborts the request in
 * flight and drops any response that arrives for the day the user has already left.
 */
export function BookingSlotsDemo() {
  const { slowNetwork, failNetwork } = usePlaygroundSettings();
  const [dayKey, setDayKey] = useState(BOOKING_DAYS[0]?.key ?? "");
  const [value, setValue] = useState<PlainTime | null>(null);

  const dayOptions = useMemo<readonly SegmentedOption<string>[]>(
    () => BOOKING_DAYS.map((day) => ({ value: day.key, label: day.label })),
    [],
  );

  // Rebuilt when the toggles change, so the new flags take effect on the next load.
  const loadSlots = useCallback<LoadTimeSlots>(
    (date, context) =>
      respond(slotsForDay(date ?? ""), { slow: slowNetwork, fail: failNetwork }, context.signal),
    [slowNetwork, failNetwork],
  );

  return (
    <PreviewFrame
      title="Booking slots (async)"
      description="Availability from a mock server: a skeleton while loading, an error with Retry, and a day with nothing left."
      meta="src/registry/ui/time-picker/booking-time-picker.tsx"
      controls={<Segmented label="Day" options={dayOptions} value={dayKey} onChange={setDayKey} />}
    >
      <div className="flex w-full flex-col gap-4">
        <p className="text-xs text-muted-foreground">
          Flip the header&apos;s <strong>Slow network</strong> toggle to hold the skeleton open, and{" "}
          <strong>Fail requests</strong> to see the error state and its Retry button. Thu 17 is
          fully booked, so it shows the empty state with both toggles off. Switching day while a
          slow request is in flight aborts it: the late response is never shown.
        </p>

        <BookingTimePicker
          locale="en-US"
          timeZone="Europe/London"
          loadSlots={loadSlots}
          date={dayKey}
          value={value}
          onValueChange={setValue}
          container={null}
        />

        <div className="rounded-md border border-border p-3">
          <h4 className="mb-2 text-sm font-medium">Value</h4>
          <DebugValue label="slotsKey" value={dayKey || "(none)"} />
          <DebugValue
            label="value"
            value={value ? toISOTime(value, { precision: "minute" }) : "null"}
          />
        </div>
      </div>
    </PreviewFrame>
  );
}

/* -------------------------------------------------------------------------------------------------
 * The five variants
 * -----------------------------------------------------------------------------------------------*/

function VariantBlock({
  title,
  description,
  children,
}: {
  title: string;
  description: string;
  children: ReactNode;
}) {
  return (
    <div className="flex min-w-0 flex-1 basis-64 flex-col gap-2 rounded-md border border-border p-3">
      <div>
        <h4 className="text-sm font-medium">{title}</h4>
        <p className="mt-0.5 text-xs text-muted-foreground">{description}</p>
      </div>
      {children}
    </div>
  );
}

/**
 * The start the duration variant measures from.
 *
 * A module constant rather than a value built in render: `DurationTimePicker` memoizes its slots
 * on `startTime`'s identity, so a fresh object each render would rebuild the whole list every time.
 */
const MEETING_START: PlainTime = plainTime(10, 0);

/** One small preview of each variant, side by side. */
export function TimePickerVariantsDemo() {
  const { slowNetwork, failNetwork } = usePlaygroundSettings();

  const [list, setList] = useState<PlainTime | null>(plainTime(9, 30));
  const [wheel, setWheel] = useState<PlainTime | null>(plainTime(7, 15));
  const [booking, setBooking] = useState<PlainTime | null>(null);
  const [compact, setCompact] = useState<PlainTime | null>(plainTime(14, 0));
  const [end, setEnd] = useState<PlainTime | null>(null);

  const loadSlots = useCallback<LoadTimeSlots>(
    (date, context) =>
      respond(
        slotsForDay(date ?? BOOKING_DAYS[0]?.key ?? ""),
        { slow: slowNetwork, fail: failNetwork },
        context.signal,
      ),
    [slowNetwork, failNetwork],
  );

  return (
    <PreviewFrame
      title="Variants"
      description="List, wheel, booking, compact and duration — the five shapes a time picker takes."
      meta="src/registry/ui/time-picker/"
    >
      <div className="flex w-full flex-wrap gap-3">
        <VariantBlock
          title="List"
          description="Field, clock button, slot list and footer, assembled once."
        >
          <ListTimePicker
            locale="en-US"
            value={list}
            onValueChange={setList}
            step={30}
            container={null}
          >
            {(props) => <TimeField {...props} aria-label="List time" />}
          </ListTimePicker>
          <DebugValue
            label="value"
            value={list ? toISOTime(list, { precision: "minute" }) : "null"}
          />
        </VariantBlock>

        <VariantBlock
          title="Wheel"
          description="iOS-style columns. draft by default: Apply commits, Escape reverts."
        >
          <WheelTimePicker
            locale="en-US"
            value={wheel}
            onValueChange={setWheel}
            container={null}
          >
            {(props) => <TimeField {...props} aria-label="Wheel time" />}
          </WheelTimePicker>
          <DebugValue
            label="value"
            value={wheel ? toISOTime(wheel, { precision: "minute" }) : "null"}
          />
        </VariantBlock>

        <VariantBlock
          title="Booking"
          description="A grid of real buttons, grouped by part of day, loaded per date."
        >
          <BookingTimePicker
            locale="en-US"
            timeZone="Europe/London"
            loadSlots={loadSlots}
            date={BOOKING_DAYS[0]?.key}
            value={booking}
            onValueChange={setBooking}
            container={null}
          />
          <DebugValue
            label="value"
            value={booking ? toISOTime(booking, { precision: "minute" }) : "null"}
          />
        </VariantBlock>

        <VariantBlock
          title="Compact"
          description="Button only, the time on its face. For toolbars and table cells."
        >
          <CompactTimePicker
            locale="en-US"
            value={compact}
            onValueChange={setCompact}
            step={30}
            placeholder="Pick a time"
            container={null}
          />
          <DebugValue
            label="value"
            value={compact ? toISOTime(compact, { precision: "minute" }) : "null"}
          />
        </VariantBlock>

        <VariantBlock
          title="Duration"
          description="An end picker labelled by length: 10:30 AM (30 min), 11:00 AM (1 hr)."
        >
          <DurationTimePicker
            locale="en-US"
            startTime={MEETING_START}
            value={end}
            onValueChange={setEnd}
            step={15}
            maxDuration={4 * 60}
            container={null}
          >
            {(props) => <TimeField {...props} aria-label="End time" />}
          </DurationTimePicker>
          <DebugValue label="startTime" value={toISOTime(MEETING_START, { precision: "minute" })} />
          <DebugValue
            label="span"
            value={end ? formatSpan(MEETING_START, end, "en-US") : "(no end yet)"}
          />
        </VariantBlock>
      </div>
    </PreviewFrame>
  );
}
