import type { CSSProperties, ReactNode } from "react";
import { Rocket } from "lucide-react";
import {
  BorderBeamButton,
  Button,
  GlowButton,
  NeubrutalismButton,
  RippleButton,
  ShimmerButton,
  SlideIconButton,
} from "@/registry/ui/button";
import { PreviewFrame } from "@/playground/components/PreviewFrame";

/**
 * Scoped theme: overriding tokens on a wrapper re-themes everything inside it, because
 * `@theme inline` resolves `bg-primary` etc. to `var(--primary)` at the use site.
 */
const tealTheme = {
  "--primary": "oklch(0.52 0.11 190)",
  "--primary-foreground": "oklch(0.99 0.01 190)",
  "--accent": "oklch(0.95 0.03 190)",
  "--accent-foreground": "oklch(0.38 0.08 190)",
  "--ring": "oklch(0.6 0.12 190)",
  "--radius": "9999px",
} as CSSProperties;

function Cell({ label, children }: { label: string; children: ReactNode }) {
  return (
    <figure className="flex min-w-0 flex-col items-center gap-3">
      <div className="flex min-h-14 flex-wrap items-center justify-center gap-3">{children}</div>
      <figcaption className="text-center font-mono text-[11px] text-muted-foreground">
        {label}
      </figcaption>
    </figure>
  );
}

export function ButtonCustomization() {
  return (
    <PreviewFrame
      title="Customization"
      description="Every instance below is configured independently, with no source edits: component CSS variables, slot classNames, scoped token themes, a nested dark scope, and layout overrides."
      previewClassName="grid w-full grid-cols-1 gap-8 sm:grid-cols-2 xl:grid-cols-3"
    >
      <Cell label="[--glow-color:var(--color-destructive)]">
        <GlowButton className="bg-destructive text-destructive-foreground [--glow-color:var(--color-destructive)]">
          Delete forever
        </GlowButton>
      </Cell>

      <Cell label="[--beam-width:2px] rounded-full">
        <BorderBeamButton className="rounded-full [--beam-color:var(--color-destructive)] [--beam-width:2px]">
          Live now
        </BorderBeamButton>
      </Cell>

      <Cell label="[--brutal-offset:7px] [--brutal-shadow:var(--color-primary)]">
        <NeubrutalismButton className="bg-background text-foreground [--brutal-offset:7px] [--brutal-shadow:var(--color-primary)]">
          Big shadow
        </NeubrutalismButton>
      </Cell>

      <Cell label="style={{ '--ripple-color': 'var(--color-primary)' }}">
        <RippleButton
          variant="outline"
          style={
            { "--ripple-color": "var(--color-primary)", "--ripple-opacity": 0.35 } as CSSProperties
          }
        >
          Primary ripple
        </RippleButton>
      </Cell>

      <Cell label="classNames={{ content, sweep }}">
        <ShimmerButton loop classNames={{ content: "uppercase tracking-widest", sweep: "w-1/4" }}>
          Slots
        </ShimmerButton>
      </Cell>

      <Cell label="classNames={{ icon }} + icon prop">
        <SlideIconButton
          variant="secondary"
          icon={<Rocket />}
          classNames={{ icon: "text-primary" }}
        >
          Launch
        </SlideIconButton>
      </Cell>

      <Cell label="scoped theme (teal, --radius: 9999px)">
        <div style={tealTheme} className="flex flex-wrap items-center justify-center gap-3">
          <Button>Primary</Button>
          <Button variant="outline">Outline</Button>
          <GlowButton>Glow</GlowButton>
        </div>
      </Cell>

      <Cell label="nested .dark scope">
        <div className="dark flex flex-wrap items-center justify-center gap-3 rounded-lg bg-background p-3 text-foreground">
          <Button>Primary</Button>
          <BorderBeamButton>Beam</BorderBeamButton>
        </div>
      </Cell>

      <Cell label="long label: h-auto whitespace-normal in 12rem">
        <div className="w-48">
          <Button className="h-auto w-full py-2 text-left whitespace-normal">
            A much longer label that has to wrap inside a narrow container
          </Button>
        </div>
      </Cell>
    </PreviewFrame>
  );
}
