import { useState } from "react";
import {
  Bell,
  Calendar,
  Camera,
  FileText,
  Folder,
  Home,
  Inbox,
  Mail,
  MessageCircle,
  Music,
  Search,
  Settings,
  Settings2,
  Trash2,
  User,
} from "lucide-react";
import {
  Dock,
  DockBadge,
  DockIcon,
  DockIndicator,
  DockItem,
  DockSeparator,
  ExpandableDock,
  ExpandableDockItem,
  FloatingGlassDock,
  MagnifyDock,
  ReorderableDock,
  SidebarDock,
  TabBarDock,
  TabBarDockItem,
  dockMeta,
  type DockMode,
  type DockOverflow,
  type ReorderableDockItem,
} from "@/registry/ui/dock";
import { useIsTouch } from "@/lib/use-media-query";
import type { RegistryVariant } from "@/registry/types";
import { KeyboardMap } from "@/playground/components/KeyboardMap";
import { PreviewFrame } from "@/playground/components/PreviewFrame";
import { RenderProbe } from "@/playground/components/RenderProbe";
import { Segmented, type SegmentedOption } from "@/playground/components/Segmented";
import { Switch } from "@/playground/components/Switch";
import { SectionHeader } from "./SectionHeader";

function variantMeta(name: string): RegistryVariant {
  const found = dockMeta.variants.find((v) => v.name === name);
  if (!found) throw new Error(`dock meta has no variant "${name}"`);
  return found;
}

const modeOptions: readonly SegmentedOption<DockMode>[] = [
  { value: "toolbar", label: "toolbar" },
  { value: "nav", label: "nav" },
];
type Mag = "1" | "1.5" | "1.8" | "2.2";
const magOptions: readonly SegmentedOption<Mag>[] = [
  { value: "1", label: "off" },
  { value: "1.5", label: "1.5×" },
  { value: "1.8", label: "1.8×" },
  { value: "2.2", label: "2.2×" },
];
const overflowOptions: readonly SegmentedOption<DockOverflow>[] = [
  { value: "scroll", label: "scroll" },
  { value: "more", label: "more" },
];

const APPS = [
  { id: "finder", label: "Files", icon: <Folder />, running: true },
  { id: "mail", label: "Mail", icon: <Mail />, badge: 3, running: true },
  { id: "messages", label: "Messages", icon: <MessageCircle />, badge: 128 },
  { id: "calendar", label: "Calendar", icon: <Calendar /> },
  { id: "photos", label: "Photos", icon: <Camera />, disabled: true },
  { id: "music", label: "Music", icon: <Music />, running: true },
  { id: "notes", label: "Notes", icon: <FileText /> },
];

/** The magnify dock used in the section and the stress test. */
export function AppDock({
  mode = "toolbar",
  magnification = 1.8,
  overflow = "scroll",
  count = APPS.length,
}: {
  mode?: DockMode;
  magnification?: number;
  overflow?: DockOverflow;
  count?: number;
}) {
  const [active, setActive] = useState("finder");
  const apps = Array.from({ length: count }, (_, i) => i).flatMap((i) => {
    const app = APPS[i % APPS.length];
    if (!app) return [];
    return i < APPS.length
      ? [app]
      : [{ ...app, id: `${app.id}-${i}`, label: `${app.label} ${i + 1}` }];
  });
  return (
    <MagnifyDock
      aria-label="Applications"
      mode={mode}
      magnification={magnification}
      overflow={overflow}
    >
      {apps.map((app) => (
        <DockItem
          key={app.id}
          label={app.label}
          active={active === app.id}
          disabled={app.disabled}
          href={mode === "nav" ? `#${app.id}` : undefined}
          onClick={(event) => {
            if (mode === "nav") event.preventDefault();
            setActive(app.id);
          }}
        >
          <DockIcon>{app.icon}</DockIcon>
          {app.badge !== undefined && <DockBadge value={app.badge} />}
          {app.running && <DockIndicator />}
        </DockItem>
      ))}
      <DockSeparator />
      <DockItem label="Trash" href={mode === "nav" ? "#trash" : undefined}>
        <DockIcon>
          <Trash2 />
        </DockIcon>
      </DockItem>
    </MagnifyDock>
  );
}

