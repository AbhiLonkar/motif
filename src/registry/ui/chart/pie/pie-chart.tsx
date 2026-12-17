import * as React from "react";
import { PieChart as RechartsPieChart, Pie, Sector, Tooltip, type PieSectorShapeProps, type TooltipContentProps } from "recharts";
import { cn } from "@/lib/utils";
import { dataAttr } from "@/lib/compose";
import { useMessages, useResolvedLocale } from "@/lib/locale";
import { chartSeriesToken, cssIdent, resolveChartColor } from "@/lib/chart-palette";
import { createValueFormatter, estimateTextWidth, truncateLabel } from "@/lib/chart-format";
import { chartDevWarning, type ChartRow } from "@/lib/chart-data";
import {
  CHART_FILL_PATTERNS,
  ChartContainer,
  ChartPatternDef,
  ChartSwatch,
  DEFAULT_CHART_MESSAGES,
  useChart,
  type ChartConfig,
  type ChartContainerProps,
  type ChartFillPattern,
  type ChartMessages,
  type ChartNavigator,
  type ChartPoint,
  type ChartRenderSize,
  type ChartSeries,
  type ChartTableColumn,
} from "@/lib/chart-core";
import {
  PIE_COLOR_INDEX_KEY,
  PIE_OTHER_KEY,
  largestRemainderPercents,
  layoutOutsideLabels,
  otherItemsOf,
  pieArcs,
  polarPoint,
  preparePieData,
  type PieArc,
  type PieGroupOptions,
  type PieOtherItem,
} from "./pie-data";

/**
 * PieChart / DonutChart: parts of one whole, on recharts + the chart core.
 *
 * **When to use one.** A pie answers "what share of the whole is each part?" for a few parts.
 * Angles are hard to compare, so beyond ~6 categories (or when parts are close in size) a
 * sorted bar chart is the better choice; the chart warns in development past `maxCategories`.
 * Never use a pie for values that don't add up to a meaningful whole, or for signed values.
 *
 * - **Data hygiene:** zero / negative / non-numeric values are excluded (development warning);
 *   one category draws a full ring; nothing positive left → the empty state.
 * - **Percentages** use the largest-remainder method, so the displayed shares always sum to
 *   exactly 100% (`percentDecimals` sets the precision).
 * - **Small slices** fold into "Other" (`group={{ threshold: 0.03 }}` or `{ maxSlices: 5 }`); its
 *   tooltip lists what it holds.
 * - **Labels:** `auto` (default) picks inside labels when every one fits in its slice, outside
 *   labels with leader lines (collision-avoided) when there is room beside the pie, else none —
 *   the legend then carries value and percent.
 * - **Donut centre:** the total by default, the active slice (hover / keyboard) while there is
 *   one, all formatted through the config; `center` replaces it.
 * - **Interaction:** the active slice moves out slightly (an outline only under reduced motion)
 *   and the others dim. ←/→ cycle the slices clockwise ("Marketing: $12,400, 31% of total"),
 *   ↑/↓ switch rings, Enter / Space call `onSliceClick` (as does a click).
 * - **Rings:** each series key in the config is a ring, outermost first (this period vs last).
 * - **Non-colour cues:** `patterns` fills slices with stripes / dots / crosshatch, labels and the
 *   legend name every slice, and the data table is one button away.
 */

/* -------------------------------------------------------------------------------------------------
 * Types and messages
 * -----------------------------------------------------------------------------------------------*/

export type PieLabelMode = "auto" | "outside" | "inside" | "none";
export type PieLegendMode = "list" | "table";

export interface PieSlice {
  /** Category (the `nameKey` value, "Other" for the grouped slice). */
  name: string;
  /** Position in the drawn order. */
  index: number;
  /** The ring's series key. */
  seriesKey: string;
  value: number | null;
  /** Share of the ring's total in percent units (largest remainder, sums to 100). */
  percent: number;
  row: ChartRow;
  isOther: boolean;
  /** What "Other" holds (empty for ordinary slices). */
  items: PieOtherItem[];
}

export interface PieCenterContext {
  /** The hovered / keyboard-active slice, if any. */
  active: PieSlice | null;
  /** Total of the outermost visible ring, formatted. */
  total: string;
  totalValue: number;
}

export interface PieChartMessages {
  /** Centre label above the total. */
  centerTotal: string;
  /** Table header of the share column. */
  share: string;
  /** "31% of total". */
  ofTotal: (percent: string) => string;
  /** Live-region text for the active slice. `ring` is set when the chart has two or more rings. */
  describeSlice: (p: { category: string; ring?: string; value: string; percent: string }) => string;
  /** Tooltip line under "Other". */
  otherContains: (count: number) => string;
  moreItems: (count: number) => string;
  /** The generated summary. Largest slices first. */
  summarize: (p: {
    chartType: string;
    series: string;
    count: number;
    total: string;
    slices: { label: string; value: string; percent: string }[];
  }) => string;
  sliceKeyboardHelp: (p: { rings: boolean; clickable: boolean }) => string;
}

export const DEFAULT_PIE_CHART_MESSAGES: PieChartMessages = {
  centerTotal: "Total",
  share: "Share",
  ofTotal: (percent) => `${percent} of total`,
  describeSlice: ({ category, ring, value, percent }) =>
    `${category}${ring ? `, ${ring}` : ""}: ${value}, ${percent} of total`,
  otherContains: (count) => `Includes ${count} smaller ${count === 1 ? "category" : "categories"}`,
  moreItems: (count) => `and ${count} more`,
  summarize: ({ chartType, series, count, total, slices }) => {
    const [first, second] = slices;
    const last = slices.length > 2 ? slices[slices.length - 1] : undefined;
    const parts = [`${chartType} of ${series}: ${count} ${count === 1 ? "category" : "categories"}, ${total} in total.`];
    if (first) parts.push(`Largest: ${first.label} with ${first.value} (${first.percent})${second ? `, then ${second.label} with ${second.value} (${second.percent})` : ""}.`);
    if (last) parts.push(`Smallest: ${last.label} with ${last.value} (${last.percent}).`);
    return parts.join(" ");
  },
  sliceKeyboardHelp: ({ rings, clickable }) =>
    [
      "Use Left and Right arrows to move between slices clockwise",
      rings ? ", Up and Down to switch rings" : "",
      ", Home and End for the first and last slice, and Escape to clear.",
      clickable ? " Press Enter to select the slice." : "",
    ].join(""),
};

