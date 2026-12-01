import { useEffect, useRef, useState, type ReactNode } from "react";
import { TopBarProvider, useTopBar } from "@/registry/ui/loader";
import { PreviewFrame } from "@/playground/components/PreviewFrame";
import { cn } from "@/lib/utils";
import { ToolbarButton } from "./controls";
import { variantMeta } from "./variant-meta";

/** When each of the overlapping requests finishes (ms after the click). */
const OVERLAP_MS = [700, 1600, 2800] as const;

/**
 * Buttons driving the nearest TopBarProvider. `pending` mirrors the provider's reference count
 * so the overlap behaviour can be checked: the bar only completes when it reaches 0.
 */
function TopBarControls({ title }: { title: string }) {
  const bar = useTopBar();
  const [pending, setPending] = useState(0);
  const timers = useRef<number[]>([]);

  useEffect(() => {
    const t = timers;
    return () => {
      for (const id of t.current) window.clearTimeout(id);
    };
  }, []);

  const start = () => {
    bar.start();
    setPending((n) => n + 1);
  };
  const done = () => {
    bar.done();
    setPending((n) => Math.max(0, n - 1));
  };
  const overlap = () => {
    for (const ms of OVERLAP_MS) {
      start();
      timers.current.push(window.setTimeout(done, ms));
    }
  };
  const reset = () => {
    for (const id of timers.current) window.clearTimeout(id);
    timers.current = [];
    bar.reset();
    setPending(0);
  };

  return (
    <div className="space-y-3 p-4 pt-6">
      <p className="text-sm font-medium text-card-foreground">{title}</p>
      <div className="flex flex-wrap gap-2">
        <ToolbarButton onClick={start}>start()</ToolbarButton>
        <ToolbarButton onClick={done}>done()</ToolbarButton>
        <ToolbarButton onClick={overlap}>Overlap 3 requests</ToolbarButton>
        <ToolbarButton onClick={reset}>reset()</ToolbarButton>
      </div>
      <p className="font-mono text-[11px] text-muted-foreground">
        isLoading={String(bar.isLoading)} · pending={pending}
      </p>
    </div>
  );
}

/** A positioned "page" the provider's bar is scoped to (`position="absolute"`). */
function FakePage({ className, children }: { className?: string; children: ReactNode }) {
  return (
    <div
      className={cn(
        "relative w-full max-w-lg overflow-hidden rounded-lg border border-border bg-card",
        className,
      )}
    >
      {children}
    </div>
  );
}

export function TopBarDemo() {
  const meta = variantMeta("top-bar");
  return (
    <PreviewFrame
      title={meta.title}
      description={`${meta.description} Here each provider uses position="absolute" inside a relative box, so the bar sits on the box's top edge instead of the page's.`}
      meta={meta.file}
      customize={
        <FakePage>
          <TopBarProvider
            position="absolute"
            label="Syncing"
            className="[--top-bar-color:var(--color-success)] [--top-bar-height:6px]"
          >
            <TopBarControls title="Second provider: independent counter" />
          </TopBarProvider>
        </FakePage>
      }
      customizeLabel='className="[--top-bar-color:var(--color-success)] [--top-bar-height:6px]"'
    >
      <FakePage>
        <TopBarProvider position="absolute" label="Loading page">
          <TopBarControls title="Scoped page" />
        </TopBarProvider>
      </FakePage>
    </PreviewFrame>
  );
}
