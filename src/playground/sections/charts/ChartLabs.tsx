import { useEffect, useMemo, useRef, useState } from "react";
import { BarChart } from "@/registry/ui/chart/bar";
import { LineChart } from "@/registry/ui/chart/line";
import type { ChartConfig, ChartStatus } from "@/lib/chart-core";
import { downsampleRows } from "@/lib/chart-data";
import { PreviewFrame } from "../../components/PreviewFrame";
import { RenderProbe } from "../../components/RenderProbe";
import { Segmented } from "../../components/Segmented";
import { Switch } from "../../components/Switch";
import { useMockRequest } from "../../lib/mock";
import { checkPalette, parseOklch, readTokenBlock, type Oklch, type PaletteReport } from "../../lib/color-science";
import globalsCss from "@/styles/globals.css?raw";
import { currencyFormat, useChartsSettings, useSharedChartProps } from "./chart-settings";
import { allZero, empty, monthly, sensor, singlePoint, withNulls } from "./datasets";

/* -------------------------------------------------------------------------------------------------
 * States (uses the header's Slow network / Fail requests toggles)
 * -----------------------------------------------------------------------------------------------*/

export function ChartStatesDemo() {
  const shared = useSharedChartProps();
  const { currency } = useChartsSettings();
  const request = useMockRequest(() => monthly);
  const [refetching, setRefetching] = useState(false);
  const [dataset, setDataset] = useState<"monthly" | "nulls" | "single" | "zero" | "empty">("monthly");
  const config = useMemo<ChartConfig>(
    () => ({ revenue: { label: "Revenue", format: currencyFormat(currency) }, expenses: { label: "Expenses", format: currencyFormat(currency) } }),
    [currency],
  );
  const data =
    dataset === "monthly" ? request.data : dataset === "nulls" ? withNulls : dataset === "single" ? singlePoint : dataset === "zero" ? allZero : empty;
  const status: ChartStatus = request.status === "loading" ? "loading" : request.status === "error" ? "error" : refetching ? "refetching" : "ready";

  useEffect(() => {
    if (!refetching) return;
    const timer = setTimeout(() => setRefetching(false), 2500);
    return () => clearTimeout(timer);
  }, [refetching]);

  return (
    <PreviewFrame
      title="States and data hygiene"
      description="Loading (a chart-shaped skeleton), error with Retry (turn on Fail requests in the header), empty with an action, refetching (data kept, thin progress bar, aria-busy), plus nulls, a single point and all-zero data."
      meta="chart-core.tsx · ChartContainer"
      controls={
        <>
          <Segmented
            label="Data"
            value={dataset}
            options={[
              { value: "monthly", label: "Monthly (request)" },
              { value: "nulls", label: "Nulls" },
              { value: "single", label: "Single" },
              { value: "zero", label: "All zero" },
              { value: "empty", label: "Empty" },
            ]}
            onChange={setDataset}
          />
          <button
            type="button"
            onClick={() => setRefetching(true)}
            className="inline-flex h-8 items-center rounded-md border border-border px-3 text-xs font-medium focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
          >
            Refetch
          </button>
          <button
            type="button"
            onClick={request.retry}
            className="inline-flex h-8 items-center rounded-md border border-border px-3 text-xs font-medium focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
          >
            Reload
          </button>
        </>
      }
    >
      <div className="grid gap-6 md:grid-cols-2">
        <BarChart
          {...shared}
          title="Revenue (bars)"
          config={config}
          data={data}
          status={dataset === "monthly" ? status : "ready"}
          onRetry={request.retry}
          emptyAction={
            <button type="button" onClick={() => setDataset("monthly")} className="text-xs font-medium text-primary underline underline-offset-4">
              Show the last 12 months
            </button>
          }
        />
        <LineChart
          {...shared}
          title="Revenue (line)"
          config={config}
          data={data}
          status={dataset === "monthly" ? status : "ready"}
          onRetry={request.retry}
          showSummary
        />
      </div>
    </PreviewFrame>
  );
}

/* -------------------------------------------------------------------------------------------------
 * Accessibility lab: the live region log and the summary
 * -----------------------------------------------------------------------------------------------*/

