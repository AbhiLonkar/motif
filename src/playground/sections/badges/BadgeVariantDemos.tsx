import { useRef, useState } from "react";
import { AnimatePresence } from "motion/react";
import { Check, GitBranch, RotateCcw, Sparkles, Star } from "lucide-react";
import {
  Badge,
  BadgeList,
  PulseBadge,
  ShineBadge,
  type BadgeListItem,
  type BadgeSize,
  type BadgeVariant,
} from "@/registry/ui/badge";
import { Button } from "@/registry/ui/button";
import { PreviewFrame } from "@/playground/components/PreviewFrame";
import { Segmented } from "@/playground/components/Segmented";
import { Switch } from "@/playground/components/Switch";
import { badgeVariantMeta, sizeOptions, variantOptions } from "./shared";

/** Variant + size pickers shared by the demos below. */
function useVariantSize(initial: BadgeVariant = "default") {
  const [variant, setVariant] = useState<BadgeVariant>(initial);
  const [size, setSize] = useState<BadgeSize>("md");
  const pickers = (
    <>
      <Segmented label="Variant" value={variant} options={variantOptions} onChange={setVariant} />
      <Segmented label="Size" value={size} options={sizeOptions} onChange={setSize} />
    </>
  );
  return { variant, size, pickers };
}

const BASE_BADGES = [
  { id: "design", label: "Design system" },
  { id: "release", label: "v2.4.0" },
  { id: "review", label: "Needs review" },
] as const;

export function BaseBadgeDemo() {
  const meta = badgeVariantMeta("default");
  const { variant, size, pickers } = useVariantSize();
  const [dot, setDot] = useState(false);
  const [icon, setIcon] = useState(true);
  const [removable, setRemovable] = useState(true);
  const [disabled, setDisabled] = useState(false);
  const [removed, setRemoved] = useState<readonly string[]>([]);
  const resetRef = useRef<HTMLButtonElement>(null);

  const visible = BASE_BADGES.filter((b) => !removed.includes(b.id));

  return (
    <PreviewFrame
      title={meta.title}
      description={meta.description}
      meta={meta.file}
      controls={
        <>
          {pickers}
          <Switch label="Dot" checked={dot} onChange={setDot} />
          <Switch label="Icon" checked={icon} onChange={setIcon} />
          <Switch label="Removable" checked={removable} onChange={setRemovable} />
          <Switch label="Disabled" checked={disabled} onChange={setDisabled} />
        </>
      }
      customize={
        <>
          <Badge
            variant="success"
            icon={<Check aria-hidden />}
            className="tracking-wide uppercase [--badge-height:2rem] [--badge-px:0.875rem] [--badge-radius:0.25rem]"
          >
            Shipped
          </Badge>
          <Badge
            variant="outline"
            dot
            className="[--badge-dot-color:var(--color-destructive)] [--badge-dot-size:0.5rem]"
            classNames={{ label: "font-normal" }}
          >
            Blocked
          </Badge>
        </>
      }
      customizeLabel="[--badge-height:2rem] [--badge-radius:0.25rem] · [--badge-dot-color:var(--color-destructive)] classNames.label"
    >
      <div className="flex w-full flex-col items-center gap-4">
        <div className="flex min-h-8 max-w-full flex-wrap items-center justify-center gap-2">
          <AnimatePresence initial={false}>
            {visible.map((b) => (
              <Badge
                key={b.id}
                presence
                variant={variant}
                size={size}
                dot={dot}
                icon={icon ? <GitBranch aria-hidden /> : undefined}
                disabled={disabled}
                onRemove={
                  removable
                    ? () => {
                        setRemoved((prev) => [...prev, b.id]);
                        // Focus would otherwise fall to <body> when the badge unmounts.
                        resetRef.current?.focus();
                      }
                    : undefined
                }
              >
                {b.label}
              </Badge>
            ))}
          </AnimatePresence>
          {visible.length === 0 && (
            <p className="text-sm text-muted-foreground">All badges removed.</p>
          )}
        </div>
        <Button
          ref={resetRef}
          variant="ghost"
          size="sm"
          leftIcon={<RotateCcw aria-hidden />}
          onClick={() => setRemoved([])}
        >
          Reset badges
        </Button>
      </div>
    </PreviewFrame>
  );
}

