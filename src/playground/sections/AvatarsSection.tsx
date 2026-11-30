import { useEffect, useId, useState, type CSSProperties } from "react";
import { Upload } from "lucide-react";
import {
  Avatar,
  AvatarFallback,
  AvatarGroup,
  AvatarStatus,
  HoverLiftAvatarGroup,
  PresenceAvatar,
  RingProgressAvatar,
  avatarMeta,
  type AvatarGroupStacking,
  type AvatarPresence,
  type AvatarShape,
  type AvatarSize,
} from "@/registry/ui/avatar";
import { Button } from "@/registry/ui/button";
import { PreviewFrame } from "@/playground/components/PreviewFrame";
import { Segmented } from "@/playground/components/Segmented";
import { Switch } from "@/playground/components/Switch";
import { SectionHeader } from "./SectionHeader";
import { AvatarRealData } from "./avatars/AvatarRealData";
import { AvatarInitialsCases, AvatarStateMatrix } from "./avatars/AvatarStates";
import { DemoAvatar, SimulatedAvatarImage } from "./avatars/DemoAvatar";
import {
  STATUSES,
  USERS,
  avatarVariantMeta,
  delayOptions,
  maxOptions,
  maxValue,
  presenceOptions,
  shapeOptions,
  sizeOptions,
  stackingOptions,
  statusOptions,
  type DelayOption,
  type MaxOption,
  type StatusOption,
} from "./avatars/data";

const NAMED_USERS = USERS.filter((user) => user.name !== undefined);
const UPLOAD_STEP = 8;
const UPLOAD_TICK_MS = 180;
const PRESENCE_CYCLE_MS = 2500;

function RangeControl({
  label,
  value,
  onChange,
  disabled,
}: {
  label: string;
  value: number;
  onChange: (value: number) => void;
  disabled?: boolean;
}) {
  const id = useId();
  return (
    <div className="flex items-center gap-2">
      <label htmlFor={id} className="text-xs text-muted-foreground">
        {label}
      </label>
      <input
        id={id}
        type="range"
        min={0}
        max={100}
        value={value}
        disabled={disabled}
        onChange={(event) => onChange(Number(event.target.value))}
        className="w-28 accent-primary disabled:opacity-50"
      />
      <span className="w-8 text-xs text-muted-foreground tabular-nums">{value}</span>
    </div>
  );
}

/* ---------------------------------------------------------------------------------------------- */

function BaseAvatarDemo() {
  const meta = avatarVariantMeta("default");
  const [size, setSize] = useState<AvatarSize>("lg");
  const [shape, setShape] = useState<AvatarShape>("circle");
  const [status, setStatus] = useState<StatusOption>("online");
  const [delay, setDelay] = useState<DelayOption>("300");
  const [colorize, setColorize] = useState(true);
  const [mount, setMount] = useState(0);

  const common = {
    size,
    shape,
    colorize,
    delayMs: Number(delay),
    status: status === "none" ? undefined : status,
  };

  return (
    <PreviewFrame
      title={meta.title}
      description={meta.description}
      meta={meta.file}
      controls={
        <>
          <Segmented label="Size" value={size} options={sizeOptions} onChange={setSize} />
          <Segmented label="Shape" value={shape} options={shapeOptions} onChange={setShape} />
          <Segmented label="Status" value={status} options={statusOptions} onChange={setStatus} />
          <Segmented label="Delay" value={delay} options={delayOptions} onChange={setDelay} />
          <Switch label="Colorize" checked={colorize} onChange={setColorize} />
          <Button variant="outline" size="sm" onClick={() => setMount((n) => n + 1)}>
            Remount
          </Button>
        </>
      }
      customizeLabel={`className="[--avatar-size:5rem]" + AvatarFallback className="bg-primary/15 text-primary" · style={{ "--avatar-size": "3.25rem" }} · ancestor [--avatar-ring-color:var(--color-secondary)]`}
      customize={
        <>
          <Avatar name="Custom Size" shape="rounded" className="[--avatar-size:5rem]">
            <AvatarFallback className="bg-primary/15 text-primary" />
            <AvatarStatus status="away" label="Away until 3pm" />
          </Avatar>
          <Avatar name="Inline Style" style={{ "--avatar-size": "3.25rem" } as CSSProperties}>
            <AvatarFallback colorize />
            <AvatarStatus status="online" />
          </Avatar>
          <div className="rounded-lg bg-secondary p-3 [--avatar-ring-color:var(--color-secondary)]">
            <Avatar name="Ring Colour" size="lg">
              <AvatarFallback colorize />
              <AvatarStatus status="busy" />
            </Avatar>
          </div>
        </>
      }
    >
      <div key={mount} className="flex flex-wrap items-center justify-center gap-4">
        <DemoAvatar name="Ada Lovelace" seed={0} {...common} />
        <DemoAvatar name="Grace Hopper" image="broken" {...common} />
        <DemoAvatar name="Alan Turing" image="none" {...common} />
        <DemoAvatar image="none" {...common} />
      </div>
    </PreviewFrame>
  );
}

