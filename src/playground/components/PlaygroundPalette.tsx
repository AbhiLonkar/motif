import { useCallback, useMemo, type ReactNode } from "react";
import {
  Contrast,
  Eye,
  Hash,
  Languages,
  Moon,
  Palette,
  Sun,
  WifiOff,
  Zap,
  ZapOff,
} from "lucide-react";
import {
  CommandEmpty,
  CommandFooter,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandPalette,
  CommandShortcut,
  useCommandShortcuts,
  useRecentCommands,
} from "@/registry/ui/command";
import { families } from "@/playground/families";
import { usePlaygroundSettings, type PlaygroundSettings } from "@/playground/lib/settings";
import { useTheme } from "@/playground/lib/theme";
import { usePortalScope } from "@/playground/sections/overlays/portal-scope";

/** Hints shown on the rows; the bindings themselves live in `useCommandShortcuts` below. */
const SHORTCUT_HINTS: Partial<Record<keyof PlaygroundSettings, string>> = {
  reducedMotion: "Mod+Shift+M",
  rtl: "Mod+Shift+R",
  themeOverride: "Mod+Shift+O",
};

/** Toggles the palette can flip, so one item definition covers all of them. */
const TOGGLES: readonly {
  key: keyof PlaygroundSettings;
  label: string;
  icon: ReactNode;
  keywords: readonly string[];
}[] = [
  {
    key: "themeOverride",
    label: "Theme override",
    icon: <Palette aria-hidden className="size-4" />,
    keywords: ["theme-test", "orange", "radius", "tokens"],
  },
  {
    key: "reducedMotion",
    label: "Reduce motion",
    icon: <ZapOff aria-hidden className="size-4" />,
    keywords: ["animation", "prefers-reduced-motion", "a11y"],
  },
  {
    key: "rtl",
    label: "RTL",
    icon: <Languages aria-hidden className="size-4" />,
    keywords: ["right to left", "direction", "arabic", "hebrew"],
  },
  {
    key: "slowNetwork",
    label: "Slow network",
    icon: <Zap aria-hidden className="size-4" />,
    keywords: ["latency", "loading", "skeleton"],
  },
  {
    key: "failNetwork",
    label: "Fail requests",
    icon: <WifiOff aria-hidden className="size-4" />,
    keywords: ["error", "retry", "reject"],
  },
  {
    key: "diagnostics",
    label: "Diagnostics panel",
    icon: <Eye aria-hidden className="size-4" />,
    keywords: ["leaks", "listeners", "observers", "raf"],
  },
];

/**
 * The playground's own ⌘K palette: jump to a family, flip any test toggle, change the theme.
 *
 * Mounted once next to the Toaster, so the hotkey works from anywhere on the page. It is also
 * the integration test for Command + CommandPalette: recents, groups, shortcuts and async-free
 * instant filtering over every registered item.
 */
export function PlaygroundPalette() {
  const scope = usePortalScope();
  const settings = usePlaygroundSettings();
  const { set } = settings;
  const [, setTheme] = useTheme();
  const { recents, push, clear } = useRecentCommands({ storageKey: "motif-playground-recents" });

  const jump = useCallback((id: string) => {
    document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, []);

  // Shortcuts that must fire while the palette is CLOSED are registered here, not on the items
  // (items are unmounted while closed, so their `shortcut` prop is only a visual hint).
  useCommandShortcuts(
    useMemo(
      () => [
        {
          shortcut: "Mod+Shift+M",
          description: "Reduce motion",
          onSelect: () => set("reducedMotion", !settings.reducedMotion),
        },
        {
          shortcut: "Mod+Shift+R",
          description: "RTL",
          onSelect: () => set("rtl", !settings.rtl),
        },
        {
          shortcut: "Mod+Shift+O",
          description: "Theme override",
          onSelect: () => set("themeOverride", !settings.themeOverride),
        },
      ],
      [set, settings.reducedMotion, settings.rtl, settings.themeOverride],
    ),
  );

  // Recents are stored by value, so resolve them back to a label for the top group.
  const recentFamilies = recents
    .map((value) => families.find((family) => `go:${family.id}` === value))
    .filter((family): family is (typeof families)[number] => family !== undefined);

  return (
    <CommandPalette
      label="Playground command palette"
      className={scope.className}
      dir={scope.dir}
    >
      <CommandInput placeholder="Jump to a section, or flip a toggle…" />
      <CommandList>
        <CommandEmpty>Nothing matches. Try a family name or a toggle.</CommandEmpty>

        {recentFamilies.length > 0 && (
          <CommandGroup heading="Recent">
            {recentFamilies.map((family) => (
              <CommandItem
                key={`recent-${family.id}`}
                value={`recent:${family.id}`}
                icon={<Hash aria-hidden className="size-4" />}
                keywords={["recent"]}
                onSelect={() => jump(family.id)}
              >
                {family.meta.title}
              </CommandItem>
            ))}
          </CommandGroup>
        )}

        <CommandGroup heading="Go to">
          {families.map((family) => (
            <CommandItem
              key={family.id}
              value={`go:${family.id}`}
              icon={<Hash aria-hidden className="size-4" />}
              keywords={family.meta.variants.map((variant) => variant.name)}
              description={`${family.meta.variants.length} variants`}
              onSelect={() => {
                push(`go:${family.id}`);
                jump(family.id);
              }}
            >
              {family.meta.title}
            </CommandItem>
          ))}
        </CommandGroup>

        <CommandGroup heading="Toggles">
          {TOGGLES.map((toggle) => (
            <CommandItem
              key={toggle.key}
              value={`toggle:${toggle.key}`}
              icon={toggle.icon}
              keywords={[...toggle.keywords, "toggle"]}
              description={settings[toggle.key] ? "On" : "Off"}
              shortcut={SHORTCUT_HINTS[toggle.key]}
              onSelect={(event) => {
                set(toggle.key, !settings[toggle.key]);
                // Flipping toggles in a row is normal here, so keep the palette open.
                event.preventDefault();
              }}
            >
              {toggle.label}
            </CommandItem>
          ))}
        </CommandGroup>

        <CommandGroup heading="Theme">
          <CommandItem
            value="theme:light"
            icon={<Sun aria-hidden className="size-4" />}
            keywords={["appearance", "bright"]}
            onSelect={() => setTheme("light")}
          >
            Light theme
          </CommandItem>
          <CommandItem
            value="theme:dark"
            icon={<Moon aria-hidden className="size-4" />}
            keywords={["appearance", "night"]}
            onSelect={() => setTheme("dark")}
          >
            Dark theme
          </CommandItem>
          <CommandItem
            value="theme:system"
            icon={<Contrast aria-hidden className="size-4" />}
            keywords={["appearance", "auto", "os"]}
            onSelect={() => setTheme("system")}
          >
            System theme
          </CommandItem>
        </CommandGroup>

        {recents.length > 0 && (
          <CommandGroup heading="Palette">
            <CommandItem
              value="recents:clear"
              keywords={["history", "forget"]}
              onSelect={() => clear()}
            >
              Clear recent commands
            </CommandItem>
          </CommandGroup>
        )}
      </CommandList>
      <CommandFooter>
        <span>
          <CommandShortcut keys="Enter" /> to run
        </span>
        <span>
          <CommandShortcut keys="Mod+K" /> to close
        </span>
      </CommandFooter>
    </CommandPalette>
  );
}
