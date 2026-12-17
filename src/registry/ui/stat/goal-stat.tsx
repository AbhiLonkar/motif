import * as React from "react";
import { motion, useReducedMotionConfig } from "motion/react";
import { cn } from "@/lib/utils";
import { dataAttr } from "@/lib/compose";
import { duration, ease } from "@/lib/motion";
import { useMessages, useResolvedLocale } from "@/lib/locale";
import { DEFAULT_STAT_MESSAGES, formatStatValue, Stat, type StatMessages, type StatProps } from "./stat";

export interface GoalStatProgressInfo {
  /** Share of the target, formatted ("72%"). May exceed 100% ("120%"). */
  percent: string;
  value: string;
  target: string;
  /** What is left, formatted, while below the target. */
  remaining?: string;
  /** How far past the target, formatted, once over it. */
  exceeded?: string;
}

export interface GoalStatMessages extends StatMessages {
  /** Accessible name of the progress bar. */
  progressLabel: (label: string) => string;
  /** `aria-valuetext`: the full spoken state. */
  progressValue: (info: GoalStatProgressInfo) => string;
  /** The visible line under the bar (start side). */
  progressCaption: (info: GoalStatProgressInfo) => string;
  /** The visible target (end side). */
  targetCaption: (target: string) => string;
  /** Shown instead of a bar when there is no valid target (missing, 0, negative, NaN). */
  noTarget: string;
}

export const DEFAULT_GOAL_STAT_MESSAGES: GoalStatMessages = {
  ...DEFAULT_STAT_MESSAGES,
  progressLabel: (label) => `${label}, progress to target`,
  progressValue: ({ percent, value, target, remaining, exceeded }) =>
    `${percent} of target, ${value} of ${target}` +
    (remaining ? `, ${remaining} to go` : exceeded ? `, ${exceeded} over target` : ", target reached"),
  progressCaption: ({ percent, remaining, exceeded }) =>
    remaining ? `${percent} · ${remaining} to go` : exceeded ? `${percent} · ${exceeded} over` : `${percent} · Target reached`,
  targetCaption: (target) => `Target ${target}`,
  noTarget: "No target set",
};

export type GoalStatProgressRole = "progressbar" | "meter";

export interface GoalStatProps extends Omit<StatProps, "progress" | "messages"> {
  /** The goal. Missing, zero, negative or non-finite: no bar, "No target set". */
  target: number | null | undefined;
  /**
   * `"progressbar"` (default): the best-supported role across screen readers, and right for
   * progress towards a goal. `"meter"`: a measurement within a known range (quota used, score).
   * Either way `aria-valuenow` is clamped to 0–100 and `aria-valuetext` carries the real share,
   * including over-achievement ("120% of target").
   */
  progressRole?: GoalStatProgressRole;
  /** Replace the built-in bar with your own node (e.g. a RadialProgress). */
  progress?: React.ReactNode;
  messages?: Partial<GoalStatMessages>;
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

/** The share of `target` reached, or `null` when it can't be computed. Never NaN or Infinity. */
export function goalProgress(value: number | null | undefined, target: number | null | undefined): number | null {
  if (!isFiniteNumber(value) || !isFiniteNumber(target) || target <= 0) return null;
  const ratio = value / target;
  return Number.isFinite(ratio) ? ratio : null;
}

const FILL = duration.slow * 2;

/**
 * A KPI with progress towards a target: a bar (`role="progressbar"` or `"meter"`, named
 * "<label>, progress to target") whose fill is a `scaleX` transform clamped to 0–100%, plus a
 * visible caption ("72% · $14K to go", "Target $50K") that is `aria-hidden` because the bar's
 * `aria-valuetext` says the same thing in full. Reaching the target sets `data-state="reached"`
 * on the progress part (fill turns `--stat-positive-color`) and the caption says so in words.
 * Reduced motion: the fill is drawn at its final size.
 */
export function GoalStat({
  target,
  progressRole = "progressbar",
  progress,
  messages: messagesProp,
  className,
  format = "number",
  locale: localeProp,
  compactThreshold,
  ...props
}: GoalStatProps) {
  const messages = useMessages(DEFAULT_GOAL_STAT_MESSAGES, messagesProp);
  const locale = useResolvedLocale(localeProp);
  const reduced = useReducedMotionConfig() ?? false;
  const { value, label, status = "ready" } = props;
  const ratio = goalProgress(value, target);
  const loading = status === "loading";

  let bar: React.ReactNode = progress;
  if (bar === undefined && !(status === "error" && !isFiniteNumber(value))) {
    const options = { locale, compactThreshold };
    if (loading) {
      bar = <span aria-hidden data-slot="goal-stat-track" className="block h-(--stat-progress-height) w-full rounded-full bg-muted" />;
    } else if (ratio === null || !isFiniteNumber(target) || !isFiniteNumber(value)) {
      bar = (
        <p data-slot="goal-stat-caption" className="text-xs text-muted-foreground">
          {isFiniteNumber(target) && target > 0 ? messages.noData : messages.noTarget}
        </p>
      );
    } else {
      const fill = Math.min(1, Math.max(0, ratio));
      const gap = target - value;
      const percent = formatStatValue(ratio, "percent", { locale }).text;
      const short = (n: number) => formatStatValue(n, format, options);
      const spoken: GoalStatProgressInfo = {
        percent,
        value: short(value).full,
        target: short(target).full,
        remaining: gap > 0 ? short(gap).full : undefined,
        exceeded: gap < 0 ? short(-gap).full : undefined,
      };
      const shown: GoalStatProgressInfo = {
        percent,
        value: short(value).text,
        target: short(target).text,
        remaining: gap > 0 ? short(gap).text : undefined,
        exceeded: gap < 0 ? short(-gap).text : undefined,
      };
      const reached = gap <= 0;
      bar = (
        <div data-slot="goal-stat-progress" data-state={reached ? "reached" : "progress"} className="group/goal flex flex-col gap-1.5">
          <div
            role={progressRole}
            aria-label={messages.progressLabel(label)}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.round(fill * 100)}
            aria-valuetext={messages.progressValue(spoken)}
            data-slot="goal-stat-track"
            data-reached={dataAttr(reached)}
            className="relative h-(--stat-progress-height) w-full overflow-hidden rounded-full bg-muted"
          >
            <motion.div
              data-slot="goal-stat-fill"
              className={cn(
                "absolute inset-0 origin-left rounded-full bg-(--stat-progress-color) rtl:origin-right",
                "group-data-[state=reached]/goal:bg-(--stat-positive-color)",
              )}
              initial={reduced ? false : { scaleX: 0 }}
              animate={{ scaleX: fill }}
              transition={reduced ? { duration: 0 } : { duration: FILL, ease: ease.out }}
            />
          </div>
          <div
            aria-hidden
            data-slot="goal-stat-caption"
            className="flex min-w-0 flex-wrap justify-between gap-x-3 text-xs text-muted-foreground tabular-nums"
          >
            <span>{messages.progressCaption(shown)}</span>
            <span>{messages.targetCaption(shown.target)}</span>
          </div>
        </div>
      );
    }
  }

  return (
    <Stat
      {...props}
      format={format}
      locale={localeProp}
      compactThreshold={compactThreshold}
      messages={messagesProp}
      progress={bar}
      className={cn("[--stat-progress-color:var(--color-primary)] [--stat-progress-height:0.5rem]", className)}
    />
  );
}
