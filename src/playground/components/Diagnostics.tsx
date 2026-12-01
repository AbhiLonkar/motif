import { useEffect, useRef, useState } from "react";
import { Activity, X } from "lucide-react";
import { getLeakStats } from "@/playground/lib/leak-monitor";
import { usePlaygroundSettings } from "@/playground/lib/settings";
import { Switch } from "./Switch";

const REFRESH_MS = 500;
const REMOUNT_CYCLES = 10;
const REMOUNT_STEP_MS = 400;

/**
 * Floating diagnostics panel (header toggle "Diagnostics"): live listener / rAF / observer
 * counts from the leak monitor, a "Mount sections" switch, and "Remount ×10". Leak check:
 * note the counts with sections unmounted, run Remount ×10, unmount, and compare.
 */
export function Diagnostics() {
  const settings = usePlaygroundSettings();
  const output = useRef<HTMLPreElement>(null);
  const [cycling, setCycling] = useState(false);

  useEffect(() => {
    const timer = window.setInterval(() => {
      if (!output.current) return;
      const s = getLeakStats();
      const types = Object.entries(s.listenersByType)
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([type, n]) => `  ${type} ×${n}`)
        .join("\n");
      output.current.textContent =
        `listeners (window/document): ${s.listeners}\n${types}\n` +
        `pending rAF: ${s.pendingFrames}\n` +
        `ResizeObservers: ${s.resizeObservers}\n` +
        `IntersectionObservers: ${s.intersectionObservers}\n` +
        `MutationObservers: ${s.mutationObservers}`;
    }, REFRESH_MS);
    return () => window.clearInterval(timer);
  }, []);

  // Toggle mounting REMOUNT_CYCLES times (mount + unmount each), ending mounted.
  useEffect(() => {
    if (!cycling) return;
    let step = 0;
    const timer = window.setInterval(() => {
      step += 1;
      settings.set("mountSections", step % 2 === 0);
      if (step >= REMOUNT_CYCLES * 2) {
        window.clearInterval(timer);
        setCycling(false);
      }
    }, REMOUNT_STEP_MS);
    return () => window.clearInterval(timer);
    // settings.set is stable in behaviour; re-running on every settings change would restart.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cycling]);

  if (!settings.diagnostics) return null;

  return (
    <aside
      aria-label="Diagnostics"
      className="fixed end-4 bottom-4 z-50 w-72 rounded-lg border border-border bg-popover p-3 text-popover-foreground shadow-lg"
    >
      <div className="mb-2 flex items-center gap-2">
        <Activity aria-hidden className="size-4 text-primary" />
        <p className="text-sm font-semibold">Diagnostics</p>
        <button
          type="button"
          aria-label="Close diagnostics"
          onClick={() => settings.set("diagnostics", false)}
          className="ms-auto rounded-sm p-1 text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
        >
          <X aria-hidden className="size-4" />
        </button>
      </div>
      <pre
        ref={output}
        className="max-h-56 overflow-auto rounded-md bg-muted p-2 font-mono text-[11px] leading-snug whitespace-pre-wrap"
      />
      <div className="mt-3 flex flex-wrap items-center gap-3">
        <Switch
          label="Mount sections"
          checked={settings.mountSections}
          onChange={(v) => settings.set("mountSections", v)}
        />
        <button
          type="button"
          disabled={cycling}
          onClick={() => setCycling(true)}
          className="rounded-md border border-input bg-background px-2.5 py-1 text-xs font-medium text-foreground outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50"
        >
          {cycling ? "Remounting…" : `Remount ×${REMOUNT_CYCLES}`}
        </button>
      </div>
    </aside>
  );
}