function MagnifyDemo() {
  const meta = variantMeta("magnify");
  const isTouch = useIsTouch();
  const [mode, setMode] = useState<DockMode>("toolbar");
  const [mag, setMag] = useState<Mag>("1.8");
  const [overflow, setOverflow] = useState<DockOverflow>("scroll");
  const [many, setMany] = useState(false);
  return (
    <PreviewFrame
      title={meta.title}
      description={`${meta.description} Toolbar mode: Tab once, then arrows / Home / End; nav mode: links in the normal tab order. Keyboard focus magnifies the focused item. "Many items" + 375px shows overflow.`}
      meta={meta.file}
      previewClassName="flex flex-col items-center gap-3 pt-16"
      controls={
        <>
          <Segmented label="mode" value={mode} options={modeOptions} onChange={setMode} />
          <Segmented label="magnification" value={mag} options={magOptions} onChange={setMag} />
          <Segmented
            label="overflow"
            value={overflow}
            options={overflowOptions}
            onChange={setOverflow}
          />
          <Switch label="Many items" checked={many} onChange={setMany} />
        </>
      }
      customizeLabel="[--dock-item-size:3.25rem] [--dock-indicator:var(--color-success)]"
      customize={
        <Dock
          aria-label="Custom dock"
          className="[--dock-indicator:var(--color-success)] [--dock-item-size:3.25rem]"
        >
          <DockItem label="Home">
            <DockIcon>
              <Home />
            </DockIcon>
            <DockIndicator />
          </DockItem>
          <DockItem label="Settings">
            <DockIcon>
              <Settings />
            </DockIcon>
          </DockItem>
        </Dock>
      }
    >
      {isTouch && (
        <p className="rounded-md bg-muted px-3 py-1.5 text-sm text-muted-foreground">
          Touch device detected: magnification is disabled (items keep 44px targets and press
          feedback).
        </p>
      )}
      <RenderProbe label="dock" className="self-end">
        <AppDock
          key={mode}
          mode={mode}
          magnification={Number(mag)}
          overflow={overflow}
          count={many ? 18 : APPS.length}
        />
      </RenderProbe>
    </PreviewFrame>
  );
}

function GlassDemo() {
  const meta = variantMeta("floating-glass");
  const [fixed, setFixed] = useState(false);
  return (
    <PreviewFrame
      title={meta.title}
      description={`${meta.description} Toggle "Fixed" to pin it to the bottom of the viewport.`}
      meta={meta.file}
      previewClassName="relative flex min-h-48 items-end justify-center overflow-hidden bg-[linear-gradient(135deg,var(--color-primary),var(--color-accent))] p-6"
      controls={<Switch label="Fixed" checked={fixed} onChange={setFixed} />}
    >
      <FloatingGlassDock aria-label="Quick launch" position={fixed ? "bottom" : "inline"}>
        {[
          { label: "Home", icon: <Home /> },
          { label: "Search", icon: <Search /> },
          { label: "Inbox", icon: <Inbox />, badge: 5 },
          { label: "Profile", icon: <User /> },
        ].map((item) => (
          <DockItem key={item.label} label={item.label}>
            <DockIcon>{item.icon}</DockIcon>
            {item.badge !== undefined && <DockBadge value={item.badge} />}
          </DockItem>
        ))}
      </FloatingGlassDock>
    </PreviewFrame>
  );
}

function SidebarDemo() {
  const meta = variantMeta("sidebar");
  const [active, setActive] = useState("Home");
  return (
    <PreviewFrame
      title={meta.title}
      description={`${meta.description} Switch the preview to 375px to see the bottom tab bar.`}
      meta={meta.file}
      previewClassName="flex min-h-72 items-center"
    >
      <SidebarDock aria-label="Workspace" mode="nav">
        {[
          { label: "Home", icon: <Home /> },
          { label: "Inbox", icon: <Inbox />, badge: 2 },
          { label: "Calendar", icon: <Calendar /> },
          { label: "Settings", icon: <Settings /> },
        ].map((item) => (
          <DockItem
            key={item.label}
            label={item.label}
            href={`#${item.label.toLowerCase()}`}
            active={active === item.label}
            onClick={(event) => {
              event.preventDefault();
              setActive(item.label);
            }}
          >
            <DockIcon>{item.icon}</DockIcon>
            {item.badge !== undefined && <DockBadge value={item.badge} />}
          </DockItem>
        ))}
      </SidebarDock>
    </PreviewFrame>
  );
}

function TabBarDemo() {
  const meta = variantMeta("tab-bar");
  const [active, setActive] = useState("Home");
  return (
    <PreviewFrame
      title={meta.title}
      description={meta.description}
      meta={meta.file}
      previewClassName="flex justify-center"
    >
      <TabBarDock aria-label="Primary" className="w-full max-w-sm">
        {[
          { label: "Home", icon: <Home /> },
          { label: "Search", icon: <Search /> },
          { label: "Alerts", icon: <Bell />, badge: 9 },
          { label: "Profile", icon: <User /> },
        ].map((item) => (
          <TabBarDockItem
            key={item.label}
            label={item.label}
            href={`#${item.label.toLowerCase()}`}
            active={active === item.label}
            onClick={(event) => {
              event.preventDefault();
              setActive(item.label);
            }}
          >
            <DockIcon>{item.icon}</DockIcon>
            {item.badge !== undefined && <DockBadge value={item.badge} />}
          </TabBarDockItem>
        ))}
      </TabBarDock>
    </PreviewFrame>
  );
}

