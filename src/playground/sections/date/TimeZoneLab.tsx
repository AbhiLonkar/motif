import { useMemo, useState } from "react";
import { TimeZoneSelect, type TimeZoneGroupBy } from "@/registry/ui/time-zone-select";
import { Countdown, RelativeTime, TimeDisplay } from "@/registry/ui/time-display";
import {
  formatOffset,
  getLocalTimeZone,
  getOffset,
  getTimeZoneName,
} from "@/lib/timezone";
import { MS_PER_DAY, MS_PER_HOUR, MS_PER_MINUTE, MS_PER_SECOND } from "@/lib/datetime";
import { TICK_MINUTE, useTicker } from "@/lib/use-ticker";
import { PreviewFrame } from "@/playground/components/PreviewFrame";
import { RenderProbe } from "@/playground/components/RenderProbe";
import { Segmented, type SegmentedOption } from "@/playground/components/Segmented";
import { Switch } from "@/playground/components/Switch";
import { DebugValue } from "./DebugValue";

/**
 * The time-zone lab.
 *
 * Three things are on trial here, and each one is a claim the family makes that is easy to assert
 * in a test and hard to believe until you can see it:
 *
 * 1. **A zone picker is only usable if search covers more than the identifier.** Nobody types
 *    "Asia/Kolkata"; they type "Kolkata", or "+05:30", or the region they are scrolling past.
 *    `TimeZoneSearchExamples` lists the forms that genuinely match, each one verified against
 *    `buildTimeZoneOption`'s keyword list rather than guessed at.
 * 2. **Offsets move.** Every label shows the offset *at the reference instant*, which is why the
 *    debug panel prints the offset next to the zone rather than treating it as a property of it.
 * 3. **One ticker for every live clock on the page.** `WorldClockDemo` puts six of them side by
 *    side under a `RenderProbe`: the commit count rises once a minute, not six times.
 */

/* -------------------------------------------------------------------------------------------------
 * 1. The select
 * -----------------------------------------------------------------------------------------------*/

const GROUP_BY: SegmentedOption<TimeZoneGroupBy>[] = [
  { value: "region", label: "Region" },
  { value: "offset", label: "Offset" },
  { value: "none", label: "Flat" },
];

/** A plausible "recently used" list, so the pinned group has something in it on any host. */
const RECENT_ZONES = ["Asia/Kolkata", "America/New_York", "Europe/London"];

