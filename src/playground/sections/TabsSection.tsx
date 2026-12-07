import { useEffect, useState } from "react";
import { Bell, CreditCard, Lock, User } from "lucide-react";
import { Button } from "@/registry/ui/button";
import {
  AnimatedTabsContent,
  BadgeTabsTrigger,
  ClosableTabs,
  PillTabsList,
  PillTabsTrigger,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
  UnderlineTabsList,
  UnderlineTabsTrigger,
  VerticalTabs,
  VerticalTabsList,
  VerticalTabsTrigger,
  tabsMeta,
  type ClosableTab,
  type TabsActivationMode,
  type TabsOrientation,
} from "@/registry/ui/tabs";
import { ConfirmProvider, useConfirm } from "@/registry/ui/alert-dialog";
import type { RegistryVariant } from "@/registry/types";
import { KeyboardMap } from "@/playground/components/KeyboardMap";
import { PreviewFrame } from "@/playground/components/PreviewFrame";
import { Segmented, type SegmentedOption } from "@/playground/components/Segmented";
import { Switch } from "@/playground/components/Switch";
import { useMockRequest } from "@/playground/lib/mock";
import { SectionHeader } from "./SectionHeader";

function variantMeta(name: string): RegistryVariant {
  const found = tabsMeta.variants.find((v) => v.name === name);
  if (!found) throw new Error(`tabs meta has no variant "${name}"`);
  return found;
}

const orientationOptions: readonly SegmentedOption<TabsOrientation>[] = [
  { value: "horizontal", label: "horizontal" },
  { value: "vertical", label: "vertical" },
];
const activationOptions: readonly SegmentedOption<TabsActivationMode>[] = [
  { value: "automatic", label: "automatic" },
  { value: "manual", label: "manual" },
];

const panel = "rounded-lg border border-border bg-card p-4 text-sm text-card-foreground";

/* Base ------------------------------------------------------------------------------------------ */

function BaseDemo() {
  const meta = variantMeta("default");
  const [orientation, setOrientation] = useState<TabsOrientation>("horizontal");
  const [activation, setActivation] = useState<TabsActivationMode>("automatic");
  const [keepMounted, setKeepMounted] = useState(true);
  return (
    <PreviewFrame
      title={meta.title}
      description={meta.description}
      meta={meta.file}
      previewClassName="block"
      controls={
        <>
          <Segmented
            label="Orientation"
            value={orientation}
            options={orientationOptions}
            onChange={setOrientation}
          />
          <Segmented
            label="Activation"
            value={activation}
            options={activationOptions}
            onChange={setActivation}
          />
          <Switch label="keepMounted" checked={keepMounted} onChange={setKeepMounted} />
        </>
      }
      customizeLabel="classNames.list + TabsTrigger className (rounded-full, primary)"
      customize={
        <Tabs defaultValue="one" className="w-full">
          <TabsList aria-label="Custom" className="gap-2">
            {["one", "two", "three"].map((v) => (
              <TabsTrigger
                key={v}
                value={v}
                className="rounded-full data-[state=active]:bg-primary data-[state=active]:text-primary-foreground"
              >
                {v}
              </TabsTrigger>
            ))}
          </TabsList>
        </Tabs>
      }
    >
      <Tabs
        defaultValue="account"
        orientation={orientation}
        activationMode={activation}
        keepMounted={keepMounted}
        className="w-full"
      >
        <TabsList aria-label="Settings">
          <TabsTrigger value="account">Account</TabsTrigger>
          <TabsTrigger value="password">Password</TabsTrigger>
          <TabsTrigger value="billing" disabled>
            Billing (disabled)
          </TabsTrigger>
          <TabsTrigger value="team">Team</TabsTrigger>
        </TabsList>
        <TabsContent value="account" className={panel}>
          <label className="flex flex-col gap-1">
            Display name (type, switch tabs, come back: kept with keepMounted)
            <input className="h-9 rounded-md border border-input bg-background px-2" />
          </label>
        </TabsContent>
        <TabsContent value="password" className={panel}>
          A panel with no focusable content is itself focusable (Tab from the tablist lands here).
        </TabsContent>
        <TabsContent value="billing" className={panel}>
          Billing
        </TabsContent>
        <TabsContent value="team" className={panel}>
          Team members
        </TabsContent>
      </Tabs>
    </PreviewFrame>
  );
}

