import { useRef, useState } from "react";
import {
  DateField,
  dateFieldMeta,
  type DateFieldHandle,
  type DateFieldValidation,
  type InvalidDatePolicy,
} from "@/registry/ui/date-field";
import { buildSegments } from "@/lib/date-segments";
import { addDays, toISODate, today as todayIn, type PlainDate } from "@/lib/date";
import type { RegistryVariant } from "@/registry/types";
import { KeyboardMap } from "@/playground/components/KeyboardMap";
import { PreviewFrame } from "@/playground/components/PreviewFrame";
import { RenderProbe } from "@/playground/components/RenderProbe";
import { Segmented, type SegmentedOption } from "@/playground/components/Segmented";
import { Switch } from "@/playground/components/Switch";
import { DebugValue } from "./DebugValue";

function variantMeta(name: string): RegistryVariant {
  const found = dateFieldMeta.variants.find((variant) => variant.name === name);
  if (!found) throw new Error(`date-field meta has no variant "${name}"`);
  return found;
}

/**
 * The locales the spec calls out, each chosen for a different segment order or script:
 * MM/DD/YYYY, DD/MM/YYYY, DD.MM.YYYY, YYYY/MM/DD, YYYY. MM. DD., Arabic-Indic digits, RTL.
 */
const LOCALES = [
  "en-US",
  "en-GB",
  "de-DE",
  "fr-FR",
  "ja-JP",
  "hu-HU",
  "ar-EG",
  "he-IL",
] as const;
type Locale = (typeof LOCALES)[number];

const localeOptions: readonly SegmentedOption<Locale>[] = LOCALES.map((locale) => ({
  value: locale,
  label: locale,
}));

const sizeOptions: readonly SegmentedOption<string>[] = [
  { value: "sm", label: "sm" },
  { value: "md", label: "md" },
  { value: "lg", label: "lg" },
];

const monthStyleOptions: readonly SegmentedOption<string>[] = [
  { value: "digits", label: "digits" },
  { value: "short", label: "Dec" },
  { value: "long", label: "December" },
];

const policyOptions: readonly SegmentedOption<InvalidDatePolicy>[] = [
  { value: "flag", label: "flag" },
  { value: "constrain", label: "constrain" },
];

const BINDINGS = [
  { keys: ["←", "→"], action: "Previous / next segment (flipped in RTL)" },
  { keys: ["↑", "↓"], action: "Increment / decrement the focused segment, wrapping" },
  { keys: ["PageUp", "PageDown"], action: "Larger step (±10 days, ±3 months, ±10 years)" },
  { keys: ["Home", "End"], action: "Minimum / maximum of the focused segment" },
  { keys: ["0", "–", "9"], action: "Type a value; auto-advances when no further digit could fit" },
  { keys: ["/", ".", "-", "Space"], action: "Any separator key moves to the next segment" },
  { keys: ["Backspace"], action: "Clear the focused segment (Delete does the same)" },
  { keys: ["Tab"], action: "Leaves the whole field — the field is ONE tab stop (see decision)" },
  { keys: ["Ctrl", "V"], action: "Paste ISO, the locale format, or “8 Dec 2026”" },
];

/**
 * The typing scripts from the spec, shown on screen so they can be followed by hand. Each is a
 * literal key sequence plus what should happen, because “auto-advance” is only testable against
 * an expectation of *when* it advances.
 */
const TYPING_SCRIPTS: { locale: string; keys: string; expect: string }[] = [
  {
    locale: "en-US",
    keys: "3",
    expect: "Month → 03 and advances: no second digit could make a valid month (3x > 12).",
  },
  {
    locale: "en-US",
    keys: "1",
    expect: "Month → 01 and WAITS: 10, 11 and 12 are still reachable.",
  },
  { locale: "en-US", keys: "1 2", expect: "Month → 12, then advances to the day." },
  {
    locale: "en-US",
    keys: "4",
    expect: "Day → 04 and advances: 4x > 31.",
  },
  {
    locale: "en-US",
    keys: "2",
    expect: "Day → 02 and WAITS: 20–29 are still reachable.",
  },
  {
    locale: "en-US",
    keys: "0 2 / 3 0 / 2 0 2 7",
    expect: "30 February: with policy=flag the field reports an invalid date rather than silently moving to the 28th.",
  },
  {
    locale: "en-US",
    keys: "0 2 / 2 9 / (leave the year empty)",
    expect: "29 February is accepted while the year is unknown — the day must not be clamped before the year is typed.",
  },
  {
    locale: "en-US",
    keys: "2 6 (in the year) then Tab",
    expect: "Year → 2026 via the century window (80 back / 20 forward from today).",
  },
  {
    locale: "ja-JP",
    keys: "2 0 2 6 1 2 8",
    expect: "Order is YYYY/MM/DD, so the same digits land in a different order than en-US.",
  },
  {
    locale: "ar-EG",
    keys: "Arrow keys only",
    expect: "Digits render as ٠-٩ and ←/→ are flipped, but the values are the same numbers.",
  },
];