export function TimeZoneSelectLab() {
  const [groupBy, setGroupBy] = useState<TimeZoneGroupBy>("region");
  const [showCurrentTime, setShowCurrentTime] = useState(true);
  const [showDetected, setShowDetected] = useState(true);
  const [showRecent, setShowRecent] = useState(true);
  const [value, setValue] = useState<string | null>("Asia/Kolkata");

  /**
   * The debug panel's own clock. It is subscribed here rather than inside `DebugValue`, for the
   * same reason the select subscribes at list level: one subscription re-renders this component,
   * which re-renders the three lines below it.
   */
  const tick = useTicker(TICK_MINUTE, value !== null);
  const referenceMs = tick !== 0 ? tick : Date.now();

  const detected = useMemo(() => getLocalTimeZone(), []);

  const offsetMinutes = value === null ? null : getOffset(referenceMs, value);

  return (
    <PreviewFrame
      title="Time zone select"
      description="A searchable, virtualized picker over every zone the host knows. Search covers the city, the region, the id, the abbreviation and the offset — none of which is the thing it is named after."
      controls={
        <>
          <Segmented label="Group by" options={GROUP_BY} value={groupBy} onChange={setGroupBy} />
          <Switch
            label="Current time column"
            checked={showCurrentTime}
            onChange={setShowCurrentTime}
          />
          <Switch label="Detected zone" checked={showDetected} onChange={setShowDetected} />
          <Switch label="Recent zones" checked={showRecent} onChange={setShowRecent} />
        </>
      }
      meta="src/registry/ui/time-zone-select/time-zone-select.tsx"
    >
      <div className="flex w-full max-w-md flex-col gap-4">
        <RenderProbe label="TimeZoneSelect">
          <TimeZoneSelect
            value={value}
            onValueChange={setValue}
            groupBy={groupBy}
            showCurrentTime={showCurrentTime}
            showDetected={showDetected}
            recentZones={showRecent ? RECENT_ZONES : []}
            locale="en-US"
            name="zone"
            inputProps={{ "aria-label": "Time zone" }}
          />
        </RenderProbe>

        <div className="rounded-md border border-border p-3">
          <h4 className="mb-2 text-sm font-medium">Selection</h4>
          <DebugValue label="IANA id (submitted)" value={value ?? "(none)"} />
          <DebugValue
            label="Offset now"
            value={offsetMinutes === null ? "—" : formatOffset(offsetMinutes, { utcPrefix: true })}
          />
          <DebugValue
            label="Local time there"
            value={value === null ? "—" : formatZoneClock(referenceMs, value)}
          />
          <DebugValue
            label="Zone name"
            value={
              value === null
                ? "—"
                : getTimeZoneName(referenceMs, value, { locale: "en-US", style: "longGeneric" })
            }
          />
          <DebugValue label="Your detected zone" value={detected} />
        </div>

        <p className="text-xs text-muted-foreground">
          The offset is printed from the clock, not stored with the zone: &ldquo;Eastern Time&rdquo;
          is UTC&minus;05:00 in January and UTC&minus;04:00 in July, so a label that bakes one in is
          wrong for half the year.
        </p>
      </div>
    </PreviewFrame>
  );
}

/** The zone's current wall clock, for the debug panel only. */
function formatZoneClock(instant: number, timeZone: string): string {
  try {
    return new Intl.DateTimeFormat("en-US", {
      timeZone,
      dateStyle: "medium",
      timeStyle: "short",
    }).format(instant);
  } catch {
    return "—";
  }
}

/* -------------------------------------------------------------------------------------------------
 * 2. What you can type into it
 * -----------------------------------------------------------------------------------------------*/

interface SearchForm {
  form: string;
  /** The literal string to retype into the select. */
  example: string;
  /** What it finds, and why it matches. */
  finds: string;
}

/**
 * Every row below was checked against `buildTimeZoneOption`'s keyword list and run through
 * `rankItems` with the component's default `contains` mode, not assumed from the prop docs.
 *
 * The keyword list is what makes these work: `@/lib/filter` matches keywords but never highlights
 * them, so "+05:30" finds Kolkata while the visible label stays the clean
 * "(UTC+05:30) India Standard Time · Kolkata".
 */
const SEARCH_FORMS: SearchForm[] = [
  {
    form: "City",
    example: "Kolkata",
    finds: "Asia/Kolkata — the city segment of the id, underscores already replaced.",
  },
  {
    form: "Region",
    example: "Europe",
    finds: "Every European zone — the region segment, which is also the group heading.",
  },
  {
    form: "Zone id",
    example: "America/New_York",
    finds: "America/New_York exactly — the raw id is a keyword, slash and underscore included.",
  },
  {
    form: "Abbreviation",
    example: "EST",
    finds:
      "All 45 US Eastern zones — the short name at the reference instant. See the caveat below.",
  },
  {
    form: "Offset",
    example: "+05:30",
    finds: "Asia/Kolkata and Asia/Colombo — the padded offset form.",
  },
  {
    form: "Offset (unpadded)",
    example: "+5:30",
    finds: "The same two — people type both forms, so both are keywords.",
  },
  {
    form: "Offset (prefixed)",
    example: "GMT+05:30",
    finds: "The same two again — UTC… and GMT… prefixes are keywords too.",
  },
  {
    form: "Long name",
    example: "India Standard Time",
    finds: "Asia/Kolkata and Asia/Colombo — multi-word, matched across the whole label.",
  },
  {
    form: "Diacritic-insensitive",
    example: "Sao Paulo",
    finds: "America/Sao_Paulo — folding is NFD + strip marks, so “São” matches too.",
  },
];

