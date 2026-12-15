import { useMemo, useState } from "react";
import {
  findTransition,
  formatOffset,
  fromInstant,
  generateDaySlots,
  getOffset,
  getTimeZoneName,
  toRFC9557,
  toUTCISOString,
  zonedFrom,
  type Disambiguation,
} from "@/lib/timezone";
import { MS_PER_MINUTE, toISODateTime, type PlainDateTime } from "@/lib/datetime";
import { formatTime } from "@/lib/time-locale";
import { toISODate, type PlainDate } from "@/lib/date";
import { PreviewFrame } from "@/playground/components/PreviewFrame";
import { Segmented, type SegmentedOption } from "@/playground/components/Segmented";
import { DebugValue } from "./DebugValue";

/**
 * The DST lab: the one screen that proves the central requirement of the whole date/time block.
 *
 * A gap or an overlap must never silently produce a wrong time. That is easy to assert in a test
 * and hard to believe until you can see it, so this lab puts the three interesting things side by
 * side for a transition day: what the zone engine resolved, what the slot list looks like when it
 * is generated from real instants, and what the value serializes to.
 *
 * Every preset is a real transition, chosen to break a different wrong assumption:
 *
 * | Preset              | Breaks the assumption that…                       |
 * | ------------------- | ------------------------------------------------- |
 * | New York, 8 Mar     | …every wall-clock reading exists                   |
 * | New York, 1 Nov     | …a wall-clock reading names one instant            |
 * | London, 29 Mar      | …transitions happen at 02:00 local                 |
 * | Lord Howe, 4 Oct    | …DST is always one hour (it is 30 minutes here)    |
 * | Kathmandu           | …offsets are whole hours (+05:45)                  |
 * | Kolkata             | …every zone has DST at all                         |
 */

interface Preset {
  id: string;
  label: string;
  timeZone: string;
  date: PlainDate;
  /** The reading to resolve, chosen to land inside the transition where there is one. */
  hour: number;
  minute: number;
  note: string;
}

const PRESETS: Preset[] = [
  {
    id: "ny-gap",
    label: "New York · 8 Mar 2026",
    timeZone: "America/New_York",
    date: { year: 2026, month: 3, day: 8 },
    hour: 2,
    minute: 30,
    note: "Spring forward: 02:00 → 03:00. The whole 02:00 hour never happens.",
  },
  {
    id: "ny-overlap",
    label: "New York · 1 Nov 2026",
    timeZone: "America/New_York",
    date: { year: 2026, month: 11, day: 1 },
    hour: 1,
    minute: 30,
    note: "Fall back: 02:00 → 01:00. The 01:00 hour happens twice, an hour apart.",
  },
  {
    id: "london-gap",
    label: "London · 29 Mar 2026",
    timeZone: "Europe/London",
    date: { year: 2026, month: 3, day: 29 },
    hour: 1,
    minute: 30,
    note: "Europe shifts at 01:00 UTC, not at 02:00 local — the hour differs by country.",
  },
  {
    id: "london-overlap",
    label: "London · 25 Oct 2026",
    timeZone: "Europe/London",
    date: { year: 2026, month: 10, day: 25 },
    hour: 1,
    minute: 30,
    note: "BST → GMT. 01:30 names two instants.",
  },
  {
    id: "lord-howe",
    label: "Lord Howe · 4 Oct 2026",
    timeZone: "Australia/Lord_Howe",
    date: { year: 2026, month: 10, day: 4 },
    hour: 2,
    minute: 15,
    note: "A THIRTY-MINUTE shift (+10:30 → +11:00). Any code assuming an hour is wrong here.",
  },
  {
    id: "kathmandu",
    label: "Kathmandu · no DST",
    timeZone: "Asia/Kathmandu",
    date: { year: 2026, month: 3, day: 8 },
    hour: 9,
    minute: 0,
    note: "+05:45. A fractional offset that is not even a half hour.",
  },
  {
    id: "kolkata",
    label: "Kolkata · no DST",
    timeZone: "Asia/Kolkata",
    date: { year: 2026, month: 3, day: 8 },
    hour: 9,
    minute: 0,
    note: "+05:30 year-round. The control case: nothing to resolve.",
  },
];

