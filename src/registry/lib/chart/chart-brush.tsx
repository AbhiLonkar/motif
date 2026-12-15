import * as React from "react";
import { cn } from "@/lib/utils";
import { dataAttr, type SlotClassNames } from "@/lib/compose";
import { useControllableState } from "@/lib/use-controllable-state";
import { useDrag, type DragState } from "@/lib/use-drag";
import { useMessages } from "@/lib/locale";
import { useMergedRefs } from "@/lib/use-merged-refs";

/**
 * A range selector over a mini overview of the whole series: select a window of the data to show
 * in the main chart (brush / zoom).
 *
 * - **Two real sliders** (APG multi-thumb slider): each handle is `role="slider"` with
 *   `aria-valuemin/max/now` and a spoken `aria-valuetext` (the formatted date), and the same keys
 *   as the Slider family: ←/→ (flipped in RTL) and ↑/↓ by one point, PageUp / PageDown by a tenth,
 *   Home / End. The handles can't cross (`minSpan`).
 * - **Pointer:** drag a handle, or the window itself to pan, via `useDrag` (horizontal only, so a
 *   vertical swipe still scrolls the page). Positions are written to CSS variables while dragging
 *   (no renders per move) and committed once on release.
 * - Controlled (`value` / `onValueChange`) or uncontrolled (`defaultValue`), in data indices.
 */

export type ChartBrushRange = [number, number];

export interface ChartBrushMessages {
  start: string;
  end: string;
  group: string;
}

export const DEFAULT_CHART_BRUSH_MESSAGES: ChartBrushMessages = {
  start: "Range start",
  end: "Range end",
  group: "Select a range",
};

export type ChartBrushSlot = "overview" | "window" | "handle" | "shade";

export type ChartBrushProps = Omit<React.ComponentProps<"div">, "defaultValue" | "onChange" | "children"> & {
  /** Number of data points the range indexes into. */
  count: number;
  value?: ChartBrushRange;
  defaultValue?: ChartBrushRange;
  onValueChange?: (range: ChartBrushRange) => void;
  /** Spoken / shown value of an index ("8 Dec 2026"). */
  formatValue?: (index: number) => string;
  /** Minimum points between the handles. Default 1. */
  minSpan?: number;
  /** Keyboard PageUp / PageDown step. Default a tenth of `count`. */
  pageStep?: number;
  /** The overview (usually a small area chart of the whole series). Decorative. */
  children?: React.ReactNode;
  dir?: "ltr" | "rtl";
  messages?: Partial<ChartBrushMessages>;
  classNames?: SlotClassNames<ChartBrushSlot>;
};

function clampRange([a, b]: ChartBrushRange, last: number, minSpan: number): ChartBrushRange {
  const span = Math.min(Math.max(0, minSpan), last);
  let start = Math.round(Number.isFinite(a) ? a : 0);
  let end = Math.round(Number.isFinite(b) ? b : last);
  start = Math.min(Math.max(0, start), last);
  end = Math.min(Math.max(0, end), last);
  if (start > end) [start, end] = [end, start];
  if (end - start < span) {
    end = Math.min(last, start + span);
    start = Math.max(0, end - span);
  }
  return [start, end];
}

type DragTarget = "start" | "end" | "window";

/**
 * CSS variables: `--brush-start` / `--brush-end` (0–1 fractions, set inline from the value) and
 * `--brush-height` (default 3.5rem).
 */
