import { useState, type ReactNode } from "react";
import {
  AuroraBackground,
  BeamsBackground,
  DotGridBackground,
  LineGridBackground,
  NoiseBackground,
  ParticlesBackground,
  RetroGridBackground,
  SpotlightBackground,
  type NoiseBlend,
  type SpotlightBackgroundMode,
} from "@/registry/ui/background";
import { PreviewFrame } from "@/playground/components/PreviewFrame";
import { RenderProbe } from "@/playground/components/RenderProbe";
import { Segmented, type SegmentedOption } from "@/playground/components/Segmented";
import { Switch } from "@/playground/components/Switch";
import { CommonControls, Slider } from "./controls";
import { Hero, MiniHero } from "./Hero";
import { variantMeta, type CommonBackgroundState } from "./shared";

/* Generic frame ------------------------------------------------------------------------------- */

interface BackgroundDemoProps {
  name: string;
  heroTitle: string;
  initial: CommonBackgroundState;
  showSpeed?: boolean;
  extraControls?: ReactNode;
  /** Renders the background for the current common controls. */
  render: (common: CommonBackgroundState) => ReactNode;
  customize: ReactNode;
  customizeLabel: string;
  note?: ReactNode;
}

function BackgroundDemo({
  name,
  heroTitle,
  initial,
  showSpeed = true,
  extraControls,
  render,
  customize,
  customizeLabel,
  note,
}: BackgroundDemoProps) {
  const meta = variantMeta(name);
  const [common, setCommon] = useState(initial);
  return (
    <PreviewFrame
      title={meta.title}
      description={meta.description}
      meta={meta.file}
      controls={
        <>
          <CommonControls value={common} onChange={setCommon} showSpeed={showSpeed} />
          {extraControls}
        </>
      }
      customize={customize}
      customizeLabel={customizeLabel}
    >
      <div className="w-full min-w-0 space-y-2">
        <RenderProbe label={`${meta.title} renders`}>
          <Hero title={heroTitle} background={render(common)} />
        </RenderProbe>
        <p className="text-xs text-muted-foreground">
          The render count must stay still while the background animates or the pointer moves (it
          grows on button clicks and control changes, which really re-render).
          {note && <> {note}</>}
        </p>
      </div>
    </PreviewFrame>
  );
}

const base = (opacity = 1, fade: CommonBackgroundState["fade"] = "none") => ({
  density: 1,
  speed: 1,
  opacity,
  fade,
});

/* Variants ------------------------------------------------------------------------------------ */

export function DotGridDemo() {
  const [glow, setGlow] = useState(true);
  return (
    <BackgroundDemo
      name="dot-grid"
      heroTitle="Dots, quietly"
      initial={base(1, "radial")}
      showSpeed={false}
      extraControls={<Switch label="Pointer glow" checked={glow} onChange={setGlow} />}
      render={(common) => <DotGridBackground {...common} glow={glow} />}
      note="The glow follows a mouse / pen only; touch devices get the plain pattern."
      customize={
        <MiniHero
          label="Primary dots, edge fade"
          background={
            <DotGridBackground
              glow
              fade="edges"
              className="[--bg-size:14px] [--dot-grid-color:color-mix(in_oklab,var(--color-primary)_45%,transparent)] [--dot-grid-dot-size:1.5px]"
            />
          }
        />
      }
      customizeLabel='fade="edges" className="[--bg-size:14px] [--dot-grid-color:color-mix(in_oklab,var(--color-primary)_45%,transparent)] [--dot-grid-dot-size:1.5px]"'
    />
  );
}

export function LineGridDemo() {
  const [floor, setFloor] = useState(false);
  return (
    <BackgroundDemo
      name="line-grid"
      heroTitle="Build on a grid"
      initial={base(1, "radial")}
      showSpeed={false}
      extraControls={<Switch label="Perspective floor" checked={floor} onChange={setFloor} />}
      render={(common) => <LineGridBackground {...common} floor={floor} />}
      customize={
        <MiniHero
          label="Primary floor"
          background={
            <LineGridBackground
              floor
              fade="none"
              className="[--bg-size:28px] [--line-grid-angle:70deg] [--line-grid-color:color-mix(in_oklab,var(--color-primary)_50%,transparent)]"
            />
          }
        />
      }
      customizeLabel='floor className="[--bg-size:28px] [--line-grid-angle:70deg] [--line-grid-color:color-mix(in_oklab,var(--color-primary)_50%,transparent)]"'
    />
  );
}

export function AuroraDemo() {
  return (
    <BackgroundDemo
      name="aurora"
      heroTitle="Soft light, moving"
      initial={base(0.3)}
      render={(common) => <AuroraBackground {...common} />}
      customize={
        <MiniHero
          label="Success + info blobs"
          background={
            <AuroraBackground className="[--aurora-blur:24px] [--aurora-color-1:var(--color-success)] [--aurora-color-2:var(--color-info)] [--bg-opacity:0.45]" />
          }
        />
      }
      customizeLabel='className="[--aurora-blur:24px] [--aurora-color-1:var(--color-success)] [--aurora-color-2:var(--color-info)] [--bg-opacity:0.45]"'
    />
  );
}

const blendOptions: readonly SegmentedOption<NoiseBlend>[] = [
  { value: "normal", label: "Normal" },
  { value: "overlay", label: "Overlay" },
  { value: "soft-light", label: "Soft light" },
  { value: "multiply", label: "Multiply" },
];