/* Variants -------------------------------------------------------------------------------------- */

const FRUITS = ["Overview", "Activity", "Settings"];

function UnderlineDemo() {
  const meta = variantMeta("underline");
  return (
    <PreviewFrame
      title={meta.title}
      description={meta.description}
      meta={meta.file}
      previewClassName="block"
      customizeLabel="[--tabs-indicator:var(--color-destructive)] [--tabs-indicator-size:4px]"
      customize={
        <Tabs defaultValue="Overview">
          <UnderlineTabsList aria-label="Custom underline">
            {FRUITS.map((f) => (
              <UnderlineTabsTrigger
                key={f}
                value={f}
                className="[--tabs-indicator-size:4px] [--tabs-indicator:var(--color-destructive)]"
              >
                {f}
              </UnderlineTabsTrigger>
            ))}
          </UnderlineTabsList>
        </Tabs>
      }
    >
      <Tabs defaultValue="Overview" className="w-full">
        <UnderlineTabsList aria-label="Project">
          {FRUITS.map((f) => (
            <UnderlineTabsTrigger key={f} value={f}>
              {f}
            </UnderlineTabsTrigger>
          ))}
        </UnderlineTabsList>
        {FRUITS.map((f) => (
          <TabsContent key={f} value={f} className={panel}>{`${f} panel`}</TabsContent>
        ))}
      </Tabs>
    </PreviewFrame>
  );
}

function PillDemo() {
  const meta = variantMeta("pill");
  return (
    <PreviewFrame
      title={meta.title}
      description={meta.description}
      meta={meta.file}
      customizeLabel="[--tabs-pill:var(--color-primary)] + active text-primary-foreground"
      customize={
        <Tabs defaultValue="Week">
          <PillTabsList aria-label="Range (custom)">
            {["Day", "Week", "Month"].map((r) => (
              <PillTabsTrigger
                key={r}
                value={r}
                className="[--tabs-pill:var(--color-primary)] data-[state=active]:text-primary-foreground"
              >
                {r}
              </PillTabsTrigger>
            ))}
          </PillTabsList>
        </Tabs>
      }
    >
      <Tabs defaultValue="Week">
        <PillTabsList aria-label="Range">
          {["Day", "Week", "Month", "Year"].map((r) => (
            <PillTabsTrigger key={r} value={r}>
              {r}
            </PillTabsTrigger>
          ))}
        </PillTabsList>
      </Tabs>
    </PreviewFrame>
  );
}

function SettingsDemo() {
  const meta = variantMeta("vertical");
  const sections = [
    { value: "profile", label: "Profile", icon: <User aria-hidden /> },
    { value: "notifications", label: "Notifications", icon: <Bell aria-hidden /> },
    { value: "security", label: "Security", icon: <Lock aria-hidden /> },
    { value: "billing", label: "Billing", icon: <CreditCard aria-hidden /> },
  ];
  return (
    <PreviewFrame
      title={meta.title}
      description={meta.description}
      meta={meta.file}
      previewClassName="block"
    >
      <VerticalTabs defaultValue="profile" keepMounted>
        <VerticalTabsList aria-label="Settings sections">
          {sections.map((s) => (
            <VerticalTabsTrigger key={s.value} value={s.value}>
              {s.icon}
              {s.label}
            </VerticalTabsTrigger>
          ))}
        </VerticalTabsList>
        {sections.map((s) => (
          <TabsContent key={s.value} value={s.value} className={panel}>
            <h4 className="mb-2 font-semibold">{s.label}</h4>
            <label className="flex flex-col gap-1">
              {`${s.label} setting`}
              <input className="h-9 rounded-md border border-input bg-background px-2" />
            </label>
          </TabsContent>
        ))}
      </VerticalTabs>
      <p className="mt-3 text-xs text-muted-foreground">
        Below md (use the 375px toggle) the sidebar becomes a horizontal, scrollable tablist and ←/→
        replace ↑/↓.
      </p>
    </PreviewFrame>
  );
}

