import * as React from "react";
import { Minus, Plus } from "lucide-react";
import { cn } from "@/lib/utils";
import { duration } from "@/lib/motion";
import { useControllableState } from "@/lib/use-controllable-state";
import { useMergedRefs } from "@/lib/use-merged-refs";
import {
  Input,
  InputAction,
  InputGroup,
  composeEventHandlers,
  dataAttr,
  useComposition,
  useFieldContext,
  type InputSize,
  type SlotClassNames,
} from "./input";

/* -------------------------------------------------------------------------------------------------
 * Pure helpers (locale-aware parsing / formatting)
 * -----------------------------------------------------------------------------------------------*/

export interface NumberSeparators {
  /** Thousands separator, e.g. "," (en-US), "." (de-DE), U+202F (fr-FR). */
  group: string;
  /** Decimal separator, e.g. "." (en-US), "," (de-DE). */
  decimal: string;
  /** The locale's digits 0–9 (Latin for most locales, Arabic-Indic for ar-EG…). */
  digits: string[];
}

const LATIN_DIGITS = ["0", "1", "2", "3", "4", "5", "6", "7", "8", "9"];

/** Separators and digits of a locale, derived from `Intl.NumberFormat#formatToParts`. */
export function getNumberSeparators(locale?: string): NumberSeparators {
  try {
    const parts = new Intl.NumberFormat(locale, { useGrouping: true }).formatToParts(-12345.6);
    const digitText = new Intl.NumberFormat(locale, { useGrouping: false }).format(9876543210);
    const digits = Array.from(digitText).reverse();
    return {
      group: parts.find((p) => p.type === "group")?.value ?? ",",
      decimal: parts.find((p) => p.type === "decimal")?.value ?? ".",
      digits: digits.length === 10 ? digits : LATIN_DIGITS,
    };
  } catch {
    // Invalid locale tag: fall back to en-US conventions.
    return { group: ",", decimal: ".", digits: LATIN_DIGITS };
  }
}

/** Locale text → ASCII "-1234.5" form (no grouping, "." decimal). Not validated. */
function normalizeNumberText(text: string, seps: NumberSeparators) {
  let out = "";
  for (const ch of text.normalize("NFKC")) {
    const localDigit = seps.digits.indexOf(ch);
    out += localDigit >= 0 ? String(localDigit) : ch;
  }
  out = out.replace(/[−‒–—﹣－]/g, "-");
  if (seps.group) out = out.split(seps.group).join("");
  out = out.replace(/[\s  ]/g, "");
  if (seps.decimal !== ".") out = out.split(seps.decimal).join(".");
  return out;
}

/**
 * Parse locale-formatted text into a number. Group separators, currency symbols, percent
 * signs and units are ignored: `"1.234,5"` → 1234.5 in de-DE, `"$1,234.50"` → 1234.5 in
 * en-US. Empty or unparseable text → `null` (empty is not 0).
 *
 * Note: percent text parses to the number shown (`"50%"` → 50); NumberInput divides by 100.
 */
export function parseNumber(text: string, locale?: string): number | null {
  const normalized = normalizeNumberText(text, getNumberSeparators(locale));
  const negative = normalized.includes("-") || /^\(.*\)$/.test(normalized);
  const body = normalized.replace(/[^\d.]/g, "");
  if (!/^(\d+\.?\d*|\.\d+)$/.test(body)) return null;
  const n = Number(body);
  if (!Number.isFinite(n)) return null;
  return negative && n !== 0 ? -n : n;
}

/**
 * Whether `text` is a number or an intermediate typing state in this locale: `""`, `"-"`,
 * `"1."`, `"1,"` (de-DE), `"-0,"`. Letters and repeated decimal separators are rejected.
 */
export function isPartialNumber(text: string, locale?: string): boolean {
  return /^-?\d*\.?\d*$/.test(normalizeNumberText(text, getNumberSeparators(locale)));
}

/** `Intl.NumberFormat` that never throws (invalid options fall back to `String(value)`). */
export function formatNumber(value: number, locale?: string, options?: Intl.NumberFormatOptions) {
  try {
    return new Intl.NumberFormat(locale, options).format(value);
  } catch {
    return String(value);
  }
}

