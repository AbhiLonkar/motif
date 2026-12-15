import * as React from "react";
import { cn } from "@/lib/utils";
import { dataAttr } from "@/lib/compose";
import { useLocale, useMessages } from "@/lib/locale";
import { TooltipPanel, useTooltip } from "@/lib/tooltip";
import { toISODate, type PlainDate } from "@/lib/date";
import {
  toISODateTime,
  toPlainDate,
  toPlainTime,
  type PlainDateTime,
  type PlainTime,
} from "@/lib/datetime";
import {
  fromInstant,
  getLocalTimeZone,
  getTimeZoneName,
  toEpochMs,
  toRFC9557,
  toUTCISOString,
  withTimeZone,
  type ZonedDateTime,
} from "@/lib/timezone";

/**
 * A date, a time or an instant, written the way the reader's locale writes it, inside a real
 * `<time>` element.
 *
 * **Why `<time dateTime=…>` and not a `<span>`.** The visible text is for humans and is deliberately
 * lossy — "9:00 AM" says nothing about which day or which zone, and "Dec 8" says nothing about the
 * year. `dateTime` carries the machine-readable form alongside it, which is what calendars,
 * crawlers and copy-paste into a spreadsheet actually read. Writing a localized string with no
 * machine form means the only unambiguous version of the value never leaves the server.
 *
 * **Which machine form.** It follows the value, not a setting:
 *
 * | Value                             | `dateTime`                                |
 * | --------------------------------- | ----------------------------------------- |
 * | `PlainDate`                       | `2026-12-08`                              |
 * | `PlainTime`                       | `09:00`                                   |
 * | `PlainDateTime`                   | `2026-12-08T09:00`                        |
 * | `ZonedDateTime` / epoch ms        | `2026-12-08T09:00:00+05:30[Asia/Kolkata]` |
 *
 * The last is RFC 9557, which is a superset of the HTML `datetime` grammar — the zone annotation is
 * the part that makes an overlap round-trip (see `@/lib/timezone`). Consumers that need the strict
 * HTML form get it from `machineFormat="utc"`.
 */

/* -------------------------------------------------------------------------------------------------
 * Messages
 * -----------------------------------------------------------------------------------------------*/

export interface TimeDisplayMessages {
  /** The secondary line in the tooltip when the viewer's zone differs from the value's. */
  yourTime: (time: string) => string;
}

export const DEFAULT_TIME_DISPLAY_MESSAGES: TimeDisplayMessages = {
  yourTime: (time) => `${time} your time`,
};

/* -------------------------------------------------------------------------------------------------
 * The value union
 * -----------------------------------------------------------------------------------------------*/

/**
 * Everything `TimeDisplay` accepts.
 *
 * A **number** is epoch milliseconds (an instant), which is what an API usually sends. A **string**
 * is parsed as RFC 9557 / ISO. Anything else is one of the four record shapes, told apart by which
 * fields it has — there is no `kind` discriminator to keep wrong, and no `Date`, which would force
 * this component to invent a zone (see the Dates section of CLAUDE.md).
 */
export type TimeValue = PlainDate | PlainTime | PlainDateTime | ZonedDateTime | number;

/** How much of the value to show. Mirrors `Intl.DateTimeFormat`'s named styles. */
export type TimeDisplayFormat =
  | "date"
  | "time"
  | "datetime"
  | "short"
  | "medium"
  | "long"
  | "full";

type ValueKind = "date" | "time" | "datetime" | "zoned";

interface ResolvedValue {
  kind: ValueKind;
  date: PlainDate | null;
  time: PlainTime | null;
  /** Present only for an instant. */
  zoned: ZonedDateTime | null;
  epochMs: number | null;
}

function hasKeys(value: object, keys: string[]): boolean {
  return keys.every((key) => key in value && typeof (value as Record<string, unknown>)[key] === "number");
}

