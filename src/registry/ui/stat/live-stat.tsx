import { useReducedMotionConfig } from "motion/react";
import { cn } from "@/lib/utils";
import { useMessages } from "@/lib/locale";
import { DEFAULT_STAT_MESSAGES, Stat, type StatMessages, type StatProps } from "./stat";

export interface LiveStatMessages extends StatMessages {
  /** Indicator text while updates are arriving. */
  liveIndicator: string;
  /** Indicator text while paused. */
  pausedIndicator: string;
}

export const DEFAULT_LIVE_STAT_MESSAGES: LiveStatMessages = {
  ...DEFAULT_STAT_MESSAGES,
  liveIndicator: "Live",
  pausedIndicator: "Paused",
};

export interface LiveStatProps extends Omit<StatProps, "live" | "messages"> {
  /** Announce changes in the polite live region. Default true. */
  announce?: boolean;
  /** Updates are arriving (the indicator says "Live"); false shows "Paused". Default true. */
  streaming?: boolean;
  /** Show the Live / Paused indicator. Default true. */
  showIndicator?: boolean;
  /**
   * At most one announcement per this many ms; it speaks the value current when it fires, so a
   * fast stream is heard as a calm update, never as every tick. Default 5000.
   */
  liveDebounce?: number;
  messages?: Partial<LiveStatMessages>;
}

/**
 * A streaming KPI: the value counts to each new reading, and changes are announced politely at
 * most once per `liveDebounce` (5 s), always with the latest value ("Active users: 1,284").
 * A Live / Paused indicator is shown in words, with a pulsing dot that is static under reduced
 * motion (where the value also jumps straight to each reading). Pass `announce={false}` when the
 * page already announces the stream another way.
 */
export function LiveStat({
  announce = true,
  streaming = true,
  showIndicator = true,
  liveDebounce = 5000,
  messages: messagesProp,
  footer,
  ...props
}: LiveStatProps) {
  const messages = useMessages(DEFAULT_LIVE_STAT_MESSAGES, messagesProp);
  const reduced = useReducedMotionConfig() ?? false;
  const indicator = showIndicator ? (
    <span
      data-slot="live-stat-indicator"
      data-state={streaming ? "live" : "paused"}
      className="inline-flex items-center gap-1.5 font-medium"
    >
      <span aria-hidden className="relative inline-flex size-2">
        {streaming && !reduced ? (
          <span className="absolute inset-0 animate-ping rounded-full bg-(--stat-positive-color) opacity-60" />
        ) : null}
        <span
          className={cn(
            "relative inline-flex size-2 rounded-full",
            streaming ? "bg-(--stat-positive-color)" : "bg-muted-foreground",
          )}
        />
      </span>
      {streaming ? messages.liveIndicator : messages.pausedIndicator}
    </span>
  ) : null;

  return (
    <Stat
      {...props}
      live={announce}
      liveDebounce={liveDebounce}
      messages={messagesProp}
      footer={
        indicator || footer ? (
          <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
            {indicator}
            {footer}
          </span>
        ) : undefined
      }
    />
  );
}
