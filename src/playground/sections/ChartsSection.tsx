import { barMeta } from "@/registry/ui/chart/bar";
import { lineMeta } from "@/registry/ui/chart/line";
import { areaMeta } from "@/registry/ui/chart/area";
import { KeyboardMap } from "../components/KeyboardMap";
import { SectionHeader } from "./SectionHeader";
import { ChartsSettingsProvider } from "./charts/chart-settings";
import {
  DivergingBarDemo,
  DrillDownDemo,
  ManyCategoriesDemo,
  MonthlyBarDemo,
  RaceBarDemo,
  RankedBarDemo,
  SeriesSwitcherDemo,
  TargetBarDemo,
} from "./charts/BarChartsDemo";
import {
  AreaDemo,
  BrushLineDemo,
  ComparisonLineDemo,
  ForecastLineDemo,
  RealtimeLineDemo,
  SyncedLinesDemo,
  ThresholdLineDemo,
  TrendLineDemo,
} from "./charts/LineChartsDemo";
import { ChartA11yLab, ChartColorLab, ChartPerfDemo, ChartStatesDemo } from "./charts/ChartLabs";
import { chartsMetas } from "./charts/charts-metas";

export function ChartsSection() {
  return (
    <section id="charts" aria-labelledby="charts-title" className="scroll-mt-32 space-y-6">
      <SectionHeader
        id="charts-title"
        title="Charts"
        description={`${barMeta.description} ${lineMeta.description} ${areaMeta.description}`}
        count={chartsMetas.reduce((n, m) => n + m.variants.length, 0)}
      />
      <ChartKeyboardMap />
      <ChartsSettingsProvider>
        <div className="space-y-6">
          <ChartA11yLab />
          <MonthlyBarDemo />
          <RankedBarDemo />
          <DivergingBarDemo />
          <TargetBarDemo />
          <SeriesSwitcherDemo />
          <RaceBarDemo />
          <ManyCategoriesDemo />
          <DrillDownDemo />
          <TrendLineDemo />
          <ComparisonLineDemo />
          <ForecastLineDemo />
          <ThresholdLineDemo />
          <BrushLineDemo />
          <RealtimeLineDemo />
          <SyncedLinesDemo />
          <AreaDemo />
          <ChartStatesDemo />
          <ChartColorLab />
          <ChartPerfDemo />
        </div>
      </ChartsSettingsProvider>
    </section>
  );
}

function ChartKeyboardMap() {
  return (
    <KeyboardMap
      title="Chart keyboard"
      bindings={[
        { keys: ["Tab"], action: "Focus the chart (one tab stop), then the legend buttons" },
        { keys: ["←", "→"], action: "Previous / next category (↑ / ↓ for horizontal bars); flipped when the axis is mirrored in RTL" },
        { keys: ["↑", "↓"], action: "Switch series (← / → for horizontal bars)" },
        { keys: ["Home", "End"], action: "First / last category" },
        { keys: ["Enter", "Space"], action: "Activate the point (drill-down)" },
        { keys: ["Esc"], action: "Clear the active point (only then; otherwise it reaches the dialog / page)" },
        { keys: ["PageUp", "PageDown"], action: "Brush handles: move by a tenth (they are sliders)" },
      ]}
    />
  );
}