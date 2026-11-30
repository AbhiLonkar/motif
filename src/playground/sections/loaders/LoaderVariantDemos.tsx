import { useEffect, useRef, useState, type ComponentType } from "react";
import { LoaderCircle } from "lucide-react";
import {
  CircularProgress,
  LoaderStatus,
  ProgressBar,
  type LoaderProps,
  type LoaderSize,
  type LoaderSpeed,
} from "@/registry/ui/loader";
import { PreviewFrame } from "@/playground/components/PreviewFrame";
import { Switch } from "@/playground/components/Switch";
import { LoaderControls, RangeField, ToolbarButton } from "./controls";
import { variantMeta } from "./variant-meta";

/* Base (LoaderStatus) ---------------------------------------------------------------------------- */

export function BaseLoaderDemo() {
  const meta = variantMeta("default");
  const [size, setSize] = useState<LoaderSize>("md");
  const [speed, setSpeed] = useState<LoaderSpeed>("normal");
  const [label, setLabel] = useState("Saving");
  return (
    <PreviewFrame
      title={meta.title}
      description={meta.description}
      meta={meta.file}
      controls={
        <LoaderControls
          size={size}
          onSizeChange={setSize}
          speed={speed}
          onSpeedChange={setSpeed}
          label={label}
          onLabelChange={setLabel}
        />
      }
      customize={
        <LoaderStatus label="Syncing" className="text-info [--loader-size:3rem]">
          <LoaderCircle
            aria-hidden
            data-loader-anim=""
            className="size-(--loader-size) animate-[motif-loader-spin_var(--loader-speed)_linear_infinite]"
          />
        </LoaderStatus>
      }
      customizeLabel='<LoaderStatus className="text-info [--loader-size:3rem]"><LoaderCircle data-loader-anim … /></LoaderStatus>'
    >
      <LoaderStatus size={size} speed={speed} label={label}>
        <LoaderCircle
          aria-hidden
          data-loader-anim=""
          className="size-(--loader-size) animate-[motif-loader-spin_var(--loader-speed)_linear_infinite]"
        />
      </LoaderStatus>
      <p className="max-w-xs text-sm text-muted-foreground">
        Any icon becomes a loader: LoaderStatus adds the live region, label, size / speed variables,
        keyframes, and the reduced-motion fade for parts marked <code>data-loader-anim</code>.
      </p>
    </PreviewFrame>
  );
}

/* Simple CSS loaders -------------------------------------------------------------------------- */

export function SimpleLoaderDemo({
  name,
  Loader,
}: {
  name: string;
  Loader: ComponentType<LoaderProps>;
}) {
  const meta = variantMeta(name);
  const [size, setSize] = useState<LoaderSize>("md");
  const [speed, setSpeed] = useState<LoaderSpeed>("normal");
  const [label, setLabel] = useState("Loading");
  const [loading, setLoading] = useState(true);
  const shared = { size, speed, label, loading };

  return (
    <PreviewFrame
      title={meta.title}
      description={meta.description}
      meta={meta.file}
      controls={
        <>
          <LoaderControls
            size={size}
            onSizeChange={setSize}
            speed={speed}
            onSpeedChange={setSpeed}
            label={label}
            onLabelChange={setLabel}
          />
          <Switch label="Loading" checked={loading} onChange={setLoading} />
        </>
      }
      customize={
        <Loader
          label="Syncing"
          className="text-success [--loader-size:3.5rem] [--loader-speed:3s]"
        />
      }
      customizeLabel='className="text-success [--loader-size:3.5rem] [--loader-speed:3s]"'
    >
      <Loader {...shared} />
      <Loader {...shared} className="text-primary" />
      <span className="inline-flex items-center gap-2 rounded-md bg-muted px-3 py-1.5 text-sm text-muted-foreground">
        <Loader {...shared} size="sm" />
        Inherits text colour
      </span>
      {!loading && <p className="text-sm text-muted-foreground">loading=false renders nothing.</p>}
    </PreviewFrame>
  );
}

/* Progress bar -------------------------------------------------------------------------------- */

/** Steps an "upload" from 0 to 100 in uneven jumps; cleared on unmount and on restart. */
function useSimulatedUpload(onStep: (value: number) => void) {
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => {
    const t = timer;
    return () => window.clearInterval(t.current);
  }, []);
  return () => {
    window.clearInterval(timer.current);
    let value = 0;
    onStep(0);
    timer.current = window.setInterval(() => {
      value = Math.min(100, value + 5 + Math.round(Math.random() * 20));
      onStep(value);
      if (value >= 100) window.clearInterval(timer.current);
    }, 500);
  };
}