type AllMessages = ChartMessages & PieChartMessages;

const DEFAULT_MESSAGES: AllMessages = { ...DEFAULT_CHART_MESSAGES, ...DEFAULT_PIE_CHART_MESSAGES };

export type PieChartProps = Omit<ChartContainerProps, "children" | "kind" | "orientation" | "legend" | "categoryKey" | "messages" | "navigation"> & {
  /** Row field with the slice name. Default `"name"`. */
  nameKey?: string;
  /** Hole size as a fraction of the outer radius (0 = pie, 0.6 = donut). Default 0. */
  innerRadius?: number;
  /** `half`: a semicircle (gauge-like), opening downwards. */
  arc?: "full" | "half";
  /** Where the first slice starts, degrees clockwise from 12 o'clock. Default 0 (half: -90). */
  startAngle?: number;
  labels?: PieLabelMode;
  /** `desc` (default): largest first. `none`: data order. Colours follow the data either way. */
  sort?: "desc" | "none";
  /** Fold small slices into "Other". */
  group?: PieGroupOptions | false;
  /** Donut centre: `false` hides it; a node or function replaces the default (total / active slice). */
  center?: false | React.ReactNode | ((context: PieCenterContext) => React.ReactNode);
  /** Click / Enter / Space on a slice: filtering or drill-down. */
  onSliceClick?: (slice: PieSlice) => void;
  /** A selected category (a filter): drawn full, the rest dimmed, `aria-pressed` in the legend. */
  selected?: string | null;
  /** Colour per category (token name, `--var` or CSS colour). Default: `--chart-N` by data order. */
  colors?: Record<string, string>;
  /** Legend: `true` / `"list"` (default), `"table"`, `false`, or your own node. Shows value + percent. */
  legend?: boolean | PieLegendMode | React.ReactNode;
  /** Warn in development past this many slices (prefer bars). Default 6. */
  maxCategories?: number;
  /** Fraction digits of the percentages. Default 0. */
  percentDecimals?: number;
  /** Gap between rings, px. Default 4. */
  ringGap?: number;
  messages?: Partial<AllMessages>;
};

/* -------------------------------------------------------------------------------------------------
 * Shared pie state (plot, legend and tooltip read it)
 * -----------------------------------------------------------------------------------------------*/

interface SliceStyle {
  color: string;
  pattern: ChartFillPattern;
  patternId: string;
}

interface PieState {
  nameKey: string;
  styles: SliceStyle[];
  /** Percent per ring key, per row index. */
  percents: Record<string, number[]>;
  totals: Record<string, number>;
  formatPercent: (percent: number) => string;
  hover: { ringKey: string; index: number } | null;
  setHover: (hover: { ringKey: string; index: number } | null) => void;
  selected: string | null;
  sliceAt: (ringKey: string, index: number) => PieSlice | null;
  onSliceClick?: (slice: PieSlice) => void;
  messages: AllMessages;
  innerRadius: number;
  arc: "full" | "half";
  startAngle: number;
  labels: PieLabelMode;
  center: PieChartProps["center"];
  ringGap: number;
}

const PieContext = React.createContext<PieState | null>(null);

function usePie(): PieState {
  const value = React.useContext(PieContext);
  if (!value) throw new Error("Pie parts must be rendered inside <PieChart>.");
  return value;
}

/* -------------------------------------------------------------------------------------------------
 * PieChart
 * -----------------------------------------------------------------------------------------------*/

const DEFAULT_MAX_CATEGORIES = 6;

function clampFraction(value: number | undefined, fallback: number) {
  return value !== undefined && Number.isFinite(value) ? Math.min(0.92, Math.max(0, value)) : fallback;
}

