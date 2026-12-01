import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import {
  AuroraBackground,
  DotGridBackground,
  ParticlesBackground,
  SpotlightBackground,
} from "@/registry/ui/background";
import { PreviewFrame } from "@/playground/components/PreviewFrame";
import { RenderProbe } from "@/playground/components/RenderProbe";
import { Segmented, type SegmentedOption } from "@/playground/components/Segmented";
import { Switch } from "@/playground/components/Switch";

type PageBackground = "aurora" | "dot-grid" | "particles" | "spotlight";

const options: readonly SegmentedOption<PageBackground>[] = [
  { value: "aurora", label: "Aurora" },
  { value: "dot-grid", label: "Dot grid" },
  { value: "particles", label: "Particles" },
  { value: "spotlight", label: "Spotlight" },
];

function PageLayer({ kind }: { kind: PageBackground }) {
  switch (kind) {
    case "aurora":
      return <AuroraBackground fixed opacity={0.25} />;
    case "dot-grid":
      return <DotGridBackground fixed glow fade="none" />;
    case "particles":
      return <ParticlesBackground fixed opacity={0.5} />;
    case "spotlight":
      return <SpotlightBackground fixed />;
  }
}

/**
 * Mounts one background with `fixed` behind the whole page. The layer is portalled into <body>
 * (so no ancestor transform / containment can trap it) and stays at -z-10. The playground shell
 * paints an opaque bg-background, which would hide a -z-10 layer, so while the demo is on the
 * shell's background is made transparent (body keeps the same colour) and restored afterwards.
 */
export function FullPageDemo() {
  const [on, setOn] = useState(false);
  const [kind, setKind] = useState<PageBackground>("aurora");

  useEffect(() => {
    if (!on) return;
    const shell = document.querySelector<HTMLElement>(".playground");
    if (!shell) return;
    const previous = shell.style.backgroundColor;
    shell.style.backgroundColor = "transparent";
    return () => {
      shell.style.backgroundColor = previous;
    };
  }, [on]);

  return (
    <PreviewFrame
      title="Full page"
      description="One background with the `fixed` prop behind the whole page. Off by default."
      controls={
        <>
          <Switch label="Fixed page background" checked={on} onChange={setOn} />
          <Segmented label="Layer" value={kind} options={options} onChange={setKind} />
        </>
      }
    >
      <div className="max-w-prose space-y-2 text-sm text-muted-foreground">
        <p>
          In your app, render it once near the root:{" "}
          <code className="rounded-sm bg-muted px-1 font-mono text-xs">
            {"<AuroraBackground fixed />"}
          </code>
          . It stays at <code className="font-mono text-xs">-z-10</code> behind in-flow content, so
          the page itself (html / body) must carry the background colour and wrappers above it must
          be transparent. Cards keep their own surfaces.
        </p>
        <p>
          The playground shell paints its own background, so this demo makes it transparent while
          the toggle is on. Scroll the page: the layer stays put, never takes clicks, and pauses
          with the tab hidden.
        </p>
        {on && (
          <RenderProbe label="Page layer renders">
            {createPortal(<PageLayer kind={kind} />, document.body)}
          </RenderProbe>
        )}
      </div>
    </PreviewFrame>
  );
}