function OverflowDemo() {
  const tabs = Array.from({ length: 15 }, (_, i) => `Tab ${i + 1}`);
  const [buttons, setButtons] = useState(true);
  return (
    <PreviewFrame
      title="Overflow: 15 tabs"
      description="Switch the preview to 375px: the list scrolls (no page scroll), edges fade, and the active tab scrolls into view."
      previewClassName="block"
      controls={<Switch label="Scroll buttons" checked={buttons} onChange={setButtons} />}
    >
      <Tabs defaultValue="Tab 1" className="w-full">
        <UnderlineTabsList aria-label="Many tabs" scrollButtons={buttons}>
          {tabs.map((t) => (
            <UnderlineTabsTrigger key={t} value={t}>
              {t}
            </UnderlineTabsTrigger>
          ))}
        </UnderlineTabsList>
        {tabs.map((t) => (
          <TabsContent key={t} value={t} className={panel}>{`${t} content`}</TabsContent>
        ))}
      </Tabs>
    </PreviewFrame>
  );
}

function ClosableDemo() {
  const meta = variantMeta("closable");
  const [tabs, setTabs] = useState<ClosableTab[]>([
    { value: "readme", label: "README.md" },
    { value: "index", label: "index.ts" },
    { value: "pinned", label: "Pinned", closable: false },
  ]);
  const [dirty, setDirty] = useState<Record<string, boolean>>({});
  const [confirm, setConfirm] = useState<{ value: string; resolve: (ok: boolean) => void } | null>(
    null,
  );
  const [counter, setCounter] = useState(1);

  return (
    <PreviewFrame
      title={meta.title}
      description={`${meta.description} Type in a tab's editor, then close it: an "unsaved changes" confirm appears (async onClose).`}
      meta={meta.file}
      previewClassName="block"
    >
      {confirm && (
        <div
          role="alert"
          className="mb-3 flex flex-wrap items-center gap-3 rounded-lg border border-warning bg-warning px-3 py-2 text-sm text-warning-foreground"
        >
          {`"${confirm.value}" has unsaved changes.`}
          <Button
            size="sm"
            variant="destructive"
            onClick={() => {
              confirm.resolve(true);
              setConfirm(null);
            }}
          >
            Discard
          </Button>
          <Button
            size="sm"
            variant="outline"
            onClick={() => {
              confirm.resolve(false);
              setConfirm(null);
            }}
          >
            Keep editing
          </Button>
        </div>
      )}
      <ClosableTabs
        tabs={tabs}
        onTabsChange={setTabs}
        onAdd={() => {
          const value = `untitled-${counter}`;
          setCounter((c) => c + 1);
          setTabs((prev) => [...prev, { value, label: `Untitled ${counter}` }]);
        }}
        onClose={(value) =>
          dirty[value] ? new Promise<boolean>((resolve) => setConfirm({ value, resolve })) : true
        }
        renderPanel={(tab) => (
          <textarea
            aria-label={`Editor for ${tab.value}`}
            onChange={() => setDirty((prev) => ({ ...prev, [tab.value]: true }))}
            className="mt-3 h-28 w-full rounded-md border border-input bg-background p-2 text-sm"
            placeholder={`Editing ${tab.value}…`}
          />
        )}
      />
    </PreviewFrame>
  );
}