/** Paste payloads the spec asks for, each as a button so no real clipboard is needed. */
const PASTE_SAMPLES = [
  { label: "ISO", text: "2027-03-15" },
  { label: "Locale format", text: "03/15/2027" },
  { label: "8 Dec 2026", text: "8 Dec 2026" },
  { label: "Dec 8, 2026", text: "Dec 8, 2026" },
  { label: "Unparseable", text: "next thursday" },
];

/* Lab ----------------------------------------------------------------------------------------- */

export function DateFieldLab() {
  const meta = variantMeta("default");
  const [locale, setLocale] = useState<Locale>("en-US");
  const [size, setSize] = useState("md");
  const [monthStyle, setMonthStyle] = useState("digits");
  const [policy, setPolicy] = useState<InvalidDatePolicy>("flag");
  const [native, setNative] = useState(false);
  const [clearable, setClearable] = useState(true);
  const [bounded, setBounded] = useState(false);
  const [disabled, setDisabled] = useState(false);
  const [readOnly, setReadOnly] = useState(false);
  const [required, setRequired] = useState(false);

  const [value, setValue] = useState<PlainDate | null>(null);
  const [partial, setPartial] = useState<Record<string, number | null>>({});
  const [validation, setValidation] = useState<DateFieldValidation | null>(null);
  const handle = useRef<DateFieldHandle>(null);

  const today = todayIn();
  const bounds = bounded ? { minDate: addDays(today, -30), maxDate: addDays(today, 60) } : {};

  // The engine's own view of the locale, so the lab can show the order it derived from Intl.
  const segments = buildSegments({
    locale,
    monthStyle: monthStyle as "digits" | "short" | "long",
  });
  const order = segments
    .map((segment) => (segment.type === "literal" ? segment.text : segment.type))
    .join(" ");

  /**
   * A real paste. `userEvent`-free: build a ClipboardEvent with a DataTransfer so the field's
   * own onPaste runs exactly as it would from the OS clipboard.
   */
  const paste = (text: string) => {
    const element = handle.current?.element;
    if (!element) return;
    element.focus();
    const data = new DataTransfer();
    data.setData("text/plain", text);
    element.dispatchEvent(new ClipboardEvent("paste", { clipboardData: data, bubbles: true }));
  };

  return (
    <PreviewFrame
      title={meta.title}
      description={meta.description}
      meta="date-field.tsx"
      controls={
        <>
          <Segmented label="Locale" value={locale} options={localeOptions} onChange={setLocale} />
          <Segmented label="Size" value={size} options={sizeOptions} onChange={setSize} />
          <Segmented
            label="Month"
            value={monthStyle}
            options={monthStyleOptions}
            onChange={setMonthStyle}
          />
          <Segmented
            label="Invalid date"
            value={policy}
            options={policyOptions}
            onChange={setPolicy}
          />
          <Switch label="native input" checked={native} onChange={setNative} />
          <Switch label="clearable" checked={clearable} onChange={setClearable} />
          <Switch label="min/max (-30/+60d)" checked={bounded} onChange={setBounded} />
          <Switch label="required" checked={required} onChange={setRequired} />
          <Switch label="readOnly" checked={readOnly} onChange={setReadOnly} />
          <Switch label="disabled" checked={disabled} onChange={setDisabled} />
        </>
      }
      customize={
        <DateField
          locale={locale}
          aria-label="Customized"
          className="[--date-field-font-size:1.125rem] rounded-full"
        />
      }
      customizeLabel="[--date-field-font-size:1.125rem] rounded-full"
    >
      <div className="flex flex-col gap-4">
        <RenderProbe label="date-field">
          <DateField
            ref={handle}
            {...bounds}
            locale={locale}
            size={size as "sm" | "md" | "lg"}
            monthStyle={monthStyle as "digits" | "short" | "long"}
            invalidDatePolicy={policy}
            native={native}
            clearable={clearable}
            disabled={disabled}
            readOnly={readOnly}
            required={required}
            value={value}
            onValueChange={setValue}
            onPartialChange={(values) => setPartial({ ...values })}
            onValidationChange={setValidation}
            aria-label="Date"
          />
        </RenderProbe>

        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs text-muted-foreground">Paste:</span>
          {PASTE_SAMPLES.map((sample) => (
            <button
              key={sample.label}
              type="button"
              onClick={() => paste(sample.text)}
              className="rounded-md border border-border px-2 py-1 font-mono text-xs hover:bg-muted"
            >
              {sample.text}
            </button>
          ))}
          <button
            type="button"
            onClick={() => handle.current?.focus()}
            className="rounded-md border border-border px-2 py-1 text-xs hover:bg-muted"
          >
            ref.focus()
          </button>
        </div>

        <div className="rounded-md border border-border bg-muted/30 p-3">
          <DebugValue label="segment order (from Intl)" value={order} />
          <DebugValue label="value" value={value ? toISODate(value) : "null"} />
          <DebugValue label="partial" value={JSON.stringify(partial)} />
          <DebugValue label="validation.error" value={validation?.error ?? "null"} />
          <DebugValue label="invalidDate" value={String(validation?.invalidDate ?? false)} />
          <DebugValue label="outOfRange" value={String(validation?.outOfRange ?? false)} />
        </div>
      </div>
    </PreviewFrame>
  );
}