export function ChartBrush({
  count,
  value: valueProp,
  defaultValue,
  onValueChange,
  formatValue = (i) => String(i + 1),
  minSpan = 1,
  pageStep,
  children,
  dir: dirProp,
  messages: messageOverrides,
  className,
  classNames,
  style,
  ref,
  ...props
}: ChartBrushProps) {
  const messages = useMessages(DEFAULT_CHART_BRUSH_MESSAGES, messageOverrides);
  const last = Math.max(0, Math.floor(Number.isFinite(count) ? count : 0) - 1);
  const [raw, setRaw] = useControllableState<ChartBrushRange>({
    value: valueProp,
    defaultValue: defaultValue ?? [0, last],
    onChange: onValueChange,
  });
  const span = Number.isFinite(minSpan) ? Math.max(0, Math.floor(minSpan)) : 1;
  const [start, end] = clampRange(raw, last, span);
  const page = Math.max(1, Math.round(pageStep ?? last / 10));

  // The `dir` prop wins, then the nearest `dir` attribute, then the computed direction.
  const isRtl = (element: Element) => {
    if (dirProp) return dirProp === "rtl";
    const attr = element.closest("[dir]")?.getAttribute("dir");
    return attr ? attr === "rtl" : getComputedStyle(element).direction === "rtl";
  };

  const rootRef = React.useRef<HTMLDivElement>(null);
  const dragOrigin = React.useRef<{ start: number; end: number; width: number; rtl: boolean } | null>(null);
  const pending = React.useRef<ChartBrushRange | null>(null);

  const commit = (next: ChartBrushRange) => {
    const clamped = clampRange(next, last, span);
    if (clamped[0] !== start || clamped[1] !== end) setRaw(clamped);
  };

  const fraction = (index: number) => (last === 0 ? 0 : index / last);

  const writeVars = (range: ChartBrushRange) => {
    const node = rootRef.current;
    if (!node) return;
    node.style.setProperty("--brush-start", String(fraction(range[0])));
    node.style.setProperty("--brush-end", String(fraction(range[1])));
  };

  const makeDrag = (target: DragTarget) => ({
    axis: "x" as const,
    threshold: 1,
    enabled: last > 0,
    onDragStart: () => {
      const node = rootRef.current;
      dragOrigin.current = {
        start,
        end,
        width: node?.clientWidth ?? 1,
        rtl: node ? isRtl(node) : false,
      };
    },
    onDrag: (state: DragState) => {
      const origin = dragOrigin.current;
      if (!origin) return;
      const delta = Math.round(((origin.rtl ? -state.dx : state.dx) / Math.max(1, origin.width)) * last);
      let next: ChartBrushRange;
      if (target === "start") next = [Math.min(origin.start + delta, origin.end - span), origin.end];
      else if (target === "end") next = [origin.start, Math.max(origin.end + delta, origin.start + span)];
      else {
        const width = origin.end - origin.start;
        const s = Math.min(Math.max(0, origin.start + delta), last - width);
        next = [s, s + width];
      }
      pending.current = clampRange(next, last, span);
      writeVars(pending.current);
    },
    onDragEnd: () => {
      if (pending.current) commit(pending.current);
      pending.current = null;
      dragOrigin.current = null;
    },
    onDragCancel: () => {
      pending.current = null;
      dragOrigin.current = null;
      writeVars([start, end]);
    },
  });

  const startDrag = useDrag(makeDrag("start"));
  const endDrag = useDrag(makeDrag("end"));
  const windowDrag = useDrag(makeDrag("window"));

  const handleKey = (which: "start" | "end") => (event: React.KeyboardEvent<HTMLDivElement>) => {
    const rtl = isRtl(event.currentTarget);
    const current = which === "start" ? start : end;
    let next = current;
    switch (event.key) {
      case "ArrowRight":
        next = current + (rtl ? -1 : 1);
        break;
      case "ArrowLeft":
        next = current + (rtl ? 1 : -1);
        break;
      case "ArrowUp":
        next = current + 1;
        break;
      case "ArrowDown":
        next = current - 1;
        break;
      case "PageUp":
        next = current + page;
        break;
      case "PageDown":
        next = current - page;
        break;
      case "Home":
        next = which === "start" ? 0 : start + span;
        break;
      case "End":
        next = which === "start" ? end - span : last;
        break;
      default:
        return;
    }
    event.preventDefault();
    if (which === "start") commit([Math.min(next, end - span), end]);
    else commit([start, Math.max(next, start + span)]);
  };

  const mergedRef = useMergedRefs<HTMLDivElement>(rootRef, ref);

  const handleClass = cn(
    "absolute inset-y-1 z-2 w-3 -translate-x-1/2 rtl:translate-x-1/2 cursor-ew-resize rounded-sm border border-border bg-background shadow-sm",
    "after:absolute after:inset-y-2 after:start-1/2 after:w-px after:-translate-x-1/2 after:bg-muted-foreground",
    "focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1 focus-visible:ring-offset-background focus-visible:outline-none",
    "data-dragging:cursor-grabbing",
    classNames?.handle,
  );

  const slider = (which: "start" | "end") => {
    const v = which === "start" ? start : end;
    const drag = which === "start" ? startDrag : endDrag;
    return (
      <div
        role="slider"
        tabIndex={last > 0 ? 0 : -1}
        aria-label={which === "start" ? messages.start : messages.end}
        aria-orientation="horizontal"
        aria-valuemin={which === "start" ? 0 : start + span}
        aria-valuemax={which === "start" ? end - span : last}
        aria-valuenow={v}
        aria-valuetext={formatValue(v)}
        aria-disabled={last === 0 || undefined}
        data-slot="chart-brush-handle"
        data-handle={which}
        onKeyDown={handleKey(which)}
        {...drag.bind}
        className={handleClass}
        style={{ ...drag.bind.style, insetInlineStart: `calc(var(--brush-${which}) * 100%)` }}
      />
    );
  };

  return (
    <div
      ref={mergedRef}
      role="group"
      aria-label={messages.group}
      dir={dirProp}
      data-slot="chart-brush"
      data-disabled={dataAttr(last === 0)}
      className={cn("[--brush-height:3.5rem]", "relative h-(--brush-height) w-full min-w-0 select-none", className)}
      style={{ ...style, "--brush-start": fraction(start), "--brush-end": fraction(end) } as React.CSSProperties}
      {...props}
    >
      <div aria-hidden data-slot="chart-brush-overview" className={cn("absolute inset-0 overflow-hidden rounded-md border border-border", classNames?.overview)}>
        {children}
      </div>
      <div
        aria-hidden
        data-slot="chart-brush-shade"
        className={cn("pointer-events-none absolute inset-y-0 start-0 rounded-s-md bg-background/70", classNames?.shade)}
        style={{ width: "calc(var(--brush-start) * 100%)" }}
      />
      <div
        aria-hidden
        data-slot="chart-brush-shade"
        className={cn("pointer-events-none absolute inset-y-0 end-0 rounded-e-md bg-background/70", classNames?.shade)}
        style={{ width: "calc((1 - var(--brush-end)) * 100%)" }}
      />
      <div
        aria-hidden
        data-slot="chart-brush-window"
        {...windowDrag.bind}
        className={cn("absolute inset-y-0 z-1 cursor-grab border-y-2 border-primary/60 bg-primary/5 data-dragging:cursor-grabbing", classNames?.window)}
        style={{
          ...windowDrag.bind.style,
          insetInlineStart: "calc(var(--brush-start) * 100%)",
          width: "calc((var(--brush-end) - var(--brush-start)) * 100%)",
        }}
      />
      {slider("start")}
      {slider("end")}
    </div>
  );
}
