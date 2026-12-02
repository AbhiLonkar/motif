import { useState, type ReactNode } from "react";
import {
  MaskedInput,
  NumberInput,
  OTPInput,
  TagsInput,
  inputMeta,
  maskPlaceholder,
  maskPresets,
  type InputSize,
  type MaskPreset,
} from "@/registry/ui/input";
import { Field, FieldDescription, FieldError, FieldLabel } from "@/registry/ui/field";
import type { RegistryVariant } from "@/registry/types";
import { KeyboardMap } from "@/playground/components/KeyboardMap";
import { PreviewFrame } from "@/playground/components/PreviewFrame";
import { Segmented, type SegmentedOption } from "@/playground/components/Segmented";
import { Switch } from "@/playground/components/Switch";

function variantMeta(name: string): RegistryVariant {
  const found = inputMeta.variants.find((v) => v.name === name);
  if (!found) throw new Error(`input meta has no variant "${name}"`);
  return found;
}

const sizeOptions: readonly SegmentedOption<InputSize>[] = [
  { value: "sm", label: "sm" },
  { value: "md", label: "md" },
  { value: "lg", label: "lg" },
];

type FieldState = "default" | "disabled" | "readOnly" | "invalid" | "valid" | "required";
const stateOptions: readonly SegmentedOption<FieldState>[] = [
  { value: "default", label: "default" },
  { value: "disabled", label: "disabled" },
  { value: "readOnly", label: "readOnly" },
  { value: "invalid", label: "invalid" },
  { value: "valid", label: "valid" },
  { value: "required", label: "required" },
];

function fieldStateProps(state: FieldState, error: string) {
  return {
    disabled: state === "disabled",
    readOnly: state === "readOnly",
    required: state === "required",
    valid: state === "valid",
    error: state === "invalid" ? error : undefined,
  };
}

function Readout({ children }: { children: ReactNode }) {
  return (
    <p className="font-mono text-xs break-all text-muted-foreground" aria-live="off">
      {children}
    </p>
  );
}

function Grid({ children }: { children: ReactNode }) {
  return (
    <div className="mx-auto mt-4 grid w-full max-w-3xl gap-6 first:mt-0 md:grid-cols-2">
      {children}
    </div>
  );
}

/* ------------------------------------------------------------------------------------------------
 * NumberInput
 * ----------------------------------------------------------------------------------------------*/

type NumberLocale = "en-US" | "de-DE";
const localeOptions: readonly SegmentedOption<NumberLocale>[] = [
  { value: "en-US", label: "en-US" },
  { value: "de-DE", label: "de-DE" },
];

export function NumberDemo() {
  const meta = variantMeta("number");
  const [size, setSize] = useState<InputSize>("md");
  const [state, setState] = useState<FieldState>("default");
  const [locale, setLocale] = useState<NumberLocale>("en-US");
  const [wheel, setWheel] = useState(false);
  const [qty, setQty] = useState<number | null>(3);
  const [price, setPrice] = useState<number | null>(1234.5);
  const [percent, setPercent] = useState<number | null>(0.25);

  return (
    <PreviewFrame
      title={meta.title}
      description={meta.description}
      meta={meta.file}
      previewClassName="block"
      controls={
        <>
          <Segmented label="Size" value={size} options={sizeOptions} onChange={setSize} />
          <Segmented label="State" value={state} options={stateOptions} onChange={setState} />
          <Segmented label="Locale" value={locale} options={localeOptions} onChange={setLocale} />
          <Switch label="allowWheel" checked={wheel} onChange={setWheel} />
        </>
      }
      customizeLabel="[--number-input-button-size:1.5rem] + classNames.input"
      customize={
        <NumberInput
          aria-label="Customized number"
          defaultValue={7}
          className="max-w-48 [--number-input-button-size:1.5rem]"
          classNames={{ input: "text-center font-semibold" }}
        />
      }
    >
      <KeyboardMap
        title="Spinbutton"
        source="https://www.w3.org/WAI/ARIA/apg/patterns/spinbutton/"
        bindings={[
          { keys: ["↑", "↓"], action: "Step (Shift: large step)" },
          { keys: ["PageUp", "PageDown"], action: "Large step (10 × step)" },
          { keys: ["Home", "End"], action: "Minimum / maximum" },
          { keys: ["Enter"], action: "Clamp, round and commit" },
        ]}
      />
      <Grid>
        <Field {...fieldStateProps(state, "Pick between 0 and 10.")}>
          <FieldLabel>Quantity (0–10, step 1)</FieldLabel>
          <NumberInput
            size={size}
            locale={locale}
            min={0}
            max={10}
            allowWheel={wheel}
            value={qty}
            onValueChange={setQty}
          />
          <FieldDescription>Hold − / + to repeat. Empty is null, not 0.</FieldDescription>
          <FieldError />
          <Readout>value: {JSON.stringify(qty)}</Readout>
        </Field>

        <Field {...fieldStateProps(state, "Enter a price.")}>
          <FieldLabel>Price (EUR, 2 decimals)</FieldLabel>
          <NumberInput
            size={size}
            locale={locale}
            min={0}
            step={0.5}
            precision={2}
            allowWheel={wheel}
            formatOptions={{ style: "currency", currency: "EUR" }}
            value={price}
            onValueChange={setPrice}
            name="price"
            rawName="priceRaw"
          />
          <FieldDescription>
            Formatted on blur; raw while editing. Try “1.234,5” in de-DE.
          </FieldDescription>
          <FieldError />
          <Readout>value: {JSON.stringify(price)}</Readout>
        </Field>

        <Field {...fieldStateProps(state, "Enter a percentage.")}>
          <FieldLabel>Discount (percent)</FieldLabel>
          <NumberInput
            size={size}
            locale={locale}
            min={0}
            max={1}
            step={0.01}
            allowWheel={wheel}
            formatOptions={{ style: "percent", maximumFractionDigits: 1 }}
            value={percent}
            onValueChange={setPercent}
          />
          <FieldError />
          <Readout>value: {JSON.stringify(percent)}</Readout>
        </Field>

        <Field>
          <FieldLabel>No buttons, length in km</FieldLabel>
          <NumberInput
            size={size}
            locale={locale}
            hideControls
            defaultValue={42.195}
            formatOptions={{ style: "unit", unit: "kilometer" }}
          />
        </Field>
      </Grid>
    </PreviewFrame>
  );
}

