import { useState } from "react";
import { Countdown, RelativeTime, TimeDisplay } from "@/registry/ui/time-display";
import { formatOffset, getLocalTimeZone, getOffset } from "@/lib/timezone";
import { MS_PER_DAY, MS_PER_HOUR, MS_PER_MINUTE, MS_PER_SECOND } from "@/lib/datetime";
import { TICK_MINUTE, useTicker } from "@/lib/use-ticker";
import { PreviewFrame } from "@/playground/components/PreviewFrame";
import { RenderProbe } from "@/playground/components/RenderProbe";
import { Segmented } from "@/playground/components/Segmented";
import { Switch } from "@/playground/components/Switch";

/**
 * The live-time lab.
 *
 * **One ticker for every live clock on the page.** `WorldClockDemo` puts seven of them side by
 * side under a `RenderProbe`: the commit count rises once a minute, not seven times.
 * `RelativeTimeDemo` walks every rung of the relative-time unit ladder on the same shared ticker.
 */

/* -------------------------------------------------------------------------------------------------
 * 1. The world clock — the one-ticker acceptance criterion, made visible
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
 * 2. Relative time and countdowns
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
