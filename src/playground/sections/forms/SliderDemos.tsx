import { useState } from "react";
import {
  PriceRangeSlider,
  Slider,
  SpringSlider,
  SteppedSlider,
  VolumeSlider,
  sliderMeta,
  type SliderSize,
} from "@/registry/ui/slider";
import { Field, FieldDescription, FieldError, FieldLabel } from "@/registry/ui/field";
import type { RegistryVariant } from "@/registry/types";
import { KeyboardMap } from "@/playground/components/KeyboardMap";
import { PreviewFrame } from "@/playground/components/PreviewFrame";
import { RenderProbe } from "@/playground/components/RenderProbe";
import { Segmented, type SegmentedOption } from "@/playground/components/Segmented";
import { Switch as ToggleSwitch } from "@/playground/components/Switch";

function sliderVariant(name: string): RegistryVariant {
  const found = sliderMeta.variants.find((v) => v.name === name);
  if (!found) throw new Error(`slider meta has no variant "${name}"`);
  return found;
}

const sizes: readonly SegmentedOption<SliderSize>[] = [
  { value: "sm", label: "sm" },
  { value: "md", label: "md" },
  { value: "lg", label: "lg" },
];

const money = (value: number) => `$${value}`;

/* ---------------------------------------------------------------------------------------------- */

export function SliderDemo() {
  const meta = sliderVariant("default");
  const [size, setSize] = useState<SliderSize>("md");
  const [inverted, setInverted] = useState(false);
  const [marks, setMarks] = useState(false);
  const [tooltipAlways, setTooltipAlways] = useState(false);
  const [value, setValue] = useState(35);
  const [range, setRange] = useState([20, 70]);
  const [committed, setCommitted] = useState<string>("none yet");
  const tooltip = tooltipAlways ? "always" : "auto";

  return (
    <>
      <PreviewFrame
        title={meta.title}
        description={meta.description}
        meta={meta.file}
        previewClassName="block"
        controls={
          <>
            <Segmented label="Size" value={size} options={sizes} onChange={setSize} />
            <ToggleSwitch label="inverted" checked={inverted} onChange={setInverted} />
            <ToggleSwitch label="marks" checked={marks} onChange={setMarks} />
            <ToggleSwitch
              label="tooltip always"
              checked={tooltipAlways}
              onChange={setTooltipAlways}
            />
          </>
        }
        customize={
          <Slider
            aria-label="Custom colours"
            defaultValue={60}
            className="[--slider-range-color:var(--color-success)] [--slider-track:0.75rem]"
          />
        }
        customizeLabel="[--slider-range-color:var(--color-success)] [--slider-track:0.75rem]"
      >
        <div className="grid w-full max-w-xl gap-10 py-4">
          <RenderProbe label="controlled renders">
            <div className="grid gap-3">
              <p className="text-sm text-muted-foreground">
                Controlled single value: {value}. Drag: the badge only moves with the batched
                onValueChange (one per frame), never per pointer move inside the slider itself.
              </p>
              <Slider
                aria-label="Controlled"
                size={size}
                inverted={inverted}
                value={value}
                onValueChange={(next) => setValue(next as number)}
                marks={marks ? 11 : undefined}
                tooltip={tooltip}
              />
            </div>
          </RenderProbe>

          <div className="grid gap-3">
            <p className="text-sm text-muted-foreground">
              Uncontrolled range, thumbs can't come closer than 10. onValueCommit (release):{" "}
              <span className="font-mono">{committed}</span>
            </p>
            <Slider
              aria-label="Range"
              thumbLabels={["From", "To"]}
              size={size}
              inverted={inverted}
              value={range}
              onValueChange={(next) => setRange(next as number[])}
              onValueCommit={(next) => setCommitted(JSON.stringify(next))}
              minStepsBetweenThumbs={10}
              marks={marks ? 11 : undefined}
              formatValue={(v) => `${v}%`}
              tooltip={tooltip}
            />
          </div>

          <div className="grid gap-6 sm:grid-cols-2">
            <div className="grid gap-2">
              <span className="text-sm text-muted-foreground">Disabled</span>
              <Slider aria-label="Disabled" size={size} defaultValue={40} disabled />
            </div>
            <div className="grid gap-2">
              <span className="text-sm text-muted-foreground">Invalid</span>
              <Slider aria-label="Invalid" size={size} defaultValue={90} invalid />
            </div>
            <div className="grid gap-2">
              <span className="text-sm text-muted-foreground">Step 25, large step 50</span>
              <Slider
                aria-label="Stepped numbers"
                size={size}
                defaultValue={50}
                step={25}
                largeStep={50}
                marks
              />
            </div>
            <div className="grid gap-2">
              <span className="text-sm text-muted-foreground">Decimals (step 0.1)</span>
              <Slider
                aria-label="Decimals"
                size={size}
                min={0}
                max={1}
                step={0.1}
                defaultValue={0.3}
                formatValue={(v) => v.toFixed(1)}
              />
            </div>
          </div>

          <div className="flex gap-12">
            <div className="grid justify-items-start gap-2">
              <span className="text-sm text-muted-foreground">Vertical</span>
              <Slider aria-label="Vertical" size={size} orientation="vertical" defaultValue={60} />
            </div>
            <div className="grid justify-items-start gap-2">
              <span className="text-sm text-muted-foreground">Vertical range, inverted</span>
              <Slider
                aria-label="Vertical range"
                size={size}
                orientation="vertical"
                inverted
                defaultValue={[20, 80]}
                thumbLabels={["Top", "Bottom"]}
                marks={[
                  { value: 0, label: "0" },
                  { value: 50, label: "50" },
                  { value: 100, label: "100" },
                ]}
              />
            </div>
          </div>

          <Field error="Pick at least 20." required>
            <FieldLabel>Inside a Field</FieldLabel>
            <Slider defaultValue={10} name="budget" />
            <FieldDescription>The Field label, description and error are wired.</FieldDescription>
            <FieldError />
          </Field>
        </div>
      </PreviewFrame>
      <KeyboardMap
        title="Slider"
        source="https://www.w3.org/WAI/ARIA/apg/patterns/slider/"
        bindings={[
          { keys: ["Tab"], action: "Moves focus to each thumb in order" },
          { keys: ["→", "↑"], action: "Increase by one step (←/→ flip in RTL and when inverted)" },
          { keys: ["←", "↓"], action: "Decrease by one step" },
          { keys: ["PageUp"], action: "Increase by the large step (default 10 × step)" },
          { keys: ["PageDown"], action: "Decrease by the large step" },
          { keys: ["Home"], action: "Minimum (a range thumb stops at its neighbour)" },
          { keys: ["End"], action: "Maximum (a range thumb stops at its neighbour)" },
        ]}
      />
    </>
  );
}