export function ChartA11yLab() {
  const shared = useSharedChartProps();
  const { currency } = useChartsSettings();
  const [log, setLog] = useState<string[]>([]);
  const [clicked, setClicked] = useState<string | null>(null);
  const hostRef = useRef<HTMLDivElement>(null);
  const config = useMemo<ChartConfig>(
    () => ({ revenue: { label: "Revenue", format: currencyFormat(currency) }, expenses: { label: "Expenses", format: currencyFormat(currency) } }),
    [currency],
  );

  // Mirror the chart's polite live region into a visible log (what a screen reader would hear).
  useEffect(() => {
    const region = hostRef.current?.querySelector('[data-slot="chart-live"]');
    if (!region) return;
    const observer = new MutationObserver(() => {
      const text = region.textContent?.trim();
      if (text) setLog((prev) => [text, ...prev].slice(0, 12));
    });
    observer.observe(region, { childList: true, characterData: true, subtree: true });
    return () => observer.disconnect();
  }, []);

  return (
    <PreviewFrame
      title="Accessibility lab"
      description="Tab to the chart: ←/→ move between months, ↑/↓ switch series, Home/End jump, Esc clears, Enter “opens” the point. Announcements are debounced, so holding an arrow announces where you stop."
      meta="chart-core.tsx · accessibility layer"
    >
      <div className="grid gap-6 lg:grid-cols-[2fr_1fr]">
        <div ref={hostRef}>
          <BarChart
            {...shared}
            title="Revenue and expenses"
            description="2026, by month"
            config={config}
            data={monthly}
            seriesKeys={["revenue", "expenses"]}
            showSummary
            onPointClick={(p) => setClicked(`${p.category}: ${p.seriesKey}`)}
          />
        </div>
        <div className="space-y-3 text-xs">
          <div>
            <h4 className="mb-1 font-semibold">Live region log</h4>
            <ol className="min-h-32 space-y-1 rounded-md border border-border p-2 font-mono" aria-label="Announcements so far">
              {log.length === 0 ? <li className="text-muted-foreground">Focus the chart and press an arrow key.</li> : log.map((l, i) => <li key={i}>{l}</li>)}
            </ol>
          </div>
          <p>
            Last Enter / click: <span className="font-mono">{clicked ?? "none"}</span>
          </p>
        </div>
      </div>
    </PreviewFrame>
  );
}

/* -------------------------------------------------------------------------------------------------
 * Colour lab: swatches, contrast and CVD separation from the live tokens in globals.css
 * -----------------------------------------------------------------------------------------------*/

const SCOPES = [
  { id: "light", label: "Light", selectors: [":root"] },
  { id: "dark", label: "Dark", selectors: [":root", ".dark"] },
  { id: "override", label: "Theme override (light)", selectors: [":root", ".theme-test"] },
  { id: "override-dark", label: "Theme override (dark)", selectors: [":root", ".dark", ".theme-test", ".theme-test:where(.dark)"] },
] as const;

function tokensFor(selectors: readonly string[]) {
  const merged: Record<string, string> = {};
  for (const selector of selectors) Object.assign(merged, readTokenBlock(globalsCss, selector));
  return merged;
}

