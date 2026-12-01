import { useState, type ReactNode } from "react";
import { Heart, MousePointer2 } from "lucide-react";
import {
  BlendPointer,
  DotRingPointer,
  FollowerPointer,
  LabelPointer,
  MagneticArea,
  PointerArea,
  PointerPosition,
  PointerRoot,
  SpotlightReveal,
  TrailPointer,
  usePointerCursor,
  type PointerBaseProps,
  type PointerSize,
  type PointerSpring,
} from "@/registry/ui/pointer";
import { Button } from "@/registry/ui/button";
import { cn } from "@/lib/utils";
import { PreviewFrame } from "@/playground/components/PreviewFrame";
import { RenderProbe } from "@/playground/components/RenderProbe";
import { Segmented, type SegmentedOption } from "@/playground/components/Segmented";
import { Switch } from "@/playground/components/Switch";
import { DemoContent } from "./DemoContent";
import { areaClass, variantMeta } from "./shared";
import { usePointerControls } from "./use-pointer-controls";

/* Shared frame for the cursor variants -------------------------------------------------------- */

interface CursorFrameProps {
  name: string;
  /** Renders the pointer for the main demo with the toolbar's size + colour. */
  pointer: (shared: { size: PointerSize; className: string }) => ReactNode;
  /** The customized pointer instance (rendered in its own area). */
  customize: ReactNode;
  customizeLabel: string;
  extraControls?: ReactNode;
}

function CursorFrame({
  name,
  pointer,
  customize,
  customizeLabel,
  extraControls,
}: CursorFrameProps) {
  const meta = variantMeta(name);
  const { hideNative, disabled, size, colorClassName, controls } = usePointerControls();

  return (
    <PreviewFrame
      title={meta.title}
      description={meta.description}
      meta={meta.file}
      previewClassName="flex-col items-stretch"
      controls={
        <>
          {controls}
          {extraControls}
        </>
      }
      customize={
        <RenderProbe label="custom renders" className="self-end">
          <PointerArea hideNative className={areaClass}>
            {customize}
            <DemoContent />
          </PointerArea>
        </RenderProbe>
      }
      customizeLabel={customizeLabel}
    >
      <RenderProbe label="renders" className="self-end">
        <PointerArea hideNative={hideNative} disabled={disabled} className={areaClass}>
          {pointer({ size, className: colorClassName })}
          <DemoContent />
        </PointerArea>
      </RenderProbe>
    </PreviewFrame>
  );
}

/* Base: a pointer built from the shared building blocks ---------------------------------------- */

/** A crosshair made with usePointerCursor + PointerRoot + PointerPosition (no variant file). */
function CrosshairPointer({ disabled, ...props }: PointerBaseProps) {
  const cursor = usePointerCursor({ disabled });
  if (!cursor.enabled) return null;
  return (
    <PointerRoot cursor={cursor} {...props}>
      <PointerPosition x={cursor.x} y={cursor.y}>
        <div className="relative size-(--pointer-size) -translate-x-1/2 -translate-y-1/2 transition-[opacity,scale] duration-motion-fast group-data-hover/pointer:scale-150 group-data-native/pointer:opacity-0">
          <span className="absolute inset-x-0 top-1/2 h-px bg-(--pointer-color)" />
          <span className="absolute inset-y-0 left-1/2 w-px bg-(--pointer-color)" />
        </div>
      </PointerPosition>
    </PointerRoot>
  );
}

export function BasePointerDemo() {
  return (
    <CursorFrame
      name="default"
      pointer={(shared) => <CrosshairPointer {...shared} />}
      customize={
        <CrosshairPointer size="lg" className="[--pointer-color:var(--color-destructive)]" />
      }
      customizeLabel='a custom crosshair from usePointerCursor + PointerRoot + PointerPosition, size="lg" className="[--pointer-color:var(--color-destructive)]"'
    />
  );
}

/* Variants ------------------------------------------------------------------------------------ */

export function DotRingDemo() {
  return (
    <CursorFrame
      name="dot-ring"
      pointer={(shared) => <DotRingPointer {...shared} />}
      customize={
        <DotRingPointer
          size="lg"
          className="[--dot-ring-dot-size:0.5rem] [--pointer-color:var(--color-primary)] [--pointer-hover-scale:2.25]"
          classNames={{ ring: "border-dashed" }}
        />
      }
      customizeLabel='size="lg" className="[--pointer-color:var(--color-primary)] [--pointer-hover-scale:2.25] [--dot-ring-dot-size:0.5rem]" classNames={{ ring: "border-dashed" }}'
    />
  );
}

export function BlendDemo() {
  return (
    <CursorFrame
      name="blend"
      pointer={(shared) => <BlendPointer {...shared} />}
      customize={
        <BlendPointer
          className="[--pointer-color:var(--color-primary)] [--pointer-hover-scale:2] [--pointer-size:1.25rem]"
          classNames={{ circle: "rounded-md" }}
        />
      }
      customizeLabel='className="[--pointer-color:var(--color-primary)] [--pointer-size:1.25rem] [--pointer-hover-scale:2]" classNames={{ circle: "rounded-md" }}'
    />
  );
}