/* ------------------------------------------------------------------------------------------------
 * OTPInput
 * ----------------------------------------------------------------------------------------------*/

export function OTPDemo() {
  const meta = variantMeta("otp");
  const [size, setSize] = useState<InputSize>("md");
  const [masked, setMasked] = useState(false);
  const [alnum, setAlnum] = useState(false);
  const [disabled, setDisabled] = useState(false);
  const [code, setCode] = useState("");
  const [result, setResult] = useState<"idle" | "error" | "success">("idle");
  const [attempt, setAttempt] = useState(0);

  return (
    <PreviewFrame
      title={meta.title}
      description={`${meta.description} The correct code is 123456; anything else shakes.`}
      meta={meta.file}
      previewClassName="block"
      controls={
        <>
          <Segmented label="Size" value={size} options={sizeOptions} onChange={setSize} />
          <Switch label="mask" checked={masked} onChange={setMasked} />
          <Switch label="alphanumeric" checked={alnum} onChange={setAlnum} />
          <Switch label="disabled" checked={disabled} onChange={setDisabled} />
        </>
      }
      customizeLabel="[--otp-slot-size:3.5rem] [--otp-gap:0.25rem] + classNames.slot"
      customize={
        <OTPInput
          aria-label="Customized code"
          length={4}
          className="[--otp-gap:0.25rem] [--otp-slot-size:3.5rem]"
          classNames={{ slot: "rounded-full text-lg" }}
        />
      }
    >
      <Grid>
        <Field
          disabled={disabled}
          valid={result === "success"}
          error={result === "error" ? "That code is not right. Try again." : undefined}
        >
          <FieldLabel>Verification code</FieldLabel>
          <OTPInput
            key={`${alnum}`}
            size={size}
            mask={masked}
            type={alnum ? "alphanumeric" : "numeric"}
            groupSize={3}
            shakeKey={attempt}
            value={code}
            onValueChange={(next) => {
              setCode(next);
              if (result !== "idle") setResult("idle");
            }}
            onComplete={(value) => {
              setAttempt((n) => n + 1);
              setResult(value === "123456" ? "success" : "error");
            }}
          />
          <FieldDescription>Paste “123-456” or let SMS autofill fill it.</FieldDescription>
          <FieldError />
          <Readout>
            value: {JSON.stringify(code)} · state: {result}
          </Readout>
        </Field>

        <Field required>
          <FieldLabel>4-digit PIN (uncontrolled, in a form)</FieldLabel>
          <OTPInput size={size} length={4} mask name="pin" />
          <FieldDescription>FormData gets the code under “pin”.</FieldDescription>
        </Field>
      </Grid>
    </PreviewFrame>
  );
}

/* ------------------------------------------------------------------------------------------------
 * TagsInput
 * ----------------------------------------------------------------------------------------------*/

const isEmail = (tag: string) =>
  /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(tag) ? undefined : `“${tag}” is not an email address.`;

