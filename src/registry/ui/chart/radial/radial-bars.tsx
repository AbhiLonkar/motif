import * as React from "react";
import { motion, useTransform, type MotionValue } from "motion/react";
import { cn } from "@/lib/utils";
import { dataAttr, type SlotClassNames } from "@/lib/compose";
import { spring } from "@/lib/motion";
import { useMessages, useResolvedLocale } from "@/lib/locale";
import { chartSeriesToken, resolveChartColor } from "@/lib/chart-palette";
import { createValueFormatter, type ChartValueFormat } from "@/lib/chart-format";
import { toChartNumber, type ChartRow } from "@/lib/chart-data";
import {
  ChartContainer,
  useChart,
  type ChartConfig,
  type ChartContainerProps,
  type ChartMessages,
  type ChartRenderSize,
  type ChartTableColumn,
  type ChartTooltipOptions,
} from "@/lib/chart-core";
import { DEFAULT_RADIAL_MESSAGES, formatRadialPercent, polarPoint, radialDash, useRadialSpring, type RadialMessages } from "./radial";

/**
 * Radial bars / activity rings: one concentric ring per goal, on the chart core.
 *
 * - **Rows are rings.** The container runs in `orientation="horizontal"`, so ↑ / ↓ move
 *   between rings (Home / End: outermost / innermost, Esc clears, Enter → `onPointClick`). The
 *   active ring is announced ("Move: 420 kcal of 600 kcal, 70%"), the others dim, and the
 *   keyboard tooltip sits at the active ring's head.
 * - **Over 100%** draws further laps on top of the first (up to `maxLaps`, default 2), in a
 *   deeper shade of the ring's colour, with an outlined head so the overlap reads clearly.
 *   The text still says the real figure ("108%, goal met").
 * - The legend is real text (label, value of goal, percent) outside the chart's
 *   `role="application"`, so nothing rests on colour; the data table has Ring | Value | Goal |
 *   Progress columns, and the summary lists every ring.
 * - Colours follow ring order (`--chart-1…`), or a ring's own `color`.
 */

export interface RadialBarDatum {
  label: string;
  value: number | null | undefined;
  /** The goal (100% of the ring). Non-finite or ≤ 0 draws an empty ring. */
  goal: number;
  /** Value / goal format (Intl options or a function): `{ style: "unit", unit: "kilocalorie" }`. */
  format?: ChartValueFormat;
  /** Token name ("chart-3"), `--var`, or any CSS colour. Default: `--chart-N` by position. */
  color?: string;
}

type OwnedContainerProps =
  | "config"
  | "data"
  | "children"
  | "kind"
  | "seriesKeys"
  | "categoryKey"
  | "formatCategory"
  | "tableColumns"
  | "describePoint"
  | "orientation"
  | "interaction"
  | "navigation"
  | "chartType"
  | "legend"
  | "tooltip"
  | "messages"
  | "summary"
  | "nullMode"
  | "patterns"
  | "hiddenSeries"
  | "defaultHiddenSeries"
  | "onHiddenSeriesChange"
  | "reverseInRTL"
  | "exportFormats";

export type RadialBarsSlot = "legend" | "svg";

export type RadialBarsProps = Omit<ChartContainerProps, OwnedContainerProps> & {
  data: readonly RadialBarDatum[];
  /** Ring width in viewBox units (the plot box is 100 wide). Default: fits the ring count. */
  thickness?: number;
  /** Space between rings, viewBox units. Default 2. */
  gap?: number;
  /** Laps drawn for values over the goal (1–4). Default 2. */
  maxLaps?: number;
  /** Show the text legend beside the rings. Default true. */
  showLegend?: boolean;
  /** Replace the generated summary (string) or adjust it (function). */
  summary?: string | ((generated: string) => string);
  messages?: Partial<RadialMessages>;
  /** Overrides for the chart container's own messages. */
  chartMessages?: Partial<ChartMessages>;
  ringsClassNames?: SlotClassNames<RadialBarsSlot>;
};

export interface RadialBarItem {
  label: string;
  value: number | null;
  goal: number | null;
  /** value / goal (may exceed 1); 0 without a value or goal. */
  progress: number;
  valueText: string | null;
  goalText: string;
  percent: string;
  complete: boolean;
  color: string;
}