export function PieChart({
  config,
  data,
  seriesKeys,
  nameKey = "name",
  innerRadius = 0,
  arc = "full",
  startAngle,
  labels = "auto",
  sort = "desc",
  group = false,
  center,
  onSliceClick,
  onPointClick,
  selected = null,
  colors,
  legend = true,
  maxCategories = DEFAULT_MAX_CATEGORIES,
  percentDecimals = 0,
  ringGap = 4,
  patterns = false,
  messages: messageOverrides,
  locale: localeProp,
  chartType,
  empty,
  tooltip,
  ...props
}: PieChartProps) {
  const messages = useMessages(DEFAULT_MESSAGES, messageOverrides);
  const locale = useResolvedLocale(localeProp);
  const keys = React.useMemo(() => seriesKeys ?? Object.keys(config), [seriesKeys, config]);
  // `group` is usually an inline object: memoised by its contents.
  const grouping = group !== false && group !== undefined;
  const groupThreshold = group ? group.threshold : undefined;
  const groupMax = group ? group.maxSlices : undefined;
  const groupLabel = group ? group.label : undefined;
  const prepared = React.useMemo(
    () =>
      preparePieData(data, {
        nameKey,
        valueKeys: keys,
        sort,
        group: grouping ? { threshold: groupThreshold, maxSlices: groupMax, label: groupLabel } : false,
      }),
    [data, nameKey, keys, sort, grouping, groupThreshold, groupMax, groupLabel],
  );
  const rows = prepared.rows;

  const max = Number.isFinite(maxCategories) ? Math.max(1, maxCategories) : DEFAULT_MAX_CATEGORIES;
  if (rows.length > max) {
    chartDevWarning(
      `pie: ${rows.length} slices. Angles are hard to compare beyond ${max}; prefer a sorted bar chart, or fold the tail with group={{ maxSlices: ${max} }}.`,
    );
  }

  const id = cssIdent(`pie${React.useId()}`);
  const styles = React.useMemo<SliceStyle[]>(
    () =>
      rows.map((row, i) => {
        const name = String(row[nameKey] ?? "");
        const colorIndex = typeof row[PIE_COLOR_INDEX_KEY] === "number" ? (row[PIE_COLOR_INDEX_KEY] as number) : i;
        const isOther = row[PIE_OTHER_KEY] === true;
        const explicit = colors?.[name];
        if (!explicit && !isOther && colorIndex >= 8) {
          chartDevWarning(`pie: slice "${name}" is the ${colorIndex + 1}th category; the palette has 8 colours and never cycles. Group the tail into "Other" or pass colors.`);
        }
        const color = explicit ? resolveChartColor(explicit, colorIndex) : isOther ? "var(--chart-neutral)" : chartSeriesToken(colorIndex);
        const pattern: ChartFillPattern = patterns ? (CHART_FILL_PATTERNS[(isOther ? 2 : colorIndex) % CHART_FILL_PATTERNS.length] as ChartFillPattern) : "solid";
        return { color, pattern, patternId: `${id}-slice-${i}` };
      }),
    [rows, nameKey, colors, patterns, id],
  );

  const percents = React.useMemo(() => {
    const out: Record<string, number[]> = {};
    for (const key of keys) {
      out[key] = largestRemainderPercents(rows.map((row) => (typeof row[key] === "number" ? (row[key] as number) : 0)), { decimals: percentDecimals });
    }
    return out;
  }, [rows, keys, percentDecimals]);

  const percentFormat = React.useMemo(
    () => createValueFormatter({ style: "percent", minimumFractionDigits: percentDecimals, maximumFractionDigits: percentDecimals }, locale),
    [locale, percentDecimals],
  );
  const formatPercent = React.useCallback((percent: number) => percentFormat(percent / 100), [percentFormat]);

  const sliceAt = React.useCallback(
    (ringKey: string, index: number): PieSlice | null => {
      const row = rows[index];
      if (!row) return null;
      return {
        name: String(row[nameKey] ?? ""),
        index,
        seriesKey: ringKey,
        value: typeof row[ringKey] === "number" ? (row[ringKey] as number) : null,
        percent: percents[ringKey]?.[index] ?? 0,
        row,
        isOther: row[PIE_OTHER_KEY] === true,
        items: otherItemsOf(row),
      };
    },
    [rows, nameKey, percents],
  );

  const [hover, setHover] = React.useState<{ ringKey: string; index: number } | null>(null);
  const resolvedArc = arc === "half" ? "half" : "full";
  const state = React.useMemo<PieState>(
    () => ({
      nameKey,
      styles,
      percents,
      totals: prepared.totals,
      formatPercent,
      hover,
      setHover,
      selected,
      sliceAt,
      onSliceClick,
      messages,
      innerRadius: clampFraction(innerRadius, 0),
      arc: resolvedArc,
      startAngle: startAngle !== undefined && Number.isFinite(startAngle) ? startAngle : resolvedArc === "half" ? -90 : 0,
      labels,
      center,
      ringGap: Number.isFinite(ringGap) ? Math.max(0, ringGap) : 4,
    }),
    [nameKey, styles, percents, prepared.totals, formatPercent, hover, selected, sliceAt, onSliceClick, messages, innerRadius, resolvedArc, startAngle, labels, center, ringGap],
  );

  // Keyboard order: around the ring, wrapping; ↑/↓ change rings (or cycle with one ring).
  const navigation = React.useCallback<ChartNavigator>((current, intent, { rows: r, visibleSeries }) => {
    const count = r.length;
    const ring = current?.seriesKey ?? visibleSeries[0]?.key;
    if (!ring || count === 0) return null;
    const index = current?.index;
    const ringIndex = visibleSeries.findIndex((s) => s.key === ring);
    switch (intent) {
      case "next":
        return { index: index === undefined ? 0 : (index + 1) % count, seriesKey: ring };
      case "previous":
        return { index: index === undefined ? count - 1 : (index - 1 + count) % count, seriesKey: ring };
      case "first":
        return { index: 0, seriesKey: ring };
      case "last":
        return { index: count - 1, seriesKey: ring };
      case "nextSeries":
      case "previousSeries": {
        if (visibleSeries.length <= 1) {
          const step = intent === "nextSeries" ? 1 : -1;
          return { index: index === undefined ? 0 : (index + step + count) % count, seriesKey: ring };
        }
        const next = Math.min(visibleSeries.length - 1, Math.max(0, ringIndex + (intent === "nextSeries" ? 1 : -1)));
        return { index: index ?? 0, seriesKey: (visibleSeries[next] as ChartSeries).key };
      }
    }
  }, []);

  const handleClick = onSliceClick ?? (onPointClick ? (slice: PieSlice) => onPointClick(toPoint(slice, nameKey)) : undefined);
  const describePoint = React.useCallback(
    (point: ChartPoint) => {
      const slice = sliceAt(point.seriesKey, point.index);
      const series = config[point.seriesKey];
      if (!slice || !series) return point.category;
      const format = createValueFormatter(series.format, locale);
      return messages.describeSlice({
        category: point.category,
        ring: keys.length > 1 ? series.label : undefined,
        value: slice.value === null ? messages.noValue : format(slice.value),
        percent: formatPercent(slice.percent),
      });
    },
    [sliceAt, config, locale, messages, keys.length, formatPercent],
  );

  const tableColumns = React.useMemo<ChartTableColumn[]>(
    () =>
      keys.flatMap((key) => {
        const series = config[key];
        if (!series) return [];
        const format = createValueFormatter(series.format, locale);
        return [
          { key, header: series.label, cell: (row: ChartRow) => (typeof row[key] === "number" ? format(row[key] as number) : null) },
          {
            key: `${key}-share`,
            header: keys.length > 1 ? `${series.label} · ${messages.share}` : messages.share,
            cell: (_row: ChartRow, index: number) => (typeof rows[index]?.[key] === "number" ? formatPercent(percents[key]?.[index] ?? 0) : null),
          },
        ];
      }),
    [keys, config, locale, messages.share, rows, formatPercent, percents],
  );

  const typeLabel = chartType ?? (resolvedArc === "half" ? "Half donut chart" : state.innerRadius > 0 ? "Donut chart" : "Pie chart");
  const firstKey = keys[0] ?? "";
  const summary = React.useMemo(() => {
    const series = config[firstKey];
    if (!series || rows.length === 0) return undefined;
    const format = createValueFormatter(series.format, locale);
    const order = rows.map((row, i) => i).sort((a, b) => ((rows[b]?.[firstKey] as number) ?? 0) - ((rows[a]?.[firstKey] as number) ?? 0));
    return messages.summarize({
      chartType: typeLabel,
      series: keys.map((k) => config[k]?.label ?? k).join(" / "),
      count: rows.length,
      total: format(prepared.totals[firstKey] ?? 0),
      slices: order.map((i) => ({
        label: String(rows[i]?.[nameKey] ?? ""),
        value: typeof rows[i]?.[firstKey] === "number" ? format(rows[i]?.[firstKey] as number) : messages.noValue,
        percent: formatPercent(percents[firstKey]?.[i] ?? 0),
      })),
    });
  }, [config, firstKey, rows, locale, messages, typeLabel, keys, prepared.totals, nameKey, formatPercent, percents]);

  const legendNode =
    legend === false ? null : legend === true || legend === "list" || legend === "table" ? <PieLegend mode={legend === "table" ? "table" : "list"} /> : legend;

  // The container's own help message is replaced by the pie's (slices, rings).
  const containerMessages = React.useMemo<Partial<ChartMessages>>(
    () => ({ ...messages, keyboardHelp: ({ clickable }) => messages.sliceKeyboardHelp({ rings: keys.length > 1, clickable }) }),
    [messages, keys.length],
  );

  return (
    <PieContext value={state}>
      <ChartContainer
        {...props}
        config={config}
        data={rows}
        seriesKeys={keys}
        categoryKey={nameKey}
        kind="pie"
        chartType={typeLabel}
        locale={localeProp}
        reverseInRTL={false}
        patterns={patterns}
        empty={empty ?? (data !== undefined && prepared.empty)}
        summary={props.summary ?? summary}
        legend={legendNode}
        navigation={navigation}
        describePoint={describePoint}
        tableColumns={tableColumns}
        onPointClick={handleClick ? (point) => {
          const slice = sliceAt(point.seriesKey, point.index);
          if (slice) handleClick(slice);
        } : undefined}
        tooltip={tooltip === false ? false : { ...tooltip, render: (p) => <PieTooltipPanel index={p.index} activeKey={p.activeKey} /> }}
        messages={containerMessages}
      >
        {(size) => <PiePlot size={size} onSliceClick={handleClick} tooltipEnabled={tooltip !== false} />}
      </ChartContainer>
    </PieContext>
  );
}