export const TimeZoneSearchExamples = (
  <section className="rounded-lg border border-border p-4">
    <h3 className="text-sm font-semibold">What you can type (retype these into the select)</h3>
    <p className="mt-1 text-xs text-muted-foreground">
      A user looking for their own zone types one of these, and almost never the identifier. Every
      example was run through the component&apos;s own ranking before it was listed here.
    </p>
    <ul className="mt-3 space-y-2">
      {SEARCH_FORMS.map((entry) => (
        <li key={entry.form} className="text-xs">
          <span className="text-muted-foreground">{entry.form}</span>{" "}
          <span className="rounded bg-muted px-1.5 py-0.5 font-mono">{entry.example}</span>
          <span className="ms-2 text-muted-foreground">{entry.finds}</span>
        </li>
      ))}
    </ul>
    <p className="mt-3 text-xs text-muted-foreground">
      <strong>Abbreviation caveat.</strong> The abbreviation is whatever{" "}
      <code className="font-mono">Intl</code> gives for the zone at the reference instant, and thin
      CLDR data falls back to an offset form: on Node, <code className="font-mono">Asia/Kolkata</code>{" "}
      reports <code className="font-mono">GMT+5:30</code> rather than{" "}
      <code className="font-mono">IST</code>, so typing <code className="font-mono">IST</code> finds
      Istanbul (a label substring) before it finds India. Browsers with full CLDR do better. Ranking
      is also by score, not by fame: <code className="font-mono">EST</code> matches all 45 Eastern
      zones through the keyword, and New York sits in that list rather than at the top of it.
    </p>
  </section>
);

/* -------------------------------------------------------------------------------------------------
 * 3. The world clock — the one-ticker acceptance criterion, made visible
 * -----------------------------------------------------------------------------------------------*/

interface Clock {
  timeZone: string;
  label: string;
}

const WORLD_CLOCKS: Clock[] = [
  { timeZone: "UTC", label: "UTC" },
  { timeZone: "America/Los_Angeles", label: "Los Angeles" },
  { timeZone: "America/New_York", label: "New York" },
  { timeZone: "Europe/London", label: "London" },
  { timeZone: "Asia/Kolkata", label: "Kolkata" },
  { timeZone: "Asia/Tokyo", label: "Tokyo" },
  { timeZone: "Pacific/Auckland", label: "Auckland" },
];

