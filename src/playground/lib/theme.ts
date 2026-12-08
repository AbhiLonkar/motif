import { useCallback, useEffect, useState } from "react";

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

/**
 * One shared preference for every `useTheme()` caller.
 *
 * The header toggle and the ⌘K palette both change the theme, and two independent `useState`
 * copies would drift (the toggle would keep showing the old value). Playground-only, so a small
 * module-level subscriber set is fine.
 */
const listeners = new Set<(value: ThemePreference) => void>();
function broadcast(value: ThemePreference) {
  for (const listener of listeners) listener(value);
}

/** Theme preference persisted in localStorage. index.html applies it before first paint. */
export function useTheme() {
  const [preference, setPreference] = useState<ThemePreference>(readPreference);

  useEffect(() => {
    listeners.add(setPreference);
    return () => {
      listeners.delete(setPreference);
    };
  }, []);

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

  const setShared = useCallback((value: ThemePreference) => broadcast(value), []);
  return [preference, setShared] as const;
}