function toPoint(slice: PieSlice, nameKey: string): ChartPoint {
  return {
    index: slice.index,
    category: slice.name,
    categoryValue: slice.row[nameKey],
    seriesKey: slice.seriesKey,
    value: slice.value,
    row: slice.row,
  };
}

/** A donut: PieChart with a hole (default 60% of the radius) and the total in the centre. */
export function DonutChart({ innerRadius = 0.6, ...props }: PieChartProps) {
  return <PieChart innerRadius={innerRadius} {...props} />;
}

/* -------------------------------------------------------------------------------------------------
 * Plot
 * -----------------------------------------------------------------------------------------------*/

const PAD = 8;
/** How far the active slice moves out (px). */
const EXPLODE = 6;
const LABEL_FONT = 12;

interface RingGeometry {
  key: string;
  inner: number;
  outer: number;
  arcs: PieArc[];
}

interface PieGeometry {
  cx: number;
  cy: number;
  outer: number;
  inner: number;
  rings: RingGeometry[];
  labelMode: Exclude<PieLabelMode, "auto">;
  sweep: number;
}

function insideFits(arcs: readonly PieArc[], inner: number, outer: number, texts: readonly string[]) {
  const thickness = outer - inner;
  if (thickness < LABEL_FONT + 6) return false;
  const mid = inner > 0 ? (inner + outer) / 2 : outer * 0.62;
  return arcs.every((a, i) => {
    if (a.angle === 0) return true;
    if (a.angle >= 180) return true;
    const chord = 2 * mid * Math.sin(((a.angle / 2) * Math.PI) / 180);
    return chord >= estimateTextWidth(texts[i] ?? "", LABEL_FONT) + 8;
  });
}