export function WorldClockDemo() {
  const [showZone, setShowZone] = useState(true);
  const [tooltips, setTooltips] = useState(true);

  /**
   * ONE subscription for the whole board.
   *
   * Each `TimeDisplay` is given the same instant as a prop rather than reading the clock itself,
   * so seven clocks cost one timer and one re-render per minute — and they all change at the same
   * moment, instead of shimmering down the row as seven independent schedules drift apart.
   */
  const tick = useTicker(TICK_MINUTE, true);
  const instant = tick !== 0 ? tick : Date.now();

  return (
    <PreviewFrame
      title="World clock"
      description="Seven live clocks, one ticker. The commit count rises once a minute, not once per clock."
      controls={
        <>
          <Switch label="Show zone" checked={showZone} onChange={setShowZone} />
          <Switch label="Tooltips" checked={tooltips} onChange={setTooltips} />
        </>
      }
      meta="src/registry/ui/time-display/time-display.tsx"
    >
      <div className="flex w-full flex-col gap-3">
        <RenderProbe label="World clock">
          <div className="grid w-full grid-cols-[repeat(auto-fill,minmax(10rem,1fr))] gap-2">
            {WORLD_CLOCKS.map((clock) => (
              <div
                key={clock.timeZone}
                data-local={clock.timeZone === getLocalTimeZone() ? "" : undefined}
                className="rounded-md border border-border bg-muted/40 p-2.5 data-local:border-primary"
              >
                <p className="truncate text-xs text-muted-foreground">{clock.label}</p>
                <TimeDisplay
                  value={instant}
                  timeZone={clock.timeZone}
                  format="time"
                  showZone={showZone}
                  tooltip={tooltips}
                  locale="en-US"
                  className="text-base font-medium tabular-nums"
                />
                <p className="mt-0.5 font-mono text-[11px] text-muted-foreground tabular-nums">
                  {formatOffset(getOffset(instant, clock.timeZone), { utcPrefix: true })}
                </p>
              </div>
            ))}
          </div>
        </RenderProbe>

        <p className="text-xs text-muted-foreground">
          <strong>One shared ticker.</strong> All seven clocks are driven by a single{" "}
          <code className="font-mono">useTicker(TICK_MINUTE)</code> subscription on this demo, so
          the probe above commits <em>once a minute</em> however many clocks are on screen — not
          once per clock, and not at all while the tab is hidden. Subscribing per clock would give
          seven timers, seven wake-ups a minute and seven independent schedules that visibly drift.
        </p>
        <p className="text-xs text-muted-foreground">
          Each clock is a real <code className="font-mono">&lt;time&gt;</code> element whose{" "}
          <code className="font-mono">dateTime</code> carries the full RFC 9557 instant, so the
          lossy visible text (&ldquo;9:00 AM&rdquo;, which names neither the day nor the zone) is
          never the only machine-readable form on the page.
        </p>
      </div>
    </PreviewFrame>
  );
}

/* -------------------------------------------------------------------------------------------------
 * 4. Relative time and countdowns
 * -----------------------------------------------------------------------------------------------*/

interface Distance {
  label: string;
  /** Signed offset from now, in ms. Negative is the past. */
  deltaMs: number;
}

/**
 * A spread wide enough to exercise every rung of the unit ladder and both sides of zero.
 *
 * The last two matter most: `numeric: "auto"` turns ±1 day into "yesterday" / "tomorrow" rather
 * than "1 day ago", and past the 30-day threshold the component stops being relative at all and
 * **unsubscribes from the ticker**, because "4 August 2024" never needs updating again.
 */
const DISTANCES: Distance[] = [
  { label: "Just now", deltaMs: -2 * MS_PER_SECOND },
  { label: "Seconds ago", deltaMs: -45 * MS_PER_SECOND },
  { label: "Minutes ago", deltaMs: -8 * MS_PER_MINUTE },
  { label: "An hour ago", deltaMs: -70 * MS_PER_MINUTE },
  { label: "Hours ago", deltaMs: -5 * MS_PER_HOUR },
  { label: "Yesterday", deltaMs: -1 * MS_PER_DAY },
  { label: "Days ago", deltaMs: -6 * MS_PER_DAY },
  { label: "Weeks ago", deltaMs: -18 * MS_PER_DAY },
  { label: "Past the threshold", deltaMs: -120 * MS_PER_DAY },
  { label: "In a minute", deltaMs: 70 * MS_PER_SECOND },
  { label: "In an hour", deltaMs: 55 * MS_PER_MINUTE },
  { label: "Tomorrow", deltaMs: 1 * MS_PER_DAY },
  { label: "Next week", deltaMs: 9 * MS_PER_DAY },
];

const COUNTDOWNS: Distance[] = [
  { label: "Under a minute", deltaMs: 42 * MS_PER_SECOND },
  { label: "Minutes", deltaMs: 9 * MS_PER_MINUTE + 31 * MS_PER_SECOND },
  { label: "Hours (fixed width grows)", deltaMs: 2 * MS_PER_HOUR + 59 * MS_PER_MINUTE },
  { label: "Already expired", deltaMs: -5 * MS_PER_SECOND },
];

