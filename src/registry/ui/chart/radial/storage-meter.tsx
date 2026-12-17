import * as React from "react";
import { cn } from "@/lib/utils";
import { useMessages, useResolvedLocale } from "@/lib/locale";
import { getNumberFormat } from "@/lib/chart-format";
import {
  DEFAULT_RADIAL_MESSAGES,
  RadialProgress,
  formatRadialPercent,
  type RadialAccessibleName,
  type RadialMessages,
  type RadialSize,
} from "./radial";

/**
 * Storage usage as a meter: used of total, in formatted bytes.
 *
 * **1000 or 1024?** `base={1000}` (default) is SI: 1 GB = 10⁹ bytes. It is what macOS, iOS,
 * Android and every drive manufacturer report, and what `Intl.NumberFormat`'s byte units
 * ("kB", "MB", "GB") mean. `base={1024}` divides by powers of 1024, as Windows Explorer does;
 * `Intl` has no IEC units (KiB, MiB), so the labels stay "KB / MB / GB", which is exactly
 * Windows' convention. Pick the base your users' operating system shows, or numbers won't match
 * what they see elsewhere.
 *
 * `role="meter"` (a measurement, not task progress). The ring turns
 * `--storage-meter-warning-color` from `warnAt` (80%) and `--storage-meter-critical-color` at
 * `criticalAt` (95%), and the text says
 * "Almost full" / "Full", so the state never rests on colour alone.
 */

export type ByteBase = 1000 | 1024;

const UNITS = ["byte", "kilobyte", "megabyte", "gigabyte", "terabyte", "petabyte"] as const;

/** "12.4 GB": bytes with the largest unit that keeps the number ≥ 1, through Intl. */
export function formatBytes(
  bytes: number,
  { locale, base = 1000, maximumFractionDigits }: { locale?: string; base?: ByteBase; maximumFractionDigits?: number } = {},
): string {
  if (!Number.isFinite(bytes)) return "";
  const step = base === 1024 ? 1024 : 1000;
  let value = Math.abs(bytes);
  let unit = 0;
  while (value >= step && unit < UNITS.length - 1) {
    value /= step;
    unit++;
  }
  const digits = maximumFractionDigits ?? (unit === 0 ? 0 : value < 10 ? 1 : 0);
  const signed = bytes < 0 ? -value : value;
  return getNumberFormat(locale, {
    style: "unit",
    unit: UNITS[unit] ?? "byte",
    unitDisplay: "short",
    maximumFractionDigits: Math.min(20, Math.max(0, digits)),
  }).format(signed);
}

export type StorageMeterSlot = "ring" | "text" | "used" | "free" | "status";

export type StorageMeterProps = Omit<React.ComponentProps<"div">, "children" | "role" | "aria-label" | "aria-labelledby"> &
  RadialAccessibleName & {
    /** Bytes used. */
    used: number | null | undefined;
    /** Capacity in bytes. Non-finite or ≤ 0 shows "No data". */
    total: number | null | undefined;
    /** 1000 (SI, default) or 1024 (Windows-style). See the file header. */
    base?: ByteBase;
    /** Fraction from which the ring turns to the warning colour. Default 0.8. */
    warnAt?: number;
    /** Fraction from which the ring turns to the critical colour. Default 0.95. */
    criticalAt?: number;
    size?: RadialSize | null;
    thickness?: number;
    locale?: string;
    messages?: Partial<RadialMessages>;
    classNames?: Partial<Record<StorageMeterSlot, string>>;
  };

/** Used / total storage: a meter ring with the percentage inside and the amounts beside it. */
export function StorageMeter({
  used,
  total,
  base = 1000,
  warnAt = 0.8,
  criticalAt = 0.95,
  size = "lg",
  thickness = 12,
  locale: localeProp,
  messages: messageOverrides,
  className,
  classNames,
  "aria-label": ariaLabel,
  "aria-labelledby": ariaLabelledBy,
  ...props
}: StorageMeterProps) {
  const messages = useMessages(DEFAULT_RADIAL_MESSAGES, messageOverrides);
  const locale = useResolvedLocale(localeProp);
  const valid =
    typeof used === "number" && typeof total === "number" && Number.isFinite(used) && Number.isFinite(total) && total > 0;
  const usedBytes = valid ? Math.min(total, Math.max(0, used)) : null;
  const fraction = valid && usedBytes !== null ? usedBytes / total : 0;
  const fmt = (bytes: number) => formatBytes(bytes, { locale, base });
  const percent = formatRadialPercent(fraction, locale);
  const usedText = valid && usedBytes !== null ? messages.storageUsed({ used: fmt(usedBytes), total: fmt(total), percent }) : messages.noValue;
  const freeText = valid && usedBytes !== null ? messages.storageFree({ free: fmt(total - usedBytes) }) : "";
  const critical = valid && fraction >= criticalAt;
  const warning = valid && !critical && fraction >= warnAt;
  const status = !valid ? null : fraction >= 1 ? messages.storageFull : critical || warning ? messages.storageAlmostFull : null;
  const valueText = [valid ? `${usedText} (${percent})` : usedText, status].filter(Boolean).join(", ");
  const name: { "aria-label": string } | { "aria-labelledby": string } =
    ariaLabelledBy !== undefined ? { "aria-labelledby": ariaLabelledBy } : { "aria-label": ariaLabel ?? "" };

  return (
    <div
      data-slot="storage-meter"
      data-state={!valid ? "empty" : critical ? "critical" : warning ? "warning" : "ok"}
      className={cn("inline-flex max-w-full min-w-0 items-center gap-3", className)}
      {...props}
    >
      <RadialProgress
        {...name}
        semantics="meter"
        value={valid && usedBytes !== null ? usedBytes : null}
        min={0}
        max={valid ? total : 1}
        valueText={valueText}
        size={size}
        thickness={thickness}
        locale={locale}
        messages={messageOverrides}
        className={cn(
          critical && "[--radial-color:var(--storage-meter-critical-color,var(--chart-negative))]",
          warning && "[--radial-color:var(--storage-meter-warning-color,color-mix(in_oklch,var(--warning)_70%,var(--color-foreground)))]",
          classNames?.ring,
        )}
      >
        {valid ? percent : "—"}
      </RadialProgress>
      <div aria-hidden data-slot="storage-meter-text" className={cn("grid min-w-0 gap-0.5 text-sm", classNames?.text)}>
        <span data-slot="storage-meter-used" className={cn("font-medium text-foreground tabular-nums", classNames?.used)}>
          {usedText}
        </span>
        {freeText && (
          <span data-slot="storage-meter-free" className={cn("text-xs text-muted-foreground tabular-nums", classNames?.free)}>
            {freeText}
          </span>
        )}
        {status && (
          <span data-slot="storage-meter-status" className={cn("text-xs font-medium text-foreground", classNames?.status)}>
            {status}
          </span>
        )}
      </div>
    </div>
  );
}
