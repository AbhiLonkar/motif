import { useState } from "react";
import {
  Switch,
  IconSwitch,
  IOSSwitch,
  LabelledSwitch,
  SpringSwitch,
  switchMeta,
  type SwitchSize,
} from "@/registry/ui/switch";
import {
  FormatToggleGroup,
  SlidingToggleGroup,
  ToggleGroup,
  ToggleGroupItem,
  ViewToggleGroup,
  toggleGroupMeta,
  type ToggleGroupSize,
  type ToggleGroupVariant,
} from "@/registry/ui/toggle-group";
import { Field, FieldDescription, FieldError, FieldLabel } from "@/registry/ui/field";
import type { RegistryVariant } from "@/registry/types";
import { KeyboardMap } from "@/playground/components/KeyboardMap";
import { PreviewFrame } from "@/playground/components/PreviewFrame";
import { RenderProbe } from "@/playground/components/RenderProbe";
import { Segmented, type SegmentedOption } from "@/playground/components/Segmented";
import { Switch as ToggleSwitch } from "@/playground/components/Switch";
import { usePlaygroundSettings } from "@/playground/lib/settings";
import { BASE_LATENCY_MS, SLOW_NETWORK_MS } from "@/playground/lib/mock";

function switchVariant(name: string): RegistryVariant {
  const found = switchMeta.variants.find((v) => v.name === name);
  if (!found) throw new Error(`switch meta has no variant "${name}"`);
  return found;
}
function groupVariant(name: string): RegistryVariant {
  const found = toggleGroupMeta.variants.find((v) => v.name === name);
  if (!found) throw new Error(`toggle-group meta has no variant "${name}"`);
  return found;
}

const switchSizes: readonly SegmentedOption<SwitchSize>[] = [
  { value: "sm", label: "sm" },
  { value: "md", label: "md" },
  { value: "lg", label: "lg" },
];
const groupSizes: readonly SegmentedOption<ToggleGroupSize>[] = [
  { value: "sm", label: "sm" },
  { value: "md", label: "md" },
  { value: "lg", label: "lg" },
];

/** Resolves after the simulated latency; rejects when the header's "Fail requests" is on. */
function useMockSave() {
  const { slowNetwork, failNetwork } = usePlaygroundSettings();
  return () =>
    new Promise<void>((resolve, reject) => {
      window.setTimeout(
        () => (failNetwork ? reject(new Error("Request failed (simulated)")) : resolve()),
        BASE_LATENCY_MS + (slowNetwork ? SLOW_NETWORK_MS : 0),
      );
    });
}

/* -------------------------------------------------------------------------------------------------
 * Switch
 * -----------------------------------------------------------------------------------------------*/

type SwitchState = "default" | "checked" | "disabled" | "disabledChecked" | "soft" | "invalid";
const SWITCH_STATES: readonly SwitchState[] = [
  "default",
  "checked",
  "disabled",
  "disabledChecked",
  "soft",
  "invalid",
];

export function SwitchDemo() {
  const meta = switchVariant("default");
  const [size, setSize] = useState<SwitchSize>("md");
  const [start, setStart] = useState(false);
  const [on, setOn] = useState(true);
  return (
    <>
      <PreviewFrame
        title={meta.title}
        description={meta.description}
        meta={meta.file}
        previewClassName="block"
        controls={
          <>
            <Segmented label="Size" value={size} options={switchSizes} onChange={setSize} />
            <ToggleSwitch label="label at start" checked={start} onChange={setStart} />
          </>
        }
        customize={
          <Switch
            label="Success colour, wide"
            className="[--switch-on:var(--color-success)] [--switch-width:3.75rem]"
            defaultChecked
          />
        }
        customizeLabel="[--switch-on:var(--color-success)] [--switch-width:3.75rem]"
      >
        <div className="grid w-full gap-6">
          <RenderProbe label="controlled renders">
            <Switch
              size={size}
              labelPosition={start ? "start" : "end"}
              label="Controlled"
              description={`The value is ${on ? "on" : "off"}.`}
              checked={on}
              onCheckedChange={setOn}
            />
          </RenderProbe>
          <div className="grid gap-5 sm:grid-cols-2">
            {SWITCH_STATES.map((state) => (
              <Switch
                key={state}
                size={size}
                labelPosition={start ? "start" : "end"}
                label={state}
                description="State matrix"
                defaultChecked={state === "checked" || state === "disabledChecked"}
                disabled={state === "disabled" || state === "disabledChecked"}
                aria-disabled={state === "soft" ? true : undefined}
                invalid={state === "invalid"}
              />
            ))}
          </div>
          <Field required error="Accept to continue">
            <FieldLabel>Inside a Field</FieldLabel>
            <Switch />
            <FieldDescription>The Field label, description and error are wired.</FieldDescription>
            <FieldError />
          </Field>
        </div>
      </PreviewFrame>
      <KeyboardMap
        title="Switch"
        source="https://www.w3.org/WAI/ARIA/apg/patterns/switch/"
        bindings={[
          { keys: ["Tab"], action: "Moves focus to the switch (visible ring on the track)" },
          { keys: ["Space"], action: "Toggles the switch" },
          { keys: ["Enter"], action: "Not required by the APG; the native input ignores it" },
        ]}
      />
    </>
  );
}

