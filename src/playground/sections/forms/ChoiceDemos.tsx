import { useState, type ReactNode } from "react";
import { Monitor, Moon, Sun } from "lucide-react";
import {
  Checkbox,
  CheckboxCard,
  CheckboxGroup,
  CheckboxList,
  DrawCheckbox,
  checkboxMeta,
  type CheckboxSize,
  type CheckedState,
} from "@/registry/ui/checkbox";
import {
  AnimatedRadioItem,
  MediaRadioItem,
  RadioCard,
  RadioGroup,
  RadioGroupItem,
  SegmentedRadioGroup,
  SegmentedRadioItem,
  radioGroupMeta,
  type RadioSize,
} from "@/registry/ui/radio-group";
import { Field, FieldDescription, FieldError, FieldLabel } from "@/registry/ui/field";
import type { RegistryVariant } from "@/registry/types";
import { KeyboardMap } from "@/playground/components/KeyboardMap";
import { PreviewFrame } from "@/playground/components/PreviewFrame";
import { RenderProbe } from "@/playground/components/RenderProbe";
import { Segmented, type SegmentedOption } from "@/playground/components/Segmented";
import { Switch } from "@/playground/components/Switch";

function checkboxVariant(name: string): RegistryVariant {
  const found = checkboxMeta.variants.find((v) => v.name === name);
  if (!found) throw new Error(`checkbox meta has no variant "${name}"`);
  return found;
}

function radioVariant(name: string): RegistryVariant {
  const found = radioGroupMeta.variants.find((v) => v.name === name);
  if (!found) throw new Error(`radio-group meta has no variant "${name}"`);
  return found;
}

const sizeOptions: readonly SegmentedOption<CheckboxSize>[] = [
  { value: "sm", label: "sm" },
  { value: "md", label: "md" },
  { value: "lg", label: "lg" },
];

type State = "default" | "disabled" | "readOnly" | "invalid" | "required" | "soft-disabled";
const STATES: readonly State[] = [
  "default",
  "disabled",
  "soft-disabled",
  "readOnly",
  "invalid",
  "required",
];

/** One Field per state: the full state matrix. */
function StateGrid({ render }: { render: (state: State) => ReactNode }) {
  return (
    <div className="grid w-full gap-5 sm:grid-cols-2">
      {STATES.map((state) => (
        <Field
          key={state}
          disabled={state === "disabled"}
          readOnly={state === "readOnly"}
          required={state === "required"}
          error={state === "invalid" ? "Please choose an option." : undefined}
        >
          <FieldLabel>{state}</FieldLabel>
          {render(state)}
          <FieldError />
        </Field>
      ))}
    </div>
  );
}

const FORM_ENTRIES = (form: HTMLFormElement) =>
  JSON.stringify([...new FormData(form).entries()].map(([k, v]) => [k, String(v)]));

/* -------------------------------------------------------------------------------------------------
 * Checkbox
 * -----------------------------------------------------------------------------------------------*/

export function CheckboxDemo() {
  const meta = checkboxVariant("default");
  const [size, setSize] = useState<CheckboxSize>("md");
  const [checked, setChecked] = useState<CheckedState>("indeterminate");
  const [submitted, setSubmitted] = useState("");
  return (
    <PreviewFrame
      title={meta.title}
      description={meta.description}
      meta={meta.file}
      previewClassName="block"
      controls={<Segmented label="Size" value={size} options={sizeOptions} onChange={setSize} />}
      customize={
        <Checkbox
          label="Custom colour and radius"
          defaultChecked
          className="[--checkbox-color:var(--color-success)] [--checkbox-radius:9999px]"
        />
      }
      customizeLabel="[--checkbox-color:var(--color-success)] [--checkbox-radius:9999px]"
    >
      <div className="grid w-full gap-6">
        <KeyboardMap
          title="Checkbox"
          source="https://www.w3.org/WAI/ARIA/apg/patterns/checkbox/"
          bindings={[
            { keys: ["Tab"], action: "Move focus to the checkbox" },
            { keys: ["Space"], action: "Toggle checked (indeterminate resolves to checked)" },
          ]}
        />
        <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
          <RenderProbe label="Checkbox">
            <Checkbox
              size={size}
              label="Controlled tri-state"
              checked={checked}
              onCheckedChange={setChecked}
            />
          </RenderProbe>
          <button
            type="button"
            className="rounded-md border border-border px-2 py-1 text-xs"
            onClick={() => setChecked("indeterminate")}
          >
            set indeterminate
          </button>
        </div>
        <StateGrid
          render={(state) => (
            <Checkbox
              size={size}
              label="I agree"
              description="Description text"
              aria-disabled={state === "soft-disabled" || undefined}
              defaultChecked={state === "readOnly"}
            />
          )}
        />
        <form
          className="flex flex-wrap items-center gap-3"
          onSubmit={(event) => {
            event.preventDefault();
            setSubmitted(FORM_ENTRIES(event.currentTarget));
          }}
        >
          <Checkbox name="newsletter" value="yes" label="Newsletter" defaultChecked />
          <Checkbox name="terms" value="accepted" label="Terms" />
          <button
            type="submit"
            className="rounded-md bg-primary px-3 py-1.5 text-sm text-primary-foreground"
          >
            Read FormData
          </button>
          <output className="font-mono text-xs text-muted-foreground">{submitted}</output>
        </form>
      </div>
    </PreviewFrame>
  );
}