function usePieGeometry(size: ChartRenderSize): PieGeometry {
  const chart = useChart();
  const pie = usePie();
  const { width: W, height: H } = size;
  const half = pie.arc === "half";
  const sweep = half ? 180 : 360;
  const rings = chart.visibleSeries;
  const first = rings[0]?.key ?? "";
  const valuesOf = (key: string) => chart.rows.map((row) => (typeof row[key] === "number" ? (row[key] as number) : null));
  const firstArcs = pieArcs(valuesOf(first), pie.startAngle, sweep);
  const insideTexts = chart.rows.map((_, i) => pie.formatPercent(pie.percents[first]?.[i] ?? 0));
  const outsideTexts = chart.rows.map((row, i) => `${String(row[chart.categoryKey] ?? "")} ${insideTexts[i] ?? ""}`);

  const radiusFor = (outside: boolean) => {
    const labelRoom = outside ? Math.min(150, Math.max(...outsideTexts.map((t) => estimateTextWidth(t, LABEL_FONT)), 40) + 30) : PAD + EXPLODE;
    if (half) return Math.max(10, Math.min(W / 2 - labelRoom, H - 2 * PAD - (outside ? 16 : 0)));
    return Math.max(10, Math.min(W / 2 - labelRoom, H / 2 - (outside ? 16 : PAD + EXPLODE)));
  };

  let labelMode: Exclude<PieLabelMode, "auto">;
  if (pie.labels !== "auto") labelMode = pie.labels;
  else if (rings.length > 1 || chart.rows.length > 8 || W < 280) labelMode = "none";
  else {
    const r = radiusFor(false);
    if (insideFits(firstArcs, r * pie.innerRadius, r, insideTexts)) labelMode = "inside";
    else if (W >= 400 && radiusFor(true) >= 48) {
      // Outside labels must also fit their columns' height.
      const perSide = firstArcs.reduce(
        (acc, a) => (a.angle > 0 ? (Math.sin((a.mid * Math.PI) / 180) >= 0 ? { ...acc, end: acc.end + 1 } : { ...acc, start: acc.start + 1 }) : acc),
        { start: 0, end: 0 },
      );
      labelMode = Math.max(perSide.start, perSide.end) * (LABEL_FONT + 6) <= H - 16 ? "outside" : "none";
    } else labelMode = "none";
  }

  const outer = radiusFor(labelMode === "outside");
  const inner = outer * pie.innerRadius;
  const cx = W / 2;
  const cy = half ? (H + outer) / 2 + (labelMode === "outside" ? 0 : PAD / 2) : H / 2;
  // Rings share the band between the hole and the outer edge, outermost first.
  const gap = rings.length > 1 ? pie.ringGap : 0;
  const hole = rings.length > 1 && inner === 0 ? outer * 0.35 : inner;
  const thickness = (outer - hole - gap * (rings.length - 1)) / Math.max(1, rings.length);
  const ringGeometry = rings.map((series, i) => {
    const o = outer - i * (thickness + gap);
    return { key: series.key, outer: o, inner: Math.max(0, o - thickness), arcs: i === 0 ? firstArcs : pieArcs(valuesOf(series.key), pie.startAngle, sweep) };
  });
  return { cx, cy, outer, inner: rings.length > 1 ? hole : inner, rings: ringGeometry, labelMode, sweep };
}

function PiePlot({
  size,
  onSliceClick,
  tooltipEnabled,
}: {
  size: ChartRenderSize;
  onSliceClick?: (slice: PieSlice) => void;
  tooltipEnabled: boolean;
}) {
  const chart = useChart();
  const pie = usePie();
  const geometry = usePieGeometry(size);
  const { cx, cy, rings } = geometry;
  const toRecharts = (angle: number) => 90 - angle;
  const ringIndexOf = (key: string) => rings.findIndex((r) => r.key === key);

  // The emphasised slice: keyboard first, then pointer.
  const active = chart.active ?? (pie.hover ? { index: pie.hover.index, seriesKey: pie.hover.ringKey } : null);

  // Keyboard anchor: beside the active slice's outer edge.
  const setAnchor = chart.setAnchor;
  const keyboard = chart.active;
  const anchorRing = keyboard ? rings[ringIndexOf(keyboard.seriesKey)] : undefined;
  const anchorArc = keyboard && anchorRing ? anchorRing.arcs[keyboard.index] : undefined;
  const anchorPoint = anchorArc && anchorRing ? polarPoint(cx, cy, anchorRing.outer + 4, anchorArc.mid) : null;
  const ax = anchorPoint?.x;
  const ay = anchorPoint?.y;
  React.useLayoutEffect(() => {
    if (ax === undefined || ay === undefined) setAnchor(null);
    else setAnchor({ x: ax, y: ay });
  }, [ax, ay, setAnchor]);

  return (
    <div className="relative" style={{ width: size.width, height: size.height }} onPointerLeave={() => pie.setHover(null)}>
      <RechartsPieChart width={size.width} height={size.height} accessibilityLayer={false} margin={{ top: 0, right: 0, bottom: 0, left: 0 }}>
        <defs>
          {pie.styles.map((style) => (
            <ChartPatternDef key={style.patternId} id={style.patternId} pattern={style.pattern} color={style.color} />
          ))}
        </defs>
        {rings.map((ring, ringIndex) => (
          <Pie
            key={ring.key}
            data={chart.rows}
            dataKey={ring.key}
            nameKey={chart.categoryKey}
            cx={cx}
            cy={cy}
            innerRadius={ring.inner}
            outerRadius={ring.outer}
            startAngle={toRecharts(pie.startAngle)}
            endAngle={toRecharts(pie.startAngle + geometry.sweep)}
            paddingAngle={0}
            rootTabIndex={-1}
            label={false}
            labelLine={false}
            stroke="var(--color-background)"
            strokeWidth={1.5}
            isAnimationActive={chart.animation.isAnimationActive}
            animationDuration={chart.animation.animationDuration}
            animationEasing={chart.animation.animationEasing}
            onMouseEnter={(_data: unknown, index: number) => pie.setHover({ ringKey: ring.key, index })}
            shape={(props: PieSectorShapeProps) => (
              <PieSliceShape
                {...props}
                ringKey={ring.key}
                ringIndex={ringIndex}
                isEmphasised={active !== null && active.seriesKey === ring.key && active.index === props.index}
                dimmed={
                  (active !== null && !(active.seriesKey === ring.key && active.index === props.index)) ||
                  (pie.selected !== null && String(chart.rows[props.index]?.[chart.categoryKey] ?? "") !== pie.selected)
                }
                onSliceClick={onSliceClick}
              />
            )}
          />
        ))}
        {tooltipEnabled && (
          <Tooltip
            active={chart.tooltipActive === false || !pie.hover ? false : undefined}
            cursor={false}
            isAnimationActive={!chart.reducedMotion}
            animationDuration={150}
            allowEscapeViewBox={{ x: false, y: false }}
            wrapperStyle={{ pointerEvents: "none", outline: "none", zIndex: 1 }}
            content={(props: TooltipContentProps) =>
              props.active && pie.hover ? <PieTooltipPanel index={pie.hover.index} activeKey={pie.hover.ringKey} /> : null
            }
          />
        )}
        <PieLabels geometry={geometry} />
        <PieCenterSvg geometry={geometry} active={active} />
      </RechartsPieChart>
      <PieCenterNode geometry={geometry} active={active} />
    </div>
  );
}