export function AsyncSwitchDemo() {
  const meta = switchVariant("default");
  const save = useMockSave();
  const [saved, setSaved] = useState({ autosave: false, digest: true });
  return (
    <PreviewFrame
      title="Async switch (optimistic)"
      description="onCheckedChange returns a promise: the switch toggles at once, shows a spinner and aria-busy, ignores clicks while pending, and rolls back with a polite error on failure. Use the header's Slow network and Fail requests toggles."
      meta={meta.file}
      previewClassName="block"
    >
      <div className="grid w-full max-w-md gap-6">
        <Switch
          label="Autosave drafts"
          description="Uncontrolled: the value is kept by the switch after the request succeeds."
          onCheckedChange={async (next) => {
            await save();
            setSaved((s) => ({ ...s, autosave: next }));
          }}
        />
        <Switch
          label="Weekly digest email"
          description="Controlled: the parent updates `checked` when the request resolves."
          checked={saved.digest}
          errorMessage="Couldn't update your email preference."
          onCheckedChange={async (next) => {
            await save();
            setSaved((s) => ({ ...s, digest: next }));
          }}
        />
        <p className="text-xs text-muted-foreground" aria-live="off">
          Saved: autosave {String(saved.autosave)}, digest {String(saved.digest)}
        </p>
      </div>
    </PreviewFrame>
  );
}

export function SwitchVariantsDemo() {
  const [dark, setDark] = useState(false);
  return (
    <>
      <PreviewFrame
        title={switchVariant("icon").title}
        description={switchVariant("icon").description}
        meta={switchVariant("icon").file}
      >
        <IconSwitch label="Dark mode" checked={dark} onCheckedChange={setDark} size="lg" />
      </PreviewFrame>
      <PreviewFrame
        title={switchVariant("spring").title}
        description={switchVariant("spring").description}
        meta={switchVariant("spring").file}
      >
        <SpringSwitch label="Spring thumb" size="lg" />
      </PreviewFrame>
      <PreviewFrame
        title={switchVariant("ios").title}
        description={switchVariant("ios").description}
        meta={switchVariant("ios").file}
      >
        <IOSSwitch label="iOS style" defaultChecked />
      </PreviewFrame>
      <PreviewFrame
        title={switchVariant("labelled").title}
        description={switchVariant("labelled").description}
        meta={switchVariant("labelled").file}
      >
        <div className="flex flex-wrap gap-8">
          <LabelledSwitch label="Notifications" />
          <LabelledSwitch label="Benachrichtigungen" onLabel="Ein" offLabel="Aus" defaultChecked />
        </div>
      </PreviewFrame>
    </>
  );
}

/* -------------------------------------------------------------------------------------------------
 * ToggleGroup
 * -------------------------------------------------------------------------------------------------*/

