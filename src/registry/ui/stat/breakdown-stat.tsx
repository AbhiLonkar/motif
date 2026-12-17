import * as React from "react";
import { cn } from "@/lib/utils";
import { useMessages, useResolvedLocale } from "@/lib/locale";
import { DEFAULT_STAT_MESSAGES, formatStatValue, Stat, type StatMessages, type StatProps } from "./stat";

export interface BreakdownStatPart {
  label: string;
  value: number | null | undefined;
  /** Token name (`"chart-3"`), a custom property (`"--brand"`) or any CSS colour. Default: `--chart-<n>` in order. */
  color?: string;
}

export interface BreakdownStatMessages extends StatMessages {
  /** Accessible name of the legend list. */
  breakdownLabel: (label: string) => string;
  /** The folded remainder: "Other (3)". */
  other: (count: number) => string;
}

export const DEFAULT_BREAKDOWN_STAT_MESSAGES: BreakdownStatMessages = {
  ...DEFAULT_STAT_MESSAGES,
  breakdownLabel: (label) => `${label} breakdown`,
  other: (count) => `Other (${count})`,
};

export interface BreakdownStatProps extends Omit<StatProps, "value" | "progress" | "messages"> {
  /** The headline value. Default: the sum of the valid parts. */
  value?: number | null;
  /** The parts, in the order they are drawn and listed. Negative and non-finite parts are left out. */
  parts: readonly BreakdownStatPart[];
  /** At most this many entries; the smallest of the rest fold into "Other". Default 5 (max 8). */
  maxParts?: number;
  /** Show each part's share. Default true. */
  showPercent?: boolean;
  messages?: Partial<BreakdownStatMessages>;
}

/**
 * Whole-number percentages that always sum to 100 (largest-remainder method), or all zeros when
 * the total is 0. Never NaN.
 */
export function breakdownPercents(values: readonly number[]): number[] {
  const clean = values.map((v) => (Number.isFinite(v) && v > 0 ? v : 0));
  const total = clean.reduce((s, v) => s + v, 0);
  if (!(total > 0) || !Number.isFinite(total)) return clean.map(() => 0);
  const raw = clean.map((v) => (v / total) * 100);
  const floors = raw.map(Math.floor);
  let left = 100 - floors.reduce((s, v) => s + v, 0);
  const order = raw.map((v, i) => ({ i, r: v - Math.floor(v) })).sort((a, b) => b.r - a.r || a.i - b.i);
  for (const { i } of order) {
    if (left <= 0) break;
    floors[i] = (floors[i] ?? 0) + 1;
    left--;
  }
  return floors;
}

function partColor(color: string | undefined, index: number) {
  if (!color) return `var(--chart-${(index % 8) + 1})`;
  if (/^chart-[\w-]+$/.test(color)) return `var(--${color})`;
  if (color.startsWith("--")) return `var(${color})`;
  return color;
}

interface Entry {
  label: string;
  value: number;
  color: string;
}

/**
 * A KPI with a mini stacked bar of its parts ("Sessions 41.2K: mobile, desktop, tablet") and a
 * text legend: every part is listed with its value and share, so nothing relies on colour. The
 * bar itself is `aria-hidden` (the legend is the accessible version); segments are separated by
 * a hairline so adjacent colours never merge. Colours follow the parts' order (`--chart-1…8`,
 * "Other" in `--chart-neutral`), never their size.
 */
