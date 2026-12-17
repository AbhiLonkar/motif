import { useState } from "react";
import {
  ActivityRings,
  CompactRing,
  PercentRing,
  RadialBars,
  RadialProgress,
  StepRing,
  StorageMeter,
  type ByteBase,
  type RadialSemantics,
  type RadialSize,
} from "@/registry/ui/chart/radial";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/registry/ui/table";
import type { ChartPoint } from "@/lib/chart-core";
import { KeyboardMap } from "../../components/KeyboardMap";
import { PreviewFrame } from "../../components/PreviewFrame";
import { RenderProbe } from "../../components/RenderProbe";
import { Segmented } from "../../components/Segmented";
import { Switch } from "../../components/Switch";
import { useChartsSettings, useSharedChartProps } from "./chart-settings";
import { mulberry32 } from "./datasets";

/**
 * Radial progress and meters (custom SVG, no recharts), and the activity rings on the
 * chart core. Every demo has its edge cases one click away: out-of-range values (clamped), NaN
 * (indeterminate / "No data"), empty and over-goal.
 */

const BUTTON =
  "inline-flex h-8 items-center rounded-md border border-border px-3 text-xs font-medium hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none";

/** The shared chart props a radial chart takes (RadialBars has no fill patterns). */
function useRingsShared() {
  const { table, showSummary, tableComponents } = useSharedChartProps();
  return { table, showSummary, tableComponents };
}

type ValuePreset = "0" | "42" | "100" | "150" | "-20" | "nan";
const VALUE_PRESETS: { value: ValuePreset; label: string }[] = [
  { value: "0", label: "0" },
  { value: "42", label: "42" },
  { value: "100", label: "100" },
  { value: "150", label: "150 (clamped)" },
  { value: "-20", label: "−20 (clamped)" },
  { value: "nan", label: "NaN" },
];
const presetValue = (preset: ValuePreset) => (preset === "nan" ? Number.NaN : Number(preset));

/* -------------------------------------------------------------------------------------------------
 * Radial progress
 * -----------------------------------------------------------------------------------------------*/

export function RadialProgressDemo() {
  const [preset, setPreset] = useState<ValuePreset>("42");
  const [semantics, setSemantics] = useState<RadialSemantics>("progressbar");
  const [indeterminate, setIndeterminate] = useState(false);
  const [rounded, setRounded] = useState(true);
  const [size, setSize] = useState<RadialSize>("lg");
  const [thickness, setThickness] = useState<"6" | "10" | "18">("10");
  const [start, setStart] = useState<"0" | "90" | "180" | "270">("0");
  const [random, setRandom] = useState<number | null>(null);
  const value = random ?? presetValue(preset);
  const common = {
    value,
    semantics,
    indeterminate,
    rounded,
    size,
    thickness: Number(thickness),
    startAngle: Number(start),
  };
  return (
    <PreviewFrame
      title="Radial progress, percent ring, compact ring"
      description="role=progressbar (task progress) or role=meter (a measurement), both with aria-valuenow / min / max and a formatted aria-valuetext. Values clamp into the range; NaN makes a progressbar indeterminate (no aria-valuenow) and a meter read “No data”. With Reduce motion on, the indeterminate arc is static and value changes jump."
      meta="radial.tsx · percent-ring.tsx · compact-ring.tsx"
      controls={
        <>
          <Segmented label="Value" value={preset} options={VALUE_PRESETS} onChange={(v) => {
              setPreset(v);
              setRandom(null);
            }} />
          <button type="button" className={BUTTON} onClick={() => setRandom(Math.round(Math.random() * 100))}>
            Random value
          </button>
          <Segmented
            label="Semantics"
            value={semantics}
            options={[
              { value: "progressbar", label: "progressbar" },
              { value: "meter", label: "meter" },
            ]}
            onChange={setSemantics}
          />
          <Switch label="Indeterminate" checked={indeterminate} onChange={setIndeterminate} />
          <Switch label="Rounded caps" checked={rounded} onChange={setRounded} />
          <Segmented
            label="Size"
            value={size}
            options={[
              { value: "sm", label: "sm" },
              { value: "md", label: "md" },
              { value: "lg", label: "lg" },
              { value: "xl", label: "xl" },
            ]}
            onChange={setSize}
          />
          <Segmented
            label="Thickness"
            value={thickness}
            options={[
              { value: "6", label: "Thin" },
              { value: "10", label: "Default" },
              { value: "18", label: "Thick" },
            ]}
            onChange={setThickness}
          />
          <Segmented
            label="Start angle"
            value={start}
            options={[
              { value: "0", label: "0°" },
              { value: "90", label: "90°" },
              { value: "180", label: "180°" },
              { value: "270", label: "270°" },
            ]}
            onChange={setStart}
          />
        </>
      }
      customize={
        <RadialProgress
          aria-label="Upload (customized)"
          {...common}
          showValue
          className="[--radial-color:var(--color-success)] [--radial-track-color:color-mix(in_oklch,var(--color-success)_18%,transparent)]"
        />
      }
      customizeLabel="[--radial-color:var(--color-success)] [--radial-track-color:…]"
    >
      <RenderProbe label="Radial progress">
        <div className="flex flex-wrap items-center gap-6">
          <RadialProgress aria-label="Upload" {...common} showValue />
          <RadialProgress aria-label="Score" {...common}>
            {(info) => (
              <span className="flex flex-col items-center gap-0.5">
                <span>{info.text || "…"}</span>
                <span className="text-[0.5em] font-normal text-muted-foreground">score</span>
              </span>
            )}
          </RadialProgress>
          <PercentRing aria-label="Profile complete" value={value} semantics={semantics} indeterminate={indeterminate} />
          <CompactRing aria-label="Coverage" value={value} semantics={semantics} />
        </div>
      </RenderProbe>
    </PreviewFrame>
  );
}

