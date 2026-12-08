import { useEffect, useMemo, useRef, useState } from "react";
import { Circle, FileText, Moon, Settings, Sun, User } from "lucide-react";
import {
  Command,
  CommandEmpty,
  CommandFooter,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandLoading,
  CommandPalette,
  CommandShortcut,
  commandMeta,
  useCommandContext,
  useRecentCommands,
} from "@/registry/ui/command";
import type { RegistryVariant } from "@/registry/types";
import { KeyboardMap } from "@/playground/components/KeyboardMap";
import { PreviewFrame } from "@/playground/components/PreviewFrame";
import { RenderProbe } from "@/playground/components/RenderProbe";
import { usePlaygroundSettings } from "@/playground/lib/settings";
import { usePortalScope } from "@/playground/sections/overlays/portal-scope";
import { SectionHeader } from "./SectionHeader";
import { makeLoadUsers } from "./combobox/mock-sources";

function variantMeta(name: string): RegistryVariant {
  const found = commandMeta.variants.find((v) => v.name === name);
  if (!found) throw new Error(`command meta has no variant "${name}"`);
  return found;
}

const BINDINGS = [
  { keys: ["↑", "↓"], action: "Move the highlight (loops)" },
  { keys: ["Home", "End"], action: "First / last item" },
  { keys: ["PageUp", "PageDown"], action: "Move by a page" },
  { keys: ["Enter"], action: "Run the highlighted command" },
  { keys: ["Backspace"], action: "With an empty query, go back one page" },
  { keys: ["Esc"], action: "Go back a page; at the root, close the palette" },
  { keys: ["Mod", "K"], action: "Open and close the palette from anywhere" },
];

const VERBS = ["Open", "Close", "Deploy", "Revert", "Inspect", "Archive", "Publish", "Rename"];

/** 5,000 commands, built once outside the component so the list identity is stable. */
const MANY_COMMANDS: readonly { id: string; label: string; keywords: readonly string[] }[] =
  Array.from({ length: 5000 }, (_, index) => {
    const verb = VERBS[index % VERBS.length] ?? "Run";
    return {
      id: `cmd-${index}`,
      label: `Command ${String(index).padStart(4, "0")} — ${verb}`,
      keywords: [`c${index}`, verb.toLowerCase()],
    };
  });

/* Inline command ---------------------------------------------------------------------------------- */

function InlineDemo() {
  const meta = variantMeta("default");
  const [last, setLast] = useState<string | null>(null);
  return (
    <PreviewFrame
      title={meta.title}
      description={meta.description}
      meta="command.tsx"
      customize={
        <div className="w-full max-w-md">
          <Command className="[--command-item-height:3rem] [--command-max-height:14rem]">
            <CommandInput placeholder="Taller rows…" />
            <CommandList>
              <CommandEmpty />
              <CommandItem value="profile" icon={<User aria-hidden className="size-4" />}>
                Open profile
              </CommandItem>
              <CommandItem value="settings" icon={<Settings aria-hidden className="size-4" />}>
                Open settings
              </CommandItem>
            </CommandList>
          </Command>
        </div>
      }
      customizeLabel="[--command-item-height:3rem] [--command-max-height:14rem]"
    >
      <div className="w-full max-w-md space-y-2">
        <RenderProbe label="command">
          <Command>
            <CommandInput placeholder="Fuzzy search: try “opse”…" />
            <CommandList>
              <CommandEmpty />
              <CommandGroup heading="Account">
                <CommandItem
                  value="profile"
                  icon={<User aria-hidden className="size-4" />}
                  keywords={["account", "me"]}
                  description="Your public details"
                  shortcut="Mod+Shift+P"
                  onSelect={() => setLast("Open profile")}
                >
                  Open profile
                </CommandItem>
                <CommandItem
                  value="settings"
                  icon={<Settings aria-hidden className="size-4" />}
                  keywords={["preferences", "config"]}
                  onSelect={() => setLast("Open settings")}
                >
                  Open settings
                </CommandItem>
              </CommandGroup>
              <CommandGroup heading="Documents">
                <CommandItem
                  value="new-doc"
                  icon={<FileText aria-hidden className="size-4" />}
                  onSelect={() => setLast("New document")}
                >
                  New document
                </CommandItem>
                <CommandItem value="archived" disabled>
                  Archived documents
                </CommandItem>
              </CommandGroup>
            </CommandList>
            <CommandFooter>
              <span>
                <CommandShortcut keys="Enter" /> to run
              </span>
            </CommandFooter>
          </Command>
        </RenderProbe>
        <p className="text-xs text-muted-foreground">
          Last run: {last ?? "nothing yet"}. Empty groups disappear; disabled items stay visible
          but never run.
        </p>
      </div>
    </PreviewFrame>
  );
}

