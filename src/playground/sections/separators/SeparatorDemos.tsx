import { useState, type ReactNode } from "react";
import { RotateCcw, Star } from "lucide-react";
import { Button } from "@/registry/ui/button";
import {
  AnimatedDrawSeparator,
  DashedSeparator,
  DottedSeparator,
  GlowSeparator,
  GradientFadeSeparator,
  OrnamentSeparator,
  Separator,
  type SeparatorOrientation,
} from "@/registry/ui/separator";
import { PreviewFrame } from "@/playground/components/PreviewFrame";
import { cn } from "@/lib/utils";
import { separatorVariantMeta } from "./shared";
import { useSeparatorControls, type SeparatorDemoProps } from "./use-separator-controls";

/**
 * Puts a separator in context: between two text blocks (horizontal) or between two inline
 * items in a flex row (vertical). Spacing comes from the stage via --separator-spacing, which
 * the separator reads from its ancestors.
 */
function Stage({
  orientation,
  labeled,
  children,
}: {
  orientation: SeparatorOrientation;
  labeled: boolean;
  children: ReactNode;
}) {
  if (orientation === "vertical") {
    return (
      <div
        className={cn(
          "flex items-center text-sm [--separator-spacing:1rem]",
          labeled ? "h-36" : "h-16",
        )}
      >
        <span className="font-medium">Docs</span>
        {children}
        <span className="font-medium">Changelog</span>
      </div>
    );
  }
  return (
    <div className="w-full max-w-md text-sm [--separator-spacing:1rem]">
      <p className="font-medium">Profile</p>
      <p className="text-muted-foreground">Name, photo and bio shown on your public page.</p>
      {children}
      <p className="font-medium">Security</p>
      <p className="text-muted-foreground">Password, passkeys and active sessions.</p>
    </div>
  );
}

interface VariantFrameProps {
  name: string;
  render: (props: SeparatorDemoProps, label: ReactNode) => ReactNode;
  customize: ReactNode;
  customizeLabel: string;
  withLabel?: boolean;
  description?: string;
  extraControls?: ReactNode;
  /** Changing it remounts the preview (replays one-shot animations). */
  previewKey?: number;
}

function VariantFrame({
  name,
  render,
  customize,
  customizeLabel,
  withLabel = true,
  description,
  extraControls,
  previewKey,
}: VariantFrameProps) {
  const meta = separatorVariantMeta(name);
  const { props, label, labeled, controls } = useSeparatorControls({ withLabel });
  return (
    <PreviewFrame
      title={meta.title}
      description={description ?? meta.description}
      meta={meta.file}
      controls={
        <>
          {controls}
          {extraControls}
        </>
      }
      customize={customize}
      customizeLabel={customizeLabel}
      previewClassName="flex-col"
    >
      <Stage key={previewKey} orientation={props.orientation} labeled={labeled || !withLabel}>
        {render(props, label)}
      </Stage>
    </PreviewFrame>
  );
}

/* ---------------------------------------------------------------------------------------------- */

export function BaseSeparatorDemo() {
  return (
    <VariantFrame
      name="default"
      description={`${separatorVariantMeta("default").description} Try the long label at 375px and with RTL; toggle Decorative off to get role="separator" (a text label becomes its aria-label).`}
      render={(props, label) => <Separator {...props}>{label}</Separator>}
      customizeLabel='className="[--separator-color:var(--color-primary)] [--separator-thickness:3px] [--separator-label-gap:1.5rem]" classNames={{ label: "font-semibold uppercase tracking-wider text-primary" }}'
      customize={
        <div className="w-full max-w-md">
          <Separator
            className="[--separator-color:var(--color-primary)] [--separator-label-gap:1.5rem] [--separator-thickness:3px]"
            classNames={{ label: "font-semibold tracking-wider text-primary uppercase" }}
          >
            Chapter two
          </Separator>
        </div>
      }
    />
  );
}