/** Progress as laps (value / goal), never NaN, never negative. */
export function ringProgress(value: number | null, goal: number | null): number {
  if (value === null || goal === null || !(goal > 0)) return 0;
  const p = value / goal;
  return Number.isFinite(p) ? Math.max(0, p) : 0;
}

const INNER_HOLE = 12;
const DEFAULT_GAP = 2;

function ringGeometry(count: number, thickness: number | undefined, gap: number) {
  const g = Number.isFinite(gap) ? Math.min(8, Math.max(0, gap)) : DEFAULT_GAP;
  const auto = (50 - INNER_HOLE - g * Math.max(0, count - 1)) / Math.max(1, count);
  const t = thickness !== undefined && Number.isFinite(thickness) ? Math.min(20, Math.max(2, thickness)) : Math.min(16, Math.max(3, auto));
  return { thickness: t, radius: (index: number) => Math.max(t / 2, 50 - t / 2 - index * (t + g)) };
}

/** Where a ring's head sits, as a fraction of a lap (1 = back at the top). */
function headFraction(progress: number, maxLaps: number) {
  const p = Math.min(progress, maxLaps);
  if (p <= 0) return 0;
  const lap = p % 1;
  return lap === 0 ? 1 : lap;
}

/**
 * Concentric progress rings on ChartContainer. See the file header for the interaction model.
 *
 * Default plot height 220px (`height` overrides); the legend sits at the inline end (below on
 * small screens).
 */
export function RadialBars({
  data,
  thickness,
  gap = DEFAULT_GAP,
  maxLaps = 2,
  showLegend = true,
  summary,
  messages: messageOverrides,
  chartMessages,
  ringsClassNames,
  height = 220,
  legendPosition = "end",
  locale: localeProp,
  animation = "enter",
  onPointClick,
  ...props
}: RadialBarsProps) {
  const messages = useMessages(DEFAULT_RADIAL_MESSAGES, messageOverrides);
  const locale = useResolvedLocale(localeProp);
  const laps = Number.isFinite(maxLaps) ? Math.min(4, Math.max(1, Math.round(maxLaps))) : 2;

  const items = React.useMemo<RadialBarItem[]>(
    () =>
      data.map((d, index) => {
        const format = createValueFormatter(d.format, locale);
        const value = toChartNumber(d.value);
        const goal = toChartNumber(d.goal);
        const progress = ringProgress(value, goal);
        return {
          label: d.label,
          value,
          goal,
          progress,
          valueText: value === null ? null : format(value),
          goalText: goal === null ? messages.noValue : format(goal),
          percent: formatRadialPercent(progress, locale),
          complete: progress >= 1,
          color: d.color ? resolveChartColor(d.color, index) : chartSeriesToken(index),
        };
      }),
    [data, locale, messages.noValue],
  );

  const rows = React.useMemo<ChartRow[]>(() => items.map((item) => ({ name: item.label, value: item.value, goal: item.goal })), [items]);
  const config = React.useMemo<ChartConfig>(() => ({ value: { label: messages.valueHeader } }), [messages.valueHeader]);

  const spoken = (item: RadialBarItem) => ({
    label: item.label,
    value: item.valueText ?? messages.noValue,
    goal: item.goalText,
    percent: item.percent,
    complete: item.complete,
  });
  const generated = messages.ringsSummary(items.map(spoken));
  const summaryText = typeof summary === "function" ? summary(generated) : (summary ?? generated);

  const tableColumns = React.useMemo<ChartTableColumn[]>(
    () => [
      { key: "value", header: messages.valueHeader, cell: (_row, index) => items[index]?.valueText ?? null },
      { key: "goal", header: messages.goalHeader, cell: (_row, index) => items[index]?.goalText ?? null },
      {
        key: "progress",
        header: messages.progressHeader,
        cell: (_row, index) => {
          const item = items[index];
          if (!item || item.value === null) return null;
          return item.complete ? `${item.percent} (${messages.goalMet})` : item.percent;
        },
      },
    ],
    [items, messages.valueHeader, messages.goalHeader, messages.progressHeader, messages.goalMet],
  );

  const containerMessages = React.useMemo<Partial<ChartMessages>>(
    () => ({ categoryHeader: messages.ringHeader, keyboardHelp: () => messages.ringsKeyboardHelp, ...chartMessages }),
    [messages.ringHeader, messages.ringsKeyboardHelp, chartMessages],
  );

  const tooltip = React.useMemo<ChartTooltipOptions>(
    () => ({
      render: ({ index }) => {
        const item = items[index];
        if (!item) return null;
        return (
          <div className="grid min-w-36 gap-1 rounded-lg border border-border bg-popover px-3 py-2 text-xs text-popover-foreground shadow-lg">
            <div className="flex items-center gap-2 font-medium text-foreground">
              <span className="size-2.5 shrink-0 rounded-full" style={{ background: item.color }} />
              {item.label}
            </div>
            <div className="font-mono tabular-nums">{messages.ofGoal({ value: item.valueText ?? messages.noValue, goal: item.goalText })}</div>
            <div className="text-muted-foreground tabular-nums">
              {item.percent}
              {item.complete ? ` · ${messages.goalMet}` : ""}
            </div>
          </div>
        );
      },
    }),
    [items, messages],
  );

  return (
    <ChartContainer
      {...props}
      config={config}
      data={rows}
      kind="pie"
      chartType={messages.ringsChartType}
      orientation="horizontal"
      reverseInRTL={false}
      summary={summaryText}
      describePoint={(point) => {
        const item = items[point.index];
        return item ? messages.ringPoint(spoken(item)) : "";
      }}
      tableColumns={tableColumns}
      exportFormats={["svg", "png", "csv"]}
      tooltip={tooltip}
      messages={containerMessages}
      height={height}
      legendPosition={legendPosition}
      locale={localeProp}
      animation={animation}
      onPointClick={onPointClick}
      legend={showLegend ? <RadialBarsLegend items={items} messages={messages} className={ringsClassNames?.legend} /> : undefined}
    >
      {(size: ChartRenderSize) => (
        <RingsPlot
          size={size}
          items={items}
          thickness={thickness}
          gap={gap}
          maxLaps={laps}
          animate={animation !== "none"}
          className={ringsClassNames?.svg}
        />
      )}
    </ChartContainer>
  );
}

