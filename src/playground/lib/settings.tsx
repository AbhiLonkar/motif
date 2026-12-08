import { createContext, useContext, useMemo, useState, type ReactNode } from "react";

export interface PlaygroundSettings {
  /** Wrap every preview in `.theme-test` (different primary, radius 0, heavier borders). */
  themeOverride: boolean;
  /** Mock loads (useMockRequest / useSimulatedImageSrc) take SLOW_NETWORK_MS longer. */
  slowNetwork: boolean;
  /** Mock loads reject and simulated images point at a broken URL. */
  failNetwork: boolean;
  /** Render every preview with dir="rtl". */
  rtl: boolean;
  /** Render the stress-test section (many skeletons, loaders and split-text headings). */
  stressTest: boolean;
  /** Show the floating diagnostics panel (leak counters, remount controls). */
  diagnostics: boolean;
  /** Mount the family sections (unmount to check for leaked listeners / observers / rAF). */
  mountSections: boolean;
  /** Force the reduced-motion path in every component via `<MotionConfig reducedMotion>`. */
  reducedMotion: boolean;
}

interface SettingsContextValue extends PlaygroundSettings {
  set: <K extends keyof PlaygroundSettings>(key: K, value: PlaygroundSettings[K]) => void;
}

const SettingsContext = createContext<SettingsContextValue | null>(null);

/** URL param names that set a toggle's initial value, e.g. `?rtl=1&themeOverride=1`. */
const URL_PARAMS: Record<keyof PlaygroundSettings, string> = {
  themeOverride: "themeOverride",
  slowNetwork: "slow",
  failNetwork: "fail",
  rtl: "rtl",
  stressTest: "stress",
  diagnostics: "diag",
  mountSections: "mount",
  reducedMotion: "reducedMotion",
};

function initialSettings(): PlaygroundSettings {
  const params = new URLSearchParams(window.location.search);
  const flag = (key: keyof PlaygroundSettings) => params.get(URL_PARAMS[key]) === "1";
  return {
    themeOverride: flag("themeOverride"),
    slowNetwork: flag("slowNetwork"),
    failNetwork: flag("failNetwork"),
    rtl: flag("rtl"),
    stressTest: flag("stressTest"),
    diagnostics: flag("diagnostics"),
    reducedMotion: flag("reducedMotion"),
    // Mounted unless explicitly ?mount=0.
    mountSections: params.get(URL_PARAMS.mountSections) !== "0",
  };
}

export function PlaygroundSettingsProvider({ children }: { children: ReactNode }) {
  const [settings, setSettings] = useState<PlaygroundSettings>(initialSettings);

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