function PieSliceShape({
  ringKey,
  ringIndex,
  isEmphasised,
  dimmed,
  onSliceClick,
  ...props
}: PieSectorShapeProps & {
  ringKey: string;
  ringIndex: number;
  isEmphasised: boolean;
  dimmed: boolean;
  onSliceClick?: (slice: PieSlice) => void;
}) {
  const chart = useChart();
  const pie = usePie();
  const index = props.index;
  const style = pie.styles[index];
  if (!style) return null;
  const startAngle = props.startAngle ?? 0;
  const endAngle = props.endAngle ?? 0;
  const mid = (((startAngle + endAngle) / 2) * Math.PI) / 180;
  const explode = isEmphasised && !chart.reducedMotion ? EXPLODE : 0;
  const fill = style.pattern === "solid" ? style.color : `url(#${style.patternId})`;
  return (
    <g
      data-slot="pie-chart-slice"
      data-index={index}
      data-ring={ringKey}
      data-active={dataAttr(isEmphasised)}
      opacity={dimmed ? 0.4 : ringIndex > 0 ? 0.85 : 1}
      style={{
        transform: `translate(${(Math.cos(mid) * explode).toFixed(2)}px, ${(-Math.sin(mid) * explode).toFixed(2)}px)`,
        transition: chart.reducedMotion ? undefined : "transform var(--motion-duration-fast) var(--motion-ease-out), opacity var(--motion-duration-fast) var(--motion-ease-out)",
        cursor: onSliceClick ? "pointer" : undefined,
      }}
      onClick={
        onSliceClick
          ? () => {
              const slice = pie.sliceAt(ringKey, index);
              if (!slice) return;
              chart.setActive({ index, seriesKey: ringKey });
              onSliceClick(slice);
            }
          : undefined
      }
    >
      <Sector
        cx={props.cx}
        cy={props.cy}
        innerRadius={props.innerRadius}
        outerRadius={props.outerRadius}
        startAngle={startAngle}
        endAngle={endAngle}
        fill={fill}
        stroke="var(--color-background)"
        strokeWidth={1.5}
      />
      {/* Reduced motion: the active slice is outlined instead of moving. */}
      {isEmphasised && chart.reducedMotion && (
        <Sector
          cx={props.cx}
          cy={props.cy}
          innerRadius={props.innerRadius}
          outerRadius={props.outerRadius}
          startAngle={startAngle}
          endAngle={endAngle}
          fill="none"
          stroke="var(--color-foreground)"
          strokeWidth={2.5}
        />
      )}
    </g>
  );
}

/** Inside or outside slice labels (outermost ring only). Text uses the foreground + a halo. */
function PieLabels({ geometry }: { geometry: PieGeometry }) {
  const chart = useChart();
  const pie = usePie();
  const ring = geometry.rings[0];
  if (!ring || geometry.labelMode === "none") return null;
  const percentText = (i: number) => pie.formatPercent(pie.percents[ring.key]?.[i] ?? 0);
  const halo = { stroke: "var(--color-background)", strokeWidth: 3, strokeLinejoin: "round" as const, paintOrder: "stroke" as const };

  if (geometry.labelMode === "inside") {
    const radius = ring.inner > 0 ? (ring.inner + ring.outer) / 2 : ring.outer * 0.62;
    return (
      <g data-slot="pie-chart-labels" pointerEvents="none">
        {ring.arcs.map((a) => {
          if (a.angle === 0) return null;
          const p = geometry.rings.length === 1 && chart.rows.length === 1 ? { x: geometry.cx, y: geometry.cy - radius } : polarPoint(geometry.cx, geometry.cy, radius, a.mid);
          return (
            <text key={a.index} x={p.x} y={p.y} textAnchor="middle" dominantBaseline="central" fontSize={LABEL_FONT} fontWeight={600} fill="var(--color-foreground)" {...halo} className="tabular-nums">
              {percentText(a.index)}
            </text>
          );
        })}
      </g>
    );
  }

  const room = Math.max(24, geometry.cx - (ring.outer + 28));
  const placements = layoutOutsideLabels(
    ring.arcs.filter((a) => a.angle > 0).map((a) => ({ index: a.index, mid: a.mid, height: LABEL_FONT + 4 })),
    { cx: geometry.cx, cy: geometry.cy, radius: ring.outer, top: 4, bottom: chart.size.height - 4 },
  );
  return (
    <g data-slot="pie-chart-labels" pointerEvents="none">
      {placements.map((p) => {
        const name = String(chart.rows[p.index]?.[chart.categoryKey] ?? "");
        const full = `${name} ${percentText(p.index)}`;
        const text = truncateLabel(full, room, LABEL_FONT);
        const end = p.side === "end";
        return (
          <g key={p.index} data-slot="pie-chart-label">
            <path
              d={`M${p.from.x.toFixed(1)},${p.from.y.toFixed(1)}L${p.elbow.x.toFixed(1)},${p.y.toFixed(1)}L${(p.x + (end ? -4 : 4)).toFixed(1)},${p.y.toFixed(1)}`}
              fill="none"
              stroke="var(--chart-axis)"
              strokeWidth={1}
            />
            <text x={p.x} y={p.y} textAnchor={end ? "start" : "end"} dominantBaseline="central" fontSize={LABEL_FONT} fill="var(--color-foreground)" {...halo}>
              {text !== full && <title>{full}</title>}
              {text}
            </text>
          </g>
        );
      })}
    </g>
  );
}

