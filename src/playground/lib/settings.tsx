import { createContext, useContext, useMemo, useState, type ReactNode } from "react";

export interface PlaygroundSettings {
  /** Wrap every preview in `.theme-test` (different primary, radius 0, heavier borders). */
  themeOverride: boolean;
  /** Mock loads (useMockRequest / useSimulatedImageSrc) take SLOW_NETWORK_MS longer. */
  slowNetwork: boolean;
  /** Mock loads reject and simulated images point at a broken URL. */
  failNetwork: boolean;
}

interface SettingsContextValue extends PlaygroundSettings {
  set: <K extends keyof PlaygroundSettings>(key: K, value: PlaygroundSettings[K]) => void;
}

const SettingsContext = createContext<SettingsContextValue | null>(null);

export function PlaygroundSettingsProvider({ children }: { children: ReactNode }) {
  const [settings, setSettings] = useState<PlaygroundSettings>({
    themeOverride: false,
    slowNetwork: false,
    failNetwork: false,
  });

  const value = useMemo<SettingsContextValue>(
    () => ({
      ...settings,
      set: (key, next) => setSettings((prev) => ({ ...prev, [key]: next })),
    }),
    [settings],
  );

  return <SettingsContext value={value}>{children}</SettingsContext>;
}

export function usePlaygroundSettings() {
  const ctx = useContext(SettingsContext);
  if (!ctx) throw new Error("usePlaygroundSettings must be used inside PlaygroundSettingsProvider");
  return ctx;
}
