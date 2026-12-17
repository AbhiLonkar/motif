import { barMeta } from "@/registry/ui/chart/bar";
import { lineMeta } from "@/registry/ui/chart/line";
import { areaMeta } from "@/registry/ui/chart/area";
import { pieMeta } from "@/registry/ui/chart/pie";
import { radialMeta } from "@/registry/ui/chart/radial";
import { heatmapMeta } from "@/registry/ui/chart/heatmap";
import { sparklineMeta } from "@/registry/ui/chart/sparkline";
import { statMeta } from "@/registry/ui/stat";

/** The chart families shown in the one Charts section (KPI stats included). */
export const chartsMetas = [barMeta, lineMeta, areaMeta, pieMeta, radialMeta, heatmapMeta, sparklineMeta, statMeta];