export function NoiseDemo() {
  const [blend, setBlend] = useState<NoiseBlend>("normal");
  const [overAurora, setOverAurora] = useState(true);
  return (
    <BackgroundDemo
      name="noise"
      heroTitle="A little grain"
      initial={base(0.07)}
      showSpeed={false}
      extraControls={
        <>
          <Segmented label="Blend" value={blend} options={blendOptions} onChange={setBlend} />
          <Switch label="Over aurora" checked={overAurora} onChange={setOverAurora} />
        </>
      }
      render={(common) => (
        <>
          {overAurora && <AuroraBackground opacity={0.35} paused />}
          <NoiseBackground {...common} blend={blend} />
        </>
      )}
      note="Static: no animation and no JS after render. Shown over a paused aurora to make the grain visible."
      customize={
        <MiniHero
          label="Coarse primary grain"
          background={
            <NoiseBackground
              density={0.5}
              className="[--bg-opacity:0.2] [--noise-color:var(--color-primary)]"
            />
          }
        />
      }
      customizeLabel='density={0.5} className="[--bg-opacity:0.2] [--noise-color:var(--color-primary)]"'
    />
  );
}

export function ParticlesDemo() {
  const [links, setLinks] = useState(true);
  const [repel, setRepel] = useState(true);
  const [max, setMax] = useState(80);
  return (
    <BackgroundDemo
      name="particles"
      heroTitle="Particles on a canvas"
      initial={base(0.7)}
      extraControls={
        <>
          <Slider label="Max" value={max} min={0} max={300} step={10} onChange={setMax} />
          <Switch label="Links" checked={links} onChange={setLinks} />
          <Switch label="Pointer repel" checked={repel} onChange={setRepel} />
        </>
      }
      render={(common) => <ParticlesBackground {...common} max={max} links={links} repel={repel} />}
      note="Repulsion is fine-pointer only. Toggle Theme override or dark mode: the canvas re-reads its colour."
      customize={
        <MiniHero
          label="Accent dots, no links"
          background={
            <ParticlesBackground
              links={false}
              density={2}
              className="[--particles-color:var(--color-accent-foreground)] [--particles-size:2.5]"
            />
          }
        />
      }
      customizeLabel='links={false} density={2} className="[--particles-color:var(--color-accent-foreground)] [--particles-size:2.5]"'
    />
  );
}

export function BeamsDemo() {
  return (
    <BackgroundDemo
      name="beams"
      heroTitle="Light sweeps by"
      initial={base(0.8)}
      render={(common) => <BeamsBackground {...common} />}
      note="Density sets the beam count. RTL mirrors the angle and direction."
      customize={
        <MiniHero
          label="Info beams, other angle"
          background={
            <BeamsBackground className="[--beams-angle:20deg] [--beams-color:color-mix(in_oklab,var(--color-info)_45%,transparent)] [--bg-size:3rem]" />
          }
        />
      }
      customizeLabel='className="[--beams-angle:20deg] [--beams-color:color-mix(in_oklab,var(--color-info)_45%,transparent)] [--bg-size:3rem]"'
    />
  );
}

const spotlightModes: readonly SegmentedOption<SpotlightBackgroundMode>[] = [
  { value: "pointer", label: "Pointer" },
  { value: "idle", label: "Idle" },
  { value: "static", label: "Static" },
];

export function SpotlightDemo() {
  const [mode, setMode] = useState<SpotlightBackgroundMode>("pointer");
  return (
    <BackgroundDemo
      name="spotlight"
      heroTitle="Follow the light"
      initial={base(1)}
      extraControls={
        <Segmented label="Mode" value={mode} options={spotlightModes} onChange={setMode} />
      }
      render={(common) => <SpotlightBackground {...common} mode={mode} />}
      note="Pointer mode drifts on its own on touch devices; reduced motion centres it."
      customize={
        <MiniHero
          label="Small accent light"
          background={
            <SpotlightBackground className="[--bg-size:10rem] [--spotlight-color:color-mix(in_oklab,var(--color-accent-foreground)_35%,transparent)]" />
          }
        />
      }
      customizeLabel='className="[--bg-size:10rem] [--spotlight-color:color-mix(in_oklab,var(--color-accent-foreground)_35%,transparent)]"'
    />
  );
}

export function RetroGridDemo() {
  const [ripple, setRipple] = useState(true);
  return (
    <BackgroundDemo
      name="retro-grid"
      heroTitle="Ride the grid"
      initial={base(1)}
      extraControls={<Switch label="Click ripple" checked={ripple} onChange={setRipple} />}
      render={(common) => <RetroGridBackground {...common} ripple={ripple} />}
      note="Click or tap anywhere in the hero (buttons too) for a ripple; reduced motion turns ripples off."
      customize={
        <MiniHero
          label="Info grid, flatter"
          background={
            <RetroGridBackground
              ripple
              className="[--bg-size:32px] [--retro-grid-angle:60deg] [--retro-grid-color:color-mix(in_oklab,var(--color-info)_55%,transparent)]"
            />
          }
        />
      }
      customizeLabel='ripple className="[--bg-size:32px] [--retro-grid-angle:60deg] [--retro-grid-color:color-mix(in_oklab,var(--color-info)_55%,transparent)]"'
    />
  );
}
