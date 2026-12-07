import { useState } from "react";
import { FilePlus, FolderOpen, Redo2, Save, Scissors, Undo2 } from "lucide-react";
import {
  AppMenubar,
  Menubar,
  MenubarCheckboxItem,
  MenubarContent,
  MenubarGroup,
  MenubarItem,
  MenubarLabel,
  MenubarMenu,
  MenubarRadioGroup,
  MenubarRadioItem,
  MenubarSeparator,
  MenubarSub,
  MenubarSubContent,
  MenubarSubTrigger,
  MenubarTrigger,
  menubarMeta,
  type AppMenu,
} from "@/registry/ui/menubar";
import type { RegistryVariant } from "@/registry/types";
import { KeyboardMap } from "@/playground/components/KeyboardMap";
import { PreviewFrame } from "@/playground/components/PreviewFrame";
import { Segmented } from "@/playground/components/Segmented";
import { Switch as ToggleSwitch } from "@/playground/components/Switch";
import { usePortalScope } from "./portal-scope";

function variant(name: string): RegistryVariant {
  const found = menubarMeta.variants.find((v) => v.name === name);
  if (!found) throw new Error(`menubar meta has no variant "${name}"`);
  return found;
}

const MENUBAR_KEYS = [
  { keys: ["←", "→"], action: "Move between menus (flipped in RTL); with a menu open, open the next one" },
  { keys: ["Home", "End"], action: "First / last menu" },
  { keys: ["↓"], action: "Open the menu on its first item (also Enter / Space)" },
  { keys: ["↑"], action: "Open the menu on its last item" },
  { keys: ["Esc"], action: "Close the menu, focus returns to the bar item" },
  { keys: ["Tab"], action: "Close and leave the menubar" },
] as const;

type Layout = "auto" | "bar" | "collapsed";

/* ---------------------------------------------------------------------------------------------- */

export function MenubarDemo() {
  const meta = variant("default");
  const scope = usePortalScope();
  const [layout, setLayout] = useState<Layout>("auto");
  const [ruler, setRuler] = useState(true);
  const [zoom, setZoom] = useState("100");
  const [last, setLast] = useState("Nothing yet");
  const collapsed = layout === "auto" ? undefined : layout === "collapsed";
  const run = (label: string) => () => setLast(label);
  return (
    <PreviewFrame
      title={meta.title}
      description={meta.description}
      meta={meta.file}
      previewClassName="block space-y-4"
      controls={
        <Segmented
          label="layout"
          value={layout}
          onChange={setLayout}
          options={[
            { value: "auto", label: "auto (md)" },
            { value: "bar", label: "bar" },
            { value: "collapsed", label: "collapsed" },
          ]}
        />
      }
    >
      <KeyboardMap
        title="Menubar"
        source="https://www.w3.org/WAI/ARIA/apg/patterns/menubar/"
        bindings={MENUBAR_KEYS}
      />
      <Menubar aria-label="Editor" collapsed={collapsed} dir={scope.dir}>
        <MenubarMenu value="file">
          <MenubarTrigger>File</MenubarTrigger>
          <MenubarContent className={scope.className}>
            <MenubarItem icon={<FilePlus />} shortcut="Mod+N" onSelect={run("New")}>
              New
            </MenubarItem>
            <MenubarItem icon={<FolderOpen />} shortcut="Mod+O" onSelect={run("Open")}>
              Open…
            </MenubarItem>
            <MenubarSub>
              <MenubarSubTrigger>Open recent</MenubarSubTrigger>
              <MenubarSubContent className={scope.className}>
                <MenubarItem onSelect={run("report.md")}>report.md</MenubarItem>
                <MenubarItem onSelect={run("notes.txt")}>notes.txt</MenubarItem>
                <MenubarItem disabled>archive.zip (missing)</MenubarItem>
              </MenubarSubContent>
            </MenubarSub>
            <MenubarSeparator />
            <MenubarItem icon={<Save />} shortcut="Mod+S" onSelect={run("Save")}>
              Save
            </MenubarItem>
          </MenubarContent>
        </MenubarMenu>
        <MenubarMenu value="edit">
          <MenubarTrigger>Edit</MenubarTrigger>
          <MenubarContent className={scope.className}>
            <MenubarItem icon={<Undo2 />} shortcut="Mod+Z" onSelect={run("Undo")}>
              Undo
            </MenubarItem>
            <MenubarItem icon={<Redo2 />} shortcut="Mod+Shift+Z" disabled>
              Redo
            </MenubarItem>
            <MenubarSeparator />
            <MenubarItem icon={<Scissors />} shortcut="Mod+X" onSelect={run("Cut")}>
              Cut
            </MenubarItem>
          </MenubarContent>
        </MenubarMenu>
        <MenubarMenu value="view">
          <MenubarTrigger>View</MenubarTrigger>
          <MenubarContent className={scope.className}>
            <MenubarCheckboxItem checked={ruler} onCheckedChange={setRuler} closeOnSelect={false}>
              Show ruler
            </MenubarCheckboxItem>
            <MenubarSeparator />
            <MenubarGroup>
              <MenubarLabel>Zoom</MenubarLabel>
              <MenubarRadioGroup value={zoom} onValueChange={setZoom}>
                {["75", "100", "150"].map((z) => (
                  <MenubarRadioItem key={z} value={z} closeOnSelect={false}>
                    {z}%
                  </MenubarRadioItem>
                ))}
              </MenubarRadioGroup>
            </MenubarGroup>
          </MenubarContent>
        </MenubarMenu>
        <MenubarMenu value="help">
          <MenubarTrigger>Help</MenubarTrigger>
          <MenubarContent className={scope.className}>
            <MenubarItem href="#menubar" onSelect={run("Docs link")}>
              Documentation
            </MenubarItem>
          </MenubarContent>
        </MenubarMenu>
      </Menubar>
      <p className="text-sm text-muted-foreground" aria-live="polite">
        Last action: <span className="font-medium text-foreground">{last}</span> · ruler{" "}
        {ruler ? "on" : "off"} · zoom {zoom}%
      </p>
      <p className="text-xs text-muted-foreground">
        Shortcut hints here are visual only (aria-keyshortcuts); the app menubar below binds them.
      </p>
    </PreviewFrame>
  );
}

