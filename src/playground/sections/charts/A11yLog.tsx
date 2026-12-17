import { useEffect, useRef, useState, type ReactNode } from "react";

/**
 * Wraps a demo and mirrors every polite live region inside it (chart announcements, filter
 * statuses) into a visible log: what a screen reader would hear, in order, newest first.
 */
export function A11yLog({ children, label = "Announcements", max = 8 }: { children: ReactNode; label?: string; max?: number }) {
  const hostRef = useRef<HTMLDivElement>(null);
  const [log, setLog] = useState<string[]>([]);
  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    const observer = new MutationObserver((records) => {
      for (const record of records) {
        const region = (record.target instanceof Element ? record.target : record.target.parentElement)?.closest('[aria-live="polite"], [role="status"]');
        if (!region || !host.contains(region)) continue;
        const text = region.textContent?.trim();
        if (text) setLog((prev) => (prev[0] === text ? prev : [text, ...prev].slice(0, max)));
      }
    });
    observer.observe(host, { childList: true, characterData: true, subtree: true });
    return () => observer.disconnect();
  }, [max]);
  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
      <div ref={hostRef} className="min-w-0">
        {children}
      </div>
      <div className="min-w-0 text-xs">
        <h4 className="mb-1 font-semibold">{label}</h4>
        <ol className="min-h-24 space-y-1 rounded-md border border-border p-2 font-mono break-words" aria-label={`${label} so far`}>
          {log.length === 0 ? <li className="text-muted-foreground">Tab to the chart and press an arrow key.</li> : log.map((line, i) => <li key={`${i}-${line}`}>{line}</li>)}
        </ol>
      </div>
    </div>
  );
}
