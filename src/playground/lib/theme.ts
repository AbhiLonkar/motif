import { useEffect, useState } from "react";

export type ThemePreference = "light" | "dark" | "system";

const STORAGE_KEY = "motif-theme";
const media = () => window.matchMedia("(prefers-color-scheme: dark)");

const isPreference = (v: string | null): v is ThemePreference =>
  v === "light" || v === "dark" || v === "system";

function readPreference(): ThemePreference {
  const param = new URLSearchParams(window.location.search).get("theme");
  if (isPreference(param)) return param;
  try {
    const value = localStorage.getItem(STORAGE_KEY);
    if (isPreference(value)) return value;
  } catch {
    // Storage blocked (private mode, sandboxed iframe): fall back to system.
  }
  return "system";
}

function apply(pref: ThemePreference) {
  const dark = pref === "dark" || (pref === "system" && media().matches);
  const root = document.documentElement;
  root.classList.toggle("dark", dark);
  root.style.colorScheme = dark ? "dark" : "light";
}

/** Theme preference persisted in localStorage. index.html applies it before first paint. */
export function useTheme() {
  const [preference, setPreference] = useState<ThemePreference>(readPreference);

  useEffect(() => {
    apply(preference);
    try {
      localStorage.setItem(STORAGE_KEY, preference);
    } catch {
      // Ignore: the choice just won't persist.
    }
    if (preference !== "system") return;
    const mq = media();
    const onChange = () => apply("system");
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, [preference]);

  return [preference, setPreference] as const;
}
