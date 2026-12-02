import * as React from "react";
import { motion, useAnimationControls, useReducedMotionConfig } from "motion/react";
import { cn } from "@/lib/utils";
import { duration, ease } from "@/lib/motion";
import { useControllableState } from "@/lib/use-controllable-state";
import { useMergedRefs } from "@/lib/use-merged-refs";
import {
  composeEventHandlers,
  dataAttr,
  inputVariants,
  useComposition,
  useFieldControl,
  type InputSize,
  type SlotClassNames,
} from "./input";
import { warnIfUnlabelled } from "@/lib/use-field";

export type OTPInputType = "numeric" | "alphanumeric";

/** Keep only allowed characters (full-width digits are normalised) and cut to `length`. */
export function sanitizeOTP(text: string, type: OTPInputType, length: number) {
  const disallowed = type === "numeric" ? /[^0-9]/g : /[^A-Za-z0-9]/g;
  return text.normalize("NFKC").replace(disallowed, "").slice(0, Math.max(0, length));
}

/** Set an input's value the way a user would, so React's onChange (and form libraries) see it. */
function setNativeValue(input: HTMLInputElement, value: string) {
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set;
  if (setter) setter.call(input, value);
  else input.value = value;
  input.dispatchEvent(new Event("input", { bubbles: true }));
}

const SHAKE = [0, -6, 6, -4, 4, -2, 0];
const SHAKE_DURATION = duration.slow;
const CARET_BLINK = duration.slow * 1.25;
const DEFAULT_LENGTH = 6;

type NativeInputProps = Omit<
  React.ComponentProps<"input">,
  "size" | "type" | "value" | "defaultValue" | "maxLength" | "minLength" | "children"
>;

export type OTPInputSlot = "input" | "slot" | "caret" | "separator";

export type OTPInputProps = NativeInputProps & {
  /** Number of characters. Default 6 (clamped to 1–12). */
  length?: number;
  /** `numeric` (default) or `alphanumeric` (A–Z, a–z, 0–9). Other characters are dropped. */
  type?: OTPInputType;
  value?: string;
  defaultValue?: string;
  onValueChange?: (value: string) => void;
  /** Called once each time the code becomes complete (again only after it changes). */
  onComplete?: (code: string) => void;
  /** Show • instead of the characters (the input becomes `type="password"`). */
  mask?: boolean;
  /** Error state: destructive colour and a shake (colour only with reduced motion). */
  invalid?: boolean;
  /** Change it (e.g. a counter) to shake again while invalid, after another failed attempt. */
  shakeKey?: string | number;
  /** Visual separator every N slots, e.g. 3 → "123–456". */
  groupSize?: number;
  size?: InputSize | null;
  /** Class names for `input` (the real input), `slot`, `caret`, `separator`. */
  classNames?: SlotClassNames<OTPInputSlot>;
};

/**
 * One-time-code input.
 *
 * ONE real `<input>` (transparent, laid over the slots) holds the whole code, and the slots
 * are `aria-hidden` drawings of it. So screen readers see a single labelled text field, SMS
 * autofill (`autocomplete="one-time-code"`) and pasting the full code just work, FormData
 * gets the code under `name`, and React Hook Form's `register()` binds to the real input.
 *
 * - Typing over a filled slot replaces it; invalid characters are dropped (also on paste,
 *   so "123-456" pastes as "123456"); Backspace / arrows / Home / End are native.
 * - The highlighted slot follows the input's selection.
 * - `onComplete(code)` fires once per completed code.
 * - IME: nothing is filtered or emitted until composition ends.
 *
 * CSS variables: `--otp-slot-size` (2.5rem; per size), `--otp-gap` (0.5rem).
 * Slots: root `otp-input`, `input` (otp-input-control), `slot` (otp-input-slot), `caret`
 * (otp-input-caret), `separator` (otp-input-separator). Root and slots carry `data-invalid`,
 * `data-complete`, `data-focused`; slots `data-active` and `data-filled`.
 */