/* -------------------------------------------------------------------------------------------------
 * Plot
 * -----------------------------------------------------------------------------------------------*/

function RingsPlot({
  size,
  items,
  thickness,
  gap,
  maxLaps,
  animate,
  className,
}: {
  size: ChartRenderSize;
  items: RadialBarItem[];
  thickness?: number;
  gap: number;
  maxLaps: number;
  animate: boolean;
  className?: string;
}) {
  const chart = useChart();
  const svgRef = React.useRef<SVGSVGElement>(null);
  const geometry = ringGeometry(items.length, thickness, gap);
  const side = Math.max(0, Math.min(size.width, size.height));
  const offsetX = (size.width - side) / 2;
  const offsetY = (size.height - side) / 2;
  const activeIndex = chart.active?.index ?? null;
  const { setAnchor } = chart;

  // The keyboard tooltip sits at the active ring's head (a layout effect: no flash).
  const activeItem = activeIndex === null ? undefined : items[activeIndex];
  const activeRadius = activeIndex === null ? 0 : geometry.radius(activeIndex);
  const activeHead = activeItem ? headFraction(activeItem.progress, maxLaps) : 0;
  React.useLayoutEffect(() => {
    if (activeIndex === null || !activeItem || side <= 0) return;
    const point = polarPoint(activeHead * 360, activeRadius);
    const rtl = svgRef.current ? getComputedStyle(svgRef.current).direction === "rtl" : false;
    const x = offsetX + (point.x / 100) * side;
    setAnchor({ x: rtl ? size.width - x : x, y: offsetY + (point.y / 100) * side });
  }, [activeIndex, activeItem, activeHead, activeRadius, side, offsetX, offsetY, size.width, setAnchor]);

  return (
    <svg
      ref={svgRef}
      data-slot="radial-bars-svg"
      viewBox="0 0 100 100"
      width={side}
      height={side}
      fill="none"
      className={cn("absolute overflow-visible rtl:-scale-x-100", className)}
      style={{ left: offsetX, top: offsetY }}
    >
      <g transform="rotate(-90 50 50)">
        {items.map((item, index) => (
          <Ring
            key={index}
            item={item}
            radius={geometry.radius(index)}
            thickness={geometry.thickness}
            maxLaps={maxLaps}
            dimmed={activeIndex !== null && activeIndex !== index}
            active={activeIndex === index}
            reduced={chart.reducedMotion || !animate}
          />
        ))}
      </g>
    </svg>
  );
}