export function TagsDemo() {
  const meta = variantMeta("tags");
  const [size, setSize] = useState<InputSize>("md");
  const [state, setState] = useState<FieldState>("default");
  const [caseInsensitive, setCaseInsensitive] = useState(true);
  const [tags, setTags] = useState<string[]>(["react", "typescript"]);

  return (
    <PreviewFrame
      title={meta.title}
      description={meta.description}
      meta={meta.file}
      previewClassName="block"
      controls={
        <>
          <Segmented label="Size" value={size} options={sizeOptions} onChange={setSize} />
          <Segmented label="State" value={state} options={stateOptions} onChange={setState} />
          <Switch label="caseInsensitive" checked={caseInsensitive} onChange={setCaseInsensitive} />
        </>
      }
      customizeLabel="[--tags-input-tag-radius:0.25rem] + classNames.tag"
      customize={
        <TagsInput
          aria-label="Customized tags"
          defaultValue={["one", "two"]}
          className="max-w-md [--tags-input-tag-radius:0.25rem]"
          classNames={{ tag: "bg-primary text-primary-foreground" }}
        />
      }
    >
      <KeyboardMap
        title="Tags input"
        bindings={[
          { keys: ["Enter", ","], action: "Add the typed tag" },
          { keys: ["Backspace"], action: "Empty input: highlight, then remove the last tag" },
          { keys: ["Escape"], action: "Cancel the highlight" },
          { keys: ["Tab"], action: "Move to the remove buttons" },
          { keys: ["Enter", "Space", "Delete"], action: "On a remove button: remove that tag" },
        ]}
      />
      <Grid>
        <Field {...fieldStateProps(state, "Add at least one topic.")}>
          <FieldLabel>Topics (max 5)</FieldLabel>
          <TagsInput
            size={size}
            max={5}
            caseInsensitive={caseInsensitive}
            placeholder="Add a topic…"
            value={tags}
            onValueChange={setTags}
            name="topics"
          />
          <FieldDescription>
            Paste “a, b, c” to add several. Duplicates are rejected.
          </FieldDescription>
          <FieldError />
          <Readout>value: {JSON.stringify(tags)}</Readout>
        </Field>

        <Field>
          <FieldLabel>Invite by email</FieldLabel>
          <TagsInput
            size={size}
            delimiters={["Enter", ",", " ", ";"]}
            transform={(tag) => tag.toLowerCase()}
            validate={isEmail}
            addOnBlur
            placeholder="name@example.com"
          />
          <FieldDescription>
            Space, comma or semicolon also add. Invalid emails stay to fix.
          </FieldDescription>
        </Field>
      </Grid>
    </PreviewFrame>
  );
}

/* ------------------------------------------------------------------------------------------------
 * MaskedInput
 * ----------------------------------------------------------------------------------------------*/

const presetOptions: readonly SegmentedOption<MaskPreset>[] = (
  Object.keys(maskPresets) as MaskPreset[]
).map((key) => ({ value: key, label: key }));

export function MaskedDemo() {
  const meta = variantMeta("masked");
  const [size, setSize] = useState<InputSize>("md");
  const [state, setState] = useState<FieldState>("default");
  const [preset, setPreset] = useState<MaskPreset>("phone");
  const [values, setValues] = useState({ raw: "", formatted: "" });
  const [custom, setCustom] = useState({ raw: "", formatted: "" });

  return (
    <PreviewFrame
      title={meta.title}
      description={`${meta.description} Type a full value, then move the caret into the middle and type or delete.`}
      meta={meta.file}
      previewClassName="block"
      controls={
        <>
          <Segmented label="Size" value={size} options={sizeOptions} onChange={setSize} />
          <Segmented label="State" value={state} options={stateOptions} onChange={setState} />
          <Segmented
            label="Preset"
            value={preset}
            options={presetOptions}
            onChange={(next) => {
              setPreset(next);
              setValues({ raw: "", formatted: "" });
            }}
          />
        </>
      }
    >
      <Grid>
        <Field {...fieldStateProps(state, "Enter a complete value.")}>
          <FieldLabel>{`Preset “${preset}”`}</FieldLabel>
          <MaskedInput
            key={preset}
            size={size}
            mask={preset}
            placeholder={maskPlaceholder(preset)}
            name="masked"
            rawName="maskedRaw"
            onValueChange={(raw, formatted) => setValues({ raw, formatted })}
          />
          <FieldDescription>{`Mask: ${maskPresets[preset]}`}</FieldDescription>
          <FieldError />
          <Readout>
            raw: {JSON.stringify(values.raw)} · formatted: {JSON.stringify(values.formatted)}
          </Readout>
        </Field>

        <Field>
          <FieldLabel>Custom mask “aa-9999” (letters + digits)</FieldLabel>
          <MaskedInput
            size={size}
            mask="aa-9999"
            placeholder={maskPlaceholder("aa-9999")}
            autoCapitalize="characters"
            onValueChange={(raw, formatted) => setCustom({ raw, formatted })}
          />
          <Readout>
            raw: {JSON.stringify(custom.raw)} · formatted: {JSON.stringify(custom.formatted)}
          </Readout>
        </Field>
      </Grid>
    </PreviewFrame>
  );
}
