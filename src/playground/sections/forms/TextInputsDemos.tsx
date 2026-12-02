import { useEffect, useState, type ReactNode } from "react";
import {
  AnimatedBorderInput,
  CopyInput,
  CounterInput,
  FloatingLabelInput,
  PasswordInput,
  SearchInput,
  Textarea,
  UnderlineInput,
  inputMeta,
  type InputSize,
  type SearchShortcut,
} from "@/registry/ui/input";
import { Field, FieldDescription, FieldError, FieldLabel } from "@/registry/ui/field";
import type { RegistryVariant } from "@/registry/types";
import { KeyboardMap } from "@/playground/components/KeyboardMap";
import { PreviewFrame } from "@/playground/components/PreviewFrame";
import { RenderProbe } from "@/playground/components/RenderProbe";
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

type State = "default" | "disabled" | "readOnly" | "invalid" | "valid" | "validating" | "required";
const STATES: readonly State[] = [
  "default",
  "disabled",
  "readOnly",
  "invalid",
  "valid",
  "validating",
  "required",
];

/** One Field per state, so every component is shown in the full state matrix. */
function StateGrid({ label, render }: { label: string; render: (state: State) => ReactNode }) {
  return (
    <div className="grid w-full gap-5 sm:grid-cols-2">
      {STATES.map((state) => (
        <Field
          key={state}
          disabled={state === "disabled"}
          readOnly={state === "readOnly"}
          required={state === "required"}
          valid={state === "valid"}
          validating={state === "validating"}
          error={state === "invalid" ? "This value is not allowed." : undefined}
        >
          <FieldLabel>
            {label} <span className="font-normal text-muted-foreground">({state})</span>
          </FieldLabel>
          {render(state)}
          <FieldError />
        </Field>
      ))}
    </div>
  );
}

/* -------------------------------------------------------------------------------------------------
 * Textarea
 * -----------------------------------------------------------------------------------------------*/

export function TextareaDemo() {
  const meta = variantMeta("textarea");
  const [size, setSize] = useState<InputSize>("md");
  const [resize, setResize] = useState<"auto" | "vertical" | "none">("auto");
  const [value, setValue] = useState("Controlled text.\nAppend lines with the button →");
  return (
    <PreviewFrame
      title={meta.title}
      description={meta.description}
      meta={meta.file}
      previewClassName="block"
      controls={
        <>
          <Segmented label="Size" value={size} options={sizeOptions} onChange={setSize} />
          <Segmented
            label="resize"
            value={resize}
            options={[
              { value: "auto", label: "auto" },
              { value: "vertical", label: "vertical" },
              { value: "none", label: "none" },
            ]}
            onChange={setResize}
          />
        </>
      }
      customize={
        <Field className="w-full">
          <FieldLabel>Custom</FieldLabel>
          <Textarea
            className="rounded-none border-dashed bg-muted/40"
            minRows={1}
            maxRows={3}
            placeholder="minRows 1, maxRows 3"
          />
        </Field>
      }
      customizeLabel='className="rounded-none border-dashed" minRows={1} maxRows={3}'
    >
      <div className="grid w-full gap-6">
        <Field>
          <FieldLabel>Programmatic value (autosize follows)</FieldLabel>
          <div className="flex items-start gap-2">
            <Textarea
              size={size}
              resize={resize}
              maxRows={6}
              value={value}
              onChange={(e) => setValue(e.target.value)}
            />
            <button
              type="button"
              className="shrink-0 rounded-md border border-border px-2 py-1 text-xs"
              onClick={() => setValue((v) => `${v}\nAnother line`)}
            >
              + line
            </button>
          </div>
          <FieldDescription>Grows up to 6 rows, then scrolls.</FieldDescription>
        </Field>
        <StateGrid
          label="Bio"
          render={(state) => (
            <Textarea
              size={size}
              resize={resize}
              defaultValue={
                state === "readOnly" || state === "valid" ? "Some saved text" : undefined
              }
              placeholder="Tell us about yourself"
            />
          )}
        />
      </div>
    </PreviewFrame>
  );
}

/* -------------------------------------------------------------------------------------------------
 * Password
 * -----------------------------------------------------------------------------------------------*/

export function PasswordDemo() {
  const meta = variantMeta("password");
  const [size, setSize] = useState<InputSize>("md");
  const [strength, setStrength] = useState(true);
  return (
    <PreviewFrame
      title={meta.title}
      description={meta.description}
      meta={meta.file}
      previewClassName="block"
      controls={
        <>
          <Segmented label="Size" value={size} options={sizeOptions} onChange={setSize} />
          <Switch label="Strength meter" checked={strength} onChange={setStrength} />
        </>
      }
    >
      <div className="grid w-full gap-6">
        <KeyboardMap
          title="Password input"
          bindings={[
            { keys: ["Tab"], action: "Input → show/hide toggle" },
            { keys: ["Space", "Enter"], action: "Toggle visibility (on the button)" },
            { keys: ["CapsLock"], action: "Shows the Caps Lock warning while focused" },
          ]}
        />
        <Field>
          <FieldLabel>New password</FieldLabel>
          <PasswordInput size={size} strength={strength} autoComplete="new-password" />
          <FieldDescription>
            Try Caps Lock. The strength is announced 600ms after typing stops.
          </FieldDescription>
        </Field>
        <StateGrid
          label="Password"
          render={(state) => (
            <PasswordInput
              size={size}
              defaultValue={state === "readOnly" || state === "valid" ? "hunter2!" : undefined}
            />
          )}
        />
      </div>
    </PreviewFrame>
  );
}