/* Typing scripts ------------------------------------------------------------------------------ */

export function TypingScripts() {
  return (
    <section className="rounded-lg border border-border p-4">
      <h3 className="text-sm font-semibold">Typing scripts (run these by hand)</h3>
      <p className="mt-1 text-xs text-muted-foreground">
        Auto-advance is &ldquo;finish the segment when no further digit could extend it into a
        valid value&rdquo;. Set the Locale control to match each row.
      </p>
      <ul className="mt-3 space-y-2">
        {TYPING_SCRIPTS.map((script) => (
          <li key={`${script.locale}-${script.keys}`} className="text-xs">
            <span className="font-mono text-muted-foreground">{script.locale}</span>{" "}
            <span className="rounded bg-muted px-1.5 py-0.5 font-mono">{script.keys}</span>
            <span className="ms-2 text-muted-foreground">{script.expect}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}

/* Mobile instructions -------------------------------------------------------------------------- */

export function MobileKeyboardNotes() {
  return (
    <section className="rounded-lg border border-border p-4">
      <h3 className="text-sm font-semibold">On-screen keyboards (manual check)</h3>
      <p className="mt-2 text-xs text-muted-foreground">
        A <code className="font-mono">role=&quot;spinbutton&quot;</code> div does not open a
        software keyboard: iOS and Android only raise one for an editable element. Each segment is
        therefore <code className="font-mono">contentEditable=&quot;plaintext-only&quot;</code> with{" "}
        <code className="font-mono">inputMode=&quot;numeric&quot;</code>, which makes it editable
        (keyboard opens, numeric pad) while every key is intercepted and{" "}
        <code className="font-mono">preventDefault()</code>-ed, so the browser never writes into it
        — the component owns the text. Android&apos;s GBoard reports{" "}
        <code className="font-mono">key: &quot;Unidentified&quot;</code> on{" "}
        <code className="font-mono">keydown</code>, so{" "}
        <code className="font-mono">beforeinput</code> is handled as well and routed through the
        same key handler.
      </p>
      <ul className="mt-3 list-disc space-y-1 ps-5 text-xs text-muted-foreground">
        <li>Tapping a segment must raise a numeric keyboard, with the caret never visible.</li>
        <li>Typing digits must fill the tapped segment and auto-advance as on desktop.</li>
        <li>The segment must not become free-text: typing letters changes nothing.</li>
        <li>Autocorrect, autocapitalise and spellcheck must stay off.</li>
        <li>
          Switch the <strong>native input</strong> toggle on to compare against{" "}
          <code className="font-mono">&lt;input type=&quot;date&quot;&gt;</code> and the OS picker.
        </li>
      </ul>
      <p className="mt-2 text-xs text-muted-foreground">
        This cannot be verified in jsdom or on a desktop browser: it needs a real iOS Safari and a
        real Android Chrome. Flagged in the report as an owner check.
      </p>
    </section>
  );
}

export function DateFieldKeyboardMap() {
  return (
    <KeyboardMap
      title="DateField"
      source="https://www.w3.org/WAI/ARIA/apg/patterns/spinbutton/"
      bindings={BINDINGS}
    />
  );
}