/* Palette ------------------------------------------------------------------------------------------ */

function PaletteDemo() {
  const meta = variantMeta("palette");
  const scope = usePortalScope();
  const [open, setOpen] = useState(false);
  const [last, setLast] = useState<string | null>(null);
  return (
    <PreviewFrame
      title={meta.title}
      description={meta.description}
      meta="command-palette.tsx"
    >
      <div className="w-full max-w-md space-y-2">
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="rounded-md border border-border px-3 py-2 text-sm"
        >
          Open palette
        </button>
        <p className="text-xs text-muted-foreground">
          This one uses its own trigger (<code>hotkey={"{false}"}</code>) so it doesn’t fight the
          playground’s global ⌘K. Focus returns to the button on close.
        </p>
        <p className="text-xs text-muted-foreground">Last run: {last ?? "nothing yet"}</p>
        <CommandPalette
          open={open}
          onOpenChange={setOpen}
          hotkey={false}
          label="Demo palette"
          className={scope.className}
          dir={scope.dir}
        >
          <CommandInput placeholder="Search commands…" />
          <CommandList>
            <CommandEmpty />
            <CommandItem value="light" icon={<Sun aria-hidden className="size-4" />} onSelect={() => setLast("Light")}>
              Light theme
            </CommandItem>
            <CommandItem value="dark" icon={<Moon aria-hidden className="size-4" />} onSelect={() => setLast("Dark")}>
              Dark theme
            </CommandItem>
          </CommandList>
        </CommandPalette>
      </div>
    </PreviewFrame>
  );
}

/* Nested pages -------------------------------------------------------------------------------------- */

function PagesInner({ onRun }: { onRun: (value: string) => void }) {
  const ctx = useCommandContext();
  if (ctx.currentPage === "theme") {
    return (
      <>
        <CommandItem value="theme-light" onSelect={() => onRun("theme: light")}>
          Light
        </CommandItem>
        <CommandItem value="theme-dark" onSelect={() => onRun("theme: dark")}>
          Dark
        </CommandItem>
        <CommandItem value="theme-system" onSelect={() => onRun("theme: system")}>
          System
        </CommandItem>
      </>
    );
  }
  if (ctx.currentPage === "project") {
    return (
      <>
        <CommandItem value="project-motif" onSelect={() => onRun("project: motif")}>
          motif
        </CommandItem>
        <CommandItem value="project-docs" onSelect={() => onRun("project: docs")}>
          docs-site
        </CommandItem>
      </>
    );
  }
  return (
    <>
      <CommandItem
        value="theme"
        icon={<Circle aria-hidden className="size-4" />}
        onSelect={() => ctx.pushPage({ id: "theme", label: "Theme" })}
      >
        Change theme…
      </CommandItem>
      <CommandItem
        value="project"
        icon={<FileText aria-hidden className="size-4" />}
        onSelect={() => ctx.pushPage({ id: "project", label: "Project" })}
      >
        Switch project…
      </CommandItem>
      <CommandItem value="noop" onSelect={() => onRun("noop")}>
        A plain command
      </CommandItem>
    </>
  );
}