/* -------------------------------------------------------------------------------------------------
 * Search
 * -----------------------------------------------------------------------------------------------*/

const FRUITS = ["Apple", "Apricot", "Banana", "Blueberry", "Cherry", "Grape", "Mango", "Peach"];

export function SearchDemo() {
  const meta = variantMeta("search");
  const [size, setSize] = useState<InputSize>("md");
  const [shortcut, setShortcut] = useState<SearchShortcut | "off">("/");
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(false);
  const [results, setResults] = useState<string[]>(FRUITS);

  // Simulated request: loading while "fetching", results after.
  useEffect(() => {
    if (!loading) return;
    const timer = setTimeout(() => {
      setResults(FRUITS.filter((f) => f.toLowerCase().includes(query.toLowerCase())));
      setLoading(false);
    }, 600);
    return () => clearTimeout(timer);
  }, [loading, query]);

  return (
    <PreviewFrame
      title={meta.title}
      description={meta.description}
      meta={meta.file}
      previewClassName="block"
      controls={
        <>
          <Segmented label="Size" value={size} options={sizeOptions} onChange={setSize} />
          <Segmented
            label="Shortcut"
            value={shortcut}
            options={[
              { value: "/", label: "/" },
              { value: "mod+k", label: "⌘K" },
              { value: "off", label: "off" },
            ]}
            onChange={setShortcut}
          />
        </>
      }
    >
      <div className="grid w-full gap-6">
        <KeyboardMap
          title="Search input"
          bindings={[
            {
              keys: shortcut === "mod+k" ? ["Ctrl+K", "⌘K"] : ["/"],
              action: "Focus (from anywhere but a field)",
            },
            { keys: ["Escape"], action: "Clear; again to blur" },
            { keys: ["Enter"], action: "Search now (skip the debounce)" },
          ]}
        />
        <Field>
          <FieldLabel>Search fruit</FieldLabel>
          <SearchInput
            size={size}
            shortcut={shortcut === "off" ? undefined : shortcut}
            loading={loading}
            placeholder="Type to search…"
            onSearch={(q) => {
              setQuery(q);
              setLoading(true);
            }}
          />
          <FieldDescription>
            {loading
              ? "Searching…"
              : `${results.length} result(s)${query ? ` for “${query}”` : ""}`}
          </FieldDescription>
        </Field>
        <StateGrid
          label="Search"
          render={(state) => (
            <SearchInput
              size={size}
              defaultValue={state === "readOnly" || state === "valid" ? "mango" : undefined}
            />
          )}
        />
      </div>
    </PreviewFrame>
  );
}

/* -------------------------------------------------------------------------------------------------
 * Visual variants
 * -----------------------------------------------------------------------------------------------*/

export function VariantsDemo() {
  return (
    <div className="grid gap-6">
      <FloatingLabelDemo />
      <AnimatedBorderDemo />
      <UnderlineDemo />
      <CounterDemo />
      <CopyDemo />
    </div>
  );
}

function FloatingLabelDemo() {
  const meta = variantMeta("floating-label");
  const [size, setSize] = useState<InputSize>("md");
  return (
    <PreviewFrame
      title={meta.title}
      description={meta.description}
      meta={meta.file}
      previewClassName="block"
      controls={<Segmented label="Size" value={size} options={sizeOptions} onChange={setSize} />}
      customize={
        <FloatingLabelInput
          label="Custom scale"
          classNames={{ root: "[--floating-label-input-scale:0.7]", label: "font-semibold" }}
        />
      }
      customizeLabel='classNames={{ root: "[--floating-label-input-scale:0.7]" }}'
    >
      <form className="grid w-full gap-5 sm:grid-cols-2" autoComplete="on">
        <FloatingLabelInput size={size} label="Email" name="email" type="email" />
        <FloatingLabelInput size={size} label="Prefilled" defaultValue="Jane Doe" />
        <FloatingLabelInput size={size} label="With placeholder" placeholder="Shown on focus" />
        <FloatingLabelInput size={size} label="Required" required />
        <FloatingLabelInput size={size} label="Disabled" disabled />
        <FloatingLabelInput size={size} label="Read only" readOnly defaultValue="Locked" />
        <Field error="Enter a valid city.">
          <FloatingLabelInput size={size} label="Invalid" defaultValue="??" />
          <FieldError />
        </Field>
        <FloatingLabelInput size={size} label="Valid" valid defaultValue="Looks good" />
        <FloatingLabelInput size={size} label="Validating" validating defaultValue="checking" />
      </form>
    </PreviewFrame>
  );
}