/** Same ClosableTabs API: `onClose` returns AlertDialog's confirm() promise. */
function ConfirmClosableTabs() {
  const confirm = useConfirm();
  const [tabs, setTabs] = useState<ClosableTab[]>([
    { value: "draft", label: "draft.md" },
    { value: "notes", label: "notes.md" },
  ]);
  const [dirty, setDirty] = useState<Record<string, boolean>>({});
  return (
    <ClosableTabs
      tabs={tabs}
      onTabsChange={setTabs}
      onClose={(value) =>
        dirty[value]
          ? confirm({
              title: `Discard changes to "${value}"?`,
              description: "Your unsaved edits in this tab will be lost.",
              confirmLabel: "Discard",
              cancelLabel: "Keep editing",
              destructive: true,
            })
          : true
      }
      renderPanel={(tab) => (
        <textarea
          aria-label={`Editor for ${tab.value}`}
          onChange={() => setDirty((prev) => ({ ...prev, [tab.value]: true }))}
          className="mt-3 h-28 w-full rounded-md border border-input bg-background p-2 text-sm"
          placeholder={`Editing ${tab.value}…`}
        />
      )}
    />
  );
}

function ClosableConfirmDemo() {
  const meta = variantMeta("closable");
  return (
    <PreviewFrame
      title={`${meta.title}: AlertDialog confirm`}
      description="The same ClosableTabs API with no changes: onClose returns AlertDialog's confirm() promise (ConfirmProvider + useConfirm). Type in a tab, then close it: a real alertdialog asks, focus returns to the tab strip afterwards."
      meta={meta.file}
      previewClassName="block"
    >
      <ConfirmProvider>
        <ConfirmClosableTabs />
      </ConfirmProvider>
    </PreviewFrame>
  );
}

function BadgesDemo() {
  const meta = variantMeta("badges");
  const [unread, setUnread] = useState(5);
  return (
    <PreviewFrame
      title={meta.title}
      description={meta.description}
      meta={meta.file}
      previewClassName="block"
      controls={
        <>
          <Button size="sm" variant="outline" onClick={() => setUnread((n) => n + 1)}>
            +1 unread
          </Button>
          <Button size="sm" variant="outline" onClick={() => setUnread(120)}>
            120 (caps at 99+)
          </Button>
          <Button size="sm" variant="outline" onClick={() => setUnread(0)}>
            Clear
          </Button>
        </>
      }
    >
      <Tabs defaultValue="inbox" className="w-full">
        <TabsList aria-label="Mailboxes">
          <BadgeTabsTrigger value="inbox" count={unread} countLabel={(_, d) => `${d} unread`}>
            Inbox
          </BadgeTabsTrigger>
          <BadgeTabsTrigger value="mentions" count={2} countLabel={(_, d) => `${d} mentions`}>
            Mentions
          </BadgeTabsTrigger>
          <BadgeTabsTrigger value="archive">Archive</BadgeTabsTrigger>
        </TabsList>
      </Tabs>
    </PreviewFrame>
  );
}

function AnimatedContentDemo() {
  const meta = variantMeta("animated-content");
  const steps = ["One", "Two", "Three", "Four"];
  return (
    <PreviewFrame
      title={meta.title}
      description={meta.description}
      meta={meta.file}
      previewClassName="block"
    >
      <Tabs defaultValue="One" className="w-full">
        <PillTabsList aria-label="Steps">
          {steps.map((s) => (
            <PillTabsTrigger key={s} value={s}>
              {s}
            </PillTabsTrigger>
          ))}
        </PillTabsList>
        {steps.map((s, i) => (
          <AnimatedTabsContent key={s} value={s} className={panel}>
            <p className="font-medium">{`Step ${s}`}</p>
            <p className="text-muted-foreground">{`Panel ${i + 1} slides in from the direction you moved.`}</p>
          </AnimatedTabsContent>
        ))}
      </Tabs>
    </PreviewFrame>
  );
}

/* Async panel ----------------------------------------------------------------------------------- */

function AsyncPanelBody({ topic }: { topic: string }) {
  // Lazily mounted on first activation; useMockRequest ignores stale responses.
  const request = useMockRequest(() => [
    `${topic} report A`,
    `${topic} report B`,
    `${topic} report C`,
  ]);
  if (request.status === "loading")
    return (
      <p aria-busy className="text-muted-foreground">
        Loading {topic}…
      </p>
    );
  if (request.status === "error") {
    return (
      <div role="alert" className="flex items-center gap-3">
        <span className="text-destructive">Couldn't load {topic}.</span>
        <Button size="sm" variant="outline" onClick={request.retry}>
          Retry
        </Button>
      </div>
    );
  }
  return (
    <ul className="list-disc ps-5">
      {request.data?.map((row) => (
        <li key={row}>{row}</li>
      ))}
    </ul>
  );
}