export function clampNumber(value: number, min?: number, max?: number) {
  let out = value;
  if (max !== undefined && out > max) out = max;
  if (min !== undefined && out < min) out = min;
  return out;
}

/** Number of decimals in a number's shortest representation (`0.25` → 2, `1e-7` → 7). */
export function decimalsOf(value: number) {
  if (!Number.isFinite(value)) return 0;
  const [mantissa = "", exponent] = String(value).split("e-");
  const fraction = mantissa.split(".")[1]?.length ?? 0;
  return exponent !== undefined ? fraction + Number(exponent) : fraction;
}

/** Round half away from zero to `decimals` places (0–20), without float noise. */
export function roundTo(value: number, decimals: number) {
  const places = Math.min(20, Math.max(0, Math.trunc(decimals)));
  return Number(value.toFixed(places));
}

/** Strip binary float noise (`0.07 * 100` → 7). */
const clean = (value: number) => Number(value.toPrecision(15));

const finite = (value: number | undefined) =>
  value !== undefined && Number.isFinite(value) ? value : undefined;
const positive = (value: number | undefined) =>
  value !== undefined && Number.isFinite(value) && value > 0 ? value : undefined;

/* -------------------------------------------------------------------------------------------------
 * NumberInput
 * -----------------------------------------------------------------------------------------------*/

/** Press-and-hold: first repeat after this delay, then every REPEAT_INTERVAL. */
const REPEAT_DELAY = duration.slow * 1000;
const REPEAT_INTERVAL = (duration.fast * 1000) / 3;

type NativeInputProps = Omit<
  React.ComponentProps<"input">,
  "size" | "type" | "value" | "defaultValue" | "min" | "max" | "step" | "children"
>;

export type NumberInputSlot = "input" | "increment" | "decrement";

export type NumberInputProps = NativeInputProps & {
  /** Controlled value. `null` = empty (not 0). */
  value?: number | null;
  /** Initial value when uncontrolled. Default `null`. */
  defaultValue?: number | null;
  /** Called with the parsed number (or `null` when cleared), in both modes. */
  onValueChange?: (value: number | null) => void;
  min?: number;
  max?: number;
  /** Arrow keys / buttons / wheel. Default 1. */
  step?: number;
  /** PageUp / PageDown and Shift+Arrow. Default `step * 10`. */
  largeStep?: number;
  /** Round committed values to this many decimals (of the shown number, e.g. percent). */
  precision?: number;
  /** BCP 47 locale for parsing and formatting. Default: the browser's. */
  locale?: string;
  /** `Intl.NumberFormat` options applied on blur: currency, percent, unit… */
  formatOptions?: Intl.NumberFormatOptions;
  /** Mouse wheel steps the value while the input is focused. Default false. */
  allowWheel?: boolean;
  /** Hide the − / + buttons (keys and wheel still work). */
  hideControls?: boolean;
  /**
   * Also submit the machine-readable number (`"1234.5"`, `""` when empty) in a hidden input
   * with this name. The visible input's `name` submits the formatted text.
   */
  rawName?: string;
  incrementLabel?: string;
  decrementLabel?: string;
  size?: InputSize | null;
  invalid?: boolean;
  valid?: boolean;
  validating?: boolean;
  /** Class names for `input`, `increment`, `decrement`. `className` goes on the root group. */
  classNames?: SlotClassNames<NumberInputSlot>;
};

/**
 * Numeric text field with − / + buttons.
 *
 * - A real `<input type="text" inputMode="decimal" role="spinbutton">` (the `ref` points at
 *   it) with `aria-valuenow / min / max / valuetext`. `type="number"` is avoided on purpose:
 *   it can't format, rejects locale separators and changes on accidental wheel scrolls.
 * - Value is `number | null` (`value` / `defaultValue` / `onValueChange`); empty is `null`.
 * - Locale-aware: `"1.234,5"` parses as 1234.5 in de-DE. Intermediate states (`"-"`, `"1."`)
 *   are allowed while typing; the value is clamped, rounded (`precision`) and formatted on
 *   blur and on Enter. `formatOptions` (currency / percent / unit) apply on blur; while
 *   focused the raw number is editable.
 * - Keys: ↑/↓ step, PageUp/PageDown (and Shift+↑/↓) `largeStep`, Home/End min/max.
 * - Buttons repeat while held (stop on release, leave, cancel, blur, unmount, at a bound);
 *   they are out of the tab order because the keys do the same.
 * - Wheel only with `allowWheel` and only while focused.
 * - Forms: the visible input keeps `name`, so `register()` from React Hook Form works
 *   (it receives the text; use `setValueAs: (v) => parseNumber(v, locale)`), and FormData
 *   gets the shown text. Add `rawName` for a hidden input with the plain number. Inside a
 *   FormField it binds to form state as `number | null`.
 *
 * CSS variables: `--number-input-button-size` (2rem).
 * Slots: root `number-input`, `input` (input), `decrement` (number-input-decrement),
 * `increment` (number-input-increment).
 */