/* -------------------------------------------------------------------------------------------------
 * Compact ring in a table
 * -----------------------------------------------------------------------------------------------*/

const COVERAGE: { name: string; value: number | null }[] = [
  { name: "auth", value: 92 },
  { name: "billing", value: 64 },
  { name: "search", value: 31 },
  { name: "legacy-import", value: null },
];

export function CompactRingTableDemo() {
  return (
    <PreviewFrame
      title="Compact ring in table cells"
      description="1.25rem rings with the value beside them and no mount animation (virtualized rows mount as you scroll). Each ring is named by its row; a missing value is indeterminate."
      meta="compact-ring.tsx"
    >
      <Table className="max-w-md">
        <TableHeader>
          <TableRow>
            <TableHead>Package</TableHead>
            <TableHead>Coverage</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {COVERAGE.map((row) => (
            <TableRow key={row.name}>
              <TableCell className="font-mono text-xs">{row.name}</TableCell>
              <TableCell>
                <CompactRing aria-label={`${row.name} coverage`} value={row.value} />
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </PreviewFrame>
  );
}

/* -------------------------------------------------------------------------------------------------
 * Storage meter
 * -----------------------------------------------------------------------------------------------*/

type StoragePreset = "low" | "warn" | "critical" | "full" | "invalid";
const TOTAL = 256_000_000_000;
const USED: Record<StoragePreset, number> = {
  low: 31_400_000_000,
  warn: 214_000_000_000,
  critical: 248_500_000_000,
  full: 300_000_000_000,
  invalid: 10,
};

export function StorageMeterDemo() {
  const [preset, setPreset] = useState<StoragePreset>("low");
  const [base, setBase] = useState<"1000" | "1024">("1000");
  const byteBase = Number(base) as ByteBase;
  return (
    <PreviewFrame
      title="Storage meter"
      description="Used of total as role=meter, in Intl byte units. 1000 (SI: macOS, iOS, Android, drive labels) or 1024 (Windows Explorer). From 80% the ring turns to the warning colour and the text says “Almost full”; at 95% critical; over capacity clamps to “Full”. An invalid total reads “No data”."
      meta="storage-meter.tsx"
      controls={
        <>
          <Segmented
            label="Usage"
            value={preset}
            options={[
              { value: "low", label: "12%" },
              { value: "warn", label: "84%" },
              { value: "critical", label: "97%" },
              { value: "full", label: "Over capacity" },
              { value: "invalid", label: "Total 0" },
            ]}
            onChange={setPreset}
          />
          <Segmented
            label="Base"
            value={base}
            options={[
              { value: "1000", label: "1000 (SI)" },
              { value: "1024", label: "1024 (Windows)" },
            ]}
            onChange={setBase}
          />
        </>
      }
    >
      <div className="flex flex-wrap items-center gap-8">
        <StorageMeter aria-label="Main disk" used={USED[preset]} total={preset === "invalid" ? 0 : TOTAL} base={byteBase} />
        <StorageMeter aria-label="Photos library" used={3_400_000_000} total={16_000_000_000} base={byteBase} size="md" />
      </div>
    </PreviewFrame>
  );
}

/* -------------------------------------------------------------------------------------------------
 * Step ring
 * -----------------------------------------------------------------------------------------------*/

const CHECKOUT = ["Cart", "Address", "Shipping", "Payment", "Review"];

export function StepRingDemo() {
  const [current, setCurrent] = useState(2);
  const [steps, setSteps] = useState<"5" | "12" | "nan">("5");
  const total = steps === "nan" ? Number.NaN : Number(steps);
  const label = steps === "5" ? CHECKOUT[Math.min(current, CHECKOUT.length - 1)] : undefined;
  return (
    <PreviewFrame
      title="Multi-step goal (step ring)"
      description="One segment per step with gaps (shape, not only colour), “3/5” in the centre and “Step 3 of 5: Payment” as aria-valuetext. Steps are clamped to 1–50; NaN falls back to one step."
      meta="step-ring.tsx"
      controls={
        <>
          <button type="button" className={BUTTON} onClick={() => setCurrent((c) => Math.max(0, c - 1))}>
            Back
          </button>
          <button type="button" className={BUTTON} onClick={() => setCurrent((c) => c + 1)}>
            Next step
          </button>
          <Segmented
            label="Steps"
            value={steps}
            options={[
              { value: "5", label: "5 (checkout)" },
              { value: "12", label: "12" },
              { value: "nan", label: "NaN" },
            ]}
            onChange={setSteps}
          />
        </>
      }
    >
      <div className="flex flex-wrap items-center gap-8">
        <StepRing aria-label="Checkout progress" steps={total} current={current} stepLabel={label} size="lg" />
        <StepRing aria-label="Onboarding" steps={total} current={current} size="md" className="[--radial-color:var(--color-success)]" />
      </div>
    </PreviewFrame>
  );
}

/* -------------------------------------------------------------------------------------------------
 * Activity rings / radial bars
 * -----------------------------------------------------------------------------------------------*/

type RingsPreset = "today" | "over" | "nothing" | "missing";

const RINGS: Record<RingsPreset, { move: number | null; exercise: number | null; stand: number | null }> = {
  today: { move: 420, exercise: 22, stand: 9 },
  over: { move: 1100, exercise: 75, stand: 13 },
  nothing: { move: 0, exercise: 0, stand: 0 },
  missing: { move: 380, exercise: null, stand: Number.NaN },
};

const RING_KEYS = [
  { keys: ["Tab"], action: "Focus the rings (one tab stop)" },
  { keys: ["↓", "↑"], action: "Next / previous ring (announced: value of goal, percent)" },
  { keys: ["Home", "End"], action: "Outermost / innermost ring" },
  { keys: ["Enter", "Space"], action: "onPointClick on the active ring" },
  { keys: ["Esc"], action: "Clear the active ring" },
];

export function ActivityRingsDemo() {
  const shared = useRingsShared();
  const { locale } = useChartsSettings();
  const [preset, setPreset] = useState<RingsPreset>("today");
  const [clicked, setClicked] = useState<string | null>(null);
  const [goals, setGoals] = useState<"3" | "6">("3");
  const r = RINGS[preset];
  const onPointClick = (point: ChartPoint) => setClicked(point.category);
  const rand = mulberry32(goals === "3" ? 3 : 6);
  const quarterly = Array.from({ length: Number(goals) }, (_, i) => ({
    label: ["Revenue", "Signups", "Retention", "NPS", "Uptime", "Tickets closed"][i] ?? `Goal ${i + 1}`,
    value: Math.round(40 + rand() * 90),
    goal: 100,
    format: { style: "unit", unit: "percent" } as const,
  }));
  return (
    <div className="grid gap-4">
      <KeyboardMap title="Activity rings" bindings={RING_KEYS} />
      <PreviewFrame
        title="Activity rings and radial bars"
        description="Concentric rings on the chart core: Tab to the chart, ↑/↓ between rings (the others dim, the legend row highlights, a tooltip sits at the ring's head). Past 100% a second lap is drawn in a deeper shade with an outlined head. The legend, summary and data table carry everything in text."
        meta="radial-bars.tsx · activity-rings.tsx"
        controls={
          <>
            <Segmented
              label="Data"
              value={preset}
              options={[
                { value: "today", label: "Today" },
                { value: "over", label: "Over goal" },
                { value: "nothing", label: "All zero" },
                { value: "missing", label: "Missing values" },
              ]}
              onChange={setPreset}
            />
            <Segmented
              label="Radial bars"
              value={goals}
              options={[
                { value: "3", label: "3 goals" },
                { value: "6", label: "6 goals" },
              ]}
              onChange={setGoals}
            />
          </>
        }
      >
        <div className="grid w-full gap-6 lg:grid-cols-2">
          <RenderProbe label="Activity rings">
            <ActivityRings
              {...shared}
              title="Today's activity"
              move={{ value: r.move, goal: 600 }}
              exercise={{ value: r.exercise, goal: 30 }}
              stand={{ value: r.stand, goal: 12 }}
              onPointClick={onPointClick}
            />
          </RenderProbe>
          <RadialBars {...shared} title="Quarterly goals" description={`Locale: ${locale}`} data={quarterly} />
        </div>
        <p role="status" className="w-full text-xs text-muted-foreground">
          {clicked ? `Opened ${clicked}` : "Press Enter on a ring to open it."}
        </p>
      </PreviewFrame>
    </div>
  );
}

/** Every radial demo, for the Charts section. */
export function RadialDemos() {
  return (
    <div className="grid gap-6">
      <RadialProgressDemo />
      <CompactRingTableDemo />
      <StorageMeterDemo />
      <StepRingDemo />
      <ActivityRingsDemo />
    </div>
  );
}