export function RelativeTimeDemo() {
  const [numeric, setNumeric] = useState<"auto" | "always">("auto");
  const [tooltips, setTooltips] = useState(true);

  /**
   * The base instant is fixed on first render, so the listed distances stay the distances they
   * claim to be. The components themselves still tick: each `RelativeTime` picks its own interval
   * from how far away it is (seconds near zero, minutes within the hour, hours beyond) on the one
   * shared ticker.
   */
  const [base] = useState(() => Date.now());

  return (
    <PreviewFrame
      title="Relative time and countdowns"
      description="Every rung of the unit ladder, both sides of zero. Near distances tick every second; far ones tick hourly; past the threshold they stop ticking at all."
      controls={
        <>
          <Segmented
            label="numeric"
            options={[
              { value: "auto", label: "auto" },
              { value: "always", label: "always" },
            ]}
            value={numeric}
            onChange={setNumeric}
          />
          <Switch label="Tooltips" checked={tooltips} onChange={setTooltips} />
        </>
      }
      meta="src/registry/ui/time-display/relative-time.tsx"
    >
      <div className="flex w-full flex-col gap-4">
        <RenderProbe label="RelativeTime">
          <ul className="grid w-full grid-cols-[repeat(auto-fill,minmax(13rem,1fr))] gap-2">
            {DISTANCES.map((entry) => (
              <li
                key={entry.label}
                className="flex min-w-0 flex-col rounded-md border border-border bg-muted/40 p-2.5"
              >
                <span className="truncate text-xs text-muted-foreground">{entry.label}</span>
                <RelativeTime
                  value={base + entry.deltaMs}
                  numeric={numeric}
                  tooltip={tooltips}
                  locale="en-US"
                  className="text-sm font-medium"
                />
              </li>
            ))}
          </ul>
        </RenderProbe>

        <p className="text-xs text-muted-foreground">
          <strong>No live region by default.</strong> A timestamp that re-announces itself every
          minute is a denial-of-service on a screen reader, and the information was never urgent, so
          the text updates silently and is read whenever the user next reaches it.{" "}
          <code className="font-mono">announce</code> opts in for the rare countdown a user is
          actually waiting on. Switching <code className="font-mono">numeric</code> to{" "}
          <code className="font-mono">always</code> replaces &ldquo;yesterday&rdquo; and
          &ldquo;tomorrow&rdquo; with &ldquo;1 day ago&rdquo; and &ldquo;in 1 day&rdquo;.
        </p>

        <div className="rounded-md border border-border p-3">
          <h4 className="mb-1 text-sm font-medium">Countdown</h4>
          <p className="mb-2 text-xs text-muted-foreground">
            A different thing from a relative phrase: exact remaining time in a fixed-width form,
            with a definite end. It ticks every second until it expires, then unsubscribes.
          </p>
          <RenderProbe label="Countdown">
            <ul className="grid w-full grid-cols-[repeat(auto-fill,minmax(13rem,1fr))] gap-2">
              {COUNTDOWNS.map((entry) => (
                <li
                  key={entry.label}
                  className="flex min-w-0 flex-col rounded-md border border-border bg-muted/40 p-2.5"
                >
                  <span className="truncate text-xs text-muted-foreground">{entry.label}</span>
                  <Countdown
                    deadline={base + entry.deltaMs}
                    expiredLabel="Time's up"
                    locale="en-US"
                    className="text-sm font-medium"
                  />
                </li>
              ))}
            </ul>
          </RenderProbe>
        </div>

        <p className="text-xs text-muted-foreground">
          <strong>Leak check.</strong> Open Diagnostics, note the timer counts, then unmount and
          remount this section ten times. Every ticker subscription is dropped on unmount and the
          group deleted when its last subscriber leaves, so the counts must come back to where they
          started.
        </p>
      </div>
    </PreviewFrame>
  );
}
