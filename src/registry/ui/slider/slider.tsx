import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";
import { dataAttr, type SlotClassNames } from "@/lib/compose";
import { useControllableState } from "@/lib/use-controllable-state";
import { useMergedRefs } from "@/lib/use-merged-refs";
import { subscribeAnimationFrame } from "@/lib/use-animation-frame";
import { joinIds, useFieldControl, warnIfUnlabelled } from "@/lib/use-field";

export { composeEventHandlers, dataAttr, type SlotClassNames } from "@/lib/compose";

/* -------------------------------------------------------------------------------------------------
 * Pure maths (exported for tests and custom sliders)
 * -----------------------------------------------------------------------------------------------*/

export type SliderValue = number | number[];
export type SliderOrientation = "horizontal" | "vertical";

export interface SliderBounds {
  min: number;
  max: number;
  step: number;
}

/** Hard cap on thumbs so a bad `value` can't render an unbounded list. */
export const MAX_THUMBS = 12;

export const clampNumber = (value: number, low: number, high: number) =>
  Math.min(Math.max(value, low), high);

/** Number of decimals of a finite number (handles exponent notation). */
export function decimalsOf(value: number) {
  if (!Number.isFinite(value)) return 0;
  const text = String(value);
  const [mantissa = "", exponent] = text.split("e-");
  const fraction = mantissa.split(".")[1]?.length ?? 0;
  return exponent ? Number(exponent) + fraction : fraction;
}

/** Non-finite → defaults; `max <= min` → `min + 1`; `step <= 0` or non-finite → 1. */
export function sanitizeBounds(min?: number, max?: number, step?: number): SliderBounds {
  const safeMin = Number.isFinite(min) ? (min as number) : 0;
  let safeMax = Number.isFinite(max) ? (max as number) : 100;
  if (!(safeMax > safeMin)) safeMax = safeMin + 1;
  const safeStep = Number.isFinite(step) && (step as number) > 0 ? (step as number) : 1;
  return { min: safeMin, max: safeMax, step: safeStep };
}

/** Clamp to [min, max] and snap to the step grid (avoiding 0.1 + 0.2 float noise). */
export function snapToStep(value: number, { min, max, step }: SliderBounds) {
  if (Number.isNaN(value)) return min;
  const clamped = clampNumber(value, min, max);
  // The maximum is always reachable, even when it is off the step grid.
  if (clamped >= max) return max;
  const snapped = min + Math.round((clamped - min) / step) * step;
  const places = Math.min(Math.max(decimalsOf(step), decimalsOf(min)), 20);
  return clampNumber(Number(snapped.toFixed(places)), min, max);
}

const gapOf = (bounds: SliderBounds, minSteps: number) =>
  Number.isFinite(minSteps) && minSteps > 0 ? Math.floor(minSteps) * bounds.step : 0;

/** Snap, clamp, sort and enforce the minimum gap between thumbs. Never returns an empty list. */
export function normalizeValues(
  input: readonly number[],
  bounds: SliderBounds,
  minStepsBetweenThumbs = 0,
): number[] {
  const gap = gapOf(bounds, minStepsBetweenThumbs);
  const list = (input.length > 0 ? input : [bounds.min])
    .slice(0, MAX_THUMBS)
    .map((value) => snapToStep(value, bounds))
    .sort((a, b) => a - b);
  for (let i = 1; i < list.length; i++) {
    const previous = list[i - 1] ?? bounds.min;
    if ((list[i] ?? 0) < previous + gap) list[i] = Math.min(bounds.max, previous + gap);
  }
  for (let i = list.length - 2; i >= 0; i--) {
    const next = list[i + 1] ?? bounds.max;
    if ((list[i] ?? 0) > next - gap) list[i] = Math.max(bounds.min, next - gap);
  }
  return list;
}