export function PulseBadgeDemo() {
  const meta = badgeVariantMeta("pulse");
  const { variant, size, pickers } = useVariantSize("success");
  const [pulse, setPulse] = useState(true);
  const [disabled, setDisabled] = useState(false);

  return (
    <PreviewFrame
      title={meta.title}
      description={meta.description}
      meta={meta.file}
      controls={
        <>
          {pickers}
          <Switch label="Pulse" checked={pulse} onChange={setPulse} />
          <Switch label="Disabled" checked={disabled} onChange={setDisabled} />
        </>
      }
      customize={
        <>
          <PulseBadge variant="outline" className="[--pulse-color:var(--color-destructive)]">
            Recording
          </PulseBadge>
          <PulseBadge
            variant="secondary"
            size="lg"
            className="[--badge-dot-size:0.5rem] [--pulse-color:var(--color-info)]"
            classNames={{ ping: "opacity-40" }}
          >
            Syncing
          </PulseBadge>
        </>
      }
      customizeLabel="[--pulse-color:var(--color-destructive)] · [--badge-dot-size:0.5rem] classNames.ping"
    >
      <PulseBadge variant={variant} size={size} pulse={pulse} disabled={disabled}>
        Live
      </PulseBadge>
      <PulseBadge variant="outline" size={size} pulse={pulse} disabled={disabled}>
        12 online
      </PulseBadge>
      <PulseBadge
        variant="secondary"
        size={size}
        pulse={pulse}
        disabled={disabled}
        role="img"
        aria-label="Online"
      />
    </PreviewFrame>
  );
}

export function ShineBadgeDemo() {
  const meta = badgeVariantMeta("shine");
  const { variant, size, pickers } = useVariantSize();
  const [loop, setLoop] = useState(false);
  const [focusable, setFocusable] = useState(true);
  const [disabled, setDisabled] = useState(false);

  return (
    <PreviewFrame
      title={meta.title}
      description={meta.description}
      meta={meta.file}
      controls={
        <>
          {pickers}
          <Switch label="Loop" checked={loop} onChange={setLoop} />
          <Switch label="Focusable" checked={focusable} onChange={setFocusable} />
          <Switch label="Disabled" checked={disabled} onChange={setDisabled} />
        </>
      }
      customize={
        <ShineBadge
          loop
          variant="info"
          className="[--shine-color:color-mix(in_oklab,var(--color-info-foreground)_45%,transparent)] [--shine-width:90%]"
          classNames={{ sweep: "skew-x-0" }}
        >
          Beta
        </ShineBadge>
      }
      customizeLabel="[--shine-width:90%] [--shine-color:…info-foreground 45%] classNames.sweep"
    >
      <ShineBadge
        variant={variant}
        size={size}
        loop={loop}
        disabled={disabled}
        tabIndex={focusable ? 0 : undefined}
        icon={<Sparkles aria-hidden />}
      >
        New
      </ShineBadge>
      <ShineBadge
        variant="warning"
        size={size}
        loop={loop}
        disabled={disabled}
        icon={<Star aria-hidden />}
      >
        Pro
      </ShineBadge>
    </PreviewFrame>
  );
}

const FRAMEWORKS: BadgeListItem[] = [
  { id: "react", label: "React" },
  { id: "vue", label: "Vue" },
  { id: "svelte", label: "Svelte" },
  { id: "solid", label: "Solid" },
  { id: "angular", label: "Angular" },
  { id: "qwik", label: "Qwik" },
];

const STATUS_ITEMS: BadgeListItem[] = [
  { id: "passing", label: "Tests passing", variant: "success" },
  { id: "flaky", label: "2 flaky", variant: "warning" },
  { id: "locked", label: "Locked (can't remove)", variant: "info", disabled: true },
  { id: "docs", label: "Docs" },
];

export function BadgeListDemo() {
  const meta = badgeVariantMeta("list");
  const { variant, size, pickers } = useVariantSize("secondary");
  const [disabled, setDisabled] = useState(false);
  const [resetKey, setResetKey] = useState(0);
  const resetRef = useRef<HTMLButtonElement>(null);

  return (
    <PreviewFrame
      title={meta.title}
      description={meta.description}
      meta={meta.file}
      previewClassName="flex-col items-stretch"
      controls={
        <>
          {pickers}
          <Switch label="Disabled" checked={disabled} onChange={setDisabled} />
        </>
      }
      customize={
        <BadgeList
          key={resetKey}
          variant="outline"
          aria-label="Build status"
          defaultValue={STATUS_ITEMS}
          classNames={{ badge: "[--badge-radius:0.25rem]", item: "drop-shadow-xs" }}
          empty="Nothing to show."
        />
      }
      customizeLabel="per-item variant + disabled item · classNames={{ badge, item }}"
    >
      <BadgeList
        key={resetKey}
        aria-label="Frameworks"
        variant={variant}
        size={size}
        disabled={disabled}
        defaultValue={FRAMEWORKS}
        fallbackFocusRef={resetRef}
        empty="All frameworks removed."
        className="justify-center"
        classNames={{ empty: "text-center" }}
      />
      <div className="flex justify-center">
        <Button
          ref={resetRef}
          variant="ghost"
          size="sm"
          leftIcon={<RotateCcw aria-hidden />}
          onClick={() => setResetKey((k) => k + 1)}
        >
          Reset lists
        </Button>
      </div>
    </PreviewFrame>
  );
}
