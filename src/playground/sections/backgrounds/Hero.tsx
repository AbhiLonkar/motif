import { useState, type ReactNode } from "react";
import { cn } from "@/lib/utils";
import { Button } from "@/registry/ui/button";

interface HeroProps {
  title: string;
  /** The background layer (rendered first, behind the content). */
  background: ReactNode;
  className?: string;
}

/**
 * A small hero over a background: real heading, selectable paragraph and two buttons with a
 * click counter, proving the layer never blocks clicks or text selection. `relative isolate`
 * gives the layer (`-z-10`) a stacking context above the hero's own background.
 */
export function Hero({ title, background, className }: HeroProps) {
  const [clicks, setClicks] = useState(0);
  return (
    <div
      className={cn(
        "relative isolate flex min-h-72 w-full flex-col items-center justify-center gap-4 overflow-hidden rounded-lg border border-border bg-background px-6 py-10 text-center",
        className,
      )}
    >
      {background}
      <h4 className="text-2xl font-semibold tracking-[-0.02em] text-balance sm:text-3xl">
        {title}
      </h4>
      <p className="max-w-md text-pretty text-muted-foreground">
        Select this text and click the buttons: the background layer sits behind the content and
        never takes the pointer.
      </p>
      <div className="flex flex-wrap justify-center gap-3">
        <Button onClick={() => setClicks((n) => n + 1)}>Get started</Button>
        <Button variant="outline" onClick={() => setClicks((n) => n + 1)}>
          Learn more
        </Button>
      </div>
      <p className="font-mono text-xs text-muted-foreground tabular-nums" aria-live="polite">
        Button clicks: {clicks}
      </p>
    </div>
  );
}

/** Compact block for the customized instance. */
export function MiniHero({ label, background }: { label: string; background: ReactNode }) {
  return (
    <div className="relative isolate flex min-h-44 w-full items-center justify-center overflow-hidden rounded-lg border border-border bg-background p-6">
      {background}
      <p className="text-lg font-semibold tracking-[-0.02em]">{label}</p>
    </div>
  );
}