/** Move one thumb; it cannot pass (or come closer than the gap to) its neighbours. */
export function updateThumbValue(
  values: readonly number[],
  index: number,
  next: number,
  bounds: SliderBounds,
  minStepsBetweenThumbs = 0,
): number[] {
  const current = values[index];
  if (current === undefined) return [...values];
  const gap = gapOf(bounds, minStepsBetweenThumbs);
  const low = index > 0 ? (values[index - 1] ?? bounds.min) + gap : bounds.min;
  const high = index < values.length - 1 ? (values[index + 1] ?? bounds.max) - gap : bounds.max;
  if (low > high) return [...values];
  const value = clampNumber(snapToStep(next, bounds), low, high);
  if (value === current) return [...values];
  const copy = [...values];
  copy[index] = value;
  return copy;
}

/**
 * Visual position (0–1) of each value, measured from the track's start edge (left in LTR, right
 * in RTL, bottom for vertical). `inverted` puts `min` at the far end.
 */
export function getFractions(
  values: readonly number[],
  { min, max }: SliderBounds,
  inverted: boolean,
) {
  return values.map((value) => {
    const p = clampNumber((value - min) / (max - min), 0, 1);
    return inverted ? 1 - p : p;
  });
}

export interface PointerGeometry {
  clientX: number;
  clientY: number;
  rect: { left: number; top: number; width: number; height: number };
  orientation: SliderOrientation;
  dir: "ltr" | "rtl";
  inverted: boolean;
  bounds: SliderBounds;
}

/** Value under the pointer (logical maths: RTL and `inverted` handled here). Null if the track has no size. */
export function getValueFromPointer({
  clientX,
  clientY,
  rect,
  orientation,
  dir,
  inverted,
  bounds,
}: PointerGeometry) {
  const size = orientation === "horizontal" ? rect.width : rect.height;
  if (!(size > 0)) return null;
  let fraction =
    orientation === "horizontal"
      ? (clientX - rect.left) / rect.width
      : (rect.top + rect.height - clientY) / rect.height;
  if (orientation === "horizontal" && dir === "rtl") fraction = 1 - fraction;
  fraction = clampNumber(fraction, 0, 1);
  if (inverted) fraction = 1 - fraction;
  return snapToStep(bounds.min + fraction * (bounds.max - bounds.min), bounds);
}

/** The thumb a track click should move: nearest by value; on a tie, towards the click. */
export function getNearestThumb(values: readonly number[], target: number) {
  let best = 0;
  let bestDistance = Infinity;
  values.forEach((value, index) => {
    const distance = Math.abs(value - target);
    if (distance < bestDistance || (distance === bestDistance && target > value)) {
      best = index;
      bestDistance = distance;
    }
  });
  return best;
}

export interface KeyboardOptions {
  bounds: SliderBounds;
  largeStep: number;
  dir: "ltr" | "rtl";
  inverted: boolean;
}

/** Target value for a key (APG slider), or null for keys that do nothing. */
export function getKeyboardValue(key: string, current: number, o: KeyboardOptions) {
  const { bounds, largeStep } = o;
  switch (key) {
    case "Home":
      return bounds.min;
    case "End":
      return bounds.max;
    case "PageUp":
      return current + largeStep;
    case "PageDown":
      return current - largeStep;
    case "ArrowUp":
      return current + bounds.step;
    case "ArrowDown":
      return current - bounds.step;
    case "ArrowRight":
    case "ArrowLeft": {
      // The arrow that points towards the max end increases, whatever the direction or inversion.
      let sign = key === "ArrowRight" ? 1 : -1;
      if (o.dir === "rtl") sign = -sign;
      if (o.inverted) sign = -sign;
      return current + sign * bounds.step;
    }
    default:
      return null;
  }
}

/* -------------------------------------------------------------------------------------------------
 * Variants
 * -----------------------------------------------------------------------------------------------*/