export function DrawCheckboxDemo() {
  const meta = checkboxVariant("draw");
  return (
    <PreviewFrame title={meta.title} description={meta.description} meta={meta.file}>
      <div className="flex flex-wrap gap-6">
        <DrawCheckbox label="Draw me" defaultChecked />
        <DrawCheckbox label="Indeterminate" checked="indeterminate" onCheckedChange={() => {}} />
        <DrawCheckbox size="lg" label="Large" />
      </div>
    </PreviewFrame>
  );
}

const TOPICS = [
  { value: "news", label: "Product news", description: "Releases and changelog." },
  { value: "tips", label: "Tips", description: "Short how-tos." },
  { value: "events", label: "Events", description: "Webinars and meetups." },
  { value: "legacy", label: "Legacy digest", description: "Discontinued.", disabled: true },
];

export function CheckboxGroupDemo() {
  const meta = checkboxVariant("group");
  const [value, setValue] = useState<string[]>(["news"]);
  const [orientation, setOrientation] = useState<"vertical" | "horizontal">("vertical");
  const [submitted, setSubmitted] = useState("");
  return (
    <PreviewFrame
      title={meta.title}
      description={meta.description}
      meta={meta.file}
      previewClassName="block"
      controls={
        <Switch
          label="horizontal"
          checked={orientation === "horizontal"}
          onChange={(on) => setOrientation(on ? "horizontal" : "vertical")}
        />
      }
    >
      <div className="grid w-full gap-8 lg:grid-cols-2">
        <form
          className="grid gap-3"
          onSubmit={(event) => {
            event.preventDefault();
            setSubmitted(FORM_ENTRIES(event.currentTarget));
          }}
        >
          <Field>
            <FieldLabel>Notifications (min 1, max 3, controlled)</FieldLabel>
            <FieldDescription>Select all follows the enabled items.</FieldDescription>
            <RenderProbe label="Group">
              <CheckboxGroup
                name="topics"
                min={1}
                max={3}
                selectAll="Select all"
                orientation={orientation}
                value={value}
                onValueChange={setValue}
              >
                {TOPICS.map((t) => (
                  <Checkbox key={t.value} value={t.value} label={t.label} disabled={t.disabled} />
                ))}
              </CheckboxGroup>
            </RenderProbe>
          </Field>
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="submit"
              className="rounded-md bg-primary px-3 py-1.5 text-sm text-primary-foreground"
            >
              Read FormData
            </button>
            <output className="font-mono text-xs text-muted-foreground">{submitted}</output>
          </div>
        </form>
        <CheckboxList
          legend="List with descriptions (uncontrolled)"
          items={TOPICS}
          defaultValue={["tips"]}
        />
      </div>
    </PreviewFrame>
  );
}

export function CheckboxCardDemo() {
  const meta = checkboxVariant("card");
  return (
    <PreviewFrame
      title={meta.title}
      description={meta.description}
      meta={meta.file}
      previewClassName="block"
      customize={
        <CheckboxCard
          label="Tighter, destructive"
          className="[--checkbox-card-padding:0.5rem] has-checked:border-destructive"
        />
      }
      customizeLabel="[--checkbox-card-padding:0.5rem]"
    >
      <CheckboxGroup
        legend="Add-ons"
        orientation="horizontal"
        className="w-full"
        defaultValue={["ssl"]}
      >
        <CheckboxCard value="ssl" label="SSL" description="Free certificate" meta="$0" />
        <CheckboxCard value="backup" label="Backups" description="Daily snapshots" meta="$4" />
        <CheckboxCard value="cdn" label="CDN" description="Not available" meta="$9" disabled />
      </CheckboxGroup>
    </PreviewFrame>
  );
}

/* -------------------------------------------------------------------------------------------------
 * Radio group
 * -----------------------------------------------------------------------------------------------*/