export function OTPInput({
  length: lengthProp = DEFAULT_LENGTH,
  type = "numeric",
  value: valueProp,
  defaultValue,
  onValueChange,
  onComplete,
  mask = false,
  invalid,
  shakeKey,
  groupSize,
  size,
  className,
  classNames,
  style,
  ref,
  onChange,
  onFocus,
  onBlur,
  onKeyDown,
  onPaste,
  onClick,
  onSelect,
  onCompositionStart,
  onCompositionEnd,
  ...rest
}: OTPInputProps) {
  const length = Number.isFinite(lengthProp)
    ? Math.min(12, Math.max(1, Math.trunc(lengthProp)))
    : DEFAULT_LENGTH;
  const reduceMotion = useReducedMotionConfig();
  const { field, props } = useFieldControl({
    ...rest,
    onFocus,
    onBlur,
    "aria-invalid": rest["aria-invalid"] ?? (invalid ? true : undefined),
  });
  const control = field?.control ?? null;
  const bound =
    control &&
    valueProp === undefined &&
    defaultValue === undefined &&
    onValueChange === undefined &&
    onChange === undefined
      ? control
      : null;

  const [value, setValue] = useControllableState<string>({
    value: bound
      ? sanitizeOTP(typeof bound.value === "string" ? bound.value : "", type, length)
      : valueProp === undefined
        ? undefined
        : sanitizeOTP(valueProp, type, length),
    defaultValue: sanitizeOTP(defaultValue ?? "", type, length),
    onChange: bound ? (next) => bound.setValue(next) : onValueChange,
  });

  const [draft, setDraft] = React.useState<string | null>(null);
  const [selection, setSelection] = React.useState<{ start: number; end: number } | null>(null);
  const focused = selection !== null;
  const isInvalid = props["aria-invalid"] === true || props["aria-invalid"] === "true";
  const disabled = Boolean(props.disabled);
  const complete = value.length === length;

  const rootRef = React.useRef<HTMLDivElement>(null);
  const inputRef = React.useRef<HTMLInputElement>(null);
  const mergedRef = useMergedRefs<HTMLInputElement>(inputRef, ref, bound?.ref);
  const completedRef = React.useRef<string | null>(null);
  const composition = useComposition({ onCompositionStart, onCompositionEnd });

  React.useEffect(() => {
    warnIfUnlabelled(inputRef.current, "OTPInput");
  }, []);

  const syncSelection = React.useCallback(() => {
    const input = inputRef.current;
    if (!input || input.ownerDocument.activeElement !== input) return;
    const start = input.selectionStart ?? input.value.length;
    const end = input.selectionEnd ?? start;
    setSelection((prev) => (prev?.start === start && prev.end === end ? prev : { start, end }));
  }, []);

  // The caret can move without input events (arrows, Home / End, clicks): follow it.
  React.useEffect(() => {
    if (!focused) return;
    const doc = inputRef.current?.ownerDocument;
    if (!doc) return;
    doc.addEventListener("selectionchange", syncSelection);
    return () => doc.removeEventListener("selectionchange", syncSelection);
  }, [focused, syncSelection]);

  // Shake when the code becomes invalid (or `shakeKey` changes while invalid).
  const shake = useAnimationControls();
  React.useEffect(() => {
    if (!isInvalid || reduceMotion) return;
    void shake.start({ x: SHAKE }, { duration: SHAKE_DURATION, ease: ease.out });
  }, [isInvalid, shakeKey, reduceMotion, shake]);

  const update = (next: string) => {
    setValue(next);
    if (next.length === length) {
      if (completedRef.current !== next) {
        completedRef.current = next;
        onComplete?.(next);
      }
    } else {
      completedRef.current = null;
    }
  };

  const handleInput = (input: HTMLInputElement, event?: React.ChangeEvent<HTMLInputElement>) => {
    setDraft(null);
    const raw = input.value;
    const next = sanitizeOTP(raw, type, length);
    if (next !== raw) {
      const caret = Math.min(input.selectionStart ?? next.length, next.length);
      input.value = next;
      input.setSelectionRange(caret, caret);
    }
    if (event) onChange?.(event);
    update(next);
    syncSelection();
  };

  const shown = draft ?? value;
  const activeIndex = selection === null ? -1 : Math.min(selection.start, length - 1);
  const group = groupSize !== undefined && groupSize > 0 && groupSize < length ? groupSize : 0;

  return (
    <motion.div
      ref={rootRef}
      dir="ltr"
      animate={shake}
      data-slot="otp-input"
      data-invalid={dataAttr(isInvalid)}
      data-complete={dataAttr(complete)}
      data-focused={dataAttr(focused)}
      data-disabled={dataAttr(disabled)}
      className={cn(
        "[--otp-gap:0.5rem] [--otp-slot-size:2.5rem]",
        size === "sm" && "[--otp-slot-size:2rem]",
        size === "lg" && "[--otp-slot-size:3rem]",
        "group/otp relative inline-flex max-w-full items-center gap-(--otp-gap)",
        disabled && "cursor-not-allowed opacity-50",
        className,
      )}
      style={style}
    >
      {Array.from({ length }, (_, index) => {
        const char = shown[index];
        const active = focused && index === activeIndex;
        const selected =
          selection !== null &&
          selection.end - selection.start > 1 &&
          index >= selection.start &&
          index < selection.end;
        const showCaret =
          active && char === undefined && selection !== null && selection.start === selection.end;
        return (
          <React.Fragment key={index}>
            {group > 0 && index > 0 && index % group === 0 && (
              <span
                aria-hidden
                data-slot="otp-input-separator"
                className={cn("h-0.5 w-2 shrink-0 rounded-full bg-border", classNames?.separator)}
              />
            )}
            <div
              aria-hidden
              data-slot="otp-input-slot"
              data-active={dataAttr(active || selected)}
              data-filled={dataAttr(char !== undefined)}
              className={cn(
                inputVariants({ size }),
                "pointer-events-none relative size-(--otp-slot-size) shrink-0 items-center justify-center px-0 text-center font-medium tabular-nums read-only:bg-background",
                "data-active:z-[1] data-active:border-ring data-active:ring-2 data-active:ring-ring data-active:ring-offset-2 data-active:ring-offset-background",
                "group-data-invalid/otp:border-destructive group-data-invalid/otp:data-active:ring-destructive",
                classNames?.slot,
              )}
            >
              {char !== undefined && (mask ? "•" : char)}
              {showCaret && (
                <motion.span
                  data-slot="otp-input-caret"
                  className={cn("h-1/2 w-px bg-foreground", classNames?.caret)}
                  {...(reduceMotion
                    ? {}
                    : {
                        animate: { opacity: [1, 0, 1] },
                        transition: {
                          duration: CARET_BLINK * 2,
                          ease: ease.inOut,
                          repeat: Infinity,
                        },
                      })}
                />
              )}
            </div>
          </React.Fragment>
        );
      })}
      <input
        ref={mergedRef}
        type={mask ? "password" : "text"}
        inputMode={type === "numeric" ? "numeric" : "text"}
        autoComplete="one-time-code"
        autoCorrect="off"
        autoCapitalize="none"
        spellCheck={false}
        pattern={type === "numeric" ? `[0-9]{${length}}` : `[A-Za-z0-9]{${length}}`}
        maxLength={length}
        data-slot="otp-input-control"
        className={cn(
          "absolute inset-0 z-[2] size-full min-w-0 cursor-text appearance-none border-0 bg-transparent p-0 font-mono text-transparent caret-transparent outline-none selection:bg-transparent disabled:cursor-not-allowed",
          classNames?.input,
        )}
        {...props}
        {...composition.handlers}
        value={shown}
        onChange={(event) => {
          if (composition.isComposing(event)) {
            setDraft(event.target.value);
            return;
          }
          handleInput(event.currentTarget, event);
        }}
        onCompositionEnd={(event) => {
          composition.handlers.onCompositionEnd(event);
          handleInput(event.currentTarget);
        }}
        onKeyDown={composeEventHandlers(onKeyDown, (event) => {
          if (composition.isComposing(event)) return;
          const { key } = event;
          if (key.length !== 1 || event.ctrlKey || event.metaKey || event.altKey) return;
          if (sanitizeOTP(key, type, 1) === "") {
            event.preventDefault();
            return;
          }
          // Typing on a filled slot replaces it: select that character so the native insert
          // overwrites it (a real input event, so form libraries see the change).
          const input = event.currentTarget;
          const start = input.selectionStart ?? input.value.length;
          const end = input.selectionEnd ?? start;
          if (start === end && start < input.value.length)
            input.setSelectionRange(start, start + 1);
        })}
        onPaste={composeEventHandlers(onPaste, (event) => {
          event.preventDefault();
          const pasted = sanitizeOTP(event.clipboardData.getData("text"), type, length);
          const input = event.currentTarget;
          if (!pasted || input.readOnly || input.disabled) return;
          const current = input.value;
          const start = input.selectionStart ?? current.length;
          const end = input.selectionEnd ?? start;
          const whole = pasted.length >= length;
          const next = whole
            ? pasted
            : sanitizeOTP(current.slice(0, start) + pasted + current.slice(end), type, length);
          const caret = whole ? next.length : Math.min(start + pasted.length, next.length);
          setNativeValue(input, next);
          input.setSelectionRange(caret, caret);
          syncSelection();
        })}
        onClick={composeEventHandlers(onClick, (event) => {
          // Put the caret on the clicked slot (never past the filled ones).
          const input = event.currentTarget;
          if (input.selectionStart !== input.selectionEnd) return;
          const slots = rootRef.current?.querySelectorAll<HTMLElement>(
            '[data-slot="otp-input-slot"]',
          );
          if (!slots || slots.length === 0) return;
          let index = -1;
          let best = Infinity;
          slots.forEach((slot, i) => {
            const rect = slot.getBoundingClientRect();
            // No layout (hidden, or a non-rendering environment): can't map the click.
            if (rect.width === 0) return;
            const distance = Math.abs(event.clientX - (rect.left + rect.width / 2));
            if (distance < best) {
              best = distance;
              index = i;
            }
          });
          if (index < 0) return;
          const caret = Math.min(index, input.value.length);
          input.setSelectionRange(caret, caret);
          syncSelection();
        })}
        onSelect={composeEventHandlers(onSelect, syncSelection)}
        onFocus={(event: React.FocusEvent<HTMLElement>) => {
          props.onFocus?.(event);
          const input = event.currentTarget as HTMLInputElement;
          // A full code is selected (retype it all); otherwise the caret goes to the end.
          if (input.value.length >= length) input.setSelectionRange(0, input.value.length);
          else input.setSelectionRange(input.value.length, input.value.length);
          const start = input.selectionStart ?? 0;
          setSelection({ start, end: input.selectionEnd ?? start });
        }}
        onBlur={(event: React.FocusEvent<HTMLElement>) => {
          props.onBlur?.(event);
          setSelection(null);
        }}
      />
    </motion.div>
  );
}