/** Size and colour variables. Everything is overridable through className or style. */
export const sliderVariants = cva(
  [
    "group/slider relative flex max-w-full select-none",
    "[--slider-range-color:var(--color-primary)] [--slider-thumb-color:var(--color-background)] [--slider-track-color:var(--color-muted)]",
    "[--slider-length:12rem]",
    "data-disabled:cursor-not-allowed data-disabled:opacity-50",
  ],
  {
    variants: {
      size: {
        sm: "[--slider-thumb:1rem] [--slider-track:0.25rem]",
        md: "[--slider-thumb:1.25rem] [--slider-track:0.375rem]",
        lg: "[--slider-thumb:1.5rem] [--slider-track:0.5rem]",
      },
    },
    defaultVariants: { size: "md" },
  },
);

export type SliderSize = NonNullable<VariantProps<typeof sliderVariants>["size"]>;
export type SliderSlot =
  "control" | "track" | "range" | "thumb" | "tooltip" | "mark" | "mark-label";

export interface SliderMark {
  value: number;
  label?: React.ReactNode;
}

export interface SliderThumbState {
  index: number;
  /** Changes when a drag starts / ends (not per move). */
  dragging: boolean;
}

/* -------------------------------------------------------------------------------------------------
 * Slider
 * -----------------------------------------------------------------------------------------------*/

export type SliderProps = Omit<
  React.ComponentProps<"div">,
  "defaultValue" | "onChange" | "role" | "dir"
> & {
  /** Controlled value: a number (one thumb) or an array (one thumb per entry). */
  value?: SliderValue;
  defaultValue?: SliderValue;
  /**
   * Fires while the value changes (pointer moves are batched to one call per frame). The shape
   * matches the value you gave: number in, number out; array in, array out.
   */
  onValueChange?: (value: SliderValue) => void;
  /** Fires on release after a pointer interaction, and after each keyboard change. */
  onValueCommit?: (value: SliderValue) => void;
  min?: number;
  max?: number;
  step?: number;
  /** Step for PageUp / PageDown. Default `step * 10`. */
  largeStep?: number;
  /** Minimum distance between range thumbs, in steps. Default 0. */
  minStepsBetweenThumbs?: number;
  orientation?: SliderOrientation;
  /** Put `min` at the far end (right in LTR, left in RTL, top when vertical). */
  inverted?: boolean;
  dir?: "ltr" | "rtl";
  disabled?: boolean;
  /** Submitted with every thumb's value (one hidden input per thumb, same name). */
  name?: string;
  required?: boolean;
  size?: SliderSize | null;
  /** Text for `aria-valuetext` and the tooltip (e.g. `$50`). */
  formatValue?: (value: number, index: number) => string;
  /** Accessible name per thumb for ranges ("Minimum price", "Maximum price"). */
  thumbLabels?: readonly string[];
  /** Tick marks: `true` = one per step (max 101), a number = that many evenly spaced, or explicit marks. */
  marks?: boolean | number | readonly SliderMark[];
  /** Value tooltip: on hover / focus / drag ("auto"), always, or never. Default "auto". */
  tooltip?: "auto" | "always" | "never";
  /** Content inside each thumb (icons…). */
  renderThumb?: (state: SliderThumbState) => React.ReactNode;
  /** Extra props for each thumb element (data attributes, className via classNames). */
  invalid?: boolean;
  className?: string;
  classNames?: SlotClassNames<SliderSlot>;
};

function toArray(value: SliderValue | undefined): number[] | undefined {
  if (value === undefined) return undefined;
  return Array.isArray(value) ? value : [value];
}

const percent = (fraction: number) => `${clampNumber(fraction, 0, 1) * 100}%`;

/**
 * APG Slider with one or many thumbs. Each thumb is `role="slider"`; the track is a pointer
 * surface with pointer capture. During a drag nothing re-renders: positions, `aria-valuenow`,
 * tooltips and the filled range are written straight to the DOM, `onValueChange` is batched to
 * one call per frame, and state commits on release.
 *
 * FormData: one hidden `<input>` per thumb with the same `name`. With React Hook Form use
 * `Controller` (the value is a number or number[]).
 */