export function DashedSeparatorDemo() {
  return (
    <VariantFrame
      name="dashed"
      render={(props, label) => <DashedSeparator {...props}>{label}</DashedSeparator>}
      customizeLabel='className="[--separator-dash:14px] [--separator-gap:6px] [--separator-thickness:2px] [--separator-color:var(--color-muted-foreground)]"'
      customize={
        <div className="w-full max-w-md">
          <DashedSeparator className="[--separator-color:var(--color-muted-foreground)] [--separator-dash:14px] [--separator-gap:6px] [--separator-thickness:2px]" />
        </div>
      }
    />
  );
}

export function DottedSeparatorDemo() {
  return (
    <VariantFrame
      name="dotted"
      render={(props, label) => <DottedSeparator {...props}>{label}</DottedSeparator>}
      customizeLabel='className="[--separator-thickness:5px] [--separator-dot-gap:9px] [--separator-color:var(--color-primary)]"'
      customize={
        <div className="w-full max-w-md">
          <DottedSeparator className="[--separator-color:var(--color-primary)] [--separator-dot-gap:9px] [--separator-thickness:5px]">
            Intermission
          </DottedSeparator>
        </div>
      }
    />
  );
}

export function GradientFadeSeparatorDemo() {
  return (
    <VariantFrame
      name="gradient-fade"
      render={(props, label) => <GradientFadeSeparator {...props}>{label}</GradientFadeSeparator>}
      customizeLabel='className="[--separator-color:var(--color-primary)] [--separator-thickness:2px]"'
      customize={
        <div className="w-full max-w-md">
          <GradientFadeSeparator className="[--separator-color:var(--color-primary)] [--separator-thickness:2px]" />
        </div>
      }
    />
  );
}

export function AnimatedDrawSeparatorDemo() {
  const [replay, setReplay] = useState(0);
  return (
    <VariantFrame
      name="animated-draw"
      previewKey={replay}
      extraControls={
        <Button
          variant="outline"
          size="sm"
          leftIcon={<RotateCcw aria-hidden />}
          onClick={() => setReplay((n) => n + 1)}
        >
          Replay
        </Button>
      }
      render={(props, label) => <AnimatedDrawSeparator {...props}>{label}</AnimatedDrawSeparator>}
      customizeLabel='once={false} className="[--separator-draw-duration:2s] [--separator-color:var(--color-primary)] [--separator-thickness:2px]" (redraws each time it scrolls into view)'
      customize={
        <div key={replay} className="w-full max-w-md">
          <AnimatedDrawSeparator
            once={false}
            className="[--separator-color:var(--color-primary)] [--separator-draw-duration:2s] [--separator-thickness:2px]"
          >
            Slow draw
          </AnimatedDrawSeparator>
        </div>
      }
    />
  );
}

export function GlowSeparatorDemo() {
  return (
    <VariantFrame
      name="glow"
      render={(props, label) => <GlowSeparator {...props}>{label}</GlowSeparator>}
      customizeLabel='className="[--separator-color:var(--color-info)] [--separator-glow-color:color-mix(in_oklab,var(--color-info)_60%,transparent)] [--separator-glow-blur:18px]"'
      customize={
        <div className="w-full max-w-md py-2">
          <GlowSeparator className="[--separator-color:var(--color-info)] [--separator-glow-blur:18px] [--separator-glow-color:color-mix(in_oklab,var(--color-info)_60%,transparent)]" />
        </div>
      }
    />
  );
}

export function OrnamentSeparatorDemo() {
  return (
    <VariantFrame
      name="ornament"
      withLabel={false}
      render={(props) => (
        <OrnamentSeparator
          {...props}
          aria-label={props.decorative ? undefined : "End of section"}
        />
      )}
      customizeLabel='icon={<Star className="size-5" />} align="start" className="[--separator-ornament-color:var(--color-muted-foreground)] [--separator-label-gap:0.375rem]"'
      customize={
        <div className="w-full max-w-md">
          <OrnamentSeparator
            icon={<Star className="size-5" />}
            align="start"
            className="[--separator-label-gap:0.375rem] [--separator-ornament-color:var(--color-muted-foreground)]"
          />
        </div>
      }
    />
  );
}