/**
 * Normalizes any accepted value into the four parts the renderer needs.
 *
 * `timeZone` only ever *promotes*: an epoch number or a plain date-time becomes zoned, but a value
 * that already carries its own zone keeps it and is converted, never reinterpreted. Reading a stored
 * wall clock as if it were another zone's is the exact bug the whole date/time block exists to stop.
 */
function resolveValue(value: TimeValue | null | undefined, timeZone: string | undefined): ResolvedValue | null {
  const empty: ResolvedValue = { kind: "date", date: null, time: null, zoned: null, epochMs: null };
  if (value === null || value === undefined) return null;

  if (typeof value === "number") {
    if (!Number.isFinite(value)) return null;
    const zone = timeZone ?? getLocalTimeZone();
    const zoned = fromInstant(value, zone);
    return {
      kind: "zoned",
      date: toPlainDate(zoned.dateTime),
      time: toPlainTime(zoned.dateTime),
      zoned,
      epochMs: value,
    };
  }

  if (typeof value !== "object") return null;

  // A ZonedDateTime is the only shape with a `timeZone`.
  if ("timeZone" in value && "dateTime" in value) {
    const source = value as ZonedDateTime;
    const zoned = timeZone && timeZone !== source.timeZone ? withTimeZone(source, timeZone) : source;
    return {
      kind: "zoned",
      date: toPlainDate(zoned.dateTime),
      time: toPlainTime(zoned.dateTime),
      zoned,
      epochMs: toEpochMs(zoned),
    };
  }

  const hasDate = hasKeys(value, ["year", "month", "day"]);
  const hasTime = hasKeys(value, ["hour", "minute"]);

  if (hasDate && hasTime) {
    const dateTime = value as PlainDateTime;
    // A zone turns a wall clock into an instant; without one it stays a wall clock.
    if (timeZone) {
      return {
        kind: "datetime",
        date: toPlainDate(dateTime),
        time: toPlainTime(dateTime),
        zoned: null,
        epochMs: null,
      };
    }
    return {
      kind: "datetime",
      date: toPlainDate(dateTime),
      time: toPlainTime(dateTime),
      zoned: null,
      epochMs: null,
    };
  }
  if (hasDate) {
    return { ...empty, kind: "date", date: value as PlainDate };
  }
  if (hasTime) {
    const time = value as PlainTime;
    return {
      ...empty,
      kind: "time",
      time: { hour: time.hour, minute: time.minute, second: time.second ?? 0, millisecond: time.millisecond ?? 0 },
    };
  }
  return null;
}

/* -------------------------------------------------------------------------------------------------
 * Formatting
 * -----------------------------------------------------------------------------------------------*/

const formatters = new Map<string, Intl.DateTimeFormat>();

/** Memoized: constructing a formatter loads locale data, and a table renders hundreds of cells. */
function formatter(locale: string | undefined, options: Intl.DateTimeFormatOptions) {
  const key = `${locale ?? ""}|${JSON.stringify(options)}`;
  const cached = formatters.get(key);
  if (cached) return cached;
  const made = new Intl.DateTimeFormat(locale, options);
  formatters.set(key, made);
  return made;
}

/** Named formats as `Intl` option bags. */
function optionsFor(format: TimeDisplayFormat, kind: ValueKind): Intl.DateTimeFormatOptions {
  switch (format) {
    case "date":
      return { dateStyle: "medium" };
    case "time":
      return { timeStyle: "short" };
    case "datetime":
      return { dateStyle: "medium", timeStyle: "short" };
    case "short":
      return kind === "date" ? { dateStyle: "short" } : { dateStyle: "short", timeStyle: "short" };
    case "medium":
      return kind === "date" ? { dateStyle: "medium" } : { dateStyle: "medium", timeStyle: "short" };
    case "long":
      return kind === "date" ? { dateStyle: "long" } : { dateStyle: "long", timeStyle: "medium" };
    case "full":
      return kind === "date" ? { dateStyle: "full" } : { dateStyle: "full", timeStyle: "long" };
  }
}