export function RadioGroupDemo() {
  const meta = radioVariant("default");
  const [size, setSize] = useState<RadioSize>("md");
  const [orientation, setOrientation] = useState<"vertical" | "horizontal">("vertical");
  const [value, setValue] = useState<string | null>("b");
  const [submitted, setSubmitted] = useState("");
  return (
    <PreviewFrame
      title={meta.title}
      description={meta.description}
      meta={meta.file}
      previewClassName="block"
      controls={
        <>
          <Segmented label="Size" value={size} options={sizeOptions} onChange={setSize} />
          <Switch
            label="horizontal"
            checked={orientation === "horizontal"}
            onChange={(on) => setOrientation(on ? "horizontal" : "vertical")}
          />
        </>
      }
      customize={
        <RadioGroup
          aria-label="Custom"
          defaultValue="x"
          className="[--radio-color:var(--color-success)]"
        >
          <RadioGroupItem value="x" label="Success colour" />
          <RadioGroupItem value="y" label="Other" />
        </RadioGroup>
      }
      customizeLabel="[--radio-color:var(--color-success)]"
    >
      <div className="grid w-full gap-6">
        <KeyboardMap
          title="Radio group"
          source="https://www.w3.org/WAI/ARIA/apg/patterns/radio/"
          bindings={[
            { keys: ["Tab"], action: "Focus the checked radio (or the first); one tab stop" },
            { keys: ["↓", "→"], action: "Next enabled radio, select it (←/→ flip in RTL)" },
            { keys: ["↑", "←"], action: "Previous enabled radio, select it" },
            { keys: ["Space"], action: "Select the focused radio" },
          ]}
        />
        <Field>
          <FieldLabel>Controlled (value: {value ?? "none"})</FieldLabel>
          <RenderProbe label="Radio">
            <RadioGroup
              size={size}
              orientation={orientation}
              value={value}
              onValueChange={setValue}
            >
              <RadioGroupItem value="a" label="Alpha" description="First option" />
              <RadioGroupItem value="b" label="Beta" description="Second option" />
              <RadioGroupItem value="c" label="Gamma (disabled)" disabled />
              <RadioGroupItem value="d" label="Delta" />
            </RadioGroup>
          </RenderProbe>
        </Field>
        <StateGrid
          render={(state) => (
            <RadioGroup
              size={size}
              defaultValue={state === "readOnly" ? "a" : undefined}
              readOnly={state === "readOnly"}
            >
              <RadioGroupItem
                value="a"
                label="Option A"
                aria-disabled={state === "soft-disabled" || undefined}
              />
              <RadioGroupItem
                value="b"
                label="Option B"
                aria-disabled={state === "soft-disabled" || undefined}
              />
            </RadioGroup>
          )}
        />
        <form
          className="flex flex-wrap items-center gap-3"
          onSubmit={(event) => {
            event.preventDefault();
            setSubmitted(FORM_ENTRIES(event.currentTarget));
          }}
        >
          <RadioGroup
            aria-label="Shipping"
            name="shipping"
            orientation="horizontal"
            required
            defaultValue="std"
          >
            <RadioGroupItem value="std" label="Standard" />
            <RadioGroupItem value="exp" label="Express" />
          </RadioGroup>
          <button
            type="submit"
            className="rounded-md bg-primary px-3 py-1.5 text-sm text-primary-foreground"
          >
            Read FormData
          </button>
          <output className="font-mono text-xs text-muted-foreground">{submitted}</output>
        </form>
      </div>
    </PreviewFrame>
  );
}

export function RadioCardDemo() {
  const meta = radioVariant("card");
  const [plan, setPlan] = useState<string | null>("pro");
  return (
    <PreviewFrame
      title={meta.title}
      description={meta.description}
      meta={meta.file}
      previewClassName="block"
    >
      <RadioGroup
        aria-label="Plan"
        value={plan}
        onValueChange={setPlan}
        className="w-full sm:flex-row"
      >
        <RadioCard
          className="flex-1"
          value="free"
          label="Free"
          description="For side projects"
          meta="$0"
        />
        <RadioCard
          className="flex-1"
          value="pro"
          label="Pro"
          badge="Recommended"
          description="For teams"
          meta="$12"
        />
        <RadioCard
          className="flex-1"
          value="ent"
          label="Enterprise"
          description="Contact us"
          disabled
        />
      </RadioGroup>
    </PreviewFrame>
  );
}

export function SegmentedRadioDemo() {
  const meta = radioVariant("segmented");
  return (
    <PreviewFrame title={meta.title} description={meta.description} meta={meta.file}>
      <SegmentedRadioGroup aria-label="Range" defaultValue="week">
        <SegmentedRadioItem value="day" label="Day" />
        <SegmentedRadioItem value="week" label="Week" />
        <SegmentedRadioItem value="month" label="Month" />
        <SegmentedRadioItem value="year" label="Year" disabled />
      </SegmentedRadioGroup>
    </PreviewFrame>
  );
}

export function MediaRadioDemo() {
  const meta = radioVariant("media");
  return (
    <PreviewFrame
      title={meta.title}
      description={meta.description}
      meta={meta.file}
      previewClassName="block"
    >
      <RadioGroup
        aria-label="Theme"
        orientation="horizontal"
        defaultValue="system"
        className="w-full"
      >
        <MediaRadioItem value="light" label="Light" media={<Sun />} />
        <MediaRadioItem value="dark" label="Dark" media={<Moon />} />
        <MediaRadioItem value="system" label="System" media={<Monitor />} />
      </RadioGroup>
    </PreviewFrame>
  );
}

export function AnimatedRadioDemo() {
  const meta = radioVariant("animated");
  return (
    <PreviewFrame title={meta.title} description={meta.description} meta={meta.file}>
      <RadioGroup aria-label="Speed" defaultValue="normal">
        <AnimatedRadioItem value="slow" label="Slow" />
        <AnimatedRadioItem value="normal" label="Normal" />
        <AnimatedRadioItem value="fast" label="Fast" />
      </RadioGroup>
    </PreviewFrame>
  );
}