function useCenterContext(active: { index: number; seriesKey: string } | null): PieCenterContext | null {
  const chart = useChart();
  const pie = usePie();
  const first = chart.visibleSeries[0];
  if (!first) return null;
  const totalValue = pie.totals[first.key] ?? 0;
  return { active: active ? pie.sliceAt(active.seriesKey, active.index) : null, total: first.format(totalValue), totalValue };
}

/** The default donut centre, drawn in the SVG so it is part of an SVG / PNG export. */
function PieCenterSvg({ geometry, active }: { geometry: PieGeometry; active: { index: number; seriesKey: string } | null }) {
  const chart = useChart();
  const pie = usePie();
  const context = useCenterContext(active);
  if (pie.center !== undefined || geometry.inner < 28 || !context) return null;
  const half = pie.arc === "half";
  const slice = context.active;
  const series = slice ? chart.getSeries(slice.seriesKey) : undefined;
  const label = slice ? (chart.visibleSeries.length > 1 && series ? `${slice.name} · ${series.label}` : slice.name) : pie.messages.centerTotal;
  const value = slice ? (slice.value === null ? pie.messages.noValue : (series?.format(slice.value) ?? "")) : context.total;
  const valueSize = Math.max(14, Math.min(28, geometry.inner * 0.34));
  const maxWidth = geometry.inner * 1.6;
  const baseY = half ? geometry.cy - valueSize * 0.6 : geometry.cy;
  return (
    <g data-slot="pie-chart-center" pointerEvents="none">
      <text x={geometry.cx} y={baseY - valueSize * 0.7} textAnchor="middle" dominantBaseline="central" fontSize={12} fill="var(--color-muted-foreground)">
        {truncateLabel(label, maxWidth, 12)}
      </text>
      <text x={geometry.cx} y={baseY + valueSize * 0.15} textAnchor="middle" dominantBaseline="central" fontSize={valueSize} fontWeight={600} fill="var(--color-foreground)" className="tabular-nums">
        {truncateLabel(value, maxWidth, valueSize)}
      </text>
      {slice && (
        <text x={geometry.cx} y={baseY + valueSize * 0.15 + valueSize * 0.85} textAnchor="middle" dominantBaseline="central" fontSize={12} fill="var(--color-muted-foreground)" className="tabular-nums">
          {pie.messages.ofTotal(pie.formatPercent(slice.percent))}
        </text>
      )}
    </g>
  );
}

/** A custom centre (`center` node / function), as HTML over the hole. */
function PieCenterNode({ geometry, active }: { geometry: PieGeometry; active: { index: number; seriesKey: string } | null }) {
  const pie = usePie();
  const context = useCenterContext(active);
  if (pie.center === undefined || pie.center === false || !context || geometry.inner < 20) return null;
  const content = typeof pie.center === "function" ? pie.center(context) : pie.center;
  const size = geometry.inner * 1.5;
  const half = pie.arc === "half";
  return (
    <div
      data-slot="pie-chart-center"
      className="pointer-events-none absolute flex flex-col items-center justify-center overflow-hidden text-center"
      style={{
        left: geometry.cx - size / 2,
        top: half ? geometry.cy - size / 2 - geometry.inner * 0.25 : geometry.cy - size / 2,
        width: size,
        height: half ? size / 2 + geometry.inner * 0.25 : size,
      }}
    >
      {content}
    </div>
  );
}

/* -------------------------------------------------------------------------------------------------
 * Tooltip panel
 * -----------------------------------------------------------------------------------------------*/

const MAX_OTHER_ITEMS = 6;

/** The tooltip for a slice: its value and share in every ring, and what "Other" holds. */
export function PieTooltipPanel({ index, activeKey }: { index: number; activeKey?: string | null }) {
  const chart = useChart();
  const pie = usePie();
  const row = chart.rows[index];
  const style = pie.styles[index];
  if (!row || !style) return null;
  const items = otherItemsOf(row);
  const first = chart.visibleSeries[0];
  return (
    <div
      aria-hidden
      data-slot="chart-tooltip"
      className="grid max-w-[min(18rem,calc(100vw-2rem))] min-w-36 gap-1.5 rounded-lg border border-border bg-popover px-3 py-2 text-xs text-popover-foreground shadow-lg"
    >
      <div data-slot="chart-tooltip-heading" className="flex items-center gap-2 font-medium text-foreground">
        <ChartSwatch series={{ key: `slice-${index}`, color: style.color, shape: "circle", pattern: style.pattern }} kind="pie" />
        <span className="min-w-0 truncate">{chart.formatCategory(index)}</span>
      </div>
      <div className="grid gap-1">
        {chart.visibleSeries.map((series) => {
          const value = typeof row[series.key] === "number" ? (row[series.key] as number) : null;
          return (
            <div
              key={series.key}
              data-slot="chart-tooltip-item"
              data-active={dataAttr(activeKey === series.key)}
              className={cn("flex items-center gap-3 data-active:font-semibold", activeKey && activeKey !== series.key && "opacity-70")}
            >
              <span className="min-w-0 flex-1 truncate text-muted-foreground">{series.label}</span>
              <span className="font-mono font-medium text-foreground tabular-nums">
                {value === null ? chart.messages.noValue : series.format(value)}
                {value !== null && (
                  <span className="ms-1 font-normal text-muted-foreground">({pie.formatPercent(pie.percents[series.key]?.[index] ?? 0)})</span>
                )}
              </span>
            </div>
          );
        })}
      </div>
      {items.length > 0 && first && (
        <div data-slot="pie-chart-tooltip-other" className="grid gap-0.5 border-t border-border pt-1.5">
          <span className="text-muted-foreground">{pie.messages.otherContains(items.length)}</span>
          {items.slice(0, MAX_OTHER_ITEMS).map((item) => (
            <span key={item.name} className="flex justify-between gap-3">
              <span className="min-w-0 truncate">{item.name}</span>
              <span className="font-mono tabular-nums">{first.format(item.values[first.key] ?? 0)}</span>
            </span>
          ))}
          {items.length > MAX_OTHER_ITEMS && <span className="text-muted-foreground">{pie.messages.moreItems(items.length - MAX_OTHER_ITEMS)}</span>}
        </div>
      )}
    </div>
  );
}