type LengthOption = "6" | "12" | "24" | "NaN";
const lengthOptions: readonly SegmentedOption<LengthOption>[] = [
  { value: "6", label: "6" },
  { value: "12", label: "12" },
  { value: "24", label: "24" },
  { value: "NaN", label: "NaN" },
];

export function TrailDemo() {
  const [length, setLength] = useState<LengthOption>("12");
  return (
    <CursorFrame
      name="trail"
      extraControls={
        <Segmented label="Length" value={length} options={lengthOptions} onChange={setLength} />
      }
      pointer={(shared) => <TrailPointer {...shared} length={Number(length)} />}
      customize={
        <TrailPointer
          length={20}
          className="[--pointer-color:var(--color-success)] [--trail-pointer-dot-size:0.625rem]"
          classNames={{ dot: "rounded-sm" }}
        />
      }
      customizeLabel='length={20} className="[--pointer-color:var(--color-success)] [--trail-pointer-dot-size:0.625rem]" classNames={{ dot: "rounded-sm" }}'
    />
  );
}

export function LabelDemo() {
  return (
    <CursorFrame
      name="label"
      pointer={(shared) => <LabelPointer {...shared} />}
      customize={
        <LabelPointer
          className="[--label-pointer-foreground:var(--color-primary-foreground)] [--pointer-color:var(--color-primary)]"
          classNames={{ label: "rounded-sm tracking-wide uppercase" }}
        />
      }
      customizeLabel='className="[--pointer-color:var(--color-primary)] [--label-pointer-foreground:var(--color-primary-foreground)]" classNames={{ label: "rounded-sm uppercase tracking-wide" }}'
    />
  );
}

type FollowerContent = "emoji" | "icon";
const contentOptions: readonly SegmentedOption<FollowerContent>[] = [
  { value: "emoji", label: "Emoji" },
  { value: "icon", label: "Icon" },
];
const physicsOptions: readonly SegmentedOption<PointerSpring>[] = [
  { value: "gentle", label: "Gentle" },
  { value: "snappy", label: "Snappy" },
  { value: "bouncy", label: "Bouncy" },
];

export function FollowerDemo() {
  const [content, setContent] = useState<FollowerContent>("emoji");
  const [physics, setPhysics] = useState<PointerSpring>("bouncy");
  const [tilt, setTilt] = useState(true);
  return (
    <CursorFrame
      name="follower"
      extraControls={
        <>
          <Segmented
            label="Content"
            value={content}
            options={contentOptions}
            onChange={setContent}
          />
          <Segmented
            label="Physics"
            value={physics}
            options={physicsOptions}
            onChange={setPhysics}
          />
          <Switch label="Tilt" checked={tilt} onChange={setTilt} />
        </>
      }
      pointer={(shared) => (
        <FollowerPointer {...shared} physics={physics} tilt={tilt}>
          {content === "emoji" ? "🚀" : <MousePointer2 />}
        </FollowerPointer>
      )}
      customize={
        <FollowerPointer
          physics="gentle"
          tilt={false}
          size="sm"
          className="[--pointer-color:var(--color-primary)]"
          classNames={{ content: "ms-5 mt-5" }}
        >
          <Heart />
        </FollowerPointer>
      }
      customizeLabel='physics="gentle" tilt={false} size="sm" className="[--pointer-color:var(--color-primary)]" classNames={{ content: "ms-5 mt-5" }} with <Heart />'
    />
  );
}

/* Magnetic ------------------------------------------------------------------------------------ */

type StrengthOption = "0.15" | "0.3" | "0.6";
const strengthOptions: readonly SegmentedOption<StrengthOption>[] = [
  { value: "0.15", label: "0.15" },
  { value: "0.3", label: "0.3" },
  { value: "0.6", label: "0.6" },
];

