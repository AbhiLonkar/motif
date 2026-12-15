import type { RegistryItemMeta } from "@/registry/types";

export const meta = {
  name: "time-display",
  title: "Time display",
  description:
    "Read-only time output: a real <time dateTime> whose visible text is localized and whose machine-readable attribute is the exact value (ISO for wall-clock values, RFC 9557 for instants, so an overlap round-trips). Plus a live relative time on the one shared ticker, with adaptive intervals, no screen-reader spam, and a stable server render.",
  category: "ui",
  variants: [
    {
      name: "default",
      title: "TimeDisplay",
      description:
        "<TimeDisplay value timeZone format /> renders a <time> element with locale formatting of a PlainDate, PlainTime, PlainDateTime, ZonedDateTime or epoch number. The dateTime attribute follows the value's shape (2026-12-08, 09:00, 2026-12-08T09:00, or RFC 9557 with the zone annotation; machineFormat=\"utc\" for the strict HTML form). An optional tooltip, built on the shared tooltip core, gives the full date-time, the zone's generic name, and the viewer's own time when the zones differ — the line that makes a cross-zone timestamp actionable. Wall-clock values are formatted pinned to UTC so a formatter can never shift them into a neighbouring day.",
      file: "time-display.tsx",
      dependencies: ["react"],
      registryDependencies: [
        "utils",
        "compose",
        "locale",
        "tooltip-core",
        "date",
        "datetime",
        "timezone",
      ],
      slots: [
        { name: "tooltip", dataSlot: "time-display-tooltip", description: "The tooltip panel" },
        {
          name: "tooltip-line",
          dataSlot: "time-display-tooltip-line",
          description: "One line inside the tooltip (full time, zone name, your time)",
        },
      ],
    },
    {
      name: "relative",
      title: "RelativeTime",
      description:
        "<RelativeTime value /> via Intl.RelativeTimeFormat (\"in 3 hours\", \"yesterday\"), live-updating on the ONE shared ticker with adaptive intervals from tickIntervalFor (seconds → minutes → hours), paused while the tab is hidden, and unsubscribed entirely past `threshold`, where it switches to an absolute date. It renders the absolute form until mounted, because useTicker's server snapshot is a fixed 0 — so SSR and hydration agree. No live region by default: a timestamp that re-announces itself every minute is noise; `announce` opts in politely. Also exports useCountdown / Countdown for fixed-width remaining time.",
      file: "relative-time.tsx",
      dependencies: ["react"],
      registryDependencies: [
        "utils",
        "locale",
        "use-ticker",
        "datetime",
        "timezone",
        "time-display/default",
      ],
    },
  ],
} satisfies RegistryItemMeta;

export default meta;