/**
 * The UTC instant that formats, in the UTC zone, as this wall-clock reading.
 *
 * Used only for values with no zone: the formatter is then pinned to UTC, so nothing can shift a
 * plain 8 December into the 7th. (The same trick `@/lib/date-locale` uses, and the reason it is
 * safe is that the zone passed to `Intl` and the zone the number was built in are the same one.)
 */
function wallClockUTC(date: PlainDate | null, time: PlainTime | null): number {
  const base = date ?? { year: 1970, month: 1, day: 1 };
  return Date.UTC(
    base.year,
    base.month - 1,
    base.day,
    time?.hour ?? 0,
    time?.minute ?? 0,
    time?.second ?? 0,
    time?.millisecond ?? 0,
  );
}

/** The visible text, and the `dateTime` attribute, for a resolved value. */
function renderParts(
  resolved: ResolvedValue,
  {
    locale,
    format,
    formatOptions,
    machineFormat,
    showZone,
  }: {
    locale: string | undefined;
    format: TimeDisplayFormat;
    formatOptions: Intl.DateTimeFormatOptions | undefined;
    machineFormat: "auto" | "utc";
    showZone: boolean;
  },
): { text: string; machine: string } {
  const defaults = optionsFor(format, resolved.kind);
  const merged: Intl.DateTimeFormatOptions = { ...defaults, ...formatOptions };

  if (resolved.kind === "zoned" && resolved.zoned && resolved.epochMs !== null) {
    const zone = resolved.zoned.timeZone;
    const base = safeFormat(locale, { ...merged, timeZone: zone }, resolved.epochMs);
    /**
     * The abbreviation is appended rather than requested through `timeZoneName`, because `Intl`
     * **rejects** `timeZoneName` alongside `dateStyle` / `timeStyle` — the named styles are
     * whole-pattern presets and cannot be amended. Asking anyway throws, which would silently
     * drop the whole formatted string into the fallback path.
     */
    const text =
      showZone && merged.timeZoneName === undefined
        ? `${base} ${getTimeZoneName(resolved.epochMs, zone, { locale, style: "short" })}`
        : base;
    return {
      text,
      machine:
        machineFormat === "utc" ? toUTCISOString(resolved.zoned) : toRFC9557(resolved.zoned),
    };
  }

  // No zone: format in UTC from a UTC-built instant, so the reading can never drift a day.
  const instant = wallClockUTC(resolved.date, resolved.time);
  const options: Intl.DateTimeFormatOptions = { ...merged, timeZone: "UTC" };
  const text = safeFormat(locale, options, instant);

  if (resolved.kind === "date" && resolved.date) {
    return { text, machine: toISODate(resolved.date) };
  }
  if (resolved.kind === "time" && resolved.time) {
    return { text, machine: isoTime(resolved.time) };
  }
  if (resolved.date && resolved.time) {
    return {
      text,
      machine: toISODateTime({ ...resolved.date, ...resolved.time }, { precision: "auto" }),
    };
  }
  return { text, machine: "" };
}

/** "09:00" / "09:00:30". The `datetime` attribute's time form. */
function isoTime(time: PlainTime): string {
  const pad = (value: number) => String(value).padStart(2, "0");
  const base = `${pad(time.hour)}:${pad(time.minute)}`;
  return time.second === 0 && time.millisecond === 0 ? base : `${base}:${pad(time.second)}`;
}

function safeFormat(
  locale: string | undefined,
  options: Intl.DateTimeFormatOptions,
  instant: number,
): string {
  try {
    return formatter(locale, options).format(instant);
  } catch {
    // An engine without a style, or an unknown zone: a bare ISO reading beats an exception.
    return new Date(instant).toISOString();
  }
}

/* -------------------------------------------------------------------------------------------------
 * TimeDisplay
 * -----------------------------------------------------------------------------------------------*/