export function MagneticDemo() {
  const meta = variantMeta("magnetic");
  const [strength, setStrength] = useState<StrengthOption>("0.3");
  const [disabled, setDisabled] = useState(false);
  const [withPointer, setWithPointer] = useState(true);
  const [clicks, setClicks] = useState(0);
  const k = Number(strength);

  return (
    <PreviewFrame
      title={meta.title}
      description={meta.description}
      meta={meta.file}
      previewClassName="flex-col items-stretch"
      controls={
        <>
          <Segmented
            label="Strength"
            value={strength}
            options={strengthOptions}
            onChange={setStrength}
          />
          <Switch label="Disabled" checked={disabled} onChange={setDisabled} />
          <Switch label="With dot-ring pointer" checked={withPointer} onChange={setWithPointer} />
        </>
      }
      customize={
        <RenderProbe label="custom renders">
          <MagneticArea strength={0.6} className="rounded-full">
            <Button variant="outline" className="rounded-full px-6">
              Strong pull (0.6)
            </Button>
          </MagneticArea>
        </RenderProbe>
      }
      customizeLabel='strength={0.6} className="rounded-full" around <Button variant="outline" className="rounded-full">'
    >
      <RenderProbe label="renders" className="self-end">
        <PointerArea
          hideNative
          className={cn(areaClass, "flex flex-wrap items-center justify-center gap-6 py-10")}
        >
          {withPointer && <DotRingPointer />}
          <MagneticArea strength={k} disabled={disabled}>
            <Button onClick={() => setClicks((n) => n + 1)}>Clicked {clicks}×</Button>
          </MagneticArea>
          <MagneticArea strength={k} disabled={disabled}>
            <Button variant="outline" size="icon" aria-label="Favourite">
              <Heart />
            </Button>
          </MagneticArea>
          <MagneticArea strength={k} disabled={disabled}>
            <a
              href="#pointers"
              className="inline-block rounded-sm px-1 text-sm font-medium text-primary underline-offset-4 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
            >
              A magnetic link
            </a>
          </MagneticArea>
          <MagneticArea strength={k} disabled={disabled}>
            <Button variant="secondary" disabled>
              Disabled child (no pull)
            </Button>
          </MagneticArea>
        </PointerArea>
      </RenderProbe>
    </PreviewFrame>
  );
}

/* Spotlight reveal ---------------------------------------------------------------------------- */

type RevealSize = "sm" | "md" | "lg";
const revealSizeOptions: readonly SegmentedOption<RevealSize>[] = [
  { value: "sm", label: "sm" },
  { value: "md", label: "md" },
  { value: "lg", label: "lg" },
];
const revealSizeClass: Record<RevealSize, string> = {
  sm: "[--spotlight-reveal-size:4rem]",
  md: "",
  lg: "[--spotlight-reveal-size:9rem]",
};

function HiddenLayer({ title }: { title: string }) {
  return (
    <div className="flex h-full flex-col justify-center gap-2 p-6 text-start">
      <p className="text-lg font-semibold">{title}</p>
      <p className="text-sm">
        Coupon code MOTIF-2026.{" "}
        <a
          href="#pointers"
          className="rounded-sm font-medium underline underline-offset-4 outline-none focus-visible:ring-2 focus-visible:ring-current"
        >
          Redeem
        </a>
      </p>
    </div>
  );
}

function VisibleLayer() {
  return (
    <div className="flex min-h-44 flex-col justify-center gap-2 p-6 pe-28 text-start">
      <p className="text-lg font-semibold text-foreground">Hover to peek</p>
      <p className="text-sm text-muted-foreground">
        Move the pointer over this card. Keyboard and touch users press Reveal to see (and reach)
        the hidden layer.
      </p>
    </div>
  );
}

export function SpotlightRevealDemo() {
  const meta = variantMeta("spotlight-reveal");
  const [size, setSize] = useState<RevealSize>("md");
  const [disabled, setDisabled] = useState(false);
  const [revealed, setRevealed] = useState(false);

  return (
    <PreviewFrame
      title={meta.title}
      description={meta.description}
      meta={meta.file}
      controls={
        <>
          <Segmented label="Size" value={size} options={revealSizeOptions} onChange={setSize} />
          <Switch label="Disabled" checked={disabled} onChange={setDisabled} />
          <Switch label="Revealed (controlled)" checked={revealed} onChange={setRevealed} />
        </>
      }
      customize={
        <RenderProbe label="custom renders">
          <SpotlightReveal
            toggleLabel="Peek"
            className="w-full max-w-xl rounded-none border-2 border-border [--spotlight-reveal-size:8rem] [--spotlight-reveal-softness:0px]"
            classNames={{ layer: "bg-accent text-accent-foreground" }}
            reveal={<HiddenLayer title="Uncontrolled, hard edge" />}
          >
            <VisibleLayer />
          </SpotlightReveal>
        </RenderProbe>
      }
      customizeLabel='toggleLabel="Peek" className="rounded-none border-2 [--spotlight-reveal-size:8rem] [--spotlight-reveal-softness:0px]" classNames={{ layer: "bg-accent text-accent-foreground" }}'
    >
      <RenderProbe label="renders">
        <SpotlightReveal
          revealed={revealed}
          onRevealedChange={setRevealed}
          disabled={disabled}
          className={cn("w-full max-w-xl rounded-xl border border-border", revealSizeClass[size])}
          classNames={{ layer: "bg-primary text-primary-foreground" }}
          reveal={<HiddenLayer title="The hidden layer" />}
        >
          <VisibleLayer />
        </SpotlightReveal>
      </RenderProbe>
      <p className="font-mono text-[11px] text-muted-foreground">revealed={String(revealed)}</p>
    </PreviewFrame>
  );
}