/* -------------------------------------------------------------------------------------------------
 * Legend
 * -----------------------------------------------------------------------------------------------*/

/**
 * The slice legend: every slice with its value and percent (so a chart without labels still
 * reads completely). Items are buttons when slices are clickable (`aria-pressed` for the
 * selected one); hovering or focusing an item emphasises its slice. `table` renders a small
 * real table instead of a list.
 */
export function PieLegend({ mode = "list", className }: { mode?: PieLegendMode; className?: string }) {
  const chart = useChart();
  const pie = usePie();
  const first = chart.visibleSeries[0];
  if (!first) return null;
  const items = chart.rows.map((row, index) => {
    const value = typeof row[first.key] === "number" ? (row[first.key] as number) : null;
    return {
      index,
      name: String(row[chart.categoryKey] ?? ""),
      value: value === null ? chart.messages.noValue : first.format(value),
      percent: pie.formatPercent(pie.percents[first.key]?.[index] ?? 0),
      style: pie.styles[index] as SliceStyle,
    };
  });
  const swatch = (item: (typeof items)[number]) => (
    <ChartSwatch series={{ key: `legend-${item.index}`, color: item.style.color, shape: "circle", pattern: item.style.pattern }} kind="pie" />
  );
  const emphasise = (index: number | null) => pie.setHover(index === null ? null : { ringKey: first.key, index });
  const clickable = Boolean(pie.onSliceClick);

  if (mode === "table") {
    return (
      <div data-slot="pie-chart-legend" className={cn("min-w-0 sm:min-w-56", className)}>
        <table className="w-full border-collapse text-xs">
          <caption className="sr-only">{chart.messages.legend}</caption>
          <thead>
            <tr className="border-b border-border text-muted-foreground">
              <th scope="col" className="py-1.5 pe-2 text-start font-medium">
                {chart.messages.categoryHeader}
              </th>
              <th scope="col" className="px-2 py-1.5 text-end font-medium">
                {first.label}
              </th>
              <th scope="col" className="py-1.5 ps-2 text-end font-medium">
                {pie.messages.share}
              </th>
            </tr>
          </thead>
          <tbody>
            {items.map((item) => (
              <tr
                key={item.index}
                data-slot="pie-chart-legend-item"
                data-selected={dataAttr(pie.selected === item.name)}
                className="border-b border-border last:border-0 data-selected:bg-accent/50"
                onPointerEnter={() => emphasise(item.index)}
                onPointerLeave={() => emphasise(null)}
              >
                <th scope="row" className="py-1.5 pe-2 text-start font-normal">
                  <span className="flex min-w-0 items-center gap-2">
                    {swatch(item)}
                    <span className="truncate">{item.name}</span>
                  </span>
                </th>
                <td className="px-2 py-1.5 text-end font-mono tabular-nums">{item.value}</td>
                <td className="py-1.5 ps-2 text-end font-mono text-muted-foreground tabular-nums">{item.percent}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  }

  return (
    <ul data-slot="pie-chart-legend" aria-label={chart.messages.legend} className={cn("flex min-w-0 flex-wrap items-center justify-center gap-x-1 gap-y-1 text-xs", className)}>
      {items.map((item) => {
        const content = (
          <>
            {swatch(item)}
            <span className="truncate text-foreground">{item.name}</span>
            <span className="font-mono text-muted-foreground tabular-nums">
              {item.value} · {item.percent}
            </span>
          </>
        );
        const itemClass = "inline-flex min-h-8 max-w-full items-center gap-1.5 rounded-md px-2 py-1";
        return (
          <li key={item.index} data-slot="pie-chart-legend-item" className="max-w-full">
            {clickable ? (
              <button
                type="button"
                aria-pressed={pie.selected === null ? undefined : pie.selected === item.name}
                onClick={() => {
                  const slice = pie.sliceAt(first.key, item.index);
                  if (slice) pie.onSliceClick?.(slice);
                }}
                onPointerEnter={() => emphasise(item.index)}
                onPointerLeave={() => emphasise(null)}
                onFocus={() => emphasise(item.index)}
                onBlur={() => emphasise(null)}
                className={cn(
                  itemClass,
                  "transition-colors duration-motion-fast ease-motion-out hover:bg-accent aria-pressed:bg-accent",
                  "focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background focus-visible:outline-none",
                )}
              >
                {content}
              </button>
            ) : (
              <span className={itemClass} onPointerEnter={() => emphasise(item.index)} onPointerLeave={() => emphasise(null)}>
                {content}
              </span>
            )}
          </li>
        );
      })}
    </ul>
  );
}

export type { ChartConfig, ChartRow };