/* ---------------------------------------------------------------------------------------------- */

export function AppMenubarDemo() {
  const meta = variant("app");
  const scope = usePortalScope();
  const [hotkeys, setHotkeys] = useState(true);
  const [sidebar, setSidebar] = useState(true);
  const [statusBar, setStatusBar] = useState(false);
  const [theme, setTheme] = useState("system");
  const [log, setLog] = useState<string[]>([]);
  const add = (entry: string) => () => setLog((l) => [entry, ...l].slice(0, 6));

  const menus: AppMenu[] = [
    {
      id: "file",
      label: "File",
      items: [
        { type: "item", id: "new", label: "New file", shortcut: "Mod+Alt+N", onSelect: add("New file") },
        { type: "item", id: "save", label: "Save", shortcut: "Mod+S", onSelect: add("Save") },
        { type: "separator" },
        {
          type: "submenu",
          id: "export",
          label: "Export",
          items: [
            { type: "item", id: "pdf", label: "PDF", shortcut: "Mod+Shift+E", onSelect: add("Export PDF") },
            { type: "item", id: "png", label: "PNG", onSelect: add("Export PNG") },
          ],
        },
        { type: "separator" },
        { type: "item", id: "close", label: "Close window", destructive: true, onSelect: add("Close") },
      ],
    },
    {
      id: "edit",
      label: "Edit",
      items: [
        { type: "item", id: "undo", label: "Undo", shortcut: "Mod+Z", onSelect: add("Undo") },
        { type: "item", id: "redo", label: "Redo", shortcut: "Mod+Shift+Z", onSelect: add("Redo") },
        { type: "separator" },
        { type: "item", id: "find", label: "Find", shortcut: "Mod+F", disabled: true, onSelect: add("Find") },
      ],
    },
    {
      id: "view",
      label: "View",
      items: [
        {
          type: "checkbox",
          id: "sidebar",
          label: "Show sidebar",
          shortcut: "Mod+B",
          checked: sidebar,
          onCheckedChange: setSidebar,
        },
        {
          type: "checkbox",
          id: "status",
          label: "Show status bar",
          checked: statusBar,
          onCheckedChange: setStatusBar,
        },
        { type: "separator" },
        {
          type: "radio",
          id: "theme",
          label: "Theme",
          value: theme,
          onValueChange: setTheme,
          options: [
            { value: "light", label: "Light" },
            { value: "dark", label: "Dark" },
            { value: "system", label: "System" },
          ],
        },
      ],
    },
    {
      id: "help",
      label: "Help",
      items: [
        { type: "item", id: "shortcuts", label: "Keyboard shortcuts", shortcut: "Mod+/", onSelect: add("Shortcuts") },
        { type: "item", id: "about", label: "About", onSelect: add("About") },
      ],
    },
  ];

  return (
    <PreviewFrame
      title={meta.title}
      description={meta.description}
      meta={meta.file}
      previewClassName="block space-y-4"
      controls={<ToggleSwitch label="hotkeys" checked={hotkeys} onChange={setHotkeys} />}
    >
      <AppMenubar
            aria-label="App"
            menus={menus}
            hotkeys={hotkeys}
            dir={scope.dir}
            className={scope.className}
            contentProps={{ className: scope.className }}
          />
      <div className="flex min-h-32 overflow-hidden rounded-md border border-border">
        {sidebar ? (
          <aside className="w-28 shrink-0 border-e border-border bg-muted/50 p-2 text-xs text-muted-foreground">
            Sidebar
          </aside>
        ) : null}
        <div className="flex min-w-0 flex-1 flex-col">
          <div className="flex-1 space-y-1 p-3 text-sm">
            <p className="text-muted-foreground">
              {hotkeys
                ? "Try ⌘/Ctrl+S, ⌘/Ctrl+B or ⌘/Ctrl+Shift+E with the menus closed (not while typing below)."
                : "Hotkeys are off: shortcut hints are visual only."}
            </p>
            <input
              aria-label="Scratch input (shortcuts are ignored while typing)"
              placeholder="Type here: shortcuts are ignored"
              className="h-8 w-full max-w-xs rounded-md border border-input bg-background px-2 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
            />
            <ol aria-label="Action log" className="space-y-0.5 text-xs">
              {log.map((entry, i) => (
                <li key={`${entry}-${i}`}>{entry}</li>
              ))}
            </ol>
          </div>
          {statusBar ? (
            <div className="border-t border-border bg-muted/50 px-3 py-1 text-xs text-muted-foreground">
              Theme: {theme}
            </div>
          ) : null}
        </div>
      </div>
    </PreviewFrame>
  );
}
