import { createContext, useContext, useMemo, useState, type ReactNode } from "react";
import { LocaleProvider } from "@/lib/locale";
import type { ChartTableMode } from "@/lib/chart-core";
import {
  Table,
  TableBody,
  TableCaption,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/registry/ui/table";
import { Segmented } from "../../components/Segmented";
import { Switch } from "../../components/Switch";

/**
 * Section-wide chart settings: locale, currency and time zone (through LocaleProvider, so the
 * charts take them from context with no prop changes), the table fallback mode, a visible
 * summary and fill patterns.
 */
export interface ChartsSettings {
  locale: string;
  currency: string;
  timeZone: string;
  table: ChartTableMode;
  showSummary: boolean;
  patterns: boolean;
}

const DEFAULTS: ChartsSettings = {
  locale: "en-US",
  currency: "USD",
  timeZone: "UTC",
  table: "toggle",
  showSummary: false,
  patterns: false,
};

const Context = createContext<ChartsSettings>(DEFAULTS);

export function useChartsSettings() {
  return useContext(Context);
}

/** The `table` family's primitives, passed to every chart's data-table fallback. */
export const tableComponents = { Table, TableHeader, TableBody, TableRow, TableHead, TableCell, TableCaption };

export function currencyFormat(currency: string, compact = false): Intl.NumberFormatOptions {
  return {
    style: "currency",
    currency,
    maximumFractionDigits: 0,
    ...(compact ? { notation: "compact" } : {}),
  };
}

export function ChartsSettingsProvider({ children }: { children: ReactNode }) {
  const [settings, setSettings] = useState(DEFAULTS);
  const set = <K extends keyof ChartsSettings>(key: K) => (value: ChartsSettings[K]) =>
    setSettings((prev) => ({ ...prev, [key]: value }));
  const value = useMemo(() => settings, [settings]);
  return (
    <Context value={value}>
      <div
        role="group"
        aria-label="Chart settings for this section"
        className="sticky top-16 z-(--z-sticky) flex flex-wrap items-center gap-3 rounded-xl border border-border bg-background/95 p-3 text-sm backdrop-blur"
      >
        <Segmented
          label="Locale"
          value={settings.locale}
          options={[
            { value: "en-US", label: "en-US" },
            { value: "de-DE", label: "de-DE" },
            { value: "ar-EG", label: "ar-EG" },
            { value: "ja-JP", label: "ja-JP" },
          ]}
          onChange={set("locale")}
        />
        <Segmented
          label="Currency"
          value={settings.currency}
          options={[
            { value: "USD", label: "USD" },
            { value: "EUR", label: "EUR" },
            { value: "JPY", label: "JPY" },
          ]}
          onChange={set("currency")}
        />
        <Segmented
          label="Time zone"
          value={settings.timeZone}
          options={[
            { value: "UTC", label: "UTC" },
            { value: "America/Sao_Paulo", label: "São Paulo" },
            { value: "Asia/Kolkata", label: "Kolkata" },
            { value: "Pacific/Apia", label: "Apia" },
          ]}
          onChange={set("timeZone")}
        />
        <Segmented
          label="Data table"
          value={settings.table}
          options={[
            { value: "toggle", label: "Toggle" },
            { value: "visible", label: "Visible" },
            { value: "hidden", label: "SR only" },
          ]}
          onChange={set("table")}
        />
        <Switch label="Show summary" checked={settings.showSummary} onChange={set("showSummary")} />
        <Switch label="Patterns" checked={settings.patterns} onChange={set("patterns")} />
      </div>
      <LocaleProvider locale={settings.locale} timeZone={settings.timeZone}>
        {children}
      </LocaleProvider>
    </Context>
  );
}

/** The props every playground chart shares from the settings. */
export function useSharedChartProps() {
  const s = useChartsSettings();
  return {
    table: s.table,
    showSummary: s.showSummary,
    patterns: s.patterns,
    tableComponents,
  } as const;
}
