import * as React from "react";
import { useMessages, useResolvedLocale } from "@/lib/locale";
import { getNumberFormat, type ChartValueFormat } from "@/lib/chart-format";
import { DEFAULT_RADIAL_MESSAGES } from "./radial";
import { RadialBars, type RadialBarDatum, type RadialBarsProps } from "./radial-bars";

export interface ActivityGoal {
  value: number | null | undefined;
  goal: number;
  /** Override the default unit format. */
  format?: ChartValueFormat;
}

export type ActivityRingsProps = Omit<RadialBarsProps, "data"> & {
  /** Active energy, kilocalories. */
  move: ActivityGoal;
  /** Exercise, minutes. */
  exercise: ActivityGoal;
  /** Stand, hours. */
  stand: ActivityGoal;
};

const MINUTES: ChartValueFormat = { style: "unit", unit: "minute", unitDisplay: "short", maximumFractionDigits: 0 };
const HOURS: ChartValueFormat = { style: "unit", unit: "hour", unitDisplay: "short", maximumFractionDigits: 0 };

/**
 * Three activity rings (Move, Exercise, Stand) on RadialBars, with names from the messages.
 * Minutes and hours are Intl units ("36 min", "8 hr" in the locale's own words); kilocalories
 * come from the `kilocalories` message with locale numerals, because `kilocalorie` is not an
 * Intl unit (ECMA-402 rejects it). Values over the goal draw a second lap.
 */
export function ActivityRings({ move, exercise, stand, messages: messageOverrides, locale: localeProp, ...props }: ActivityRingsProps) {
  const messages = useMessages(DEFAULT_RADIAL_MESSAGES, messageOverrides);
  const locale = useResolvedLocale(localeProp);
  const { kilocalories } = messages;
  const kcal = React.useMemo<ChartValueFormat>(() => {
    const nf = getNumberFormat(locale, { maximumFractionDigits: 0 });
    return (value: number) => kilocalories({ value, formattedValue: nf.format(value) });
  }, [locale, kilocalories]);
  const data = React.useMemo<RadialBarDatum[]>(
    () => [
      { label: messages.move, value: move.value, goal: move.goal, format: move.format ?? kcal },
      { label: messages.exercise, value: exercise.value, goal: exercise.goal, format: exercise.format ?? MINUTES },
      { label: messages.stand, value: stand.value, goal: stand.goal, format: stand.format ?? HOURS },
    ],
    [
      move.value, move.goal, move.format, exercise.value, exercise.goal, exercise.format, stand.value, stand.goal, stand.format,
      kcal, messages.move, messages.exercise, messages.stand,
    ],
  );
  return <RadialBars data={data} messages={messageOverrides} locale={localeProp} {...props} />;
}