export function ChartColorLab() {
  const [scope, setScope] = useState<(typeof SCOPES)[number]["id"]>("light");
  const active = SCOPES.find((s) => s.id === scope) ?? SCOPES[0];
  const tokens = useMemo(() => tokensFor(active.selectors), [active]);
  const mode = scope.includes("dark") ? "dark" : "light";
  const report: PaletteReport | null = useMemo(() => {
    const colors = Array.from({ length: 8 }, (_, i) => parseOklch(tokens[`--chart-${i + 1}`] ?? ""));
    const surface = parseOklch(tokens["--background"] ?? "");
    if (!surface || colors.some((c) => !c)) return null;
    return checkPalette(colors as Oklch[], surface, { mode });
  }, [tokens, mode]);
  const pairName = (pair: { i: number; j: number }) => `--chart-${pair.i + 1} / --chart-${pair.j + 1}`;
  return (
    <PreviewFrame
      title="Colour lab"
      description="The eight series tokens read from globals.css, with non-text contrast against the background and the worst adjacent-pair ΔE under protanopia, deuteranopia and tritanopia (Machado 2009, OKLab ×100). Same maths as npm run check:chart-palette."
      meta="globals.css · --chart-1…8"
      controls={
        <Segmented label="Scope" value={scope} options={SCOPES.map((s) => ({ value: s.id, label: s.label }))} onChange={setScope} />
      }
    >
      <div className="space-y-4 text-xs">
        {!report ? (
          <p>Could not read the tokens from globals.css.</p>
        ) : (
          <>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {report.colors.map((c, i) => (
            <div key={i} className="flex items-center gap-2 rounded-md border border-border p-2">
              <span aria-hidden className="size-8 shrink-0 rounded-sm border border-border" style={{ background: c.hex }} />
              <span className="min-w-0">
                <span className="block font-medium">--chart-{i + 1}</span>
                <span className="block font-mono text-muted-foreground">{c.hex}</span>
                <span className="block tabular-nums">{c.contrast.toFixed(2)}:1</span>
              </span>
            </div>
          ))}
        </div>
        <table className="w-full max-w-xl text-start">
          <caption className="sr-only">Palette checks</caption>
          <tbody>
            <tr className="border-b border-border">
              <th scope="row" className="py-1 pe-4 text-start font-medium">Worst contrast</th>
              <td className="tabular-nums">{report.worstContrast.toFixed(2)}:1 (target ≥ 3:1)</td>
            </tr>
            <tr className="border-b border-border">
              <th scope="row" className="py-1 pe-4 text-start font-medium">Worst adjacent CVD ΔE</th>
              <td className="tabular-nums">
                {report.worstCvd.cvd.toFixed(1)} at {pairName(report.worstCvd)} (target ≥ 8, floor 6)
              </td>
            </tr>
            <tr className="border-b border-border">
              <th scope="row" className="py-1 pe-4 text-start font-medium">Worst normal-vision ΔE</th>
              <td className="tabular-nums">
                {report.worstNormal.normal.toFixed(1)} at {pairName(report.worstNormal)} (floor 15)
              </td>
            </tr>
            <tr>
              <th scope="row" className="py-1 pe-4 text-start font-medium">Result</th>
              <td>
                {report.pass ? "Pass" : "Fail"}
                {report.failures.length > 0 && `: ${report.failures.join("; ")}`}
                {report.warnings.length > 0 && ` (warnings: ${report.warnings.join("; ")})`}
              </td>
            </tr>
          </tbody>
        </table>
          </>
        )}
      </div>
    </PreviewFrame>
  );
}

/* -------------------------------------------------------------------------------------------------
 * Performance
 * -----------------------------------------------------------------------------------------------*/

export function ChartPerfDemo() {
  const shared = useSharedChartProps();
  const [mode, setMode] = useState<"lttb" | "raw">("lttb");
  const [many, setMany] = useState(false);
  const config = useMemo<ChartConfig>(() => ({ temperature: { label: "Temperature", format: { style: "unit", unit: "celsius", maximumFractionDigits: 1 } } }), []);
  const timing = useMemo(() => {
    const t0 = performance.now();
    downsampleRows(sensor, { keys: ["temperature"], threshold: 1000, xKey: "t" });
    return performance.now() - t0;
  }, []);
  return (
    <PreviewFrame
      title="Performance"
      description={`10,000 sensor readings (30 s apart, with a dropout gap). LTTB to 1,000 points took ${timing.toFixed(1)} ms here; the gap and the spikes survive. Raw draws all 10,000 points (no animation above the threshold). “10 charts” mounts ten more to check the page stays responsive.`}
      meta="chart-data.ts · lttb"
      controls={
        <>
          <Segmented
            label="Points"
            value={mode}
            options={[
              { value: "lttb", label: "LTTB 1,000" },
              { value: "raw", label: "Raw 10,000" },
            ]}
            onChange={setMode}
          />
          <Switch label="10 charts" checked={many} onChange={setMany} />
        </>
      }
    >
      <RenderProbe label="Sensor">
        <LineChart
          {...shared}
          title="Sensor temperature"
          config={config}
          data={sensor}
          categoryKey="t"
          xType="time"
          dots="none"
          downsample={mode === "lttb" ? 1000 : false}
          table="none"
        />
      </RenderProbe>
      {many && (
        <div className="mt-6 grid gap-4 sm:grid-cols-2">
          {Array.from({ length: 10 }, (_, i) => (
            <LineChart
              key={i}
              {...shared}
              title={`Sensor copy ${i + 1}`}
              config={config}
              data={sensor}
              categoryKey="t"
              xType="time"
              dots="none"
              aspectRatio={2}
              table="none"
              actions={false}
            />
          ))}
        </div>
      )}
    </PreviewFrame>
  );
}
