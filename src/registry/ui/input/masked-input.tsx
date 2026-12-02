import * as React from "react";
import { useControllableState } from "@/lib/use-controllable-state";
import { useMergedRefs } from "@/lib/use-merged-refs";
import { Input, useComposition, useFieldContext, type InputProps } from "./input";

/* -------------------------------------------------------------------------------------------------
 * Pure helpers (mask parsing, formatting, caret math)
 * -----------------------------------------------------------------------------------------------*/

export type MaskToken =
  { kind: "slot"; char: "9" | "a" | "*"; test: RegExp } | { kind: "literal"; char: string };

/** Ready-made masks. Pass the key (`mask="phone"`) or the pattern itself. */
export const maskPresets = {
  /** US phone: (555) 123-4567 */
  phone: "(999) 999-9999",
  /** 16-digit card in groups of 4 (Amex 4-6-5 needs its own mask). */
  card: "9999 9999 9999 9999",
  /** Date as typed (no calendar validation): 12/31/2026 */
  date: "99/99/9999",
  /** 24h time: 23:59 */
  time: "99:99",
} as const;

export type MaskPreset = keyof typeof maskPresets;

const SLOT_TESTS = { "9": /^\d$/, a: /^[A-Za-z]$/, "*": /^[A-Za-z0-9]$/ } as const;

/**
 * Parse a mask: `9` = digit, `a` = letter, `*` = letter or digit, anything else is a literal.
 * A backslash makes the next character literal (`\\9` → "9").
 */
export function parseMask(mask: string): MaskToken[] {
  const tokens: MaskToken[] = [];
  const chars = Array.from(mask);
  for (let i = 0; i < chars.length; i++) {
    const ch = chars[i] ?? "";
    if (ch === "\\" && i + 1 < chars.length) {
      tokens.push({ kind: "literal", char: chars[i + 1] ?? "" });
      i++;
    } else if (ch === "9" || ch === "a" || ch === "*") {
      tokens.push({ kind: "slot", char: ch, test: SLOT_TESTS[ch] });
    } else {
      tokens.push({ kind: "literal", char: ch });
    }
  }
  return tokens;
}

const toTokens = (mask: string | readonly MaskToken[]) =>
  typeof mask === "string" ? parseMask(resolveMask(mask)) : mask;

/** A preset key → its pattern; any other string is returned unchanged. */
export function resolveMask(mask: string) {
  return Object.hasOwn(maskPresets, mask) ? maskPresets[mask as MaskPreset] : mask;
}

/**
 * The raw characters (slot values only) in `text`, which may be formatted, raw, or a mix
 * after an edit. Literals in place are consumed, invalid characters are dropped, and
 * characters beyond the last slot are cut.
 */
export function unmask(text: string, mask: string | readonly MaskToken[]): string {
  const tokens = toTokens(mask);
  let raw = "";
  let t = 0;
  for (const ch of text) {
    let consumed = false;
    while (t < tokens.length) {
      const token = tokens[t];
      if (token?.kind !== "literal") break;
      t++;
      if (token.char === ch) {
        consumed = true;
        break;
      }
    }
    if (consumed) continue;
    const token = tokens[t];
    if (!token) break;
    if (token.kind === "slot" && token.test.test(ch)) {
      raw += ch;
      t++;
    }
  }
  return raw;
}

/** Lay raw characters into the mask. Literals are added only up to the last raw character. */
export function formatMasked(raw: string, mask: string | readonly MaskToken[]): string {
  const tokens = toTokens(mask);
  const chars = Array.from(unmask(raw, tokens));
  let out = "";
  let r = 0;
  for (const token of tokens) {
    if (r >= chars.length) break;
    if (token.kind === "literal") {
      out += token.char;
    } else {
      out += chars[r] ?? "";
      r++;
    }
  }
  return out;
}

/** `{ raw, formatted }` for any input text. */
export function applyMask(text: string, mask: string | readonly MaskToken[]) {
  const tokens = toTokens(mask);
  const raw = unmask(text, tokens);
  return { raw, formatted: formatMasked(raw, tokens) };
}

/** Caret position in `formatted` right after the `rawIndex`-th raw character. */
export function caretForRawIndex(
  formatted: string,
  mask: string | readonly MaskToken[],
  rawIndex: number,
) {
  if (rawIndex <= 0) return 0;
  const tokens = toTokens(mask);
  const length = Array.from(formatted).length;
  let count = 0;
  for (let i = 0; i < length; i++) {
    if (tokens[i]?.kind === "slot") {
      count++;
      if (count === rawIndex) return i + 1;
    }
  }
  return length;
}

/**
 * Re-mask after an edit and keep the caret on the same raw character. `previousRaw` lets a
 * deletion that only removed a literal ("-") delete the raw character next to it instead
 * of doing nothing.
 */
export function maskEdit({
  text,
  caret,
  previousRaw,
  inputType,
  mask,
}: {
  text: string;
  caret: number;
  previousRaw: string;
  inputType?: string;
  mask: string | readonly MaskToken[];
}) {
  const tokens = toTokens(mask);
  let raw = unmask(text, tokens);
  let rawIndex = Math.min(unmask(text.slice(0, caret), tokens).length, raw.length);
  if (raw === previousRaw) {
    if (inputType === "deleteContentBackward" && rawIndex > 0) {
      raw = unmask(raw.slice(0, rawIndex - 1) + raw.slice(rawIndex), tokens);
      rawIndex -= 1;
    } else if (inputType === "deleteContentForward" && rawIndex < raw.length) {
      raw = unmask(raw.slice(0, rawIndex) + raw.slice(rawIndex + 1), tokens);
    }
  }
  const formatted = formatMasked(raw, tokens);
  return { raw, formatted, caret: caretForRawIndex(formatted, tokens, rawIndex) };
}

