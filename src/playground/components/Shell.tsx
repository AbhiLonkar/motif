import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import { usePlaygroundSettings } from "@/playground/lib/settings";
import { Switch } from "./Switch";
import { ThemeToggle } from "./ThemeToggle";

export interface NavItem {
  id: string;
  title: string;
  count: number;
}

interface ShellProps {
  nav: NavItem[];
  activeId: string;
  reducedMotion: boolean;
  onReducedMotionChange: (value: boolean) => void;
  children: ReactNode;
}

export function Shell({
  nav,
  activeId,
  reducedMotion,
  onReducedMotionChange,
  children,
}: ShellProps) {
  const settings = usePlaygroundSettings();
  return (
    <div className="playground min-h-dvh bg-background text-foreground">
      <a
        href="#main"
        className="sr-only z-50 rounded-md bg-primary px-3 py-2 text-primary-foreground focus:not-sr-only focus:fixed focus:top-3 focus:left-3"
      >
        Skip to content
      </a>

      <header className="sticky top-0 z-40 border-b border-border bg-background/80 backdrop-blur-md">
        <div className="mx-auto flex h-14 max-w-7xl items-center gap-4 px-4 sm:px-6">
          <a
            href="#"
            className="flex items-center gap-2.5 rounded-md outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <span
              aria-hidden
              className="grid size-7 place-items-center rounded-md bg-primary text-primary-foreground"
            >
              <svg
                viewBox="0 0 32 32"
                className="size-4"
                fill="none"
                stroke="currentColor"
                strokeWidth={3.5}
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M7 23V9l9 8 9-8v14" />
              </svg>
            </span>
            <span className="text-xl font-semibold tracking-[-0.03em]">Motif</span>
            <span className="hidden rounded-full border border-border px-2 py-0.5 text-[11px] font-medium text-muted-foreground sm:inline">
              playground
            </span>
          </a>

          <div className="ml-auto flex items-center gap-4">
            <ThemeToggle />
          </div>
        </div>
        <div
          role="group"
          aria-label="Test conditions"
          className="mx-auto flex max-w-7xl flex-wrap items-center gap-x-5 gap-y-2 border-t border-border/60 px-4 py-2 sm:px-6"
        >
          <Switch label="Reduce motion" checked={reducedMotion} onChange={onReducedMotionChange} />
          <Switch
            label="Theme override"
            checked={settings.themeOverride}
            onChange={(v) => settings.set("themeOverride", v)}
          />
          <Switch
            label="Slow network (+2s)"
            checked={settings.slowNetwork}
            onChange={(v) => settings.set("slowNetwork", v)}
          />
          <Switch
            label="Fail requests"
            checked={settings.failNetwork}
            onChange={(v) => settings.set("failNetwork", v)}
          />
          <Switch label="RTL" checked={settings.rtl} onChange={(v) => settings.set("rtl", v)} />
          <Switch
            label="Stress test"
            checked={settings.stressTest}
            onChange={(v) => settings.set("stressTest", v)}
          />
          <Switch
            label="Diagnostics"
            checked={settings.diagnostics}
            onChange={(v) => settings.set("diagnostics", v)}
          />
        </div>
      </header>

      <div className="mx-auto flex max-w-7xl flex-col gap-6 px-4 py-6 sm:px-6 lg:flex-row lg:gap-10 lg:py-10">
        <nav
          aria-label="Component families"
          className="lg:sticky lg:top-32 lg:w-52 lg:shrink-0 lg:self-start"
        >
          <p className="mb-2 hidden text-xs font-medium tracking-wide text-muted-foreground uppercase lg:block">
            Components
          </p>
          <ul className="flex gap-1 overflow-x-auto lg:flex-col">
            {nav.map((item) => (
              <li key={item.id}>
                <a
                  href={`#${item.id}`}
                  aria-current={item.id === activeId ? "true" : undefined}
                  className={cn(
                    "flex items-center justify-between gap-3 rounded-md px-3 py-1.5 text-sm text-muted-foreground transition-colors duration-motion-fast",
                    "outline-none hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring",
                    item.id === activeId &&
                      "bg-accent text-accent-foreground hover:bg-accent hover:text-accent-foreground",
                  )}
                >
                  {item.title}
                  <span className="text-xs tabular-nums opacity-70">{item.count}</span>
                </a>
              </li>
            ))}
          </ul>
        </nav>

        <main id="main" className="min-w-0 flex-1">
          {children}
        </main>
      </div>
    </div>
  );
}