function AsyncDemo() {
  const topics = ["Sales", "Traffic", "Support"];
  return (
    <PreviewFrame
      title="Async panel content"
      description="Each panel loads on first activation (lazy mount) with loading / error / retry; switch tabs fast with Slow network on: stale responses are ignored. Uses the header's Slow network / Fail requests."
      previewClassName="block"
    >
      <Tabs defaultValue="Sales" className="w-full">
        <TabsList aria-label="Reports">
          {topics.map((t) => (
            <TabsTrigger key={t} value={t}>
              {t}
            </TabsTrigger>
          ))}
        </TabsList>
        {topics.map((t) => (
          <TabsContent key={t} value={t} className={panel}>
            <AsyncPanelBody topic={t} />
          </TabsContent>
        ))}
      </Tabs>
    </PreviewFrame>
  );
}

/* URL sync -------------------------------------------------------------------------------------- */

const URL_TABS = ["details", "reviews", "shipping"];

function readTabParam() {
  const value = new URLSearchParams(window.location.search).get("tab");
  return value && URL_TABS.includes(value) ? value : "details";
}

function UrlSyncDemo() {
  const [tab, setTab] = useState(readTabParam);
  useEffect(() => {
    const onPop = () => setTab(readTabParam());
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);
  return (
    <PreviewFrame
      title="URL-synced (controlled)"
      description="Routing stays outside the component: value comes from ?tab= and onValueChange pushes history. Use the browser back button."
      previewClassName="block"
    >
      <Tabs
        value={tab}
        onValueChange={(next) => {
          setTab(next);
          const url = new URL(window.location.href);
          url.searchParams.set("tab", next);
          window.history.pushState(null, "", url);
        }}
        className="w-full"
      >
        <UnderlineTabsList aria-label="Product">
          {URL_TABS.map((t) => (
            <UnderlineTabsTrigger key={t} value={t} className="capitalize">
              {t}
            </UnderlineTabsTrigger>
          ))}
        </UnderlineTabsList>
        {URL_TABS.map((t) => (
          <TabsContent key={t} value={t} className={panel}>
            <code className="text-xs">?tab={t}</code>
          </TabsContent>
        ))}
      </Tabs>
    </PreviewFrame>
  );
}

/* Section --------------------------------------------------------------------------------------- */

export function TabsSection() {
  return (
    <section id="tabs" aria-labelledby="tabs-title" className="scroll-mt-32 space-y-6">
      <SectionHeader
        id="tabs-title"
        title={tabsMeta.title}
        description={tabsMeta.description}
        count={tabsMeta.variants.length}
      />
      <KeyboardMap
        title="Tabs"
        source="https://www.w3.org/WAI/ARIA/apg/patterns/tabs/"
        bindings={[
          {
            keys: ["Tab"],
            action: "Into the tablist (lands on the active tab), then out to the panel",
          },
          {
            keys: ["→", "←"],
            action: "Next / previous tab (flipped in RTL); vertical lists use ↓ / ↑",
          },
          { keys: ["Home", "End"], action: "First / last tab" },
          { keys: ["Enter", "Space"], action: "Activate the focused tab (manual activation)" },
          { keys: ["Delete"], action: "Close the focused tab (closable tabs)" },
        ]}
      />
      <BaseDemo />
      <UnderlineDemo />
      <PillDemo />
      <SettingsDemo />
      <OverflowDemo />
      <ClosableDemo />
      <ClosableConfirmDemo />
      <BadgesDemo />
      <AnimatedContentDemo />
      <AsyncDemo />
      <UrlSyncDemo />
    </section>
  );
}
