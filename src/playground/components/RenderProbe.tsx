import { Profiler, useEffect, useRef, type ReactNode } from "react";
import { cn } from "@/lib/utils";

/** How often the badge text refreshes (it never triggers a React render). */
const REFRESH_MS = 250;

interface RenderProbeProps {
  /** Shown in the badge, e.g. "Spotlight". */
  label?: string;
  children: ReactNode;
  className?: string;
}

/**
 * Counts React commits of its subtree with <Profiler> and shows them in a small badge.
 * The badge is updated by writing textContent from a timer, so the probe itself never
 * re-renders. Use it to prove "no re-render per frame / pointer move": move the pointer or let
 * the animation run, and the number must stay still.
 */
export function RenderProbe({ label = "renders", children, className }: RenderProbeProps) {
  const count = useRef(0);
  const badge = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    let shown = -1;
    const timer = window.setInterval(() => {
      if (!badge.current || shown === count.current) return;
      shown = count.current;
      badge.current.textContent = `${label}: ${shown}`;
    }, REFRESH_MS);
    return () => window.clearInterval(timer);
  }, [label]);

  return (
    <>
      <Profiler
        id={label}
        onRender={() => {
          count.current += 1;
        }}
      >
        {children}
      </Profiler>
      <span
        ref={badge}
        aria-hidden
        title="React commits of this demo (should not grow on pointer move or per frame)"
        className={cn(
          "pointer-events-none rounded-sm bg-muted px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground tabular-nums",
          className,
        )}
      >
        {label}: 0
      </span>
    </>
  );
}