/** "(___) ___-____" style placeholder for a mask. */
export function maskPlaceholder(mask: string, char = "_") {
  return parseMask(resolveMask(mask))
    .map((token) => (token.kind === "slot" ? char : token.char))
    .join("");
}

/* -------------------------------------------------------------------------------------------------
 * MaskedInput
 * -----------------------------------------------------------------------------------------------*/

const PRESET_AUTOCOMPLETE: Partial<Record<MaskPreset, string>> = {
  phone: "tel-national",
  card: "cc-number",
};

export type MaskedInputProps = Omit<InputProps, "value" | "defaultValue"> & {
  /** Pattern (`9` digit, `a` letter, `*` alphanumeric, rest literal) or a preset key. */
  mask: MaskPreset | (string & Record<never, never>);
  /** Controlled value, raw ("5551234567") or formatted ("(555) 123-4567"). */
  value?: string;
  defaultValue?: string;
  /** Called with the raw and formatted value, in both modes. */
  onValueChange?: (raw: string, formatted: string) => void;
  /**
   * Also submit the raw value in a hidden input with this name. The visible input's `name`
   * submits the formatted value.
   */
  rawName?: string;
};

/**
 * Text input that formats as you type: `(999) 999-9999`, `9999 9999 9999 9999`,
 * `99/99/9999`, or presets `phone` / `card` / `date` / `time`.
 *
 * - The caret stays on the same character when typing, deleting or pasting in the middle;
 *   Backspace over a literal ("-", ")") deletes the digit before it.
 * - `onValueChange(raw, formatted)`; `value` / `defaultValue` accept either form.
 * - A real `<input>` (the `ref` points at it): its `name` submits the formatted value, so
 *   FormData and React Hook Form's `register()` get "(555) 123-4567". Add `rawName` for a
 *   hidden input with the raw value. Inside a FormField it binds the formatted string.
 * - IME: nothing is re-masked until composition ends.
 * - Defaults: `inputMode="numeric"` for digit-only masks; `autocomplete` for the phone and
 *   card presets.
 *
 * Scope: fixed-length masks. Optional sections, variable card lengths (Amex) and date
 * validation are not handled (validate the raw value instead).
 *
 * Slots: root `input-root`, `input` (the `<input>`), as for Input.
 */
export function MaskedInput({
  mask: maskProp,
  value: valueProp,
  defaultValue,
  onValueChange,
  rawName,
  ref,
  onChange,
  onCompositionStart,
  onCompositionEnd,
  disabled,
  ...rest
}: MaskedInputProps) {
  const mask = resolveMask(maskProp);
  const tokens = React.useMemo(() => parseMask(mask), [mask]);
  const digitsOnly = tokens.every((t) => t.kind === "literal" || t.char === "9");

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

  const [raw, setRaw] = useControllableState<string>({
    value: bound
      ? unmask(typeof bound.value === "string" ? bound.value : "", tokens)
      : valueProp === undefined
        ? undefined
        : unmask(valueProp, tokens),
    defaultValue: unmask(defaultValue ?? "", tokens),
    onChange: (next) => {
      const formatted = formatMasked(next, tokens);
      if (bound) bound.setValue(formatted);
      else onValueChange?.(next, formatted);
    },
  });
  const formatted = formatMasked(raw, tokens);
  const [draft, setDraft] = React.useState<string | null>(null);

  const inputRef = React.useRef<HTMLInputElement>(null);
  const mergedRef = useMergedRefs<HTMLInputElement>(inputRef, ref, bound?.ref);
  const composition = useComposition({ onCompositionStart, onCompositionEnd });

  const process = (input: HTMLInputElement, inputType?: string) => {
    setDraft(null);
    const result = maskEdit({
      text: input.value,
      caret: input.selectionStart ?? input.value.length,
      previousRaw: raw,
      inputType,
      mask: tokens,
    });
    if (input.value !== result.formatted) input.value = result.formatted;
    if (input.ownerDocument.activeElement === input) {
      input.setSelectionRange(result.caret, result.caret);
    }
    setRaw(result.raw);
  };

  const preset = Object.hasOwn(maskPresets, maskProp) ? (maskProp as MaskPreset) : undefined;

  return (
    <>
      <Input
        type="text"
        inputMode={digitsOnly ? "numeric" : undefined}
        autoComplete={preset ? PRESET_AUTOCOMPLETE[preset] : undefined}
        spellCheck={false}
        disabled={disabled}
        {...rest}
        ref={mergedRef}
        {...composition.handlers}
        value={draft ?? formatted}
        onChange={(event) => {
          if (composition.isComposing(event)) {
            setDraft(event.target.value);
            return;
          }
          const inputType = (event.nativeEvent as { inputType?: string }).inputType;
          process(event.currentTarget, inputType);
          // The DOM now holds the formatted value, which is what form libraries read.
          onChange?.(event);
        }}
        onCompositionEnd={(event) => {
          composition.handlers.onCompositionEnd(event);
          process(event.currentTarget as HTMLInputElement);
        }}
      />
      {rawName && (
        <input
          type="hidden"
          name={rawName}
          value={raw}
          disabled={disabled ?? field?.disabled ?? false}
        />
      )}
    </>
  );
}