function ExpandableDemo() {
  const meta = variantMeta("expandable");
  const [wifi, setWifi] = useState(true);
  const [focus, setFocus] = useState(false);
  return (
    <PreviewFrame
      title={meta.title}
      description={`${meta.description} Open Quick settings or Now playing, then press Escape.`}
      meta={meta.file}
      previewClassName="flex min-h-56 items-end justify-center"
    >
      <ExpandableDock
        aria-label="Control centre"
        panels={{
          settings: {
            title: "Quick settings",
            content: (
              <div className="space-y-3">
                <Switch label="Wi-Fi" checked={wifi} onChange={setWifi} />
                <Switch label="Focus mode" checked={focus} onChange={setFocus} />
              </div>
            ),
          },
          music: {
            title: "Now playing",
            content: (
              <div className="space-y-1">
                <p className="text-sm font-medium">Clair de Lune</p>
                <p className="text-xs text-muted-foreground">Debussy · 2:31 / 5:04</p>
              </div>
            ),
          },
        }}
      >
        <DockItem label="Home">
          <DockIcon>
            <Home />
          </DockIcon>
        </DockItem>
        <ExpandableDockItem value="music" label="Now playing">
          <DockIcon>
            <Music />
          </DockIcon>
          <DockIndicator />
        </ExpandableDockItem>
        <ExpandableDockItem value="settings" label="Quick settings">
          <DockIcon>
            <Settings2 />
          </DockIcon>
        </ExpandableDockItem>
      </ExpandableDock>
    </PreviewFrame>
  );
}

const REORDER_APPS: ReorderableDockItem[] = [
  { id: "files", label: "Files", icon: <Folder /> },
  { id: "mail", label: "Mail", icon: <Mail />, badge: 4 },
  { id: "music", label: "Music", icon: <Music /> },
  { id: "calendar", label: "Calendar", icon: <Calendar /> },
  { id: "notes", label: "Notes", icon: <FileText /> },
];

function ReorderDemo() {
  const meta = variantMeta("reorderable");
  const [order, setOrder] = useState<readonly ReorderableDockItem[]>(REORDER_APPS);
  const [last, setLast] = useState("");
  return (
    <PreviewFrame
      title={meta.title}
      description={`${meta.description} Keyboard: focus an item, Space to pick up, ←/→ to move, Space to drop, Escape to cancel.`}
      meta={meta.file}
      previewClassName="flex flex-col items-center gap-3 pt-12"
    >
      <ReorderableDock
        aria-label="Pinned apps"
        value={order}
        onValueChange={setOrder}
        onReorder={(_items, info) =>
          setLast(`${info.item.label}: ${info.from + 1} → ${info.to + 1}`)
        }
      />
      <p className="font-mono text-xs text-muted-foreground">
        {order.map((a) => a.label).join(" · ")} {last && `(last move ${last})`}
      </p>
    </PreviewFrame>
  );
}

export function DockSection() {
  return (
    <section id="dock" aria-labelledby="dock-title" className="scroll-mt-32 space-y-6">
      <SectionHeader
        id="dock-title"
        title={dockMeta.title}
        description={dockMeta.description}
        count={dockMeta.variants.length}
      />
      <KeyboardMap
        title="Dock (toolbar mode)"
        source="https://www.w3.org/WAI/ARIA/apg/patterns/toolbar/"
        bindings={[
          { keys: ["Tab"], action: "Into the dock (one tab stop), then out" },
          {
            keys: ["←", "→"],
            action: "Previous / next item (wraps, skips disabled; RTL flips; ↑/↓ when vertical)",
          },
          { keys: ["Home", "End"], action: "First / last item" },
          { keys: ["Enter", "Space"], action: "Activate the item" },
          { keys: ["↓", "Enter"], action: "On “More”: open the overflow menu (↑ opens on the last item)" },
          {
            keys: ["Escape"],
            action: "Close the expandable panel / the “More” menu (focus returns)",
          },
          { keys: ["Space", "←/→", "Escape"], action: "Reorderable: pick up, move, drop / cancel" },
        ]}
      />
      <MagnifyDemo />
      <GlassDemo />
      <SidebarDemo />
      <TabBarDemo />
      <ExpandableDemo />
      <ReorderDemo />
    </section>
  );
}