function PagesLab() {
  const [last, setLast] = useState<string | null>(null);
  return (
    <PreviewFrame
      title="Lab: nested pages"
      description="An item can push a page: the breadcrumb appears, the query resets and the items swap. Backspace on an empty query and Escape both go back one level; Escape only closes at the root."
      meta="command.tsx (pages)"
    >
      <div className="w-full max-w-md space-y-2">
        <Command>
          <CommandInput placeholder="Try “Change theme…”" />
          <CommandList>
            <CommandEmpty />
            <PagesInner onRun={setLast} />
          </CommandList>
        </Command>
        <p className="text-xs text-muted-foreground">Last run: {last ?? "nothing yet"}</p>
      </div>
    </PreviewFrame>
  );
}

/* Async group ---------------------------------------------------------------------------------------- */

function AsyncGroup() {
  const ctx = useCommandContext();
  const { slowNetwork, failNetwork } = usePlaygroundSettings();
  const loadUsers = useMemo(
    () => makeLoadUsers({ slow: slowNetwork, fail: failNetwork }),
    [slowNetwork, failNetwork],
  );
  const [result, setResult] = useState<{
    query: string;
    people: readonly { id: string; name: string }[];
    error: boolean;
  }>({ query: "", people: [], error: false });
  const query = ctx.deferredQuery;
  // Derived, not set in the effect: a result for an older query means we are still loading.
  const status = result.error ? "error" : result.query === query ? "idle" : "loading";

  useEffect(() => {
    const controller = new AbortController();
    loadUsers(query, { signal: controller.signal, page: 0 })
      .then((loaded) => {
        if (controller.signal.aborted) return;
        setResult({ query, people: Array.isArray(loaded) ? loaded.slice(0, 6) : [], error: false });
      })
      .catch((error: unknown) => {
        // An abort is the expected outcome of typing again: not an error to show.
        if (controller.signal.aborted || (error as Error).name === "AbortError") return;
        setResult({ query, people: [], error: true });
      });
    return () => controller.abort();
  }, [query, loadUsers]);

  const people = result.people;

  if (status === "loading" && people.length === 0) return <CommandLoading rows={3} />;
  if (status === "error") {
    return (
      <CommandItem value="people-error" disabled>
        Couldn’t load people.
      </CommandItem>
    );
  }
  return (
    <CommandGroup heading="People">
      {people.map((person) => (
        <CommandItem key={person.id} value={`person-${person.id}`} icon={<User aria-hidden className="size-4" />}>
          {person.name}
        </CommandItem>
      ))}
    </CommandGroup>
  );
}

function AsyncLab() {
  return (
    <PreviewFrame
      title="Lab: async group + async onSelect"
      description="The People group queries a fake service as you type; each keystroke aborts the previous request. An async onSelect keeps the palette open with a spinner until it resolves, and shows a rejection inline."
      meta="command.tsx (loading / await)"
    >
      <div className="w-full max-w-md">
        <Command>
          <CommandInput placeholder="Search people…" />
          <CommandList>
            <CommandEmpty />
            <CommandGroup heading="Actions">
              <CommandItem
                value="deploy"
                onSelect={async () => {
                  await new Promise((resolve) => window.setTimeout(resolve, 900));
                }}
              >
                Deploy (takes 900ms)
              </CommandItem>
              <CommandItem
                value="fail"
                onSelect={async () => {
                  await new Promise((resolve) => window.setTimeout(resolve, 600));
                  throw new Error("Deploy was rejected by the server.");
                }}
              >
                Deploy that fails
              </CommandItem>
            </CommandGroup>
            <AsyncGroup />
          </CommandList>
        </Command>
      </div>
    </PreviewFrame>
  );
}

/* Perf ------------------------------------------------------------------------------------------------ */

