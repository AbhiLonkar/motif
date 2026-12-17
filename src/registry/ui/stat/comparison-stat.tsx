import * as React from "react";
import { useReducedMotionConfig } from "motion/react";
import { CircleAlert } from "lucide-react";
import { cn } from "@/lib/utils";
import { dataAttr, type SlotClassNames } from "@/lib/compose";
import { useMessages, useResolvedLocale } from "@/lib/locale";
import {
  computeDelta,
  DEFAULT_STAT_MESSAGES,
  deltaSentiment,
  StatDelta,
  StatInfo,
  StatValue,
  statVariants,
  type StatDeltaDisplay,
  type StatFormat,
  type StatMessages,
  type StatPositiveDirection,
  type StatSize,
  type StatVariant,
} from "./stat";

export interface ComparisonStatMessages extends StatMessages {
  /** Default heading of the current column. */
  currentPeriod: string;
  /** Default heading of the previous column. */
  previousPeriod: string;
}

export const DEFAULT_COMPARISON_STAT_MESSAGES: ComparisonStatMessages = {
  ...DEFAULT_STAT_MESSAGES,
  currentPeriod: "This period",
  previousPeriod: "Previous period",
};

export type ComparisonStatSlot =
  | "label"
  | "link"
  | "periods"
  | "period"
  | "value"
  | "previousValue"
  | "delta"
  | "skeleton"
  | "error"
  | "retry"
  | "footer";