const MODES: SegmentedOption<Disambiguation>[] = [
  { value: "compatible", label: "compatible" },
  { value: "earlier", label: "earlier" },
  { value: "later", label: "later" },
  { value: "reject", label: "reject" },
];

export function DstLab() {
  const [presetId, setPresetId] = useState(PRESETS[0]?.id ?? "ny-gap");
  const [mode, setMode] = useState<Disambiguation>("compatible");

  const preset = PRESETS.find((entry) => entry.id === presetId) ?? PRESETS[0];

  const reading = useMemo<PlainDateTime | null>(
    () =>
      preset
        ? {
            ...preset.date,
            hour: preset.hour,
            minute: preset.minute,
            second: 0,
            millisecond: 0,
          }
        : null,
    [preset],
  );

  const resolved = useMemo(
    () => (preset && reading ? zonedFrom(reading, preset.timeZone, { disambiguation: mode }) : null),
    [preset, reading, mode],
  );

  const transition = useMemo(
    () => (preset ? findTransition(preset.date, preset.timeZone) : null),
    [preset],
  );

  // Hourly slots, generated from INSTANTS rather than by stepping a clock face. That is what
  // makes the skipped hour absent and the repeated hour appear twice.
  const slots = useMemo(
    () => (preset ? generateDaySlots(preset.date, preset.timeZone, 60 * MS_PER_MINUTE) : []),
    [preset],
  );

  if (!preset || !reading) return null;

  const result = resolved?.result ?? null;
  const value = resolved?.value ?? null;

  return (
    <PreviewFrame
      title="DST lab"
      description="Gaps, overlaps, the four disambiguation modes and the slot list they produce. Every preset is a real transition."
    >
      <div className="flex w-full flex-col gap-4">
        <div className="flex flex-col gap-2">
          <Segmented
            label="Transition"
            options={PRESETS.map((entry) => ({ value: entry.id, label: entry.label }))}
            value={presetId}
            onChange={setPresetId}
          />
          <Segmented label="Disambiguation" options={MODES} value={mode} onChange={setMode} />
        </div>

        <p className="text-sm text-muted-foreground">{preset.note}</p>

        {/* What the engine did ------------------------------------------------------------ */}
        <div className="rounded-md border border-border p-3">
          <h4 className="mb-2 text-sm font-medium">Resolution</h4>
          <DebugValue label="Asked for" value={toISODateTime(reading)} />
          <DebugValue label="Ambiguity" value={result?.ambiguity ?? "none"} />
          {result && result.ambiguity !== "none" && (
            <DebugValue label="Shift" value={`${result.gapMs / MS_PER_MINUTE} min`} />
          )}
          {value ? (
            <>
              <DebugValue label="Used" value={toISODateTime(value.dateTime)} />
              <DebugValue label="Offset" value={formatOffset(value.offsetMinutes)} />
            </>
          ) : (
            <DebugValue label="Used" value="— (rejected)" />
          )}

          {/* The gap notice, in the words a user would see. */}
          {result?.ambiguity === "gap" && value && mode !== "reject" && (
            <p
              role="status"
              className="mt-2 rounded-sm bg-muted px-2 py-1.5 text-xs text-muted-foreground"
            >
              {formatTime(
                { hour: preset.hour, minute: preset.minute, second: 0, millisecond: 0 },
                { locale: "en-US" },
              )}{" "}
              doesn&apos;t exist on {toISODate(preset.date)} in {cityOf(preset.timeZone)} because
              clocks move forward. Using{" "}
              {formatTime(
                {
                  hour: value.dateTime.hour,
                  minute: value.dateTime.minute,
                  second: 0,
                  millisecond: 0,
                },
                { locale: "en-US" },
              )}
              .
            </p>
          )}

          {/* The overlap choice, with the two offsets that distinguish the instants. */}
          {result?.ambiguity === "overlap" && result.candidates.length === 2 && (
            <div className="mt-2 flex flex-wrap gap-2">
              {result.candidates.map((candidate) => {
                const zoned = fromInstant(candidate, preset.timeZone);
                // The chosen instant is the one whose offset the resolved value carries — which
                // is exactly why ZonedDateTime stores an offset at all.
                const chosen =
                  value !== null &&
                  getOffset(candidate, preset.timeZone) === value.offsetMinutes;
                return (
                  <span
                    key={candidate}
                    data-chosen={chosen ? "" : undefined}
                    className="rounded-sm border border-border px-2 py-1 text-xs data-chosen:border-primary data-chosen:bg-primary/10"
                  >
                    {formatTime(
                      {
                        hour: zoned.dateTime.hour,
                        minute: zoned.dateTime.minute,
                        second: 0,
                        millisecond: 0,
                      },
                      { locale: "en-US" },
                    )}{" "}
                    {getTimeZoneName(candidate, preset.timeZone, { locale: "en-US" })} (
                    {formatOffset(zoned.offsetMinutes, { utcPrefix: true })})
                  </span>
                );
              })}
            </div>
          )}

          {mode === "reject" && result && result.ambiguity !== "none" && (
            <p role="alert" className="mt-2 text-xs text-destructive">
              That time is {result.ambiguity === "gap" ? "skipped" : "ambiguous"} in{" "}
              {cityOf(preset.timeZone)}. Choose another.
            </p>
          )}
        </div>

        {/* The transition itself ---------------------------------------------------------- */}
        <div className="rounded-md border border-border p-3">
          <h4 className="mb-2 text-sm font-medium">Transition</h4>
          {transition ? (
            <>
              <DebugValue
                label="At"
                value={toISODateTime(fromInstant(transition.epochMs, preset.timeZone).dateTime)}
              />
              <DebugValue
                label="Offset"
                value={`${formatOffset(transition.offsetBefore)} → ${formatOffset(transition.offsetAfter)}`}
              />
            </>
          ) : (
            <DebugValue label="At" value="— (no transition on this day)" />
          )}
        </div>

        {/* Slots generated from instants --------------------------------------------------- */}
        <div className="rounded-md border border-border p-3">
          <h4 className="mb-1 text-sm font-medium">
            Hourly slots ({slots.length} on this day)
          </h4>
          <p className="mb-2 text-xs text-muted-foreground">
            Generated from instants, so a skipped hour is simply absent and a repeated hour appears
            twice with its own offset. Stepping a clock face instead would invent one and hide the
            other.
          </p>
          <div className="flex flex-wrap gap-1">
            {slots.map((slot) => (
              <span
                key={slot.epochMs}
                data-repeated={slot.repeated ? "" : undefined}
                className="rounded-sm border border-border px-1.5 py-0.5 font-mono text-xs tabular-nums data-repeated:border-primary data-repeated:bg-primary/10"
              >
                {String(slot.dateTime.hour).padStart(2, "0")}:
                {String(slot.dateTime.minute).padStart(2, "0")}
                {slot.repeated && (
                  <span className="ms-1 text-muted-foreground">
                    {formatOffset(slot.offsetMinutes)}
                  </span>
                )}
              </span>
            ))}
          </div>
        </div>

        {/* Serialization ------------------------------------------------------------------- */}
        <div className="rounded-md border border-border p-3">
          <h4 className="mb-2 text-sm font-medium">Serialization</h4>
          {value ? (
            <>
              <DebugValue label="RFC 9557" value={toRFC9557(value)} />
              <DebugValue label="UTC ISO" value={toUTCISOString(value)} />
              <DebugValue label="Plain ISO" value={toISODateTime(value.dateTime)} />
              <DebugValue
                label="Offset now"
                value={formatOffset(getOffset(Date.now(), preset.timeZone))}
              />
            </>
          ) : (
            <DebugValue label="RFC 9557" value="— (no value in reject mode)" />
          )}
        </div>
      </div>
    </PreviewFrame>
  );
}

/** "New York" from "America/New_York". */
function cityOf(timeZone: string): string {
  const parts = timeZone.split("/");
  return (parts[parts.length - 1] ?? timeZone).replace(/_/g, " ");
}