function PerfLab() {
  const [open, setOpen] = useState(false);
  const [ms, setMs] = useState<number | null>(null);
  const [rows, setRows] = useState<number | null>(null);
  const scope = usePortalScope();
  const startRef = useRef(0);

  return (
    <PreviewFrame
      title="Lab: 5,000 commands"
      description="Scoring is memoized per query and the list virtualizes, so typing stays responsive. The readout measures the time from a keystroke to the filtered list being painted."
      meta="command.tsx (virtualizeAbove)"
    >
      <div className="w-full max-w-md space-y-2">
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="rounded-md border border-border px-3 py-2 text-sm"
        >
          Open 5,000-command palette
        </button>
        <p className="text-xs text-muted-foreground tabular-nums">
          {ms === null ? "Type to measure a filter pass." : `Last filter: ${ms.toFixed(1)}ms`}
          {rows !== null && ` · ${rows} rows in the DOM`}
        </p>
        <CommandPalette
          open={open}
          onOpenChange={setOpen}
          hotkey={false}
          label="Performance palette"
          className={scope.className}
          dir={scope.dir}
          onValueChange={() => {
            startRef.current = performance.now();
            // After paint: the filtered rows are in the DOM by the next frame.
            requestAnimationFrame(() => {
              setMs(performance.now() - startRef.current);
              const list = document.querySelector('[data-slot="command-list"]');
              setRows(list ? list.querySelectorAll('[role="option"]').length : null);
            });
          }}
        >
          <CommandInput placeholder="Search 5,000 commands…" />
          <CommandList>
            <CommandEmpty />
            {MANY_COMMANDS.map((command) => (
              <CommandItem key={command.id} value={command.id} keywords={command.keywords}>
                {command.label}
              </CommandItem>
            ))}
          </CommandList>
        </CommandPalette>
      </div>
    </PreviewFrame>
  );
}

/* Recents ------------------------------------------------------------------------------------------------ */

function RecentsLab() {
  const { recents, push, clear } = useRecentCommands({ storageKey: "motif-command-demo" });
  return (
    <PreviewFrame
      title="Lab: recents (localStorage)"
      description="Recently run commands are kept in localStorage, capped and de-duplicated. Every storage access is wrapped, so a private window or blocked site data simply means nothing is remembered."
      meta="command-palette.tsx (useRecentCommands)"
    >
      <div className="w-full max-w-md space-y-2">
        <Command>
          <CommandInput placeholder="Run something…" />
          <CommandList>
            <CommandEmpty />
            {recents.length > 0 && (
              <CommandGroup heading="Recent">
                {recents.map((value) => (
                  <CommandItem key={`recent-${value}`} value={`recent-${value}`} forceMount>
                    {value}
                  </CommandItem>
                ))}
              </CommandGroup>
            )}
            <CommandGroup heading="All">
              {["Deploy", "Revert", "Inspect", "Archive"].map((label) => (
                <CommandItem key={label} value={label} onSelect={() => push(label)}>
                  {label}
                </CommandItem>
              ))}
            </CommandGroup>
          </CommandList>
        </Command>
        <button
          type="button"
          onClick={clear}
          className="rounded-md border border-border px-2 py-1 text-xs"
        >
          Clear recents
        </button>
      </div>
    </PreviewFrame>
  );
}

/* Section ----------------------------------------------------------------------------------------------- */

export function CommandSection() {
  return (
    <section className="space-y-6">
      <SectionHeader
        id="command"
        title={commandMeta.title}
        description={commandMeta.description}
        count={commandMeta.variants.length}
      />
      <KeyboardMap
        title="Command"
        source="https://www.w3.org/WAI/ARIA/apg/patterns/combobox/"
        bindings={BINDINGS}
      />
      <div className="rounded-xl border border-dashed border-border bg-muted/40 p-4 text-sm">
        <p>
          The playground’s own <strong>⌘K</strong> palette is mounted globally: press it anywhere
          to jump to a section or flip a test toggle. Its shortcuts (
          <code>Mod+Shift+M</code>, <code>Mod+Shift+R</code>, <code>Mod+Shift+O</code>) are
          registered at app level, so they work while the palette is closed.
        </p>
      </div>
      <InlineDemo />
      <PaletteDemo />
      <PagesLab />
      <AsyncLab />
      <PerfLab />
      <RecentsLab />
    </section>
  );
}