function ProgressEdgeButtons({ onValue }: { onValue: (value: number) => void }) {
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <span className="text-xs text-muted-foreground">Edge values</span>
      <ToolbarButton onClick={() => onValue(Number.NaN)}>NaN</ToolbarButton>
      <ToolbarButton onClick={() => onValue(150)}>150</ToolbarButton>
      <ToolbarButton onClick={() => onValue(-20)}>-20</ToolbarButton>
    </div>
  );
}

export function ProgressBarDemo() {
  const meta = variantMeta("progress-bar");
  const [size, setSize] = useState<LoaderSize>("md");
  const [speed, setSpeed] = useState<LoaderSpeed>("normal");
  const [label, setLabel] = useState("Uploading");
  const [value, setValue] = useState(40);
  const [indeterminate, setIndeterminate] = useState(false);
  const simulate = useSimulatedUpload(setValue);

  return (
    <PreviewFrame
      title={meta.title}
      description={meta.description}
      meta={meta.file}
      controls={
        <>
          <LoaderControls
            size={size}
            onSizeChange={setSize}
            speed={speed}
            onSpeedChange={setSpeed}
            label={label}
            onLabelChange={setLabel}
          />
          <RangeField label="Value" value={value} onChange={setValue} disabled={indeterminate} />
          <Switch label="Indeterminate" checked={indeterminate} onChange={setIndeterminate} />
          <ProgressEdgeButtons onValue={setValue} />
          <ToolbarButton onClick={simulate}>Simulate upload</ToolbarButton>
        </>
      }
      customize={
        <div className="w-full max-w-md space-y-3">
          <ProgressBar
            value={72}
            label="Storage used"
            className="bg-muted text-success [--progress-bar-height:0.875rem]"
          />
          <ProgressBar
            label="Syncing"
            className="text-info [--loader-speed:3s] [--progress-bar-height:2px]"
          />
        </div>
      }
      customizeLabel='className="bg-muted text-success [--progress-bar-height:0.875rem]" · indeterminate "text-info [--loader-speed:3s] [--progress-bar-height:2px]"'
    >
      <div className="w-full max-w-md space-y-2">
        <ProgressBar
          value={value}
          indeterminate={indeterminate}
          size={size}
          speed={speed}
          label={label}
          className="text-primary"
        />
        <p className="font-mono text-[11px] text-muted-foreground">
          {indeterminate || Number.isNaN(value)
            ? "indeterminate: no aria-valuenow"
            : `aria-valuenow=${Math.round(Math.min(100, Math.max(0, value)))} (value=${value})`}
        </p>
      </div>
    </PreviewFrame>
  );
}

/* Circular progress --------------------------------------------------------------------------- */

export function CircularProgressDemo() {
  const meta = variantMeta("circular-progress");
  const [size, setSize] = useState<LoaderSize>("md");
  const [speed, setSpeed] = useState<LoaderSpeed>("normal");
  const [label, setLabel] = useState("Uploading");
  const [value, setValue] = useState(65);
  const [indeterminate, setIndeterminate] = useState(false);
  const [showValue, setShowValue] = useState(true);
  const simulate = useSimulatedUpload(setValue);
  const shared = { value, indeterminate, size, speed, label, showValue };

  return (
    <PreviewFrame
      title={meta.title}
      description={meta.description}
      meta={meta.file}
      controls={
        <>
          <LoaderControls
            size={size}
            onSizeChange={setSize}
            speed={speed}
            onSpeedChange={setSpeed}
            label={label}
            onLabelChange={setLabel}
          />
          <RangeField label="Value" value={value} onChange={setValue} disabled={indeterminate} />
          <Switch label="Indeterminate" checked={indeterminate} onChange={setIndeterminate} />
          <Switch label="Centre label" checked={showValue} onChange={setShowValue} />
          <ProgressEdgeButtons onValue={setValue} />
          <ToolbarButton onClick={simulate}>Simulate upload</ToolbarButton>
        </>
      }
      customize={
        <>
          <CircularProgress
            value={72}
            thickness={6}
            label="Storage used"
            className="text-success [--loader-size:6rem]"
          >
            <span className="flex flex-col items-center text-[0.6em] text-foreground">
              <span className="text-[1.6em] font-semibold">72%</span>
              used
            </span>
          </CircularProgress>
          <CircularProgress label="Syncing" className="text-info [--loader-speed:3s]" />
        </>
      }
      customizeLabel='thickness={6} className="text-success [--loader-size:6rem]" + custom children · "text-info [--loader-speed:3s]"'
    >
      <CircularProgress {...shared} className="text-primary" />
      <CircularProgress {...shared} />
      <span className="inline-flex items-center gap-2 text-sm text-muted-foreground">
        <CircularProgress {...shared} size="sm" showValue={false} />
        Small, no label
      </span>
    </PreviewFrame>
  );
}