export function BreakdownStat({
  parts,
  value,
  maxParts = 5,
  showPercent = true,
  messages: messagesProp,
  children,
  className,
  classNames,
  format = "number",
  locale: localeProp,
  compactThreshold,
  ...props
}: BreakdownStatProps) {
  const messages = useMessages(DEFAULT_BREAKDOWN_STAT_MESSAGES, messagesProp);
  const locale = useResolvedLocale(localeProp);
  const status = props.status ?? "ready";
  const limit = Number.isFinite(maxParts) ? Math.min(8, Math.max(1, Math.floor(maxParts))) : 5;

  const valid = parts
    .map((part, index) => ({ part, index }))
    .filter(({ part }) => typeof part.value === "number" && Number.isFinite(part.value) && part.value >= 0);

  let entries: Entry[];
  if (valid.length > limit) {
    const keep = new Set(
      [...valid]
        .sort((a, b) => (b.part.value ?? 0) - (a.part.value ?? 0) || a.index - b.index)
        .slice(0, limit - 1)
        .map(({ index }) => index),
    );
    const kept = valid.filter(({ index }) => keep.has(index));
    const rest = valid.filter(({ index }) => !keep.has(index));
    entries = [
      ...kept.map(({ part }, i) => ({ label: part.label, value: part.value ?? 0, color: partColor(part.color, i) })),
      {
        label: messages.other(rest.length),
        value: rest.reduce((s, { part }) => s + (part.value ?? 0), 0),
        color: "var(--chart-neutral)",
      },
    ];
  } else {
    entries = valid.map(({ part }, i) => ({ label: part.label, value: part.value ?? 0, color: partColor(part.color, i) }));
  }

  const sum = entries.reduce((s, e) => s + e.value, 0);
  const headline = value !== undefined ? value : entries.length > 0 && Number.isFinite(sum) ? sum : null;
  const percents = breakdownPercents(entries.map((e) => e.value));
  const total = Number.isFinite(sum) ? sum : 0;
  const fmt = (n: number) => formatStatValue(n, format, { locale, compactThreshold });
  const percentFormat = (n: number) => formatStatValue(n / 100, "percent", { locale }).text;

  let breakdown: React.ReactNode = null;
  if (status === "loading") {
    breakdown = <span aria-hidden data-slot="breakdown-stat-bar" className="block h-(--stat-bar-height) w-full rounded-full bg-muted" />;
  } else if (entries.length > 0) {
    breakdown = (
      <div className="flex w-full min-w-0 flex-col gap-2">
        <div
          aria-hidden
          data-slot="breakdown-stat-bar"
          className="flex h-(--stat-bar-height) w-full gap-px overflow-hidden rounded-full"
        >
          {total > 0 ? (
            entries.map((entry, i) =>
              entry.value > 0 ? (
                <span
                  key={i}
                  data-slot="breakdown-stat-segment"
                  className="h-full min-w-0.5"
                  style={{ flexGrow: entry.value / total, flexBasis: 0, backgroundColor: entry.color }}
                />
              ) : null,
            )
          ) : (
            <span className="h-full flex-1 bg-muted" />
          )}
        </div>
        <ul
          role="list"
          aria-label={messages.breakdownLabel(props.label)}
          data-slot="breakdown-stat-legend"
          className="m-0 grid list-none gap-1 p-0 text-xs"
        >
          {entries.map((entry, i) => {
            const formatted = fmt(entry.value);
            return (
              <li key={i} data-slot="breakdown-stat-item" className="flex min-w-0 items-center gap-2">
                <span aria-hidden className="size-2.5 shrink-0 rounded-xs" style={{ backgroundColor: entry.color }} />
                <span className="min-w-0 flex-1 truncate text-muted-foreground">{entry.label}</span>
                <span className="font-medium text-foreground tabular-nums" title={formatted.compact ? formatted.full : undefined}>
                  {formatted.compact ? (
                    <>
                      <span aria-hidden>{formatted.text}</span>
                      <span className="sr-only">{formatted.full}</span>
                    </>
                  ) : (
                    formatted.text
                  )}
                </span>
                {showPercent ? (
                  <span className="min-w-10 text-end text-muted-foreground tabular-nums">{percentFormat(percents[i] ?? 0)}</span>
                ) : null}
              </li>
            );
          })}
        </ul>
      </div>
    );
  }

  return (
    <Stat
      {...props}
      value={headline}
      format={format}
      locale={localeProp}
      compactThreshold={compactThreshold}
      messages={messagesProp}
      className={cn("[--stat-bar-height:0.5rem]", className)}
      classNames={classNames}
    >
      {breakdown}
      {children}
    </Stat>
  );
}