function AnimatedBorderDemo() {
  const meta = variantMeta("animated-border");
  const [size, setSize] = useState<InputSize>("md");
  return (
    <PreviewFrame
      title={meta.title}
      description={meta.description}
      meta={meta.file}
      previewClassName="block"
      controls={<Segmented label="Size" value={size} options={sizeOptions} onChange={setSize} />}
      customize={
        <AnimatedBorderInput
          aria-label="Custom colour"
          placeholder="Focus me"
          classNames={{
            root: "[--animated-border-input-color:var(--color-success)] [--animated-border-input-width:3px]",
          }}
        />
      }
      customizeLabel="[--animated-border-input-color:var(--color-success)] [--animated-border-input-width:3px]"
    >
      <div className="grid w-full gap-6">
        <RenderProbe>
          <AnimatedBorderInput size={size} aria-label="Focus me" placeholder="Focus me" />
        </RenderProbe>
        <StateGrid label="Name" render={() => <AnimatedBorderInput size={size} />} />
      </div>
    </PreviewFrame>
  );
}

function UnderlineDemo() {
  const meta = variantMeta("underline");
  const [size, setSize] = useState<InputSize>("md");
  const [origin, setOrigin] = useState<"center" | "start">("center");
  return (
    <PreviewFrame
      title={meta.title}
      description={meta.description}
      meta={meta.file}
      previewClassName="block"
      controls={
        <>
          <Segmented label="Size" value={size} options={sizeOptions} onChange={setSize} />
          <Segmented
            label="Origin"
            value={origin}
            options={[
              { value: "center", label: "center" },
              { value: "start", label: "start" },
            ]}
            onChange={setOrigin}
          />
        </>
      }
      customize={
        <UnderlineInput
          aria-label="Thick line"
          placeholder="Thick accent line"
          classNames={{ root: "[--underline-input-thickness:4px]" }}
        />
      }
      customizeLabel="[--underline-input-thickness:4px]"
    >
      <StateGrid
        label="Username"
        render={(state) => (
          <UnderlineInput
            size={size}
            origin={origin}
            defaultValue={state === "readOnly" || state === "valid" ? "jane" : undefined}
          />
        )}
      />
    </PreviewFrame>
  );
}

function CounterDemo() {
  const meta = variantMeta("counter");
  const [enforce, setEnforce] = useState(false);
  return (
    <PreviewFrame
      title={meta.title}
      description={meta.description}
      meta={meta.file}
      previewClassName="block"
      controls={<Switch label="enforce" checked={enforce} onChange={setEnforce} />}
    >
      <div className="grid w-full gap-6 sm:grid-cols-2">
        <Field>
          <FieldLabel>Title</FieldLabel>
          <CounterInput limit={20} enforce={enforce} defaultValue="A catchy title" />
          <FieldError />
        </Field>
        <Field>
          <FieldLabel>Description</FieldLabel>
          <CounterInput multiline limit={120} enforce={enforce} maxRows={5} />
          <FieldDescription>Ring appears at 80%.</FieldDescription>
        </Field>
        <Field disabled>
          <FieldLabel>Disabled</FieldLabel>
          <CounterInput limit={20} defaultValue="Cannot edit" />
        </Field>
        <Field required validating>
          <FieldLabel>Required + validating</FieldLabel>
          <CounterInput limit={10} defaultValue="Over the limit" />
          <FieldError />
        </Field>
      </div>
    </PreviewFrame>
  );
}

function CopyDemo() {
  const meta = variantMeta("copy");
  const [size, setSize] = useState<InputSize>("md");
  return (
    <PreviewFrame
      title={meta.title}
      description={meta.description}
      meta={meta.file}
      previewClassName="block"
      controls={<Segmented label="Size" value={size} options={sizeOptions} onChange={setSize} />}
    >
      <div className="grid w-full gap-5 sm:grid-cols-2">
        <Field>
          <FieldLabel>API key</FieldLabel>
          <CopyInput size={size} value="sk_live_51Hc9x2Example0Key" />
          <FieldDescription>
            Without clipboard permission it selects the text instead.
          </FieldDescription>
        </Field>
        <Field>
          <FieldLabel>Install</FieldLabel>
          <CopyInput size={size} value="npx motif add input/copy" className="font-mono" />
        </Field>
        <Field disabled>
          <FieldLabel>Disabled</FieldLabel>
          <CopyInput size={size} value="unavailable" />
        </Field>
        <Field error="This key was revoked.">
          <FieldLabel>Invalid</FieldLabel>
          <CopyInput size={size} value="sk_revoked" />
          <FieldError />
        </Field>
      </div>
    </PreviewFrame>
  );
}