function AvatarGroupDemo() {
  const [size, setSize] = useState<AvatarSize>("md");
  const [shape, setShape] = useState<AvatarShape>("circle");
  const [max, setMax] = useState<MaxOption>("4");
  const [stacking, setStacking] = useState<AvatarGroupStacking>("first-on-top");

  const avatars = USERS.map((user) => (
    <DemoAvatar
      key={user.id}
      name={user.name}
      seed={user.seed}
      image={user.brokenImage ? "broken" : "placeholder"}
    />
  ));

  return (
    <PreviewFrame
      title="Avatar group"
      description="AvatarGroup (part of avatar.tsx): overlapping stack with max and a +N item whose hidden names are read to screen readers; role=group with a label. Rings use --avatar-ring-color (the background token by default), spacing --avatar-group-spacing."
      meta="avatar.tsx"
      controls={
        <>
          <Segmented label="Size" value={size} options={sizeOptions} onChange={setSize} />
          <Segmented label="Shape" value={shape} options={shapeOptions} onChange={setShape} />
          <Segmented label="Max" value={max} options={maxOptions} onChange={setMax} />
          <Segmented
            label="Stacking"
            value={stacking}
            options={stackingOptions}
            onChange={setStacking}
          />
        </>
      }
      customizeLabel='className="[--avatar-group-spacing:0.25rem]" · renderOverflow + [--avatar-ring-color:var(--color-primary)]'
      customize={
        <>
          <AvatarGroup max={3} className="[--avatar-group-spacing:0.25rem]" aria-label="Reviewers">
            {avatars}
          </AvatarGroup>
          <AvatarGroup
            max={2}
            size="lg"
            className="[--avatar-group-spacing:-1.25rem] [--avatar-ring-color:var(--color-primary)]"
            aria-label="Owners"
            renderOverflow={({ count, names }) => (
              <Avatar>
                <AvatarFallback
                  aria-label={`${count} more: ${names.join(", ")}`}
                  className="bg-primary text-primary-foreground"
                >
                  +{count}
                </AvatarFallback>
              </Avatar>
            )}
          >
            {avatars}
          </AvatarGroup>
        </>
      }
    >
      <AvatarGroup
        max={maxValue(max)}
        size={size}
        shape={shape}
        stacking={stacking}
        aria-label="Project members"
      >
        {avatars}
      </AvatarGroup>
    </PreviewFrame>
  );
}

function ProfileButton({ name, seed }: { name: string; seed: number }) {
  return (
    <button
      type="button"
      aria-label={`Open ${name}'s profile`}
      className="inline-flex cursor-pointer rounded-full outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
    >
      <DemoAvatar name={name} seed={seed} />
    </button>
  );
}

function HoverLiftDemo() {
  const meta = avatarVariantMeta("hover-lift-group");
  const [size, setSize] = useState<AvatarSize>("lg");
  const [max, setMax] = useState<MaxOption>("4");

  return (
    <PreviewFrame
      title={meta.title}
      description={`${meta.description} The first row's avatars are buttons: Tab through to see focus-within.`}
      meta={meta.file}
      previewClassName="flex-col gap-8"
      controls={
        <>
          <Segmented label="Size" value={size} options={sizeOptions} onChange={setSize} />
          <Segmented label="Max" value={max} options={maxOptions} onChange={setMax} />
        </>
      }
      customizeLabel='lift={6} spread={10} stacking="last-on-top" shape="rounded"'
      customize={
        <HoverLiftAvatarGroup
          lift={6}
          spread={10}
          stacking="last-on-top"
          shape="rounded"
          size="lg"
          aria-label="Designers"
        >
          {NAMED_USERS.map((user) => (
            <DemoAvatar key={user.id} name={user.name} seed={user.seed} />
          ))}
        </HoverLiftAvatarGroup>
      }
    >
      <HoverLiftAvatarGroup max={maxValue(max)} size={size} aria-label="Reviewers">
        {NAMED_USERS.map((user) => (
          <ProfileButton key={user.id} name={user.name ?? ""} seed={user.seed} />
        ))}
      </HoverLiftAvatarGroup>
      <HoverLiftAvatarGroup max={maxValue(max)} size={size} aria-label="Watchers">
        {USERS.map((user) => (
          <DemoAvatar
            key={user.id}
            name={user.name}
            seed={user.seed}
            image={user.brokenImage ? "broken" : "placeholder"}
          />
        ))}
      </HoverLiftAvatarGroup>
    </PreviewFrame>
  );
}