/* ---------------------------------------------------------------------------------------------- */

export function PriceRangeSliderDemo() {
  const meta = sliderVariant("price-range");
  const [value, setValue] = useState([120, 640]);
  return (
    <PreviewFrame
      title={meta.title}
      description={meta.description}
      meta={meta.file}
      previewClassName="block"
    >
      <form
        className="grid w-full max-w-md gap-3"
        onSubmit={(event) => {
          event.preventDefault();
          const data = new FormData(event.currentTarget);
          window.alert(`price = ${JSON.stringify(data.getAll("price"))}`);
        }}
      >
        <RenderProbe label="renders">
          <PriceRangeSlider
            name="price"
            min={0}
            max={1000}
            step={10}
            minStepsBetweenThumbs={5}
            value={value}
            onValueChange={setValue}
          />
        </RenderProbe>
        <p className="text-sm text-muted-foreground">
          Value: <span className="font-mono">{money(value[0] ?? 0)}</span> to{" "}
          <span className="font-mono">{money(value[1] ?? 0)}</span>. Type in an input and press
          Enter, or drag.
        </p>
        <button
          type="submit"
          className="h-9 w-fit rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
        >
          Show FormData
        </button>
      </form>
    </PreviewFrame>
  );
}

export function SteppedSliderDemo() {
  const meta = sliderVariant("stepped");
  const [quality, setQuality] = useState(1);
  return (
    <PreviewFrame
      title={meta.title}
      description={meta.description}
      meta={meta.file}
      previewClassName="block"
    >
      <div className="grid w-full max-w-md gap-6 pb-2">
        <SteppedSlider
          aria-label="Quality"
          steps={["Draft", "Standard", "High", "Ultra"]}
          value={quality}
          onValueChange={setQuality}
          tooltip="never"
        />
        <p className="text-sm text-muted-foreground">Stop index: {quality}</p>
      </div>
    </PreviewFrame>
  );
}

export function VolumeSliderDemo() {
  const meta = sliderVariant("volume");
  return (
    <PreviewFrame
      title={meta.title}
      description={meta.description}
      meta={meta.file}
      previewClassName="block"
    >
      <div className="w-full max-w-md">
        <RenderProbe label="renders">
          <VolumeSlider defaultValue={65} />
        </RenderProbe>
      </div>
    </PreviewFrame>
  );
}

export function SpringSliderDemo() {
  const meta = sliderVariant("spring");
  return (
    <PreviewFrame
      title={meta.title}
      description={meta.description}
      meta={meta.file}
      previewClassName="block"
    >
      <div className="grid w-full max-w-md gap-8">
        <SpringSlider aria-label="Spring" defaultValue={40} size="lg" />
        <SpringSlider
          aria-label="Spring range"
          defaultValue={[25, 75]}
          thumbLabels={["From", "To"]}
        />
      </div>
    </PreviewFrame>
  );
}
