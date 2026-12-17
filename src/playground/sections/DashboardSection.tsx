import { useState } from "react";
import { PreviewFrame } from "../components/PreviewFrame";
import { Switch } from "../components/Switch";
import { SectionHeader } from "./SectionHeader";
import { AnalyticsDashboard } from "./dashboard/AnalyticsDashboard";
import { DASHBOARD_WIDGETS, type DashboardWidget } from "./dashboard/dashboard-api";
import { dashboardMeta } from "./dashboard/dashboard-meta";

export function DashboardSection() {
  const [failing, setFailing] = useState<DashboardWidget[]>([]);
  const toggle = (id: DashboardWidget) => (on: boolean) => setFailing((prev) => (on ? [...prev, id] : prev.filter((w) => w !== id)));
  return (
    <section id="dashboard" aria-labelledby="dashboard-title" className="scroll-mt-32 space-y-6">
      <SectionHeader id="dashboard-title" title={dashboardMeta.title} description={dashboardMeta.description} count={dashboardMeta.variants.length} />
      <PreviewFrame
        title="Analytics dashboard"
        description="Pick a range or a preset, toggle the comparison, and fail any widget to see it degrade on its own (Retry brings it back). The header's Slow network and Fail requests toggles apply to every widget. Hovering one traffic chart moves the other's tooltip (shared syncId)."
        meta="dashboard/AnalyticsDashboard.tsx"
        controls={
          <>
            <span className="text-xs font-medium text-muted-foreground">Fail:</span>
            {DASHBOARD_WIDGETS.map((w) => (
              <Switch key={w.id} label={w.label} checked={failing.includes(w.id)} onChange={toggle(w.id)} />
            ))}
          </>
        }
      >
        <AnalyticsDashboard failWidgets={failing} />
      </PreviewFrame>
    </section>
  );
}