function Ring({
  item,
  radius,
  thickness,
  maxLaps,
  dimmed,
  active,
  reduced,
}: {
  item: RadialBarItem;
  radius: number;
  thickness: number;
  maxLaps: number;
  dimmed: boolean;
  active: boolean;
  reduced: boolean;
}) {
  const progress = useRadialSpring(Math.min(item.progress, maxLaps), { reduced, transition: spring.snappy });
  return (
    <g
      data-slot="radial-bars-ring"
      data-active={dataAttr(active)}
      data-complete={dataAttr(item.complete)}
      opacity={dimmed ? 0.35 : 1}
      className={cn("transition-opacity duration-motion-fast ease-motion-out", reduced && "transition-none")}
    >
      <circle cx={50} cy={50} r={radius} stroke={item.color} strokeOpacity={0.18} strokeWidth={thickness} />
      {Array.from({ length: maxLaps }, (_, lap) => (
        <Lap key={lap} lap={lap} progress={progress} color={item.color} radius={radius} thickness={thickness} />
      ))}
    </g>
  );
}

function Lap({
  lap,
  progress,
  color,
  radius,
  thickness,
}: {
  lap: number;
  progress: MotionValue<number>;
  color: string;
  radius: number;
  thickness: number;
}) {
  const dash = useTransform(progress, (p) => radialDash(p - lap));
  const opacity = useTransform(progress, (p) => (p - lap <= 0.001 ? 0 : 1));
  const headX = useTransform(progress, (p) => polarPoint(90 + Math.min(1, Math.max(0, p - lap)) * 360, radius).x);
  const headY = useTransform(progress, (p) => polarPoint(90 + Math.min(1, Math.max(0, p - lap)) * 360, radius).y);
  // Later laps are a deeper shade of the ring's colour, so the overlap is visible.
  const stroke = lap === 0 ? color : `color-mix(in oklch, ${color} ${Math.max(55, 100 - lap * 22)}%, var(--color-foreground))`;
  return (
    <>
      <motion.circle
        data-slot="radial-bars-lap"
        data-lap={lap + 1}
        cx={50}
        cy={50}
        r={radius}
        pathLength={100}
        stroke={stroke}
        strokeWidth={thickness}
        strokeLinecap="round"
        strokeDasharray={dash}
        style={{ opacity }}
      />
      {lap > 0 && (
        // The head of an overlapping lap, outlined in the background colour.
        <motion.circle
          aria-hidden
          cx={headX}
          cy={headY}
          r={thickness / 2}
          fill={stroke}
          stroke="var(--color-background)"
          strokeWidth={1}
          style={{ opacity }}
        />
      )}
    </>
  );
}

/* -------------------------------------------------------------------------------------------------
 * Legend
 * -----------------------------------------------------------------------------------------------*/

function RadialBarsLegend({ items, messages, className }: { items: RadialBarItem[]; messages: RadialMessages; className?: string }) {
  const chart = useChart();
  const activeIndex = chart.active?.index ?? null;
  return (
    <ul data-slot="radial-bars-legend" className={cn("grid min-w-0 content-center gap-2 text-sm sm:min-w-48", className)}>
      {items.map((item, index) => (
        <li
          key={index}
          data-active={dataAttr(activeIndex === index)}
          className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-0.5 rounded-md px-1 data-active:bg-accent/60"
        >
          <span aria-hidden className="size-3 shrink-0 rounded-full" style={{ background: item.color }} />
          <span className="font-medium text-foreground">{item.label}</span>
          <span className="ms-auto text-foreground tabular-nums">
            {messages.ofGoal({ value: item.valueText ?? messages.noValue, goal: item.goalText })}
          </span>
          <span className="w-full ps-5 text-xs text-muted-foreground tabular-nums sm:w-auto sm:ps-0">
            {item.percent}
            {item.complete ? ` · ${messages.goalMet}` : ""}
          </span>
        </li>
      ))}
    </ul>
  );
}