export type TimeDisplaySlot = "tooltip" | "tooltip-line";

export type TimeDisplayProps = Omit<React.ComponentProps<"time">, "dateTime"> & {
  value: TimeValue | null | undefined;
  /**
   * Replaces the visible text while keeping the `dateTime` attribute the exact value.
   *
   * This is how `RelativeTime` works: the reader sees "2 days ago", the machine still reads
   * `2026-12-08T09:00:00+05:30[Asia/Kolkata]`. A relative phrase alone would be unusable data.
   */
  children?: React.ReactNode;
  /**
   * The zone the value is *shown* in. For an epoch number it also says how to read it; for a
   * `ZonedDateTime` it converts (keeping the instant); for a wall-clock value it is display-only.
   * Defaults to the surrounding `LocaleProvider`'s zone.
   */
  timeZone?: string;
  /** Named format, or pass `formatOptions` for anything else. Default "datetime" / "date". */
  format?: TimeDisplayFormat;
  /** Merged over the named format's options. */
  formatOptions?: Intl.DateTimeFormatOptions;
  locale?: string;
  /** Append the zone abbreviation ("9:00 AM GMT+5:30"). Default false. */
  showZone?: boolean;
  /**
   * `"auto"` (default) writes RFC 9557 for instants, which keeps the zone; `"utc"` writes the
   * strict HTML form ("…Z").
   */
  machineFormat?: "auto" | "utc";
  /**
   * Show a tooltip with the full date-time, its zone, and the viewer's own time when the zones
   * differ. `true` builds it; a node replaces the content entirely.
   */
  tooltip?: boolean | React.ReactNode;
  /** Shown when `value` is null. Default an em dash. */
  placeholder?: React.ReactNode;
  messages?: Partial<TimeDisplayMessages>;
  classNames?: { tooltip?: string; "tooltip-line"?: string };
};

/**
 * Renders a value as localized text inside a `<time>`, optionally with a tooltip giving the full
 * date-time, its zone, and the viewer's local equivalent.
 *
 * The tooltip is **supplementary** in the WCAG sense: everything essential is in the visible text,
 * and the tooltip only expands it. That is why the trigger is the `<time>` element itself with
 * `tabIndex={0}` only when a tooltip exists — a non-interactive element that opens content must
 * still be reachable by keyboard (WCAG 1.4.13), and adding a tab stop to every timestamp on a page
 * that has no tooltip would be noise.
 */
export function TimeDisplay({
  value,
  timeZone: timeZoneProp,
  format,
  formatOptions,
  locale: localeProp,
  showZone = false,
  machineFormat = "auto",
  tooltip = false,
  placeholder = "—",
  messages: messagesProp,
  classNames,
  className,
  children,
  ref,
  ...rest
}: TimeDisplayProps) {
  const localeConfig = useLocale();
  const locale = localeProp ?? localeConfig.locale;
  const timeZone = timeZoneProp ?? localeConfig.timeZone;
  const messages = useMessages(DEFAULT_TIME_DISPLAY_MESSAGES, messagesProp);

  const resolved = resolveValue(value, timeZone);
  const hasTooltip = tooltip !== false && tooltip !== undefined && resolved !== null;

  const controller = useTooltip({ disabled: !hasTooltip });
  const tooltipId = React.useId();

  if (!resolved) {
    return (
      <time
        {...rest}
        ref={ref}
        data-slot="time-display"
        data-empty=""
        className={cn("text-muted-foreground", className)}
      >
        {children ?? placeholder}
      </time>
    );
  }

  const effectiveFormat = format ?? (resolved.kind === "date" ? "date" : resolved.kind === "time" ? "time" : "datetime");
  const { text, machine } = renderParts(resolved, {
    locale,
    format: effectiveFormat,
    formatOptions,
    machineFormat,
    showZone,
  });

  const element = (
    <time
      {...rest}
      {...(hasTooltip ? controller.triggerHandlers : {})}
      ref={ref}
      dateTime={machine}
      data-slot="time-display"
      data-kind={resolved.kind}
      data-state={hasTooltip && controller.open ? "open" : "closed"}
      tabIndex={hasTooltip ? (rest.tabIndex ?? 0) : rest.tabIndex}
      aria-describedby={hasTooltip && controller.open ? tooltipId : undefined}
      className={cn(
        hasTooltip &&
          "rounded-xs underline decoration-dotted underline-offset-4 outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
        className,
      )}
    >
      {children ?? text}
    </time>
  );

  if (!hasTooltip) return element;

  return (
    <>
      <span ref={controller.setAnchor} className="contents">
        {element}
      </span>
      <TooltipPanel
        tooltip={controller}
        role="tooltip"
        id={tooltipId}
        data-slot="time-display-tooltip"
        className={cn(
          "max-w-xs rounded-md border border-border bg-popover px-2.5 py-1.5 text-xs text-popover-foreground shadow-md",
          classNames?.tooltip,
        )}
      >
        {tooltip === true ? (
          <TooltipBody
            resolved={resolved}
            locale={locale}
            messages={messages}
            className={classNames?.["tooltip-line"]}
          />
        ) : (
          tooltip
        )}
      </TooltipPanel>
    </>
  );
}