export interface ComparisonStatProps extends Omit<React.ComponentProps<"div">, "children"> {
  label: string;
  value: number | null | undefined;
  previous: number | null | undefined;
  /** Heading of the current column ("December"). Default "This period". */
  currentLabel?: string;
  /** Heading of the previous column ("November"). Default "Previous period". */
  previousLabel?: string;
  positiveDirection?: StatPositiveDirection;
  /** Default "both": the percentage and the absolute change. */
  deltaDisplay?: StatDeltaDisplay;
  /** Spoken (and shown) after the change: "vs November". Optional, the columns already say it. */
  period?: string;
  flatThreshold?: number;
  format?: StatFormat;
  locale?: string;
  compactThreshold?: number | false;
  animateOnMount?: boolean;
  description?: React.ReactNode;
  href?: string;
  linkProps?: Omit<React.ComponentProps<"a">, "href" | "children">;
  status?: "ready" | "loading" | "refetching" | "error";
  error?: React.ReactNode;
  onRetry?: () => void;
  footer?: React.ReactNode;
  variant?: StatVariant | null;
  size?: StatSize | null;
  messages?: Partial<ComparisonStatMessages>;
  classNames?: SlotClassNames<ComparisonStatSlot>;
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

/**
 * Two periods side by side (this month | last month), both values in full, and the change
 * between them underneath. The columns are a `<dl>` of period → value, so a screen reader hears
 * "Revenue. This month, $12,400. Last month, $11,000. Up 12.7% ($1,400), favourable." The
 * columns stack when the card is narrower than 18rem (a container query, not the viewport).
 *
 * Built from Stat's parts (surface, StatValue, StatDelta, StatInfo) rather than Stat itself,
 * because the value area is two values instead of one; the states, data attributes and
 * stretched link behave exactly like Stat's.
 */
export function ComparisonStat({
  label,
  value,
  previous,
  currentLabel,
  previousLabel,
  positiveDirection = "up",
  deltaDisplay = "both",
  period,
  flatThreshold,
  format = "number",
  locale: localeProp,
  compactThreshold,
  animateOnMount = true,
  description,
  href,
  linkProps,
  status = "ready",
  error,
  onRetry,
  footer,
  variant,
  size,
  messages: messagesProp,
  classNames,
  className,
  ...props
}: ComparisonStatProps) {
  const messages = useMessages(DEFAULT_COMPARISON_STAT_MESSAGES, messagesProp);
  const locale = useResolvedLocale(localeProp);
  const reduced = useReducedMotionConfig() ?? false;
  const loading = status === "loading";
  const failed = status === "error";
  const hasValue = isFiniteNumber(value);
  const hasAny = hasValue || isFiniteNumber(previous);
  const delta = computeDelta(value, previous, { flatThreshold });
  const direction = delta?.direction;
  const sentiment = direction ? deltaSentiment(direction, positiveDirection) : undefined;
  const state = loading ? "loading" : failed ? "error" : !hasValue ? "empty" : "ready";

  const regionRef = React.useRef<HTMLSpanElement>(null);
  const errorText = typeof error === "string" ? error : messages.error;
  React.useEffect(() => {
    if (failed && regionRef.current) regionRef.current.textContent = errorText;
  }, [failed, errorText]);

  const pulse = reduced ? "" : "animate-pulse";
  const skeleton = (
    <span
      aria-hidden
      data-slot="stat-skeleton"
      className={cn("block h-(--stat-value-size) w-24 max-w-full rounded-md bg-muted", pulse, classNames?.skeleton)}
    />
  );
  const valueProps = { format, locale, compactThreshold, animateOnMount, messages: messagesProp };
  const valueClass = "text-(length:--stat-value-size) leading-tight font-semibold tracking-tight";

  const errorBlock = (compact: boolean) => (
    <div
      data-slot="stat-error"
      className={cn("flex flex-wrap items-center gap-x-2 gap-y-1", compact ? "text-xs" : "text-sm", classNames?.error)}
    >
      <CircleAlert aria-hidden className={cn("shrink-0 text-destructive", compact ? "size-3.5" : "size-4")} />
      <span className="text-foreground">{error ?? messages.error}</span>
      {onRetry ? (
        <button
          type="button"
          data-slot="stat-retry"
          onClick={onRetry}
          className={cn(
            "relative z-10 rounded-sm font-medium text-primary underline-offset-4 outline-none hover:underline",
            "focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
            classNames?.retry,
          )}
        >
          {messages.retry}
        </button>
      ) : null}
    </div>
  );

  return (
    <div
      data-slot="stat"
      data-state={state}
      data-direction={direction}
      data-sentiment={sentiment}
      data-refetching={dataAttr(status === "refetching")}
      aria-busy={loading || status === "refetching" ? true : undefined}
      className={cn(statVariants({ variant, size }), "@container", className)}
      {...props}
    >
      <div
        data-slot="stat-label"
        className={cn("flex min-w-0 items-center gap-1 text-sm font-medium text-muted-foreground", classNames?.label)}
      >
        {href ? (
          <a
            href={href}
            data-slot="stat-link"
            {...linkProps}
            className={cn(
              "min-w-0 truncate rounded-sm outline-none after:absolute after:inset-0 after:z-0 after:rounded-[inherit] after:content-['']",
              "hover:text-foreground",
              classNames?.link,
              linkProps?.className,
            )}
          >
            {label}
          </a>
        ) : (
          <span className="min-w-0 truncate">{label}</span>
        )}
        {description ? <StatInfo label={label} description={description} messages={messagesProp} /> : null}
      </div>

      {loading ? <span className="sr-only">{messages.loading}</span> : null}

      {failed && !hasAny ? (
        errorBlock(false)
      ) : (
        <dl
          data-slot="comparison-stat-periods"
          className={cn("grid grid-cols-1 gap-x-4 gap-y-2 @[18rem]:grid-cols-2", classNames?.periods)}
        >
          <div data-slot="comparison-stat-period" data-period="current" className={cn("flex min-w-0 flex-col gap-0.5", classNames?.period)}>
            <dt className="truncate text-xs text-muted-foreground">{currentLabel ?? messages.currentPeriod}</dt>
            <dd className="min-w-0">
              {loading ? skeleton : <StatValue value={value} {...valueProps} className={cn(valueClass, classNames?.value)} />}
            </dd>
          </div>
          <div
            data-slot="comparison-stat-period"
            data-period="previous"
            className={cn("flex min-w-0 flex-col gap-0.5 @[18rem]:border-s @[18rem]:border-border @[18rem]:ps-4", classNames?.period)}
          >
            <dt className="truncate text-xs text-muted-foreground">{previousLabel ?? messages.previousPeriod}</dt>
            <dd className="min-w-0">
              {loading ? (
                skeleton
              ) : (
                <StatValue
                  value={previous}
                  {...valueProps}
                  className={cn(valueClass, "text-muted-foreground", classNames?.previousValue)}
                />
              )}
            </dd>
          </div>
        </dl>
      )}

      {loading ? (
        <span aria-hidden className={cn("block h-4 w-24 rounded-sm bg-muted", pulse)} />
      ) : hasAny ? (
        <p data-slot="comparison-stat-delta" className={cn("min-w-0", classNames?.delta)}>
          <StatDelta
            value={value}
            previous={previous}
            positiveDirection={positiveDirection}
            display={deltaDisplay}
            format={format}
            locale={locale}
            compactThreshold={compactThreshold}
            period={period}
            flatThreshold={flatThreshold}
            messages={messagesProp}
          />
        </p>
      ) : null}

      {failed && hasAny ? errorBlock(true) : null}

      {footer ? (
        <div
          data-slot="stat-footer"
          className={cn("relative z-10 w-full min-w-0 text-xs text-muted-foreground", classNames?.footer)}
        >
          {footer}
        </div>
      ) : null}
      <span ref={regionRef} role="status" aria-live="polite" className="sr-only" />
    </div>
  );
}