function RingProgressDemo() {
  const meta = avatarVariantMeta("ring-progress");
  const [size, setSize] = useState<AvatarSize>("lg");
  const [value, setValue] = useState(65);
  const [indeterminate, setIndeterminate] = useState(false);
  const [uploading, setUploading] = useState(false);

  useEffect(() => {
    if (!uploading) return;
    const timer = window.setTimeout(() => {
      if (value >= 100) setUploading(false);
      else setValue(Math.min(100, value + UPLOAD_STEP));
    }, UPLOAD_TICK_MS);
    return () => window.clearTimeout(timer);
  }, [uploading, value]);

  return (
    <PreviewFrame
      title={meta.title}
      description={meta.description}
      meta={meta.file}
      controls={
        <>
          <Segmented label="Size" value={size} options={sizeOptions} onChange={setSize} />
          <RangeControl
            label="Value"
            value={value}
            onChange={setValue}
            disabled={indeterminate || uploading}
          />
          <Switch label="Indeterminate" checked={indeterminate} onChange={setIndeterminate} />
          <Button
            variant="outline"
            size="sm"
            leftIcon={<Upload aria-hidden />}
            loading={uploading}
            loadingText="Uploading"
            disabled={indeterminate}
            onClick={() => {
              setValue(0);
              setUploading(true);
            }}
          >
            Simulate upload
          </Button>
        </>
      }
      customizeLabel="[--ring-progress-color:var(--color-success)] [--ring-progress-width:5px] [--ring-progress-gap:3px] · value={150} / value={NaN}"
      customize={
        <>
          <RingProgressAvatar
            value={150}
            label="Profile complete (value 150, clamped)"
            className="[--ring-progress-color:var(--color-success)] [--ring-progress-gap:3px] [--ring-progress-width:5px]"
          >
            <DemoAvatar name="Katherine Johnson" seed={4} size="xl" />
          </RingProgressAvatar>
          <RingProgressAvatar value={Number.NaN} label="Invalid value (NaN → 0)">
            <DemoAvatar name="Linus Torvalds" seed={5} size="xl" />
          </RingProgressAvatar>
        </>
      }
    >
      <RingProgressAvatar value={value} indeterminate={indeterminate} label="Uploading photo">
        <DemoAvatar name="Ada Lovelace" seed={0} size={size} />
      </RingProgressAvatar>
      <RingProgressAvatar value={100} label="Unseen stories">
        <DemoAvatar name="Grace Hopper" seed={1} size={size} />
      </RingProgressAvatar>
      <RingProgressAvatar indeterminate label="Syncing">
        <DemoAvatar name="Margaret Hamilton" image="none" size={size} />
      </RingProgressAvatar>
    </PreviewFrame>
  );
}

function PresenceDemo() {
  const meta = avatarVariantMeta("presence");
  const [status, setStatus] = useState<AvatarPresence>("offline");
  const [auto, setAuto] = useState(false);

  useEffect(() => {
    if (!auto) return;
    const timer = window.setInterval(() => {
      setStatus(
        (current) => STATUSES[(STATUSES.indexOf(current) + 1) % STATUSES.length] ?? "online",
      );
    }, PRESENCE_CYCLE_MS);
    return () => window.clearInterval(timer);
  }, [auto]);

  return (
    <PreviewFrame
      title={meta.title}
      description={`${meta.description} Changes are announced via a polite live region (try a screen reader).`}
      meta={meta.file}
      controls={
        <>
          <Segmented label="Status" value={status} options={presenceOptions} onChange={setStatus} />
          <Switch label="Auto cycle" checked={auto} onChange={setAuto} />
        </>
      }
      customizeLabel='statusLabel="Do not disturb" (busy) · announce={({ name, label }) => `${name}: ${label}`} · [--avatar-size:4.5rem]'
      customize={
        <PresenceAvatar
          name="Grace Hopper"
          status={status}
          statusLabel={status === "busy" ? "Do not disturb" : undefined}
          announce={({ name, label }) => `${name ?? "User"}: ${label}`}
          shape="rounded"
          className="[--avatar-size:4.5rem]"
        >
          <SimulatedAvatarImage seed={1} />
          <AvatarFallback colorize />
        </PresenceAvatar>
      }
    >
      {(["md", "lg", "xl"] as const).map((size, index) => (
        // Only the first instance announces, so one change isn't read three times.
        <PresenceAvatar
          key={size}
          name="Ada Lovelace"
          size={size}
          status={status}
          announce={index === 0 ? undefined : false}
        >
          {index !== 1 && <SimulatedAvatarImage seed={0} />}
          <AvatarFallback colorize />
        </PresenceAvatar>
      ))}
    </PreviewFrame>
  );
}

export function AvatarsSection() {
  return (
    <section id="avatars" aria-labelledby="avatars-title" className="scroll-mt-32 space-y-6">
      <SectionHeader
        id="avatars-title"
        title={avatarMeta.title}
        description={avatarMeta.description}
        count={avatarMeta.variants.length}
      />
      <BaseAvatarDemo />
      <AvatarGroupDemo />
      <AvatarStateMatrix />
      <AvatarInitialsCases />
      <HoverLiftDemo />
      <RingProgressDemo />
      <PresenceDemo />
      <AvatarRealData />
    </section>
  );
}