export function Slider({
  value: valueProp,
  defaultValue,
  onValueChange,
  onValueCommit,
  min: minProp,
  max: maxProp,
  step: stepProp,
  largeStep: largeStepProp,
  minStepsBetweenThumbs = 0,
  orientation = "horizontal",
  inverted = false,
  dir,
  disabled: disabledProp,
  name,
  required,
  size,
  formatValue,
  thumbLabels,
  marks,
  tooltip = "auto",
  renderThumb,
  invalid: invalidProp,
  className,
  classNames,
  style,
  ref,
  id,
  onFocus,
  onBlur,
  "aria-label": ariaLabel,
  "aria-labelledby": ariaLabelledBy,
  "aria-describedby": ariaDescribedBy,
  "aria-invalid": ariaInvalid,
  "aria-errormessage": ariaErrorMessage,
  ...rest
}: SliderProps) {
  const bounds = sanitizeBounds(minProp, maxProp, stepProp);
  const { min, max, step } = bounds;
  const largeStep =
    Number.isFinite(largeStepProp) && (largeStepProp as number) > 0
      ? (largeStepProp as number)
      : step * 10;
  const vertical = orientation === "vertical";

  const autoId = React.useId();
  const { field, props: fieldProps } = useFieldControl({
    id,
    name,
    disabled: disabledProp,
    required,
    "aria-describedby": ariaDescribedBy,
    "aria-invalid": ariaInvalid,
    "aria-errormessage": ariaErrorMessage,
    "aria-labelledby": ariaLabelledBy,
    onFocus,
    onBlur,
  });
  const baseId = fieldProps.id ?? autoId;
  const disabled = Boolean(fieldProps.disabled);
  const invalid = Boolean(invalidProp ?? fieldProps["aria-invalid"]);
  const inputName = fieldProps.name;
  // Thumbs are not labelable elements: the Field label names them through aria-labelledby.
  const labelledBy = ariaLabelledBy ?? (field && !ariaLabel ? field.labelId : undefined);

  // Form-state binding (FormField): only when the consumer controls nothing themselves.
  const bound =
    field?.control &&
    valueProp === undefined &&
    defaultValue === undefined &&
    onValueChange === undefined
      ? field.control
      : null;
  const boundValue = bound ? (bound.value as SliderValue | null | undefined) : undefined;
  const initial = defaultValue ?? boundValue ?? bounds.min;
  const shapeIsRange = Array.isArray(valueProp ?? boundValue ?? initial);

  const [stored, setStored] = useControllableState<number[]>({
    value: toArray(valueProp ?? boundValue ?? undefined),
    defaultValue: toArray(initial) ?? [bounds.min],
  });
  const values = normalizeValues(stored, bounds, minStepsBetweenThumbs);
  const thumbCount = values.length;

  /* ---- refs: live values and DOM nodes (no state per pointer move) ---- */
  const rootRef = React.useRef<HTMLDivElement>(null);
  const controlRef = React.useRef<HTMLDivElement>(null);
  const thumbRefs = React.useRef<(HTMLDivElement | null)[]>([]);
  const rangeRef = React.useRef<HTMLDivElement>(null);
  const mergedRootRef = useMergedRefs<HTMLDivElement>(ref, rootRef);
  const valuesRef = React.useRef(values);
  const liveRef = React.useRef(values);
  const draggingRef = React.useRef<{
    pointerId: number;
    index: number;
    offset: number;
    startValues: number[];
  } | null>(null);
  const [dragIndex, setDragIndex] = React.useState<number | null>(null);
  const dragging = dragIndex !== null;
  const [syncTick, bump] = React.useReducer((n: number) => n + 1, 0);

  const latest = React.useRef({ onValueChange, onValueCommit, shapeIsRange, bound });
  React.useEffect(() => {
    latest.current = { onValueChange, onValueCommit, shapeIsRange, bound };
    valuesRef.current = values;
  });

  const shape = (list: number[]): SliderValue =>
    latest.current.shapeIsRange ? list : (list[0] ?? min);

  /* ---- DOM writer: the only thing that runs per pointer move ---- */
  const writeDom = (list: number[]) => {
    const fractions = getFractions(list, bounds, inverted);
    const gap = gapOf(bounds, minStepsBetweenThumbs);
    list.forEach((value, index) => {
      const thumb = thumbRefs.current[index];
      if (!thumb) return;
      const fraction = fractions[index] ?? 0;
      thumb.style.setProperty("--slider-f", percent(fraction));
      thumb.setAttribute("aria-valuenow", String(value));
      thumb.setAttribute("aria-valuemin", String(index > 0 ? (list[index - 1] ?? min) + gap : min));
      thumb.setAttribute(
        "aria-valuemax",
        String(index < list.length - 1 ? (list[index + 1] ?? max) - gap : max),
      );
      const text = formatValue ? formatValue(value, index) : undefined;
      if (text !== undefined) thumb.setAttribute("aria-valuetext", text);
      const tip = thumb.querySelector('[data-slot="slider-tooltip"]');
      if (tip) tip.textContent = text ?? String(value);
    });
    const range = rangeRef.current;
    if (range) {
      const first = list.length > 1 ? Math.min(...fractions) : inverted ? (fractions[0] ?? 0) : 0;
      const last = list.length > 1 ? Math.max(...fractions) : inverted ? 1 : (fractions[0] ?? 0);
      range.style.setProperty("--slider-range-start", percent(first));
      range.style.setProperty("--slider-range-end", percent(last));
    }
    const lo = Math.min(...list);
    const hi = Math.max(...list);
    rootRef.current?.querySelectorAll<HTMLElement>("[data-mark-value]").forEach((mark) => {
      const markValue = Number(mark.dataset.markValue);
      const active =
        list.length > 1 ? markValue >= lo && markValue <= hi : markValue <= (list[0] ?? min);
      if (active) mark.setAttribute("data-active", "");
      else mark.removeAttribute("data-active");
    });
  };

  // After any render that is not mid-drag, make the DOM match the committed values
  // (covers a controlled parent that rejected the change, and release).
  React.useLayoutEffect(() => {
    if (draggingRef.current) return;
    liveRef.current = values;
    writeDom(values);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stored, syncTick, min, max, step, inverted, minStepsBetweenThumbs, thumbCount]);

  /* ---- onValueChange batching (one call per frame while dragging) ---- */
  const pendingRef = React.useRef<number[] | null>(null);
  const unsubRef = React.useRef<(() => void) | null>(null);
  const lastEmitted = React.useRef<string>("");
  const flush = () => {
    unsubRef.current?.();
    unsubRef.current = null;
    const pending = pendingRef.current;
    pendingRef.current = null;
    if (!pending) return;
    const key = pending.join(",");
    if (key === lastEmitted.current) return;
    lastEmitted.current = key;
    latest.current.onValueChange?.(shape(pending));
  };
  const emitChange = (list: number[], batched: boolean) => {
    pendingRef.current = list;
    if (!batched) {
      flush();
      return;
    }
    unsubRef.current ??= subscribeAnimationFrame(flush);
  };
  React.useEffect(
    () => () => {
      unsubRef.current?.();
      unsubRef.current = null;
    },
    [],
  );

  /** Store the committed value (state / form control). */
  const commitValues = (list: number[]) => {
    const target = latest.current.bound;
    if (target) target.setValue(shape(list));
    else setStored(list);
  };

  const readDir = (): "ltr" | "rtl" => {
    if (dir) return dir;
    const node = controlRef.current;
    return node && getComputedStyle(node).direction === "rtl" ? "rtl" : "ltr";
  };

  /* ---- keyboard ---- */
  const onThumbKeyDown = (index: number) => (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (disabled || event.altKey || event.ctrlKey || event.metaKey) return;
    const current = valuesRef.current[index];
    if (current === undefined) return;
    const target = getKeyboardValue(event.key, current, {
      bounds,
      largeStep,
      dir: readDir(),
      inverted,
    });
    if (target === null) return;
    event.preventDefault();
    const next = updateThumbValue(valuesRef.current, index, target, bounds, minStepsBetweenThumbs);
    if (next.every((v, i) => v === valuesRef.current[i])) return;
    valuesRef.current = next;
    liveRef.current = next;
    commitValues(next);
    emitChange(next, false);
    latest.current.onValueCommit?.(shape(next));
  };

  /* ---- pointer ---- */
  const valueAt = (event: React.PointerEvent) => {
    const rect = controlRef.current?.getBoundingClientRect();
    if (!rect) return null;
    return getValueFromPointer({
      clientX: event.clientX,
      clientY: event.clientY,
      rect,
      orientation,
      dir: readDir(),
      inverted,
      bounds,
    });
  };

  const endDrag = (event: React.PointerEvent, cancelled: boolean) => {
    const drag = draggingRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    draggingRef.current = null;
    setDragIndex(null);
    if (controlRef.current?.hasPointerCapture(event.pointerId)) {
      controlRef.current.releasePointerCapture(event.pointerId);
    }
    if (cancelled) {
      // Interrupted (page scroll took over, lost capture): snap back, no commit.
      pendingRef.current = null;
      unsubRef.current?.();
      unsubRef.current = null;
      liveRef.current = drag.startValues;
      if (drag.startValues.join(",") !== lastEmitted.current) {
        emitChange(drag.startValues, false);
      }
      commitValues(drag.startValues);
      bump();
      return;
    }
    flush();
    const final = liveRef.current;
    commitValues(final);
    bump();
    if (final.join(",") !== drag.startValues.join(","))
      latest.current.onValueCommit?.(shape(final));
  };

  const onPointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
    if (disabled || draggingRef.current) return;
    if (event.pointerType === "mouse" && event.button !== 0) return;
    const pointerValue = valueAt(event);
    if (pointerValue === null) return;
    const current = valuesRef.current;
    const thumbIndex = thumbRefs.current.findIndex((node) => node?.contains(event.target as Node));
    const index = thumbIndex !== -1 ? thumbIndex : getNearestThumb(current, pointerValue);
    // Grabbing a thumb keeps the offset so it doesn't jump to the pointer; a track click jumps.
    const offset = thumbIndex !== -1 ? pointerValue - (current[index] ?? pointerValue) : 0;
    draggingRef.current = {
      pointerId: event.pointerId,
      index,
      offset,
      startValues: current,
    };
    lastEmitted.current = current.join(",");
    event.currentTarget.setPointerCapture(event.pointerId);
    thumbRefs.current[index]?.focus({ preventScroll: true });
    setDragIndex(index);
    const next = updateThumbValue(
      current,
      index,
      pointerValue - offset,
      bounds,
      minStepsBetweenThumbs,
    );
    liveRef.current = next;
    writeDom(next);
    emitChange(next, false);
  };

  const onPointerMove = (event: React.PointerEvent<HTMLDivElement>) => {
    const drag = draggingRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    const pointerValue = valueAt(event);
    if (pointerValue === null) return;
    const next = updateThumbValue(
      liveRef.current,
      drag.index,
      pointerValue - drag.offset,
      bounds,
      minStepsBetweenThumbs,
    );
    if (next.every((v, i) => v === liveRef.current[i])) return;
    liveRef.current = next;
    writeDom(next);
    emitChange(next, true);
  };

  /* ---- labelling ---- */
  const firstThumb = React.useRef<HTMLDivElement | null>(null);
  const hasName = Boolean(ariaLabel || labelledBy || thumbLabels?.length);
  React.useEffect(() => {
    if (!hasName) warnIfUnlabelled(firstThumb.current, "Slider");
  }, [hasName]);

  /* ---- marks ---- */
  const markList: SliderMark[] = React.useMemo(() => {
    if (!marks) return [];
    if (Array.isArray(marks)) {
      return (marks as readonly SliderMark[])
        .filter((m) => Number.isFinite(m.value) && m.value >= min && m.value <= max)
        .slice(0, 101);
    }
    const count =
      marks === true
        ? Math.min(Math.floor((max - min) / step) + 1, 101)
        : Math.min(Math.max(Math.floor(Number(marks)) || 0, 2), 101);
    if (!Number.isFinite(count) || count < 2) return [];
    return Array.from({ length: count }, (_, i) => ({
      value: snapToStep(min + (i * (max - min)) / (count - 1), { min, max, step }),
    }));
  }, [marks, min, max, step]);
  const hasMarkLabels = markList.some((m) => m.label !== undefined && m.label !== null);

  const fractions = getFractions(values, bounds, inverted);
  const lo = Math.min(...values);
  const hi = Math.max(...values);
  const rangeStart = thumbCount > 1 ? Math.min(...fractions) : inverted ? (fractions[0] ?? 0) : 0;
  const rangeEnd = thumbCount > 1 ? Math.max(...fractions) : inverted ? 1 : (fractions[0] ?? 0);

  const gap = gapOf(bounds, minStepsBetweenThumbs);
  const tooltipClasses =
    tooltip === "never"
      ? "hidden"
      : tooltip === "always"
        ? "opacity-100"
        : "opacity-0 group-hover/thumb:opacity-100 group-focus-visible/thumb:opacity-100 group-data-dragging/thumb:opacity-100";

  return (
    <div
      ref={mergedRootRef}
      role="group"
      dir={dir}
      aria-label={ariaLabel}
      aria-labelledby={labelledBy}
      aria-disabled={disabled || undefined}
      data-slot="slider"
      data-orientation={orientation}
      data-disabled={dataAttr(disabled)}
      data-dragging={dataAttr(dragging)}
      data-invalid={dataAttr(invalid)}
      style={style}
      className={cn(
        sliderVariants({ size }),
        vertical
          ? "h-(--slider-length) w-fit flex-col py-[calc(var(--slider-thumb)/2)]"
          : "w-full px-[calc(var(--slider-thumb)/2)]",
        hasMarkLabels && (vertical ? "pe-10" : "pb-7"),
        className,
      )}
      {...rest}
    >
      <div
        ref={controlRef}
        data-slot="slider-control"
        data-orientation={orientation}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={(event) => endDrag(event, false)}
        onPointerCancel={(event) => endDrag(event, true)}
        onLostPointerCapture={(event) => endDrag(event, true)}
        className={cn(
          "relative flex items-center",
          vertical
            ? "h-full w-(--slider-thumb) touch-pan-x justify-center"
            : "h-(--slider-thumb) w-full touch-pan-y",
          disabled ? "cursor-not-allowed" : "cursor-pointer",
          "data-[orientation=vertical]:flex-col",
          classNames?.control,
        )}
      >
        <div
          data-slot="slider-track"
          className={cn(
            "relative overflow-hidden rounded-full bg-(--slider-track-color)",
            vertical ? "h-full w-(--slider-track)" : "h-(--slider-track) w-full",
            classNames?.track,
          )}
        >
          <div
            ref={rangeRef}
            data-slot="slider-range"
            style={
              {
                "--slider-range-start": percent(rangeStart),
                "--slider-range-end": percent(rangeEnd),
              } as React.CSSProperties
            }
            className={cn(
              "absolute rounded-full bg-(--slider-range-color)",
              vertical
                ? "inset-x-0 top-[calc(100%-var(--slider-range-end))] bottom-(--slider-range-start)"
                : "inset-y-0 start-(--slider-range-start) end-[calc(100%-var(--slider-range-end))]",
              classNames?.range,
            )}
          />
        </div>

        {markList.map((mark) => {
          const [fraction = 0] = getFractions([mark.value], bounds, inverted);
          const active =
            thumbCount > 1
              ? mark.value >= lo && mark.value <= hi
              : mark.value <= (values[0] ?? min);
          return (
            <div
              key={mark.value}
              aria-hidden="true"
              data-slot="slider-mark"
              data-mark-value={mark.value}
              data-active={dataAttr(active)}
              style={{ "--slider-f": percent(fraction) } as React.CSSProperties}
              className={cn(
                "group/mark pointer-events-none absolute flex items-center justify-center",
                vertical ? "bottom-(--slider-f) h-0 w-full" : "start-(--slider-f) h-full w-0",
              )}
            >
              <span
                className={cn(
                  "block rounded-full bg-muted-foreground/50 group-data-active/mark:bg-primary-foreground/70",
                  vertical ? "h-px w-2" : "h-2 w-px",
                  classNames?.mark,
                )}
              />
              {mark.label !== undefined && mark.label !== null ? (
                <span
                  data-slot="slider-mark-label"
                  className={cn(
                    "absolute text-xs whitespace-nowrap text-muted-foreground",
                    vertical ? "start-full ms-5" : "top-full mt-2",
                    classNames?.["mark-label"],
                  )}
                >
                  {mark.label}
                </span>
              ) : null}
            </div>
          );
        })}

        {values.map((value, index) => {
          const thumbId = index === 0 ? baseId : `${baseId}-thumb-${index}`;
          const label = thumbLabels?.[index];
          const text = formatValue ? formatValue(value, index) : undefined;
          const fraction = fractions[index] ?? 0;
          return (
            <div
              key={index}
              id={thumbId}
              ref={(node) => {
                thumbRefs.current[index] = node;
                if (index === 0) {
                  firstThumb.current = node;
                  bound?.ref(node);
                }
              }}
              role="slider"
              tabIndex={disabled ? -1 : 0}
              aria-orientation={orientation}
              aria-valuenow={value}
              aria-valuemin={index > 0 ? (values[index - 1] ?? min) + gap : min}
              aria-valuemax={index < thumbCount - 1 ? (values[index + 1] ?? max) - gap : max}
              aria-valuetext={text}
              aria-label={label ?? (thumbCount === 1 ? ariaLabel : undefined)}
              aria-labelledby={
                label ? (labelledBy ? joinIds(labelledBy, thumbId) : undefined) : labelledBy
              }
              aria-describedby={fieldProps["aria-describedby"]}
              aria-invalid={fieldProps["aria-invalid"]}
              aria-errormessage={fieldProps["aria-errormessage"]}
              aria-disabled={disabled || undefined}
              data-slot="slider-thumb"
              data-index={index}
              data-dragging={dataAttr(dragIndex === index)}
              onFocus={fieldProps.onFocus}
              onBlur={fieldProps.onBlur}
              onKeyDown={onThumbKeyDown(index)}
              style={{ "--slider-f": percent(fraction) } as React.CSSProperties}
              className={cn(
                "group/thumb absolute flex items-center justify-center rounded-full border-2 border-(--slider-range-color) bg-(--slider-thumb-color) text-foreground shadow-xs outline-none",
                "size-(--slider-thumb) transition-shadow duration-motion-fast ease-motion-out",
                "focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
                "aria-invalid:border-destructive",
                vertical
                  ? "bottom-(--slider-f) mb-[calc(var(--slider-thumb)/-2)]"
                  : "start-(--slider-f) ms-[calc(var(--slider-thumb)/-2)]",
                classNames?.thumb,
              )}
            >
              {renderThumb ? renderThumb({ index, dragging }) : null}
              <span
                aria-hidden="true"
                data-slot="slider-tooltip"
                className={cn(
                  "pointer-events-none absolute z-10 rounded-md bg-foreground px-1.5 py-0.5 text-xs font-medium whitespace-nowrap text-background tabular-nums transition-opacity duration-motion-fast",
                  vertical ? "start-full ms-3" : "bottom-full mb-2",
                  tooltipClasses,
                  classNames?.tooltip,
                )}
              >
                {text ?? value}
              </span>
            </div>
          );
        })}
      </div>

      {inputName
        ? values.map((value, index) => (
            <input key={index} type="hidden" name={inputName} value={value} disabled={disabled} />
          ))
        : null}
    </div>
  );
}