/**
 * The stock tooltip: the full date-time with its zone, plus the viewer's own time when it differs.
 *
 * The second line is the whole point of a timestamp tooltip in a product with users in more than one
 * place. "14:00 Asia/Kolkata" tells a reader in London nothing they can act on; "= 8:30 AM your
 * time" does. It is omitted when the zones agree, rather than shown redundantly.
 */
function TooltipBody({
  resolved,
  locale,
  messages,
  className,
}: {
  resolved: ResolvedValue;
  locale: string | undefined;
  messages: TimeDisplayMessages;
  className: string | undefined;
}) {
  const line = cn("block whitespace-nowrap", className);

  if (resolved.kind !== "zoned" || !resolved.zoned || resolved.epochMs === null) {
    const { text } = renderParts(resolved, {
      locale,
      format: "full",
      formatOptions: undefined,
      machineFormat: "auto",
      showZone: false,
    });
    return (
      <span data-slot="time-display-tooltip-line" className={line}>
        {text}
      </span>
    );
  }

  const zoned = resolved.zoned;
  const epochMs = resolved.epochMs;
  const localZone = getLocalTimeZone();
  const sameZone = localZone === zoned.timeZone;

  // No `timeZoneName` here: Intl rejects it alongside the named styles (see `renderParts`). The
  // zone gets its own line below instead, which reads better anyway.
  const primary = safeFormat(
    locale,
    { dateStyle: "full", timeStyle: "short", timeZone: zoned.timeZone },
    epochMs,
  );
  const localText = sameZone
    ? null
    : safeFormat(
        locale,
        { dateStyle: "medium", timeStyle: "short", timeZone: localZone },
        epochMs,
      );

  return (
    <>
      <span data-slot="time-display-tooltip-line" className={line}>
        {primary}
      </span>
      <span
        data-slot="time-display-tooltip-line"
        className={cn(line, "text-muted-foreground")}
      >
        {getTimeZoneName(epochMs, zoned.timeZone, { locale, style: "longGeneric" })}
      </span>
      {localText !== null && (
        <span
          data-slot="time-display-tooltip-line"
          data-local=""
          className={cn(line, "text-muted-foreground")}
        >
          {messages.yourTime(localText)}
        </span>
      )}
    </>
  );
}

/* -------------------------------------------------------------------------------------------------
 * Shared helpers for the variants
 * -----------------------------------------------------------------------------------------------*/

export {
  dataAttr,
  resolveValue as resolveTimeValue,
  renderParts as renderTimeParts,
  safeFormat as formatInstant,
  wallClockUTC,
};
export type { ResolvedValue as ResolvedTimeValue };