export function NumberInput({
  value: valueProp,
  defaultValue,
  onValueChange,
  min: minProp,
  max: maxProp,
  step: stepProp,
  largeStep: largeStepProp,
  precision: precisionProp,
  locale,
  formatOptions,
  allowWheel = false,
  hideControls = false,
  rawName,
  incrementLabel = "Increase",
  decrementLabel = "Decrease",
  size,
  invalid,
  valid,
  validating,
  className,
  classNames,
  style,
  ref,
  onChange,
  onFocus,
  onBlur,
  onKeyDown,
  onCompositionStart,
  onCompositionEnd,
  disabled: disabledProp,
  readOnly: readOnlyProp,
  ...rest
}: NumberInputProps) {
  const field = useFieldContext();
  const control = field?.control ?? null;
  const bound =
    control &&
    valueProp === undefined &&
    defaultValue === undefined &&
    onValueChange === undefined &&
    onChange === undefined
      ? control
      : null;

  // Validate numeric props (non-finite → default; min > max → max = min).
  const min = finite(minProp);
  const maxRaw = finite(maxProp);
  const max = min !== undefined && maxRaw !== undefined && maxRaw < min ? min : maxRaw;
  const step = positive(stepProp) ?? 1;
  const largeStep = positive(largeStepProp) ?? step * 10;
  const precision =
    precisionProp !== undefined && Number.isFinite(precisionProp)
      ? Math.min(20, Math.max(0, Math.trunc(precisionProp)))
      : undefined;
  const scale = formatOptions?.style === "percent" ? 100 : 1;

  const disabled = disabledProp ?? field?.disabled ?? false;
  const readOnly = readOnlyProp ?? field?.readOnly ?? false;
  const inert = disabled || readOnly;

  const [value, setValue] = useControllableState<number | null>({
    value: bound
      ? typeof bound.value === "number" && Number.isFinite(bound.value)
        ? bound.value
        : null
      : valueProp === undefined || valueProp === null || Number.isFinite(valueProp)
        ? valueProp
        : null,
    defaultValue: defaultValue !== undefined && Number.isFinite(defaultValue) ? defaultValue : null,
    onChange: bound ? (next) => bound.setValue(next) : onValueChange,
  });

  const toEdit = (n: number | null) =>
    n === null
      ? ""
      : formatNumber(clean(n * scale), locale, { useGrouping: false, maximumFractionDigits: 20 });
  const toDisplay = (n: number | null) => {
    if (n === null) return "";
    const fixed =
      precision !== undefined
        ? { minimumFractionDigits: precision, maximumFractionDigits: precision }
        : {};
    return formatNumber(
      n,
      locale,
      formatOptions ? { ...formatOptions, ...fixed } : { maximumFractionDigits: 20, ...fixed },
    );
  };
  /** Clamp + round a committed value (precision applies to the shown number). */
  const finalize = (n: number) => {
    const clamped = clampNumber(n, min, max);
    return precision === undefined ? clamped : clean(roundTo(clamped * scale, precision) / scale);
  };

  const formatKey = `${locale ?? ""}|${JSON.stringify(formatOptions ?? null)}|${precision ?? ""}`;
  const [focused, setFocused] = React.useState(false);
  const [text, setText] = React.useState(() => toDisplay(value));
  // The value (and format) the text was last derived from. A different `value` means it
  // changed from outside (controlled update, reset), so the text follows.
  const [synced, setSynced] = React.useState({ value, key: formatKey });
  if (!Object.is(synced.value, value) || synced.key !== formatKey) {
    setSynced({ value, key: formatKey });
    setText(focused ? toEdit(value) : toDisplay(value));
  }

  const inputRef = React.useRef<HTMLInputElement>(null);
  const mergedRef = useMergedRefs<HTMLInputElement>(inputRef, ref, bound?.ref);
  const composition = useComposition({ onCompositionStart, onCompositionEnd });

  // Latest value for press-and-hold / wheel (several steps can run before a re-render).
  const currentRef = React.useRef(value);
  React.useEffect(() => {
    currentRef.current = value;
  }, [value]);

  const apply = (next: number | null, nextText: string) => {
    currentRef.current = next;
    setSynced({ value: next, key: formatKey });
    setText(nextText);
    setValue(next);
  };

  /** Step to a new value; returns false when nothing changed (at a bound, inert). */
  const stepTo = (getNext: (base: number | null) => number | null): boolean => {
    if (inert) return false;
    const base = currentRef.current;
    const raw = getNext(base);
    if (raw === null) return false;
    const decimals = precision ?? Math.max(decimalsOf(step), decimalsOf(base ?? 0));
    const next = finalize(roundTo(raw, decimals + (scale === 100 ? 2 : 0)));
    if (Object.is(next, base)) return false;
    const input = inputRef.current;
    const isFocused = input !== null && input.ownerDocument.activeElement === input;
    apply(next, isFocused ? toEdit(next) : toDisplay(next));
    return true;
  };
  const stepBy = (amount: number) =>
    stepTo((base) => (base === null ? clampNumber(0, min, max) : base + amount));

  // Press-and-hold and wheel run outside React events: keep the latest step function.
  const stepRef = React.useRef(stepBy);
  React.useEffect(() => {
    stepRef.current = stepBy;
  });

  const holdRef = React.useRef<{ timeout?: number; interval?: number }>({});
  const stopHold = React.useCallback(() => {
    window.clearTimeout(holdRef.current.timeout);
    window.clearInterval(holdRef.current.interval);
    holdRef.current = {};
  }, []);
  React.useEffect(() => stopHold, [stopHold]);
  React.useEffect(() => {
    if (inert) stopHold();
  }, [inert, stopHold]);

  const startHold = (direction: 1 | -1) => {
    stopHold();
    if (!stepRef.current(direction * step)) return;
    holdRef.current.timeout = window.setTimeout(() => {
      holdRef.current.interval = window.setInterval(() => {
        if (!stepRef.current(direction * step)) stopHold();
      }, REPEAT_INTERVAL);
    }, REPEAT_DELAY);
  };

  // Wheel: a non-passive listener (React's onWheel is passive), only while focused.
  React.useEffect(() => {
    const input = inputRef.current;
    if (!input || !allowWheel) return;
    const handleWheel = (event: WheelEvent) => {
      if (input.ownerDocument.activeElement !== input || event.deltaY === 0) return;
      event.preventDefault();
      stepRef.current(event.deltaY < 0 ? step : -step);
    };
    input.addEventListener("wheel", handleWheel, { passive: false });
    return () => input.removeEventListener("wheel", handleWheel);
  }, [allowWheel, step]);

  /** Parse the input's text, clamp / round, and show it formatted (blur) or editable (Enter). */
  const commit = (input: HTMLInputElement, mode: "display" | "edit") => {
    const parsed = parseNumber(input.value, locale);
    const next = parsed === null ? null : finalize(clean(parsed / scale));
    const nextText = mode === "display" ? toDisplay(next) : toEdit(next);
    // Update the DOM now so a form library's onBlur / a submit on Enter reads the final text.
    if (input.value !== nextText) input.value = nextText;
    apply(next, nextText);
  };

  /** Accept typing (or an IME result) when it is a number or an intermediate state. */
  const accept = (nextText: string) => {
    if (nextText.trim() === "") {
      apply(null, nextText);
      return true;
    }
    if (!isPartialNumber(nextText, locale)) return false;
    const parsed = parseNumber(nextText, locale);
    if (parsed === null) setText(nextText);
    else apply(clean(parsed / scale), nextText);
    return true;
  };

  const atMax = value !== null && max !== undefined && value >= max;
  const atMin = value !== null && min !== undefined && value <= min;

  const buttonProps = (direction: 1 | -1) => ({
    tabIndex: -1,
    disabled: inert || (direction === 1 ? atMax : atMin),
    onMouseDown: (event: React.MouseEvent) => event.preventDefault(),
    onPointerDown: (event: React.PointerEvent<HTMLButtonElement>) => {
      if (event.button > 0) return;
      event.preventDefault();
      inputRef.current?.focus();
      startHold(direction);
    },
    onPointerUp: stopHold,
    onPointerLeave: stopHold,
    onPointerCancel: stopHold,
    onContextMenu: (event: React.MouseEvent) => event.preventDefault(),
    // Keyboard / assistive-tech activation (no pointerdown): one step.
    onClick: (event: React.MouseEvent) => {
      if (event.detail === 0) stepRef.current(direction * step);
    },
  });

  return (
    <InputGroup
      size={size}
      data-slot="number-input"
      data-disabled={dataAttr(disabled)}
      data-readonly={dataAttr(readOnly)}
      data-empty={dataAttr(value === null)}
      className={cn("[--number-input-button-size:2rem]", className)}
      style={style}
    >
      <Input
        ref={mergedRef}
        type="text"
        role="spinbutton"
        inputMode="decimal"
        autoComplete="off"
        autoCorrect="off"
        spellCheck={false}
        aria-valuenow={value ?? undefined}
        aria-valuemin={min}
        aria-valuemax={max}
        aria-valuetext={value === null ? undefined : toDisplay(value)}
        size={size}
        invalid={invalid}
        valid={valid}
        validating={validating}
        disabled={disabledProp}
        readOnly={readOnlyProp}
        className={cn("tabular-nums", classNames?.input)}
        {...rest}
        {...composition.handlers}
        value={text}
        onChange={(event) => {
          const nextText = event.target.value;
          if (composition.isComposing(event)) {
            setText(nextText);
            return;
          }
          if (accept(nextText)) onChange?.(event);
        }}
        onCompositionEnd={(event) => {
          composition.handlers.onCompositionEnd(event);
          const input = event.currentTarget as HTMLInputElement;
          if (!accept(input.value)) setText(toEdit(currentRef.current));
        }}
        onFocus={(event: React.FocusEvent<HTMLInputElement>) => {
          setFocused(true);
          setText(toEdit(currentRef.current));
          onFocus?.(event);
        }}
        onBlur={(event: React.FocusEvent<HTMLInputElement>) => {
          stopHold();
          setFocused(false);
          commit(event.currentTarget, "display");
          onBlur?.(event);
        }}
        onKeyDown={composeEventHandlers(onKeyDown, (event) => {
          if (composition.isComposing(event)) return;
          const input = event.currentTarget;
          const big = event.shiftKey;
          switch (event.key) {
            case "ArrowUp":
              event.preventDefault();
              stepBy(big ? largeStep : step);
              break;
            case "ArrowDown":
              event.preventDefault();
              stepBy(-(big ? largeStep : step));
              break;
            case "PageUp":
              event.preventDefault();
              stepBy(largeStep);
              break;
            case "PageDown":
              event.preventDefault();
              stepBy(-largeStep);
              break;
            case "Home":
              if (min === undefined) return;
              event.preventDefault();
              stepTo(() => min);
              break;
            case "End":
              if (max === undefined) return;
              event.preventDefault();
              stepTo(() => max);
              break;
            case "Enter":
              // Commit, then let Enter submit the form as usual.
              commit(input, "edit");
              break;
          }
        })}
      />
      {!hideControls && (
        <>
          <InputAction
            aria-label={decrementLabel}
            data-slot="number-input-decrement"
            {...buttonProps(-1)}
            className={cn(
              "size-(--number-input-button-size) touch-manipulation",
              classNames?.decrement,
            )}
          >
            <Minus aria-hidden />
          </InputAction>
          <InputAction
            aria-label={incrementLabel}
            data-slot="number-input-increment"
            {...buttonProps(1)}
            className={cn(
              "me-1 size-(--number-input-button-size) touch-manipulation",
              classNames?.increment,
            )}
          >
            <Plus aria-hidden />
          </InputAction>
        </>
      )}
      {rawName && (
        <input
          type="hidden"
          name={rawName}
          value={value === null ? "" : String(value)}
          disabled={disabled}
        />
      )}
    </InputGroup>
  );
}