export function ToggleGroupDemo() {
  const meta = groupVariant("default");
  const [size, setSize] = useState<ToggleGroupSize>("md");
  const [variant, setVariant] = useState<ToggleGroupVariant>("default");
  const [vertical, setVertical] = useState(false);
  const [single, setSingle] = useState<string | null>("center");
  const [multi, setMulti] = useState<string[]>(["b"]);
  return (
    <>
      <PreviewFrame
        title={meta.title}
        description={meta.description}
        meta={meta.file}
        previewClassName="block"
        controls={
          <>
            <Segmented label="Size" value={size} options={groupSizes} onChange={setSize} />
            <Segmented
              label="Variant"
              value={variant}
              options={[
                { value: "default", label: "default" },
                { value: "outline", label: "outline" },
              ]}
              onChange={setVariant}
            />
            <ToggleSwitch label="vertical" checked={vertical} onChange={setVertical} />
          </>
        }
        customize={
          <ToggleGroup
            aria-label="Custom"
            defaultValue="a"
            className="[--toggle-group-gap:0.5rem] [--toggle-group-selected-bg:var(--color-success)] [--toggle-group-selected-fg:var(--color-success-foreground)]"
          >
            <ToggleGroupItem value="a">A</ToggleGroupItem>
            <ToggleGroupItem value="b">B</ToggleGroupItem>
          </ToggleGroup>
        }
        customizeLabel="[--toggle-group-selected-bg:var(--color-success)]"
      >
        <div className="flex flex-wrap items-start gap-8">
          <RenderProbe label="single renders">
            <Field>
              <FieldLabel>Alignment (single, radio)</FieldLabel>
              <ToggleGroup
                size={size}
                variant={variant}
                orientation={vertical ? "vertical" : "horizontal"}
                value={single}
                onValueChange={setSingle}
                name="align"
              >
                <ToggleGroupItem value="left">Left</ToggleGroupItem>
                <ToggleGroupItem value="center">Center</ToggleGroupItem>
                <ToggleGroupItem value="right" disabled>
                  Right
                </ToggleGroupItem>
                <ToggleGroupItem value="justify">Justify</ToggleGroupItem>
              </ToggleGroup>
              <FieldDescription>Selected: {single ?? "none"}</FieldDescription>
            </Field>
          </RenderProbe>
          <Field>
            <FieldLabel>Days (multiple, aria-pressed)</FieldLabel>
            <ToggleGroup
              type="multiple"
              size={size}
              variant={variant}
              orientation={vertical ? "vertical" : "horizontal"}
              value={multi}
              onValueChange={setMulti}
              name="days"
            >
              <ToggleGroupItem value="b">Mon</ToggleGroupItem>
              <ToggleGroupItem value="t">Tue</ToggleGroupItem>
              <ToggleGroupItem value="w">Wed</ToggleGroupItem>
            </ToggleGroup>
            <FieldDescription>Selected: {multi.join(", ") || "none"}</FieldDescription>
          </Field>
          <Field disabled>
            <FieldLabel>Disabled group</FieldLabel>
            <ToggleGroup size={size} variant={variant} defaultValue="a">
              <ToggleGroupItem value="a">One</ToggleGroupItem>
              <ToggleGroupItem value="b">Two</ToggleGroupItem>
            </ToggleGroup>
          </Field>
        </div>
      </PreviewFrame>
      <KeyboardMap
        title="Toggle group"
        source="https://www.w3.org/WAI/ARIA/apg/patterns/radio/"
        bindings={[
          { keys: ["Tab"], action: "One tab stop: the selected item (single) or the first item" },
          { keys: ["←", "→"], action: "Move focus (flipped in RTL); single also selects" },
          { keys: ["↑", "↓"], action: "Same as ←/→ in a vertical group" },
          { keys: ["Home", "End"], action: "First / last enabled item" },
          { keys: ["Space", "Enter"], action: "Toggle the focused item (multiple)" },
        ]}
      />
    </>
  );
}

export function ToggleGroupVariantsDemo() {
  const [format, setFormat] = useState<string[]>([]);
  const [view, setView] = useState<string | null>("grid");
  const [range, setRange] = useState<string | null>("week");
  return (
    <>
      <PreviewFrame
        title={groupVariant("format").title}
        description={groupVariant("format").description}
        meta={groupVariant("format").file}
      >
        <div className="grid gap-3">
          <FormatToggleGroup value={format} onValueChange={setFormat} />
          <p
            className="text-sm"
            style={{
              fontWeight: format.includes("bold") ? 700 : 400,
              fontStyle: format.includes("italic") ? "italic" : "normal",
              textDecoration: format.includes("underline") ? "underline" : "none",
            }}
          >
            The quick brown fox
          </p>
        </div>
      </PreviewFrame>
      <PreviewFrame
        title={groupVariant("view").title}
        description={groupVariant("view").description}
        meta={groupVariant("view").file}
      >
        <div className="grid gap-3">
          <ViewToggleGroup value={view} onValueChange={setView} />
          <ViewToggleGroup defaultValue="list" showLabels variant="outline" />
          <p className="text-sm text-muted-foreground">View: {view}</p>
        </div>
      </PreviewFrame>
      <PreviewFrame
        title={groupVariant("sliding").title}
        description={groupVariant("sliding").description}
        meta={groupVariant("sliding").file}
      >
        <RenderProbe label="renders">
          <SlidingToggleGroup aria-label="Range" value={range} onValueChange={setRange}>
            <ToggleGroupItem value="day">Day</ToggleGroupItem>
            <ToggleGroupItem value="week">Week</ToggleGroupItem>
            <ToggleGroupItem value="month">Month</ToggleGroupItem>
            <ToggleGroupItem value="year">Year</ToggleGroupItem>
          </SlidingToggleGroup>
        </RenderProbe>
      </PreviewFrame>
    </>
  );
}
